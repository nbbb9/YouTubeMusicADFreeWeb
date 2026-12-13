'use client';

import React from 'react';

import type {TrackState} from '@/types';

import {AlbumArt} from '../components/AlbumArt';
import {IdlePlayer} from '../components/IdlePlayer';
import {PlaybackControls} from '../components/PlaybackControls';
import {ProgressBar} from '../components/ProgressBar';
import {TrackHeadline} from '../components/TrackHeadline';

interface PlayerScreenProps {
  track: TrackState;
  onToggle(): void;
  onNext(): void;
  onPrev(): void;
  onSeek(seconds: number): void;
  onOpenQueue(): void;
  onOpenLibrary(): void;
}

/**
 * 재생 화면.
 *
 * 가로로 길면 좌우 분할로 바뀐다 —— 세로 스택을 그대로 눕히면 커버가 화면 높이에
 * 눌려 우표만 해진다. 앱 버전과 같은 판단이고, 웹에서는 CSS 한 줄(lg:)로 끝난다.
 */
export const PlayerScreen = (props: PlayerScreenProps) => {
  const {track, onToggle, onNext, onPrev, onSeek, onOpenQueue, onOpenLibrary} = props;

  /*
   * 튼 적이 없으면 재생 화면을 그리지 않는다.
   */
  if (!track.videoId) {
    return <IdlePlayer onOpenLibrary={onOpenLibrary} />;
  }

  return (
    <div className="flex h-full flex-col items-center justify-center gap-8 px-7 lg:flex-row lg:gap-12 lg:px-12">
      <button
        type="button"
        onClick={onOpenQueue}
        aria-label="재생 목록 열기"
        className="w-full max-w-[288px] shrink-0 lg:h-full lg:max-h-[min(70vh,420px)] lg:w-auto lg:max-w-none">
        <div className="aspect-square w-full lg:h-full lg:w-auto">
          <AlbumArt src={track.coverUrl} isLoading={track.isLoading} />
        </div>
      </button>

      <div className="flex w-full max-w-md flex-col lg:max-w-none lg:flex-1">
        <TrackHeadline track={track} />

        <div className="mt-8 w-full">
          <ProgressBar position={track.position} duration={track.duration} onSeek={onSeek} />
        </div>

        <div className="mt-8 flex justify-center">
          <PlaybackControls
            isPlaying={track.isPlaying}
            onToggle={onToggle}
            onNext={onNext}
            onPrev={onPrev}
          />
        </div>
      </div>
    </div>
  );
};
