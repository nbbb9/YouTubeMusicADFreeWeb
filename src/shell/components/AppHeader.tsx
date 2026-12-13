'use client';

import React from 'react';

import {FadeInImage, SleepIcon} from '@/design';
import {useTranslate} from '@/i18n';
import type {UserProfile} from '@/types';

interface AppHeaderProps {
  profile: UserProfile;
  onProfileClick(): void;
  onSleepClick(): void;
  isSleepTimerRunning: boolean;
}

export const AppHeader = ({
  profile,
  onProfileClick,
  onSleepClick,
  isSleepTimerRunning,
}: AppHeaderProps) => {
  const t = useTranslate();

  /*
   * 이름이 아직 안 왔으면 가짜 문구를 넣지 않고 "로그인됨"으로 둔다 ——
   * 잘못된 이름을 보여 주는 것보다 낫다.
   */
  const label = profile.isLoggedIn
    ? profile.name || t('header.signedIn')
    : t('header.signInRequired');

  return (
    <header className="mx-auto flex max-w-3xl items-center gap-3 px-5 pb-5 pt-3">
      <button
        type="button"
        onClick={onProfileClick}
        aria-label={t('header.account')}
        className="flex min-w-0 flex-1 items-center gap-3 text-left">
        {profile.isLoggedIn ? (
          <span className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-surfaceRaised">
            {profile.avatarUrl ? (
              <FadeInImage src={profile.avatarUrl} className="h-9 w-9 object-cover" />
            ) : null}
          </span>
        ) : null}
        <span className="min-w-0 flex-1 truncate text-lg font-bold tracking-tight">{label}</span>
      </button>

      <button
        type="button"
        onClick={onSleepClick}
        aria-label={t('header.sleep')}
        aria-pressed={isSleepTimerRunning}
        className={`grid h-10 w-10 shrink-0 place-items-center rounded-full transition active:scale-90 ${
          isSleepTimerRunning ? 'bg-brand text-onAccent' : 'bg-surface text-contentMuted'
        }`}>
        <SleepIcon />
      </button>
    </header>
  );
};
