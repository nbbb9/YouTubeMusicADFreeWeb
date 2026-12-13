'use client';

import React from 'react';

import {FadeInImage} from '@/design';
import {useTranslate} from '@/i18n';
import type {PlaylistTrack} from '@/types';

interface TrackRowProps {
  track: PlaylistTrack;
  index: number;
  isCurrent: boolean;
  onClick(): void;
}

export const TrackRow = ({track, index, isCurrent, onClick}: TrackRowProps) => {
  const t = useTranslate();

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t('playlist.playTrack', {title: track.title})}
      className={`flex w-full items-center gap-2 rounded-2xl px-3 py-3 text-left transition active:scale-[0.985] ${
        isCurrent ? 'bg-surface' : ''
      }`}>
      <span className="w-6 shrink-0 text-center">
        {isCurrent ? (
          <span className="text-base text-brand">▶</span>
        ) : (
          <span className="text-sm tabular-nums text-contentFaint">{index}</span>
        )}
      </span>

      <span className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-surfaceRaised">
        {track.thumbnailUrl ? (
          <FadeInImage src={track.thumbnailUrl} className="h-14 w-14 object-cover" />
        ) : null}
      </span>

      <span className="min-w-0 flex-1">
        <span
          className={`line-clamp-2 text-[15px] leading-5 ${
            isCurrent ? 'font-bold text-brand' : 'font-medium text-content'
          }`}>
          {track.title}
        </span>
        {track.artist ? (
          <span className="mt-0.5 block truncate text-[13px] text-contentSubtle">
            {track.artist}
          </span>
        ) : null}
      </span>

      {track.duration ? (
        <span className="shrink-0 text-xs tabular-nums text-contentFaint">{track.duration}</span>
      ) : null}
    </button>
  );
};
