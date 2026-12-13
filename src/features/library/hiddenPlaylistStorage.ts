const KEY = 'ytm.hiddenPlaylists';

/**
 * 보관함에서 감출 재생목록 ID 들.
 *
 * 이 값은 이 브라우저에만 남는다 —— 유튜브 쪽 데이터는 건드리지 않는다.
 * 앱 버전이 네이티브 SharedPreferences 에 두던 것과 같은 성질이다.
 */
export function readHiddenPlaylistIds(): string[] {
  if (typeof window === 'undefined') {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    /* 값이 망가져 있어도 빈 목록으로 넘어간다. */
    return [];
  }
}

export function saveHiddenPlaylistIds(ids: readonly string[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify([...ids]));
  } catch {
    /* 저장이 안 돼도 이번 세션은 정상 동작한다. */
  }
}
