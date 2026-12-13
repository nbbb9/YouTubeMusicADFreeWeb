import {STREAM_CACHE_MAX_AGE_MS, STREAM_CACHE_MAX_ENTRIES, STREAM_EXPIRY_MARGIN_MS} from '@/config';

/**
 * 오디오 스트림 고르기.
 *
 * 이것이 이 프로젝트가 앱 버전과 결정적으로 다른 지점이다.
 * 앱은 유튜브 플레이어를 그대로 돌리고 광고를 걷어냈다. 웹은 **재생할 파일 하나만
 * 꺼내 온다** —— 광고가 낄 자리 자체가 없다.
 *
 * 무엇을 꺼내는가 (2026-12 실측, README "동작 원리 1"):
 *   오디오 전용 포맷은 PO 토큰 없이는 앞 256KiB 만 받히거나(IOS) SABR 로만 온다(WEB·MWEB·ANDROID).
 *   오디오와 360p 영상이 한 파일에 든 **itag 18** 은 MWEB 에서 토큰 없이 끝까지, 중간부터도 받힌다.
 *   그래서 그것을 받는다. 영상만큼 대역폭을 더 쓰는 대가가 있다.
 *
 * 이 파일은 youtubei.js 를 모른다. 재생 정보는 PlayerSource 로 받는다 ——
 * 실제 구현은 youtubePlayer.ts, 조립은 playback.ts.
 */

export interface AudioStream {
  videoId: string;
  title: string;
  artist: string;
  coverUrl: string;
  /** 초. 0 이면 모른다. */
  durationSeconds: number;
  /** googlevideo.com 주소. **서버 IP 에 묶여 있어 브라우저가 직접 받을 수 없다.** */
  url: string;
  mimeType: string;
  bitrate: number;
}

export class UnplayableError extends Error {
  constructor(
    readonly status: string,
    message: string,
  ) {
    super(message);
    this.name = 'UnplayableError';
  }
}

/** 재생 정보 안의 포맷 하나. */
export interface PlayerFormat {
  itag: number;
  mimeType: string;
  bitrate: number;
  hasAudio: boolean;
  /** 바로 받을 수 있는 주소를 만든다. 플레이어 코드를 돌리는 비용이 있어 고른 하나에만 부른다. */
  decipher(): Promise<string>;
}

/** 곡 하나의 재생 정보. */
export interface PlayerInfo {
  /** 'OK' 가 아니면 재생할 수 없다 —— 'ERROR', 'UNPLAYABLE', 'LOGIN_REQUIRED' 등. */
  status: string;
  /** 재생할 수 없는 이유. 유튜브가 준 문장 그대로다. */
  reason: string;
  title: string;
  author: string;
  thumbnails: Array<{url: string; width: number}>;
  /** 초. 0 이면 모른다. */
  durationSeconds: number;
  /** 오디오와 영상이 한 파일에 든 포맷들. 오디오 전용 포맷은 SABR 로만 와서 쓸 수 없다. */
  formats: PlayerFormat[];
}

/** 재생 정보를 주는 쪽. */
export interface PlayerSource {
  info(videoId: string): Promise<PlayerInfo>;
}

/**
 * 받을 포맷: 소리가 든 것 중 가장 가벼운 것.
 * 서버가 바이트를 전부 중계하므로 대역폭이 곧 비용이고, 이 앱은 소리만 쓴다.
 */
export function pickFormat(formats: PlayerFormat[]): PlayerFormat | undefined {
  return formats.filter(format => format.hasAudio).sort((a, b) => a.bitrate - b.bitrate)[0];
}

/** 가장 큰 썸네일. 목록에서 흐릿해 보이지 않을 만큼은 받아 온다. */
function largest(thumbnails: PlayerInfo['thumbnails']): string {
  return [...thumbnails].sort((a, b) => b.width - a.width)[0]?.url ?? '';
}

async function load(source: PlayerSource, videoId: string): Promise<AudioStream> {
  const info = await source.info(videoId);
  if (info.status !== 'OK') {
    throw new UnplayableError(info.status, info.reason || '재생할 수 없습니다');
  }
  const format = pickFormat(info.formats);
  if (!format) {
    throw new UnplayableError('NO_AUDIO', '오디오 트랙을 찾지 못했습니다');
  }
  return {
    videoId,
    title: info.title,
    artist: info.author.replace(/\s*-\s*Topic$/, '').trim(),
    coverUrl: largest(info.thumbnails),
    durationSeconds: info.durationSeconds,
    url: await format.decipher(),
    mimeType: format.mimeType,
    bitrate: format.bitrate,
  };
}

/**
 * 이 주소를 언제까지 쓸까.
 *
 * googlevideo 주소는 만료 시각(`expire`, 유닉스 초)을 품고 있다. 그보다 조금 일찍 놓되,
 * 길어도 STREAM_CACHE_MAX_AGE_MS 를 넘기지 않는다.
 */
export function usableUntil(url: string, now: number): number {
  const cap = now + STREAM_CACHE_MAX_AGE_MS;
  const expire = Number(new URL(url).searchParams.get('expire'));
  return expire > 0 ? Math.min(cap, expire * 1000 - STREAM_EXPIRY_MARGIN_MS) : cap;
}

export interface StreamResolver {
  /** 곡 하나의 스트림. 최근에 푼 것이 있으면 다시 쓰고, 같은 곡을 동시에 물으면 한 번만 푼다. */
  resolve(videoId: string): Promise<AudioStream>;
  /** 이 곡을 잊는다 —— 기억해 둔 주소를 상류가 거부했을 때. */
  forget(videoId: string): void;
}

/**
 * 스트림을 풀고 잠시 기억한다.
 *
 * 곡 하나를 틀면 곡 정보 요청과 오디오 요청이 함께 오고, 탐색할 때마다 오디오 요청이 또 온다.
 * 그때마다 유튜브를 부르면 느리고(한 번에 수백 ms), 봇 판정을 부른다.
 * **실패는 기억하지 않는다** —— 다시 누르면 다시 묻는다.
 */
export function createStreamResolver(
  source: PlayerSource,
  now: () => number = Date.now,
): StreamResolver {
  const entries = new Map<string, {stream: Promise<AudioStream>; until: number}>();

  return {
    resolve(videoId) {
      const cached = entries.get(videoId);
      if (cached && now() < cached.until) {
        return cached.stream;
      }

      /* 푸는 동안은 기한이 없다 —— 그 사이 온 요청은 같은 결과를 기다린다. */
      const entry = {stream: load(source, videoId), until: Number.POSITIVE_INFINITY};
      entries.delete(videoId);
      entries.set(videoId, entry);
      for (const oldest of entries.keys()) {
        if (entries.size <= STREAM_CACHE_MAX_ENTRIES) {
          break;
        }
        entries.delete(oldest);
      }

      entry.stream.then(
        stream => {
          entry.until = usableUntil(stream.url, now());
        },
        () => {
          if (entries.get(videoId) === entry) {
            entries.delete(videoId);
          }
        },
      );
      return entry.stream;
    },

    forget(videoId) {
      entries.delete(videoId);
    },
  };
}
