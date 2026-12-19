'use client';

import {useCallback, useEffect, useMemo, useRef, useState} from 'react';

import {EMPTY_TRACK} from '@/config';
import {useTranslate} from '@/i18n';
import type {LoadMore, PagedTracks, PlaylistTrack, TrackState} from '@/types';

import {audioUrl, fetchTrackDetail} from './api';
import type {TrackDetail} from './api';
import {bindMediaSession, publishNowPlaying, publishPosition} from './mediaSession';
import {useLoadMore} from './useLoadMore';
import {useStartGrace} from './useStartGrace';

/** 남은 곡이 이만큼이면 뒤쪽을 이어 받는다. 한 번 실패해도 곡이 넘어갈 때마다 다시 해 볼 여유다. */
const QUEUE_AHEAD = 5;

/** 아직 아무것도 안 걸었을 때의 대기열. 그릴 때마다 새 배열이면 효과가 매번 다시 돈다. */
const EMPTY_QUEUE: PlaylistTrack[] = [];

export interface PlayerActions {
  /**
   * 재생목록을 걸고 그중 한 곡부터 시작한다.
   *
   * 목록에 안 받은 뒤쪽이 있으면 rest 로 어디서 이어 받을지 알려 준다.
   */
  play(
    tracks: PlaylistTrack[],
    index: number,
    rest?: Pick<PagedTracks, 'playlistId' | 'cursor'>,
  ): void;
  /** 걸려 있는 대기열 안에서 곡을 고른다. */
  select(index: number): void;
  toggle(): void;
  next(): void;
  prev(): void;
  seek(seconds: number): void;
  setVolume(level: number): void;
  pause(): void;
}

export interface Player {
  /** 실패 이유도 여기 들어 있다(track.error). 두 플레이어가 같은 값을 읽는다. */
  track: TrackState;
  /** 지금 걸려 있는 재생목록. 재생목록 시트가 읽는다. */
  queue: PlaylistTrack[];
  /** 대기열의 뒤쪽. */
  more: LoadMore;
  actions: PlayerActions;
  /** 트리에 심어야 하는 오디오 엘리먼트의 ref. */
  audioRef: React.RefObject<HTMLAudioElement | null>;
}

/**
 * 재생 엔진.
 *
 * 앱 버전의 useYoutubeSession 에 대응하지만 훨씬 단순하다 —— 유튜브 플레이어를
 * 길들일 일이 없고, 그냥 <audio> 하나를 쓴다. 광고는 애초에 스트림에 없다.
 *
 * **오디오 엘리먼트를 절대 새로 만들지 않는다.** iOS Safari 는 사용자 제스처로
 * 한 번 재생된 엘리먼트에만 이후 프로그램적 재생을 허용한다. 곡을 넘길 때마다
 * 새 엘리먼트를 만들면 두 번째 곡부터 소리가 나지 않는다. src 만 갈아 끼운다.
 */
