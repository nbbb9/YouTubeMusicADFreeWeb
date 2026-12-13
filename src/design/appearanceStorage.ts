import type {ThemeName} from './tokens';

/** 'system' 이면 기기 설정을 따라간다. */
export type ThemeMode = 'light' | 'dark' | 'system';

export interface Appearance {
  theme: ThemeName;
  mode: ThemeMode;
}

export const DEFAULT_APPEARANCE: Appearance = {theme: 'classic', mode: 'system'};

export const THEME_KEY = 'ytm.theme';
export const MODE_KEY = 'ytm.mode';

const isMode = (value: unknown): value is ThemeMode =>
  value === 'light' || value === 'dark' || value === 'system';

const isThemeName = (value: unknown): value is ThemeName =>
  value === 'classic' || value === 'aurora';

/**
 * 겉모습 설정을 이 브라우저에서 읽는다.
 *
 * 앱 버전은 네이티브 SharedPreferences 를 getConstants 로 **동기** 읽기 해서
 * 첫 렌더 전에 테마를 정했다. 웹에서는 localStorage 가 그 역할을 한다 ——
 * 역시 동기라 같은 성질을 갖는다. 서버 렌더에는 존재하지 않으므로 기본값을 쓰고,
 * 페인트 전에 도는 인라인 스크립트(layout.tsx)가 실제 값을 심는다.
 */
export function readAppearance(): Appearance {
  if (typeof window === 'undefined') {
    return DEFAULT_APPEARANCE;
  }
  try {
    const theme = window.localStorage.getItem(THEME_KEY);
    const mode = window.localStorage.getItem(MODE_KEY);
    return {
      theme: isThemeName(theme) ? theme : DEFAULT_APPEARANCE.theme,
      mode: isMode(mode) ? mode : DEFAULT_APPEARANCE.mode,
    };
  } catch {
    /* 시크릿 창 등에서 막힐 수 있다. 기본값으로 간다. */
    return DEFAULT_APPEARANCE;
  }
}

export function saveAppearance(appearance: Appearance): void {
  try {
    window.localStorage.setItem(THEME_KEY, appearance.theme);
    window.localStorage.setItem(MODE_KEY, appearance.mode);
  } catch {
    /* 저장이 안 돼도 이번 세션은 정상 동작한다. */
  }
}
