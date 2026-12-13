'use client';

import React from 'react';

import {TAB_BAR_HEIGHT} from '@/design';
import {useTranslate} from '@/i18n';
import type {MessageKey} from '@/i18n';
import type {AppTab} from '@/types';

/** 탭을 추가하려면 이 배열에만 넣으면 된다. */
const TABS: ReadonlyArray<{key: AppTab; label: MessageKey}> = [
  {key: 'PLAYER', label: 'tab.player'},
  {key: 'LIBRARY', label: 'tab.library'},
  {key: 'SETTINGS', label: 'tab.settings'},
];

interface TabBarProps {
  current: AppTab;
  onSelect(tab: AppTab): void;
}

export const TabBar = ({current, onSelect}: TabBarProps) => {
  const t = useTranslate();

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-canvas"
      style={{height: TAB_BAR_HEIGHT, paddingBottom: 'env(safe-area-inset-bottom, 0px)'}}>
      <div className="mx-auto flex h-full max-w-3xl items-start justify-around pt-3">
        {TABS.map(({key, label}) => {
          const active = current === key;
          const text = t(label);
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(key)}
              role="tab"
              aria-selected={active}
              aria-label={text}
              className="flex flex-col items-center px-8">
              <span
                className={`text-[15px] ${
                  active ? 'font-bold text-content' : 'font-medium text-contentSubtle'
                }`}>
                {text}
              </span>
              {/* 선택된 탭 아래에만 점을 찍는다. 자리는 항상 차지한다. */}
              <span
                className={`mt-1.5 h-1 w-1 rounded-full ${active ? 'bg-brand' : 'bg-transparent'}`}
              />
            </button>
          );
        })}
      </div>
    </nav>
  );
};
