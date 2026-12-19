'use client';

import {useCallback, useEffect, useRef, useState} from 'react';

import {LIBRARY_TIMEOUT_MS} from '@/config';
import type {LoadMore, Playlist, PlaylistTracksPayload} from '@/types';

import {fetchLibrary, fetchPlaylistTracks} from './api';
import {useLoadMore} from './useLoadMore';

export interface Library {
  playlists: Playlist[];
  isLoading: boolean;
  /** 열어 본 재생목록의 곡 목록. 아직 안 열었으면 null. */
  tracks: PlaylistTracksPayload | null;
  isTracksLoading: boolean;
  /** 열어 본 재생목록의 뒤쪽. */
  more: LoadMore;
  refresh(): void;
  open(playlistId: string): void;
  clearTracks(): void;
}

/**
 * 보관함 조회.
 *
 * 앱 버전은 재생을 끊지 않으려고 "화면을 이동시키지 않는 것"에 공을 들였다.
 * 웹에서는 데이터를 가져오는 일과 소리를 내는 일이 애초에 분리돼 있어 그 고민이 없다.
 */
export function useLibrary(enabled: boolean): Library {
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [isLoading, setLoading] = useState(false);
  const [tracks, setTracks] = useState<PlaylistTracksPayload | null>(null);
  const [isTracksLoading, setTracksLoading] = useState(false);
  const more = useLoadMore(tracks, setTracks);

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(() => {
    if (!enabled) {
      return;
    }
    setLoading(true);
    if (timer.current) {
      clearTimeout(timer.current);
    }
    /* 응답이 끝내 안 와도 스피너가 영원히 돌지 않게 한다. */
    timer.current = setTimeout(() => setLoading(false), LIBRARY_TIMEOUT_MS);

    fetchLibrary()
      .then(setPlaylists)
      .catch(() => setPlaylists([]))
      .finally(() => setLoading(false));
  }, [enabled]);

  useEffect(() => {
    refresh();
    return () => {
      if (timer.current) {
        clearTimeout(timer.current);
      }
    };
  }, [refresh]);

  /** open() 호출마다 하나씩 올라가는 번호. 늦게 온 응답이 지금 연 목록의 것인지 가린다. */
  const openSeq = useRef(0);

  const open = useCallback((playlistId: string) => {
    const seq = ++openSeq.current;
    const show = (result: PlaylistTracksPayload) => {
      if (openSeq.current === seq) {
        setTracks(result);
        setTracksLoading(false);
      }
    };

    /* 이전 목록을 지워 두어야 다른 재생목록의 곡이 잠깐 보이는 일이 없다. */
    setTracks(null);
    setTracksLoading(true);
    fetchPlaylistTracks(playlistId)
      .then(result => show({playlistId, ...result}))
      .catch(() => show({playlistId, tracks: [], cursor: '', error: '곡 목록을 읽지 못했습니다.'}));
  }, []);

  const clearTracks = useCallback(() => setTracks(null), []);

  return {playlists, isLoading, tracks, isTracksLoading, more, refresh, open, clearTracks};
}
