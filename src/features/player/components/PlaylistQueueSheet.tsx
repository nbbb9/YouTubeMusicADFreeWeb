'use client';

import React from 'react';

import {BottomSheet} from '@/design';
import {TrackRow} from '@/features/library/components/TrackRow';
import {useTranslate} from '@/i18n';
import type {PlaylistTrack} from '@/types';

interface PlaylistQueueSheetProps {
  visible: boolean;
  tracks: PlaylistTrack[];
  currentVideoId: string;
  onClose(): void;
  onSelect(index: number): void;
}

/** 지금 재생 중인 재생목록. */
export const PlaylistQueueSheet = ({
  visible,
  tracks,
  currentVideoId,
  onClose,
  onSelect,
}: PlaylistQueueSheetProps) => {
  const t = useTranslate();

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <h2 className="px-5 pb-3 text-[22px] font-extrabold tracking-tight">{t('queue.title')}</h2>

      {tracks.length ? (
        <div className="px-2 pb-6">
          {tracks.map((track, index) => (
            <TrackRow
              key={`${track.videoId}-${index}`}
              track={track}
              index={index + 1}
              isCurrent={track.videoId === currentVideoId}
              onClick={() => onSelect(index)}
            />
          ))}
        </div>
      ) : (
        <div className="grid place-items-center px-8 py-16">
          <p className="whitespace-pre-line text-center text-sm text-contentSubtle">
            {t('queue.empty')}
          </p>
        </div>
      )}
    </BottomSheet>
  );
};
