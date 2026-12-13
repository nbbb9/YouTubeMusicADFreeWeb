'use client';

import React from 'react';

import {ThemeProvider} from '@/design/ThemeProvider';
import {I18nProvider} from '@/i18n';

/**
 * 전역 프로바이더만 얹는다. 나머지는 AppShell 이 맡는다.
 * 앱 버전의 App.tsx 와 같은 자리다.
 */
export const Providers = ({children}: {children: React.ReactNode}) => (
  <ThemeProvider>
    <I18nProvider>{children}</I18nProvider>
  </ThemeProvider>
);