export function usePlayer(): Player {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [loaded, setLoaded] = useState<PagedTracks | null>(null);
  const queue = loaded?.tracks ?? EMPTY_QUEUE;
  const more = useLoadMore(loaded, setLoaded);
  const [index, setIndex] = useState(-1);
  const [track, setTrack] = useState<TrackState>(EMPTY_TRACK);

  const grace = useStartGrace();

  /* 핸들러가 언어 바뀔 때마다 다시 묶이지 않도록 최신 문구만 ref 로 든다. */
  const t = useTranslate();
  const failedText = useRef('');
  failedText.current = t('player.streamFailed');

  /**
   * 이 곡은 실패했다 —— 준비 표시를 끝내고 이유를 남긴다.
   *
   * reason 이 비어 있으면 "이유는 모르지만 실패"다(오디오 엘리먼트의 error 는 응답
   * 본문을 읽지 못한다). **구체적인 이유가 뭉뚱그린 문구를 이긴다 —— 도착 순서와
   * 무관하게.** 서버의 "재생 불가" 응답과 오디오 오류는 서로 경쟁해서 어느 쪽이
   * 먼저 올지 모른다. 새 곡을 걸 때 load() 가 비우므로 곡끼리 섞이지는 않는다.
   */
  const fail = useCallback(
    (reason: string) => {
      grace.end();
      setTrack(current => ({
        ...current,
        isLoading: false,
        isPlaying: false,
        error: reason || current.error || failedText.current,
      }));
    },
    [grace],
  );

  /**
   * play() 가 거부됐다.
   *
   * 자동재생 정책(NotAllowedError)이면 소리가 날 일이 없으니 준비 표시를 끝낸다.
   * 곡을 바꾸느라 끊긴 것(AbortError)이면 새 곡이 상태를 쥐고 있다 —— 건드리지 않는다.
   * 형식을 못 읽는 경우는 error 이벤트가 따로 오므로 여기서 다루지 않는다.
   */
  const onPlayRejected = useCallback(
    (reason: unknown) => {
      grace.end();
      if (reason instanceof DOMException && reason.name === 'NotAllowedError') {
        setTrack(current => ({...current, isLoading: false, isPlaying: false}));
      }
    },
    [grace],
  );

  /* 콜백들이 최신 값을 보도록. 미디어 세션 핸들러는 한 번만 등록된다. */
  const queueRef = useRef<PlaylistTrack[]>([]);
  const indexRef = useRef(-1);
  queueRef.current = queue;
  indexRef.current = index;

  /**
   * load() 호출마다 하나씩 올라가는 번호.
   *
   * 늦게 도착한 응답이 지금 곡의 것인지 가리는 데 쓴다. 인덱스로는 가릴 수 없다 ——
   * 다른 재생목록의 같은 번호 곡으로 넘어가면 둘이 같은 인덱스를 갖는다.
   */
  const loadSeq = useRef(0);

  /** 곡 하나를 건다. 메타데이터를 받아 화면과 잠금화면에 올린다. */
  const load = useCallback(
    async (list: PlaylistTrack[], at: number, autoplay: boolean) => {
      const item = list[at];
      if (!item) {
        return;
      }
      const seq = ++loadSeq.current;

      grace.begin();
      setIndex(at);
      setTrack(current => ({
        ...current,
        videoId: item.videoId,
        title: item.title,
        artist: item.artist,
        coverUrl: item.thumbnailUrl,
        position: 0,
        duration: 0,
        isLoading: true,
        error: '',
      }));

      const audio = audioRef.current;
      if (audio) {
        audio.src = audioUrl(item.videoId);
        audio.load();
        if (autoplay) {
          audio.play().catch(onPlayRejected);
        }
      }

      let detail: TrackDetail;
      try {
        detail = await fetchTrackDetail(item.videoId);
      } catch {
        /*
         * 메타데이터를 못 받았어도 소리는 날 수 있다 —— 다른 요청이다.
         * 여기서 실패로 못박지 않는다. 오디오가 정말 실패하면 그쪽 error 이벤트가 말한다.
         * (이 catch 가 없던 때는 예외가 삼켜지며 "준비 중"이 영원히 남았다.)
         */
        return;
      }
      /*
       * 그 사이 사용자가 다른 곡을 골랐으면 아무것도 덮어쓰지 않는다 —— 오류도.
       * 이 검사가 오류 처리보다 뒤에 있으면 이전 곡의 실패가 새 곡에 붙는다.
       */
      if (loadSeq.current !== seq) {
        return;
      }
      if (detail.error) {
        fail(detail.error);
        return;
      }
      setTrack(current => ({
        ...current,
        title: detail.title || current.title,
        artist: detail.artist || current.artist,
        coverUrl: detail.coverUrl || current.coverUrl,
        duration: detail.durationSeconds || current.duration,
      }));
    },
    [grace, fail, onPlayRejected],
  );

  const play = useCallback<PlayerActions['play']>(
    (tracks, at, rest) => {
      setLoaded({tracks, playlistId: rest?.playlistId ?? '', cursor: rest?.cursor ?? ''});
      queueRef.current = tracks;
      void load(tracks, at, true);
    },
    [load],
  );

  const select = useCallback(
    (at: number) => {
      void load(queueRef.current, at, true);
    },
    [load],
  );

  const next = useCallback(() => {
    const list = queueRef.current;
    const at = indexRef.current + 1;
    if (at < list.length) {
      void load(list, at, true);
    }
  }, [load]);

  const prev = useCallback(() => {
    const audio = audioRef.current;
    /*
     * 3초 넘게 흘렀으면 "처음으로"가 사람들이 기대하는 동작이다.
     * 바로 이전 곡으로 넘어가면 실수로 누른 것처럼 느껴진다.
     */
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    const at = indexRef.current - 1;
    if (at >= 0) {
      void load(queueRef.current, at, true);
    }
  }, [load]);

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !audio.src) {
      return;
    }
    /*
     * 실패한 곡에서 다시 누르면 처음부터 다시 시도한다.
     * 오류 상태의 엘리먼트에 play() 를 부르면 곧바로 거부될 뿐이라 버튼이 죽은 것처럼 보인다.
     */
    if (audio.error) {
      void load(queueRef.current, indexRef.current, true);
      return;
    }
    if (audio.paused) {
      grace.begin();
      audio.play().catch(onPlayRejected);
    } else {
      audio.pause();
    }
  }, [grace, load, onPlayRejected]);

  const pause = useCallback(() => {
    audioRef.current?.pause();
  }, []);

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (audio && Number.isFinite(seconds)) {
      audio.currentTime = Math.max(0, seconds);
    }
  }, []);

  const setVolume = useCallback((level: number) => {
    const audio = audioRef.current;
    if (audio) {
      audio.volume = Math.min(1, Math.max(0, level));
    }
  }, []);

  /* ── 오디오 엘리먼트 → 상태 ─────────────────────────────── */
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    const sync = () =>
      setTrack(current => ({
        ...current,
        isPlaying: !audio.paused,
        position: audio.currentTime,
        duration:
          Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : current.duration,
        /* 소리가 실제로 날 때까지만 준비 중이다. */
        isLoading: !audio.paused && audio.readyState < 3,
      }));

    const onPlaying = () => {
      grace.end();
      sync();
    };
    const onEnded = () => next();
    /*
     * 서버가 스트림을 못 준 경우(YouTube 가 거부·만료 등)가 여기로 온다.
     * <audio> 는 응답 본문을 읽지 않으므로 이유까지는 알 수 없다 —— 뭉뚱그린 문구를 쓴다.
     */
    const onError = () => fail('');

    for (const event of ['timeupdate', 'durationchange', 'play', 'pause', 'waiting'] as const) {
      audio.addEventListener(event, sync);
    }
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('canplay', onPlaying);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      for (const event of ['timeupdate', 'durationchange', 'play', 'pause', 'waiting'] as const) {
        audio.removeEventListener(event, sync);
      }
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('canplay', onPlaying);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
  }, [grace, next, fail]);

  /* ── 잠금화면 ───────────────────────────────────────────── */
  useEffect(
    () =>
      bindMediaSession({
        play: () => audioRef.current?.play().catch(() => {}),
        pause: () => audioRef.current?.pause(),
        next: () => next(),
        prev: () => prev(),
        seek: seconds => seek(seconds),
      }),
    [next, prev, seek],
  );

  useEffect(() => publishNowPlaying(track), [track]);
  useEffect(
    () => publishPosition(track.position, track.duration),
    [track.position, track.duration],
  );

  /*
   * 다음 곡 미리 받기.
   *
   * 메타데이터만 먼저 받아 둔다. 서버가 InnerTube 를 한 번 다녀와야 하는데,
   * 그 왕복이 곡 사이의 침묵이 된다. 오디오 바이트까지 미리 받지는 않는다 ——
   * 듣지도 않을 곡의 대역폭을 서버가 치를 이유가 없다.
   */
  useEffect(() => {
    const upcoming = queue[index + 1];
    if (upcoming) {
      void fetchTrackDetail(upcoming.videoId).catch(() => {});
    }
  }, [queue, index]);

  /*
   * 대기열 이어 받기.
   *
   * 긴 목록은 100곡씩 나뉘어 온다. 첫 쪽만 받은 채 시작해도 "전체 재생"이 정말 끝까지 가도록,
   * 끝이 다가오면 다음 쪽을 붙인다. 실패하면 다음 곡으로 넘어갈 때 다시 해 본다.
   */
  const loadMore = more.load;
  useEffect(() => {
    if (index >= queue.length - QUEUE_AHEAD) {
      loadMore();
    }
  }, [index, queue.length, loadMore]);

  const actions = useMemo<PlayerActions>(
    () => ({play, select, toggle, next, prev, seek, setVolume, pause}),
    [play, select, toggle, next, prev, seek, setVolume, pause],
  );

  return {
    /* 실패한 곡은 준비 중이 아니다 —— 유예 표시가 남아 있어도 오류가 이긴다. */
    track: {...track, isLoading: !track.error && (track.isLoading || grace.isStarting)},
    queue,
    more,
    actions,
    audioRef,
  };
}
