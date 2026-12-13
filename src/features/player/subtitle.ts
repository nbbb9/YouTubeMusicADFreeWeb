import type {TrackState} from '@/types';

/** 제목 아래 한 줄이 무엇을 말하는가. */
export type SubtitleKind = 'error' | 'loading' | 'artist';

/**
 * 전체 플레이어와 미니 플레이어가 **같은 규칙**을 쓰도록 한 곳에 둔다.
 *
 * 순서가 곧 규칙이다 —— 실패했으면 그것부터 말한다. 실패한 곡에 "준비 중"을 띄우면
 * 사용자는 끝없이 기다리고, 아티스트 이름을 띄우면 재생되는 줄 안다.
 */
export function subtitleOf(track: Pick<TrackState, 'error' | 'isLoading'>): SubtitleKind {
  if (track.error) {
    return 'error';
  }
  return track.isLoading ? 'loading' : 'artist';
}
