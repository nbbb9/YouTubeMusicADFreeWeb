'use client';

import React, {useCallback, useRef, useState} from 'react';

import {useTranslate} from '@/i18n';
import {formatDuration, progressRatio} from '@/utils';

interface ProgressBarProps {
  position: number;
  duration: number;
  onSeek(seconds: number): void;
}

/**
 * 재생 위치 막대.
 *
 * 탭과 드래그로 옮긴다. 끄는 동안에는 **손가락 위치를 그대로 보여 준다** ——
 * 서버 왕복을 기다렸다가 그리면 막대가 손가락을 따라오지 않아 끊겨 보인다.
 */
export const ProgressBar = ({position, duration, onSeek}: ProgressBarProps) => {
  const t = useTranslate();
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragRatio, setDragRatio] = useState<number | null>(null);

  const ratioAt = useCallback((clientX: number) => {
    const box = trackRef.current?.getBoundingClientRect();
    if (!box || box.width === 0) {
      return 0;
    }
    return Math.min(1, Math.max(0, (clientX - box.left) / box.width));
  }, []);

  const shown = dragRatio ?? progressRatio(position, duration);
  const shownSeconds = dragRatio !== null ? dragRatio * duration : position;

  return (
    <div className="w-full select-none">
      <div
        role="slider"
        tabIndex={0}
        aria-label={t('player.seek')}
        aria-valuemin={0}
        aria-valuemax={Math.max(duration, 1)}
        aria-valuenow={Math.round(shownSeconds)}
        onPointerDown={event => {
          if (!duration) {
            return;
          }
          event.currentTarget.setPointerCapture(event.pointerId);
          setDragRatio(ratioAt(event.clientX));
        }}
        onPointerMove={event => {
          if (dragRatio !== null) {
            setDragRatio(ratioAt(event.clientX));
          }
        }}
        onPointerUp={event => {
          if (dragRatio !== null) {
            onSeek(ratioAt(event.clientX) * duration);
            setDragRatio(null);
          }
          event.currentTarget.releasePointerCapture(event.pointerId);
        }}
        onKeyDown={event => {
          if (event.key === 'ArrowRight') {
            onSeek(Math.min(duration, position + 5));
          }
          if (event.key === 'ArrowLeft') {
            onSeek(Math.max(0, position - 5));
          }
        }}
        /* 누르기 쉬우라고 위아래로 넓힌다. 두께 6px 을 정확히 짚으라고 할 수 없다. */
        className="w-full cursor-pointer py-3 outline-none">
        <div ref={trackRef} className="relative h-1.5 w-full rounded-full bg-surfaceRaised">
          <div className="h-full rounded-full bg-brand" style={{width: `${shown * 100}%`}} />
          <span
            className={`absolute top-1/2 -ml-2 h-4 w-4 -translate-y-1/2 rounded-full bg-brand transition-transform ${
              dragRatio !== null ? 'scale-125' : ''
            }`}
            style={{left: `${shown * 100}%`}}
          />
        </div>
      </div>

      <div className="flex justify-between text-xs tabular-nums text-contentSubtle">
        <span>{formatDuration(shownSeconds)}</span>
        <span>{formatDuration(duration)}</span>
      </div>
    </div>
  );
};
