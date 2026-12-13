'use client';

import React, {useEffect, useState} from 'react';

import {BottomSheet, FadeInImage, PillButton} from '@/design';
import {useTranslate} from '@/i18n';
import type {Playlist} from '@/types';

interface PlaylistVisibilitySheetProps {
  visible: boolean;
  playlists: Playlist[];
  hiddenIds: string[];
  onClose(): void;
  onConfirm(hiddenIds: string[]): void;
}

/**
 * 보관함에 어떤 목록을 보일지 고른다.
 *
 * **켜짐이 곧 보임이다.** 사용자가 읽는 방향과 값의 방향을 맞춘다.
 * 확인을 누르기 전까지는 바깥에 영향을 주지 않는다.
 */
export const PlaylistVisibilitySheet = ({
  visible,
  playlists,
  hiddenIds,
  onClose,
  onConfirm,
}: PlaylistVisibilitySheetProps) => {
  const t = useTranslate();
  const [draft, setDraft] = useState<Set<string>>(() => new Set(hiddenIds));

  /* 열 때마다 저장된 상태에서 다시 시작한다. 지난번에 취소한 편집이 남으면 안 된다. */
  useEffect(() => {
    if (visible) {
      setDraft(new Set(hiddenIds));
    }
  }, [visible, hiddenIds]);

  const toggle = (id: string) =>
    setDraft(current => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <div className="flex items-center justify-between px-5 pb-3">
        <div className="min-w-0 flex-1 pr-3">
          <h2 className="text-lg font-bold tracking-tight">{t('visibility.title')}</h2>
          <p className="mt-0.5 text-xs text-contentSubtle">{t('visibility.editingHint')}</p>
        </div>
        <PillButton label={t('common.confirm')} onClick={() => onConfirm([...draft])} />
      </div>

      <div className="px-3 pb-6">
        {playlists.map(playlist => {
          const isVisible = !draft.has(playlist.id);
          return (
            <button
              key={playlist.id}
              type="button"
              role="switch"
              aria-checked={isVisible}
              aria-label={t('visibility.toggle', {title: playlist.title})}
              onClick={() => toggle(playlist.id)}
              className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition active:scale-[0.99]">
              <span className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-surfaceRaised">
                {playlist.thumbnailUrl ? (
                  <FadeInImage src={playlist.thumbnailUrl} className="h-12 w-12 object-cover" />
                ) : null}
              </span>
              <span className="min-w-0 flex-1 truncate text-[15px]">{playlist.title}</span>
              <span
                className={`relative h-7 w-12 shrink-0 rounded-full transition ${
                  isVisible ? 'bg-brand' : 'bg-border'
                }`}>
                <span
                  className={`absolute top-1 h-5 w-5 rounded-full bg-content transition-transform ${
                    isVisible ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>
          );
        })}
      </div>
    </BottomSheet>
  );
};
