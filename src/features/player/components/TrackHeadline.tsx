'use client';

import React from 'react';

import {MarqueeText} from '@/design';
import {useTranslate} from '@/i18n';
import type {TrackState} from '@/types';

import {subtitleOf} from '../subtitle';

/**
 * 곡 제목 + 그 아래 한 줄.
 *
 * 준비 중에는 아티스트 대신 진행 상황을, 실패했으면 그 이유를 말해 준다.
 * 사용자가 궁금한 건 그 시점에 이름이 아니다.
 */
export const TrackHeadline = ({
  track,
  align = 'center',
}: {
  track: TrackState;
  align?: 'center' | 'left';
}) => {
  const t = useTranslate();
  const kind = subtitleOf(track);

  return (
    <div className="w-full">
      <MarqueeText align={align} className="text-[22px] font-bold tracking-tight text-content">
        {track.title || t('player.nothingTitle')}
      </MarqueeText>
      <p
        className={`mt-2 truncate text-[15px] ${align === 'center' ? 'text-center' : ''} ${
          kind === 'artist' ? 'text-contentMuted' : 'font-medium text-brand'
        }`}>
        {kind === 'error'
          ? track.error
          : kind === 'loading'
            ? t('player.preparing')
            : track.artist}
      </p>
    </div>
  );
};
