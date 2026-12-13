'use client';

import React, {useState} from 'react';

import {GOOGLE_SIGN_IN_PATH} from '@/core/youtube/api';
import {useTranslate} from '@/i18n';

import {CookieSetupPanel} from '../components/CookieSetupPanel';

interface SignInScreenProps {
  /** 서버에 OAuth 가 설정돼 있는가. 없으면 쿠키 방식만 남는다. */
  canUseGoogleLogin: boolean;
  onConnectCookie(value: string): Promise<boolean>;
  isBusy: boolean;
  error: string;
  /** 구글이 돌려보낸 실패 사유(쿼리스트링). */
  authError: string;
}

/**
 * 로그인하지 않은 사용자가 만나는 유일한 화면.
 *
 * 구글 로그인이 기본이다 —— 버튼 하나면 끝나고, 서버가 계정 쿠키를 들고 있을
 * 필요도 없다. 쿠키 붙여넣기는 접어 둔 받침으로 남긴다(OAuth 를 설정하지 않은
 * 서버, 또는 '나중에 볼 동영상'까지 필요한 경우).
 */
export const SignInScreen = ({
  canUseGoogleLogin,
  onConnectCookie,
  isBusy,
  error,
  authError,
}: SignInScreenProps) => {
  const t = useTranslate();
  const [showCookie, setShowCookie] = useState(!canUseGoogleLogin);

  return (
    <div className="mx-auto flex h-full w-full max-w-xl flex-col justify-center px-6 py-10">
      <div className="mb-8 grid h-28 w-28 place-items-center self-center rounded-full bg-surface text-5xl text-brand">
        ♪
      </div>

      <h1 className="text-center text-2xl font-bold tracking-tight">{t('signIn.headline')}</h1>
      <p className="mt-3 text-center text-sm leading-6 text-contentSubtle">{t('signIn.body')}</p>

      {authError ? (
        <p className="mt-4 text-center text-sm text-brand">
          {t('signIn.failed', {reason: authError})}
        </p>
      ) : null}

      {canUseGoogleLogin ? (
        <>
          <a
            href={GOOGLE_SIGN_IN_PATH}
            className="mt-8 flex items-center justify-center gap-3 self-center rounded-full bg-accent px-6 py-3.5 font-bold text-onAccent transition active:scale-95">
            <GoogleMark />
            {t('signIn.google')}
          </a>
          <p className="mt-4 text-center text-xs leading-5 text-contentFaint">
            {t('signIn.scopeNote')}
          </p>
        </>
      ) : null}

      {canUseGoogleLogin && !showCookie ? (
        <button
          type="button"
          onClick={() => setShowCookie(true)}
          className="mt-8 self-center text-xs text-contentFaint underline">
          {t('signIn.advanced')}
        </button>
      ) : null}

      {showCookie ? (
        <div className={canUseGoogleLogin ? 'mt-8 border-t border-border pt-6' : 'mt-6'}>
          <CookieSetupPanel onConnect={onConnectCookie} isBusy={isBusy} error={error} />
        </div>
      ) : null}
    </div>
  );
};

/** 구글 로고. 색이 정해져 있어 테마 토큰을 쓰지 않는다. */
const GoogleMark = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
    <path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
  </svg>
);
