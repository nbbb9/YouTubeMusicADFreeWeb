export interface SleepTimerSettings {
  /** 어떤 재생목록을 틀 것인가. 비어 있으면 시작할 수 없다. */
  playlistId: string;
  durationMinutes: number;
  /** 끝나기 전 마지막 구간에서 음량을 천천히 낮춘다. */
  fadeOut: boolean;
}

export const DEFAULT_SLEEP_TIMER: SleepTimerSettings = {
  playlistId: '',
  durationMinutes: 30,
  fadeOut: true,
};

const KEY = 'ytm.sleepTimer';

/** 이 브라우저에만 남는다. 앱 버전의 SharedPreferences 와 같은 성질이다. */
export function readSleepTimerSettings(): SleepTimerSettings {
  if (typeof window === 'undefined') {
    return DEFAULT_SLEEP_TIMER;
  }
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object') {
      return DEFAULT_SLEEP_TIMER;
    }
    const record = parsed as Record<string, unknown>;
    return {
      playlistId: typeof record.playlistId === 'string' ? record.playlistId : '',
      durationMinutes:
        typeof record.durationMinutes === 'number' && record.durationMinutes > 0
          ? record.durationMinutes
          : DEFAULT_SLEEP_TIMER.durationMinutes,
      fadeOut: typeof record.fadeOut === 'boolean' ? record.fadeOut : DEFAULT_SLEEP_TIMER.fadeOut,
    };
  } catch {
    return DEFAULT_SLEEP_TIMER;
  }
}

export function saveSleepTimerSettings(settings: SleepTimerSettings): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* 저장이 안 돼도 이번 세션은 정상 동작한다. */
  }
}
