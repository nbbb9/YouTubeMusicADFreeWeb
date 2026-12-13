'use client';

import React from 'react';

import {FadeInImage} from '@/design';
import {useTranslate} from '@/i18n';
import type {Playlist} from '@/types';

interface PlaylistRowProps {
  playlist: Playlist;
  onOpen(): void;
  onPlay(): void;
}

/**
 * 한 행에 두 가지 행동이 있다.
 *   본문 탭 -> 곡 목록 보기
 *   ▶ 탭    -> 바로 재생
 * 겹쳐 두면 두 핸들러가 같이 터지므로 형제로 나란히 둔다.
 */
export const PlaylistRow = ({playlist, onOpen, onPlay}: PlaylistRowProps) => {
  const t = useTranslate();

  return (
    <div className="mb-2.5 flex items-center overflow-hidden rounded-card bg-surface pr-2.5">
      <button
        type="button"
        onClick={onOpen}
        aria-label={t('library.openPlaylist', {title: playlist.title})}
        className="flex min-w-0 flex-1 items-center gap-4 p-3.5 text-left">
        <span className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-surfaceRaised">
          {playlist.thumbnailUrl ? (
            <FadeInImage src={playlist.thumbnailUrl} className="h-16 w-16 object-cover" />
          ) : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-lg font-bold tracking-tight">{playlist.title}</span>
          {playlist.subtitle ? (
            <span className="mt-1 block truncate text-[13px] text-contentSubtle">
              {playlist.subtitle}
            </span>
          ) : null}
        </span>
      </button>

      <button
        type="button"
        onClick={onPlay}
        aria-label={t('library.playPlaylist', {title: playlist.title})}
        className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-accent text-base font-bold text-onAccent transition active:scale-90">
        ▶
      </button>
    </div>
  );
};
