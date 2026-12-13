'use client';

import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';

import {DEFAULT_APPEARANCE, readAppearance, saveAppearance} from './appearanceStorage';
import type {Appearance, ThemeMode} from './appearanceStorage';
import {colorNames, themes, toRgbChannels} from './tokens';
import type {ColorPalette, ThemeName} from './tokens';

export interface ThemeContextValue {
  colors: ColorPalette;
  isDark: boolean;
  appearance: Appearance;
  setTheme(theme: ThemeName): void;
  setMode(mode: ThemeMode): void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

/** 기기가 어두운 모드인가. */
function prefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function resolveDark(mode: ThemeMode, systemDark: boolean): boolean {
  return mode === 'system' ? systemDark : mode === 'dark';
}

/**
 * 고른 테마의 색을 문서 전체에 심는다.
 *
 * 앱 버전은 nativewind 의 vars() 로 CSS 변수를 갈아끼웠다. 웹에서는 진짜 CSS 변수를
 * :root 에 직접 쓴다 —— 더 단순하고, Tailwind 클래스(bg-canvas 등)는 **그대로**다.
 * 화면 코드를 한 줄도 바꾸지 않고 테마가 바뀌는 구조가 양쪽에서 같다.
 */
export const ThemeProvider = ({children}: {children: React.ReactNode}) => {
  const [appearance, setAppearance] = useState<Appearance>(DEFAULT_APPEARANCE);
  const [systemDark, setSystemDark] = useState(false);

  /* 서버 렌더에는 localStorage 가 없다. 붙은 뒤에 실제 값을 읽는다. */
  useEffect(() => {
    setAppearance(readAppearance());
    setSystemDark(prefersDark());

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const isDark = resolveDark(appearance.mode, systemDark);
  const palette = (themes[appearance.theme] ?? themes[DEFAULT_APPEARANCE.theme])[
    isDark ? 'dark' : 'light'
  ];

  useEffect(() => {
    const root = document.documentElement;
    for (const name of colorNames) {
      root.style.setProperty(`--color-${name}`, toRgbChannels(palette[name]));
    }
    /* 스크롤바·폼 요소가 따라오도록 브라우저에도 알려 준다. */
    root.style.colorScheme = isDark ? 'dark' : 'light';
    root.classList.toggle('dark', isDark);
  }, [palette, isDark]);

  const update = useCallback((next: Appearance) => {
    setAppearance(next);
    saveAppearance(next);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      colors: palette,
      isDark,
      appearance,
      setTheme: theme => update({...appearance, theme}),
      setMode: mode => update({...appearance, mode}),
    }),
    [palette, isDark, appearance, update],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

/**
 * 테마 접근점.
 *
 * 화면 스타일은 대부분 Tailwind 클래스가 알아서 처리하므로, 이 훅은 클래스로
 * 표현할 수 없는 값에만 쓴다.
 */
export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) {
    throw new Error('useTheme 은 ThemeProvider 안에서만 쓸 수 있습니다.');
  }
  return value;
}
