'use client';

import {useCallback, useEffect, useMemo, useState} from 'react';

import type {Playlist} from '@/types';

import {readHiddenPlaylistIds, saveHiddenPlaylistIds} from './hiddenPlaylistStorage';

export interface HiddenPlaylists {
  hiddenIds: string[];
  /** 감춘 것을 걸러 낸 목록. 화면은 이것만 본다. */
  visible(playlists: Playlist[]): Playlist[];
  replace(ids: readonly string[]): void;
}

export function useHiddenPlaylists(): HiddenPlaylists {
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);

  useEffect(() => setHiddenIds(readHiddenPlaylistIds()), []);

  const replace = useCallback((ids: readonly string[]) => {
    const next = [...ids];
    setHiddenIds(next);
    saveHiddenPlaylistIds(next);
  }, []);

  const hidden = useMemo(() => new Set(hiddenIds), [hiddenIds]);

  const visible = useCallback(
    (playlists: Playlist[]) => playlists.filter(item => !hidden.has(item.id)),
    [hidden],
  );

  return {hiddenIds, visible, replace};
}
