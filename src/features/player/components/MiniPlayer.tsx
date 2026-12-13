'use client';

import React from 'react';

import {FadeInImage} from '@/design';
import {useTranslate} from '@/i18n';
import type {TrackState} from '@/types';

import {subtitleOf} from '../subtitle';

interface MiniPlayerProps {
  track: TrackState;
  onExpand(): void;
  onToggle(): void;
  onNext(): void;
  onPrev(): void;
}

/**
 * 플레이어 탭 밖에서 떠 있는 작은 플레이어.
 *
 * 전체 플레이어와 같은 track 하나를 읽으므로 두 화면이 어긋날 수 없다.
 */
export const MiniPlayer = ({track, onExpand, onToggle, onNext, onPrev}: MiniPlayerProps) => {
  const t = useTranslate();
  const kind = subtitleOf(track);

  return (
    <div className="mx-auto flex max-w-3xl items-center gap-3 border-t border-border bg-surface px-3 py-2.5">
      <button
        type="button"
        onClick={onExpand}
        aria-label={t('player.open')}
        className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-lg bg-surfaceRaised">
          {track.coverUrl ? (
            <FadeInImage src={track.coverUrl} className="h-11 w-11 object-cover" />
          ) : null}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">
            {track.title || t('player.nothingTitle')}
          </span>
          <span
            className={`block truncate text-xs ${
              kind === 'artist' ? 'text-contentSubtle' : 'text-brand'
            }`}>
            {kind === 'error'
              ? track.error
              : kind === 'loading'
                ? t('player.preparing')
                : track.artist}
          </span>
        </span>
      </button>

      <div className="flex shrink-0 items-center gap-1">
        <MiniControl label={t('player.prev')} glyph="⏮" onClick={onPrev} />
        <MiniControl
          label={track.isPlaying ? t('player.pause') : t('player.play')}
          glyph={track.isPlaying ? '❚❚' : '▶'}
          onClick={onToggle}
        />
        <MiniControl label={t('player.next')} glyph="⏭" onClick={onNext} />
      </div>
    </div>
  );
};

const MiniControl = ({label, glyph, onClick}: {label: string; glyph: string; onClick(): void}) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    className="grid h-10 w-10 place-items-center rounded-full text-content transition active:scale-90">
    {glyph}
  </button>
);
