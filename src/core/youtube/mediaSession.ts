import type {TrackState} from '@/types';

/**
 * 잠금화면·제어센터 컨트롤.
 *
 * 앱 버전은 이걸 위해 포그라운드 서비스와 MediaSessionCompat 을 쓰고, 명령이
 * 액티비티 큐에 막히는 문제까지 우회해야 했다. 웹에서는 **브라우저가 해 준다** ——
 * 표준 Media Session API 하나면 iOS Safari·안드로이드 크롬 양쪽에 붙는다.
 */
export interface MediaCommands {
  play(): void;
  pause(): void;
  next(): void;
  prev(): void;
  seek(seconds: number): void;
}

const supported = (): boolean => typeof navigator !== 'undefined' && 'mediaSession' in navigator;

export function bindMediaSession(commands: MediaCommands): () => void {
  if (!supported()) {
    return () => {};
  }
  const session = navigator.mediaSession;

  session.setActionHandler('play', () => commands.play());
  session.setActionHandler('pause', () => commands.pause());
  session.setActionHandler('nexttrack', () => commands.next());
  session.setActionHandler('previoustrack', () => commands.prev());
  try {
    session.setActionHandler('seekto', details => {
      if (typeof details.seekTime === 'number') {
        commands.seek(details.seekTime);
      }
    });
  } catch {
    /* 지원하지 않는 브라우저가 있다. 나머지 버튼은 그대로 쓴다. */
  }

  return () => {
    for (const action of ['play', 'pause', 'nexttrack', 'previoustrack', 'seekto'] as const) {
      try {
        session.setActionHandler(action, null);
      } catch {
        /* 무시 */
      }
    }
  };
}

/** 잠금화면에 지금 곡을 띄운다. */
export function publishNowPlaying(track: TrackState): void {
  if (!supported()) {
    return;
  }
  const session = navigator.mediaSession;

  if (!track.videoId) {
    session.metadata = null;
    session.playbackState = 'none';
    return;
  }

  session.metadata = new MediaMetadata({
    title: track.title,
    artist: track.artist,
    artwork: track.coverUrl
      ? [{src: track.coverUrl, sizes: '512x512', type: 'image/jpeg'}]
      : undefined,
  });
  session.playbackState = track.isPlaying ? 'playing' : 'paused';
}

/** 잠금화면의 재생 위치 막대. */
export function publishPosition(position: number, duration: number): void {
  if (!supported() || !duration || !Number.isFinite(duration)) {
    return;
  }
  try {
    navigator.mediaSession.setPositionState({
      duration,
      position: Math.min(position, duration),
      playbackRate: 1,
    });
  } catch {
    /* 값이 어긋나면 브라우저가 던진다. 화면에는 영향이 없다. */
  }
}
