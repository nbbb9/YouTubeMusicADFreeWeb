'use client';

import React from 'react';

import {PulseDisc} from '@/design';
import {useTranslate} from '@/i18n';

/**
 * 세션을 확인하는 동안 보여 주는 화면.
 *
 * 본 화면을 미리 그리지 않는 것이 이 화면의 존재 이유다. 확인 전에 그리면
 * "로그인이 필요합니다"가 한 번 번쩍였다가 사라진다.
 */
export const SplashScreen = () => {
  const t = useTranslate();

  return (
    <div className="grid h-full place-items-center px-10">
      <div className="flex flex-col items-center">
        <PulseDisc />
        <p className="mt-10 text-sm text-contentSubtle">{t('splash.checking')}</p>
      </div>
    </div>
  );
};
