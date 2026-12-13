'use client';

import React from 'react';

import {FadeInImage, PillButton} from '@/design';
import {useTranslate} from '@/i18n';
import type {UserProfile} from '@/types';

interface AccountSheetProps {
  visible: boolean;
  profile: UserProfile;
  savedAt: string;
  onClose(): void;
  onSignOut(): void;
}

/**
 * 계정 정보 팝업.
 *
 * 앱 버전에는 '계정 전환'과 계정 목록이 있었다. 웹에서는 그럴 수 없다 ——
 * 서버가 들고 있는 쿠키 한 벌이 곧 계정이라, 바꾸려면 다른 쿠키를 다시
 * 붙여 넣어야 한다. 그래서 여기서는 로그아웃만 제공하고, 연결은 설정 화면이 맡는다.
 */
export const AccountSheet = ({
  visible,
  profile,
  savedAt,
  onClose,
  onSignOut,
}: AccountSheetProps) => {
  const t = useTranslate();

  if (!visible) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center px-8">
      <button
        type="button"
        aria-label={t('common.close')}
        onClick={onClose}
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
      />

      <div className="relative w-full max-w-sm rounded-3xl border border-border bg-surface px-6 pb-6 pt-8 text-center">
        <span className="mx-auto mb-4 grid h-20 w-20 place-items-center overflow-hidden rounded-full bg-surfaceRaised">
          {profile.avatarUrl ? (
            <FadeInImage src={profile.avatarUrl} className="h-20 w-20 object-cover" />
          ) : null}
        </span>

        <h2 className="text-xl font-bold tracking-tight">
          {profile.isLoggedIn ? profile.name || t('header.signedIn') : t('header.signInRequired')}
        </h2>
        <p className="mt-1 text-[13px] text-contentSubtle">
          {profile.isLoggedIn ? t('account.connected') : t('account.signInPrompt')}
        </p>

        {savedAt ? (
          <>
            <div className="my-6 h-px w-full bg-border" />
            <div className="flex w-full items-center justify-between">
              <span className="text-sm text-contentMuted">{t('settings.connectedAt')}</span>
              <span className="text-sm font-semibold">
                {new Date(savedAt).toLocaleDateString()}
              </span>
            </div>
          </>
        ) : null}

        {profile.isLoggedIn ? (
          <button
            type="button"
            onClick={onSignOut}
            aria-label={t('account.signOut')}
            className="mt-7 text-sm font-semibold text-brand">
            {t('account.signOut')}
          </button>
        ) : null}

        <div className="mt-5">
          <PillButton label={t('common.close')} tone="surface" onClick={onClose} />
        </div>
      </div>
    </div>
  );
};
