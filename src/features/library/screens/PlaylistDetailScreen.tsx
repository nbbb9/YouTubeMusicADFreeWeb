'use client';

import React from 'react';

import {useTranslate} from '@/i18n';
import type {Playlist, PlaylistTracksPayload} from '@/types';

import {TrackRow} from '../components/TrackRow';

interface PlaylistDetailScreenProps {
  playlist: Playlist;
  data: PlaylistTracksPayload | null;
  isLoading: boolean;
  currentVideoId: string;
  onBack(): void;
  onPlayAll(): void;
  onSelectTrack(index: number): void;
}

export const PlaylistDetailScreen = ({
  playlist,
  data,
  isLoading,
  currentVideoId,
  onBack,
  onPlayAll,
  onSelectTrack,
}: PlaylistDetailScreenProps) => {
  const t = useTranslate();
  const tracks = data?.tracks ?? [];

  return (
    <div className="mx-auto flex h-full max-w-3xl flex-col">
      <div className="flex items-center gap-2 px-4 pb-4">
        <button
          type="button"
          onClick={onBack}
          aria-label={t('playlist.back')}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface text-xl transition active:scale-90">
          ‹
        </button>

        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold tracking-tight">{playlist.title}</h1>
          <p className="truncate text-[13px] text-contentSubtle">
            {tracks.length > 0
              ? t('playlist.trackCount', {count: tracks.length})
              : playlist.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={onPlayAll}
          aria-label={t('playlist.playAll')}
          disabled={tracks.length === 0}
          className="shrink-0 rounded-full bg-accent px-4 py-2.5 text-[13px] font-bold text-onAccent transition active:scale-95 disabled:opacity-40">
          {t('playlist.playAll')}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-1 pb-32">
        {tracks.length === 0 ? (
          <div className="grid place-items-center px-6 py-16 text-center">
            {isLoading ? (
              <>
                <span className="h-8 w-8 animate-spin rounded-full border-[3px] border-contentFaint border-t-transparent" />
                <p className="mt-4 text-contentSubtle">{t('playlist.loadingTracks')}</p>
              </>
            ) : (
              <p className="whitespace-pre-line text-contentSubtle">
                {data?.error
                  ? t('playlist.loadFailed', {error: data.error})
                  : t('playlist.noTracks')}
              </p>
            )}
          </div>
        ) : (
          tracks.map((track, index) => (
            <TrackRow
              key={`${track.videoId}-${index}`}
              track={track}
              index={index + 1}
              isCurrent={track.videoId === currentVideoId}
              onClick={() => onSelectTrack(index)}
            />
          ))
        )}
      </div>
    </div>
  );
};
