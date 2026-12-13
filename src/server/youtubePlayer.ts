import {Innertube, Log, Platform} from 'youtubei.js';
import type {Types} from 'youtubei.js';

import {PLAYER_SESSION_MAX_AGE_MS, UPSTREAM_TIMEOUT_MS} from '@/config';

import {runPlayerScript} from './decipher';
import {timedFetch} from './timedFetch';
import type {PlayerInfo, PlayerSource} from './stream';

/**
 * youtubei.js 로 곡의 재생 정보를 얻는다 —— PlayerSource 의 실제 구현.
 *
 * 이 라이브러리에서 쓰는 것은 둘뿐이다:
 *   1. MWEB 클라이언트로 player 호출. 세션·방문자 정보·서명 타임스탬프를 갖춰 준다.
 *      (같은 MWEB 이라도 우리가 직접 부르면 UNPLAYABLE 이었다 —— 실측)
 *   2. 스트림 주소 해독. 플레이어 코드에서 뽑은 함수를 decipher.ts 가 돌린다.
 * 보관함·계정 조회는 여기서 하지 않는다(innertube.ts). 재생 호출에는 계정 쿠키를 싣지 않는다.
 */

/* youtubei.js 는 해독 실행기를 직접 넣으라고 한다 —— 기본값은 예외를 던진다. */
Platform.shim.eval = (data: {output: string}) => runPlayerScript(data.output) as Types.EvalResult;

/* INFO 에는 해독한 주소가 통째로 찍힌다. 서버 IP 에 묶인 서명이라 경고·오류만 남긴다. */
Log.setLevel(Log.Level.WARNING, Log.Level.ERROR);

interface Session {
  createdAt: number;
  innertube: Promise<Innertube>;
}

let session: Session | undefined;

/** 지금 쓸 세션. 오래됐으면 새로 만든다. 만드는 중이면 그것을 함께 기다린다. */
function currentSession(now: number = Date.now()): Promise<Innertube> {
  if (!session || now - session.createdAt > PLAYER_SESSION_MAX_AGE_MS) {
    console.info('[player] youtubei.js 세션을 만듭니다');
    const created: Session = {
      createdAt: now,
      innertube: Innertube.create({
        lang: 'ko',
        location: 'KR',
        retrieve_player: true,
        fetch: timedFetch(UPSTREAM_TIMEOUT_MS),
      }),
    };
    session = created;
    /* 만들기에 실패하면 잊는다 —— 다음 요청이 다시 시도한다. */
    created.innertube.catch(() => {
      if (session === created) {
        session = undefined;
      }
    });
  }
  return session.innertube;
}

/** 이 세션을 버린다. 다음 요청은 새 플레이어 스크립트를 받는다. */
function dropSession(stale: Promise<Innertube>): void {
  if (session?.innertube === stale) {
    session = undefined;
  }
}

/**
 * 재생할 수 없다는 예외인가.
 *
 * youtubei.js 는 상태가 ERROR 일 때만 던지고, 유튜브가 준 이유를 error.info 에 넣는다
 * (실측: "이 동영상은 볼 수 없습니다."). 다른 재생 불가 상태는 던지지 않고 돌려준다.
 */
function playabilityOf(error: unknown): Pick<PlayerInfo, 'status' | 'reason'> | undefined {
  const info = (error as {info?: {status?: unknown; reason?: unknown}} | null)?.info;
  if (typeof info?.status !== 'string') {
    return undefined;
  }
  return {status: info.status, reason: typeof info.reason === 'string' ? info.reason : ''};
}

export const youtubePlayer: PlayerSource = {
  async info(videoId) {
    const pending = currentSession();
    const innertube = await pending;

    let info: Awaited<ReturnType<Innertube['getBasicInfo']>>;
    try {
      info = await innertube.getBasicInfo(videoId, {client: 'MWEB'});
    } catch (error) {
      const playability = playabilityOf(error);
      if (!playability) {
        throw error;
      }
      return {...playability, title: '', author: '', thumbnails: [], durationSeconds: 0, formats: []};
    }

    const basic = info.basic_info;
    return {
      status: info.playability_status?.status ?? 'UNKNOWN',
      reason: info.playability_status?.reason ?? '',
      title: basic.title ?? '',
      author: basic.author ?? '',
      thumbnails: (basic.thumbnail ?? []).map(({url, width}) => ({url, width})),
      durationSeconds: basic.duration ?? 0,
      formats: (info.streaming_data?.formats ?? []).map(format => ({
        itag: format.itag,
        mimeType: format.mime_type,
        bitrate: format.bitrate,
        hasAudio: format.has_audio,
        async decipher() {
          try {
            return await format.decipher(innertube.session.player);
          } catch (error) {
            /* 해독이 깨졌다면 유튜브가 플레이어를 바꾼 것이다. 새 세션이 새 규칙을 받는다. */
            dropSession(pending);
            throw error;
          }
        },
      })),
    };
  },
};
