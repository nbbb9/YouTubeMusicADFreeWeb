'use client';

import React, {useEffect, useMemo, useRef} from 'react';

import {PillButton} from '@/design';
import {useTranslate} from '@/i18n';
import type {LoadMore, PlaylistTrack} from '@/types';

import {TrackRow} from './TrackRow';

/**
 * 끝이 이만큼(행 마흔 개쯤) 남으면 미리 부른다.
 *
 * 한 쪽을 받는 데 0.8초쯤 걸린다. 빠르게 넘겨도(초당 서른 행) 바닥에서 기다리지 않을 거리다.
 */
const PRELOAD_PX = 3200;

interface TrackListProps {
  tracks: PlaylistTrack[];
  currentVideoId: string;
  onSelect(index: number): void;
  /** 목록의 뒤쪽. 끝에 가까워지면 알아서 이어 받는다. */
  more: LoadMore;
}

/** 곡 목록. 보관함 상세와 재생 목록 시트가 함께 쓴다. */
export const TrackList = ({tracks, currentVideoId, onSelect, more}: TrackListProps) => {
  const t = useTranslate();
  const {hasMore, isLoading, error, load} = more;

  /*
   * 재생 중에는 재생 위치가 바뀔 때마다(초당 네댓 번) 이 화면까지 다시 그려진다. 이어 받아
   * 수백 줄이 된 목록을 그때마다 새로 만들지 않도록, 목록이나 지금 곡이 바뀔 때만 만든다.
   */
  const select = useRef(onSelect);
  select.current = onSelect;
  const rows = useMemo(
    () =>
      tracks.map((track, index) => (
        <TrackRow
          key={`${track.videoId}-${index}`}
          track={track}
          index={index + 1}
          isCurrent={track.videoId === currentVideoId}
          onClick={() => select.current(index)}
        />
      )),
    [tracks, currentVideoId],
  );

  /*
   * 목록 끝에 깔아 둔 보이지 않는 띠가 화면에 걸리면 다음 쪽을 부른다.
   *
   * 한 쪽을 받을 때마다 canLoad 가 꺼졌다 켜지며 다시 살핀다. 그래서 빠르게 내려 띠가 계속
   * 걸려 있어도 이어진다. 실패했을 때는 저절로 다시 부르지 않는다 —— 다시 시도 버튼이 나온다.
   */
  const nearEnd = useRef<HTMLDivElement>(null);
  const canLoad = hasMore && !isLoading && !error;
  useEffect(() => {
    const strip = nearEnd.current;
    if (!strip || !canLoad) {
      return;
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        load();
      }
    });
    observer.observe(strip);
    return () => observer.disconnect();
  }, [canLoad, load]);

  return (
    <div className="relative">
      {rows}

      {hasMore ? (
        <>
          <div className="grid place-items-center px-6 py-8 text-center">
            {error ? (
              <>
                <p className="mb-4 whitespace-pre-line text-contentSubtle">
                  {t('playlist.loadFailed', {error})}
                </p>
                <PillButton label={t('playlist.retry')} onClick={load} tone="surface" />
              </>
            ) : (
              <span
                role="status"
                aria-label={t('playlist.loadingTracks')}
                className="h-8 w-8 animate-spin rounded-full border-[3px] border-contentFaint border-t-transparent"
              />
            )}
          </div>
          <div
            ref={nearEnd}
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 max-h-full"
            style={{height: PRELOAD_PX}}
          />
        </>
      ) : null}
    </div>
  );
};
