import type {Playlist, PlaylistTrack, SessionVerdict, TrackPage, UserProfile} from '@/types';

/**
 * 서버와 이야기하는 유일한 곳.
 *
 * 앱 버전의 messageParser 자리다 —— 바깥에서 온 값은 신뢰하지 않고 모양을 확인한 뒤
 * 도메인 타입으로 넘긴다. 다른 점은 출처가 WebView 메시지가 아니라 우리 서버라는 것뿐이다.
 */

async function getJson(path: string): Promise<unknown> {
  const response = await fetch(path, {cache: 'no-store'});
  if (!response.ok && response.status !== 422 && response.status !== 401) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const asString = (value: unknown): string => (typeof value === 'string' ? value : '');

export interface SessionSnapshot {
  status: SessionVerdict;
  profile: UserProfile;
  savedAt: string;
  /** 어느 방식으로 연결됐는가. 화면이 안내 문구를 고르는 데 쓴다. */
  mode: 'oauth' | 'cookie' | 'none';
  /** 서버에 OAuth 가 설정돼 있는가. 로그인 버튼을 보여 줄지 정한다. */
  canUseGoogleLogin: boolean;
}

export async function fetchSession(): Promise<SessionSnapshot> {
  const data = await getJson('/api/session');
  const profile = isRecord(data) && isRecord(data.profile) ? data.profile : {};
  const status = isRecord(data) ? asString(data.status) : '';

  const mode = isRecord(data) ? asString(data.mode) : '';

  return {
    status: status === 'signedIn' ? 'signedIn' : 'signedOut',
    profile: {
      isLoggedIn: profile.isLoggedIn === true,
      name: asString(profile.name),
      avatarUrl: asString(profile.avatarUrl),
    },
    savedAt: isRecord(data) ? asString(data.savedAt) : '',
    mode: mode === 'oauth' || mode === 'cookie' ? mode : 'none',
    canUseGoogleLogin: isRecord(data) && data.canUseGoogleLogin === true,
  };
}

/** 서버가 끝내 답하지 않을 때 기다릴 한계(ms). */
const CONNECT_TIMEOUT_MS = 20_000;

/**
 * 쿠키로 연결한다.
 *
 * **어떤 경우에도 던지지 않는다.** 던지면 부르는 쪽의 "확인하는 중" 표시가
 * 영원히 남는다 —— 서버가 꺼져 있을 때 실제로 그랬다. 실패는 값으로 돌려준다.
 */
export async function connectSession(value: string): Promise<{ok: boolean; error: string}> {
  try {
    const response = await fetch('/api/session', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({value}),
      signal: AbortSignal.timeout(CONNECT_TIMEOUT_MS),
    });
    const data: unknown = await response.json().catch(() => null);
    return {
      ok: response.ok,
      error: isRecord(data) ? asString(data.error) : response.ok ? '' : '연결에 실패했습니다.',
    };
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === 'TimeoutError';
    return {
      ok: false,
      error: timedOut
        ? '서버가 응답하지 않습니다.'
        : '서버에 닿지 못했습니다. 주소와 서버 상태를 확인해 주세요.',
    };
  }
}

export async function disconnectSession(): Promise<void> {
  await fetch('/api/session', {method: 'DELETE'});
}

/** 구글 로그인 시작. 서버가 구글로 리다이렉트한다. */
export const GOOGLE_SIGN_IN_PATH = '/api/auth/google';

function toPlaylists(value: unknown): Playlist[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(isRecord).reduce<Playlist[]>((acc, item) => {
    const id = asString(item.id);
    const title = asString(item.title);
    if (id && title) {
      acc.push({
        id,
        title,
        subtitle: asString(item.subtitle),
        thumbnailUrl: asString(item.thumbnailUrl),
      });
    }
    return acc;
  }, []);
}

export async function fetchLibrary(): Promise<Playlist[]> {
  const data = await getJson('/api/library');
  return isRecord(data) ? toPlaylists(data.playlists) : [];
}

function toTracks(value: unknown): PlaylistTrack[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(isRecord).reduce<PlaylistTrack[]>((acc, item) => {
    const videoId = asString(item.videoId);
    const title = asString(item.title);
    if (videoId && title) {
      acc.push({
        videoId,
        title,
        artist: asString(item.artist),
        duration: asString(item.duration),
        thumbnailUrl: asString(item.thumbnailUrl),
      });
    }
    return acc;
  }, []);
}

export interface TrackDetail {
  videoId: string;
  title: string;
  artist: string;
  coverUrl: string;
  durationSeconds: number;
  error: string;
}

/** 곡 목록의 한 쪽. cursor 는 앞 쪽이 준 값이고, 없으면 첫 쪽이다. */
export async function fetchPlaylistTracks(
  playlistId: string,
  cursor = '',
): Promise<TrackPage & {error: string}> {
  const query = cursor ? `?${new URLSearchParams({cursor}).toString()}` : '';
  const data = await getJson(`/api/playlist/${encodeURIComponent(playlistId)}${query}`);
  if (!isRecord(data)) {
    return {tracks: [], cursor: '', error: '곡 목록을 읽지 못했습니다.'};
  }
  return {
    tracks: toTracks(data.tracks),
    cursor: asString(data.cursor),
    error: asString(data.error),
  };
}

export async function fetchTrackDetail(videoId: string): Promise<TrackDetail> {
  const data = await getJson(`/api/track/${encodeURIComponent(videoId)}`);
  if (!isRecord(data)) {
    return {videoId, title: '', artist: '', coverUrl: '', durationSeconds: 0, error: '알 수 없음'};
  }
  return {
    videoId: asString(data.videoId) || videoId,
    title: asString(data.title),
    artist: asString(data.artist),
    coverUrl: asString(data.coverUrl),
    durationSeconds: typeof data.durationSeconds === 'number' ? data.durationSeconds : 0,
    error: asString(data.error),
  };
}

/** 브라우저가 실제로 받을 주소. 서버가 중계한다. */
export const audioUrl = (videoId: string): string => `/api/audio/${encodeURIComponent(videoId)}`;
