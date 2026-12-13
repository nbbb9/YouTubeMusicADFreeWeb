'use client';

import React from 'react';

import {useTranslate} from '@/i18n';
import type {Playlist} from '@/types';

import {PlaylistRow} from '../components/PlaylistRow';

interface LibraryScreenProps {
  playlists: Playlist[];
  isLoading: boolean;
  isSignedIn: boolean;
  onOpen(playlist: Playlist): void;
  onPlay(playlist: Playlist): void;
  onRefresh(): void;
  onEditVisibility(): void;
}

export const LibraryScreen = ({
  playlists,
  isLoading,
  isSignedIn,
  onOpen,
  onPlay,
  onRefresh,
  onEditVisibility,
}: LibraryScreenProps) => {
  const t = useTranslate();

  return (
    <div className="mx-auto h-full max-w-3xl overflow-y-auto px-4 pb-32 pt-2">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-[32px] font-extrabold tracking-tight">{t('library.title')}</h1>
        <button
          type="button"
          onClick={onRefresh}
          aria-label={t('library.refresh')}
          className="grid h-10 w-10 place-items-center rounded-full bg-surface text-contentMuted transition active:scale-90">
          ↻
        </button>
      </div>

      {playlists.length === 0 ? (
        <div className="grid place-items-center px-6 py-16 text-center">
          {isLoading ? (
            <>
              <span className="h-8 w-8 animate-spin rounded-full border-[3px] border-contentFaint border-t-transparent" />
              <p className="mt-4 text-contentSubtle">{t('library.loading')}</p>
            </>
          ) : (
            <p className="whitespace-pre-line text-contentSubtle">
              {isSignedIn ? t('library.empty') : t('library.signInHint')}
            </p>
          )}
        </div>
      ) : (
        playlists.map(playlist => (
          <PlaylistRow
            key={playlist.id}
            playlist={playlist}
            onOpen={() => onOpen(playlist)}
            onPlay={() => onPlay(playlist)}
          />
        ))
      )}

      <div className="mt-6 flex justify-center">
        <button
          type="button"
          onClick={onEditVisibility}
          aria-label={t('library.editVisibility')}
          className="rounded-full border border-border bg-surface px-5 py-3 text-sm font-medium text-contentMuted transition active:scale-95">
          {t('library.editVisibilityButton')}
        </button>
      </div>
    </div>
  );
};
