/** 'system' 이면 브라우저 언어를 따라간다. */
export type Language = 'system' | 'ko' | 'en' | 'ja';

/** 실제로 화면에 쓰이는 말. 'system' 이 풀린 결과다. */
export type ResolvedLanguage = 'ko' | 'en' | 'ja';

export const DEFAULT_LANGUAGE: Language = 'system';

/** 우리가 모르는 말을 쓰는 브라우저에서 보여 줄 말. */
export const FALLBACK_LANGUAGE: ResolvedLanguage = 'en';

export const LANGUAGE_KEY = 'ytm.language';

const isResolved = (value: unknown): value is ResolvedLanguage =>
  value === 'ko' || value === 'en' || value === 'ja';

const isLanguage = (value: unknown): value is Language => value === 'system' || isResolved(value);

export function readLanguage(): Language {
  if (typeof window === 'undefined') {
    return DEFAULT_LANGUAGE;
  }
  try {
    const saved = window.localStorage.getItem(LANGUAGE_KEY);
    return isLanguage(saved) ? saved : DEFAULT_LANGUAGE;
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

export function saveLanguage(language: Language): void {
  try {
    window.localStorage.setItem(LANGUAGE_KEY, language);
  } catch {
    /* 저장이 안 돼도 이번 세션은 정상 동작한다. */
  }
}

/** 브라우저 언어. 우리가 지원하지 않는 말이면 영어로 본다. */
export function browserLanguage(): ResolvedLanguage {
  if (typeof navigator === 'undefined') {
    return FALLBACK_LANGUAGE;
  }
  const tag = (navigator.language || '').slice(0, 2).toLowerCase();
  return isResolved(tag) ? tag : FALLBACK_LANGUAGE;
}

/** 'system' 을 실제 말로 푼다. */
export function resolveLanguage(language: Language, device: ResolvedLanguage): ResolvedLanguage {
  return language === 'system' ? device : language;
}
