'use client';

import {useCallback, useMemo, useRef, useState} from 'react';

import type {LoadMore, PagedTracks, TrackPage} from '@/types';

import {fetchPlaylistTracks} from './api';

/** 한 쪽을 이어 붙인 새 목록. */
export function appendPage<T extends PagedTracks>(list: T, page: TrackPage): T {
  /* 같은 곡이 두 쪽에 걸쳐 있으면 첫 등장만 남긴다. 한 쪽 안에서의 규칙(server/parse.ts)과 같다. */
  const seen = new Set(list.tracks.map(track => track.videoId));
  return {
    ...list,
    tracks: [...list.tracks, ...page.tracks.filter(track => !seen.has(track.videoId))],
    /* 방금 쓴 표를 또 주면 같은 쪽을 끝없이 부르게 된다. 거기서 끝으로 본다. */
    cursor: page.cursor === list.cursor ? '' : page.cursor,
  };
}

/** 어느 목록을 이어 받는 중인지 함께 든다. 목록이 바뀌면 진행 상태도 저절로 무효가 된다. */
interface Progress {
  of: PagedTracks | null;
  isLoading: boolean;
  error: string;
}

/**
 * 곡 목록의 뒤쪽을 이어 받는다.
 *
 * 목록 자체는 부르는 쪽이 들고 있다 —— 보관함 상세와 재생 대기열은 서로 다른 목록이지만
 * 이어 붙이는 규칙은 같다. **언제** 부를지도 여기서 정하지 않는다. 화면은 끝이 보일 때,
 * 대기열은 남은 곡이 얼마 없을 때 부른다.
 */
export function useLoadMore<T extends PagedTracks>(
  list: T | null,
  setList: (update: (current: T | null) => T | null) => void,
): LoadMore {
  const latest = useRef(list);
  latest.current = list;

  const inFlight = useRef<T | null>(null);
  const [progress, setProgress] = useState<Progress>({of: null, isLoading: false, error: ''});

  const load = useCallback(() => {
    const from = latest.current;
    if (!from?.cursor || inFlight.current === from) {
      return;
    }
    inFlight.current = from;
    setProgress({of: from, isLoading: true, error: ''});

    const fail = (error: string) => {
      /* 그 사이 다른 목록을 이어 받고 있으면 그쪽 상태를 덮지 않는다. */
      if (inFlight.current === from) {
        inFlight.current = null;
        setProgress({of: from, isLoading: false, error});
      }
    };

    fetchPlaylistTracks(from.playlistId, from.cursor)
      .then(page => {
        if (page.error) {
          fail(page.error);
          return;
        }
        /* 늦게 온 응답이 다른 목록에 붙지 않게, 부를 때의 목록 그대로일 때만 잇는다. */
        setList(current => (current === from ? appendPage(from, page) : current));
      })
      .catch(() => fail('곡 목록을 읽지 못했습니다.'));
  }, [setList]);

  const isMine = progress.of === list;
  const hasMore = !!list?.cursor;
  const isLoading = isMine && progress.isLoading;
  const error = isMine ? progress.error : '';

  return useMemo(() => ({hasMore, isLoading, error, load}), [hasMore, isLoading, error, load]);
}
