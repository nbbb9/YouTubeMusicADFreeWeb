'use client';

import React from 'react';

import {CircleButton} from '@/design';
import {useTranslate} from '@/i18n';

interface PlaybackControlsProps {
  isPlaying: boolean;
  onToggle(): void;
  onNext(): void;
  onPrev(): void;
}

export const PlaybackControls = ({isPlaying, onToggle, onNext, onPrev}: PlaybackControlsProps) => {
  const t = useTranslate();

  return (
    <div className="flex items-center gap-8">
      <CircleButton glyph="⏮" label={t('player.prev')} onClick={onPrev} />
      <CircleButton
        glyph={isPlaying ? '❚❚' : '▶'}
        label={isPlaying ? t('player.pause') : t('player.play')}
        onClick={onToggle}
        size="lg"
        tone="accent"
      />
      <CircleButton glyph="⏭" label={t('player.next')} onClick={onNext} />
    </div>
  );
};
