import type {Playlist, PlaylistTrack, UserProfile} from '@/types';

/**
 * YouTube Data API v3.
 *
 * OAuth 로 들어온 사용자의 보관함을 읽는다. 쿠키 방식의 InnerTube 와 같은 일을
 * 하지만 성질이 다르다 —— **공식 API 라 유튜브가 웹 UI 를 바꿔도 안 깨진다.**
 * InnerTube 쪽은 응답 구조를 구조 탐색으로 더듬어야 했지만 여기는 계약이 있다.
 *
 * 스트림 추출은 여기서 하지 않는다. Data API 는 오디오 주소를 주지 않는다 ——
 * 그쪽은 로그인 방식과 상관없이 youtubePlayer.ts(MWEB, 비인증)가 맡는다.
 */

const BASE = 'https://www.googleapis.com/youtube/v3';

/** 한 번에 가져오는 최대치. API 상한이 50 이다. */
const PAGE_SIZE = 50;
/** 끝없이 긁지 않는다. 개인 보관함 규모를 한참 넘는 지점에서 멈춘다. */
const MAX_PAGES = 20;

export class DataApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'DataApiError';
  }
}

async function call(
  accessToken: string,
  endpoint: string,
  params: Record<string, string>,
): Promise<Record<string, unknown>> {
  const url = `${BASE}/${endpoint}?${new URLSearchParams(params).toString()}`;
  const response = await fetch(url, {
    headers: {Authorization: `Bearer ${accessToken}`},
    cache: 'no-store',
  });

  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const message =
      body && typeof body === 'object'
        ? ((body as {error?: {message?: string}}).error?.message ?? '')
        : '';
    throw new DataApiError(
      response.status,
      message || `Data API ${endpoint} HTTP ${response.status}`,
    );
  }
  return (await response.json()) as Record<string, unknown>;
}

const asArray = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value)
    ? (value.filter(item => !!item && typeof item === 'object') as Record<string, unknown>[])
    : [];

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

const asString = (value: unknown): string => (typeof value === 'string' ? value : '');

/** 가장 큰 썸네일. 목록에서 흐릿해 보이지 않을 만큼은 받아 온다. */
function bestThumbnail(thumbnails: unknown): string {
  const sizes = asRecord(thumbnails);
  for (const key of ['maxres', 'standard', 'high', 'medium', 'default']) {
    const url = asString(asRecord(sizes[key]).url);
    if (url) {
      return url;
    }
  }
  return '';
}

/** 페이지를 끝까지(또는 상한까지) 넘기며 모은다. */
async function collect(
  accessToken: string,
  endpoint: string,
  params: Record<string, string>,
): Promise<Record<string, unknown>[]> {
  const items: Record<string, unknown>[] = [];
  let pageToken = '';

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const data = await call(accessToken, endpoint, {
      ...params,
      maxResults: String(PAGE_SIZE),
      ...(pageToken ? {pageToken} : {}),
    });
    items.push(...asArray(data.items));

    pageToken = asString(data.nextPageToken);
    if (!pageToken) {
      break;
    }
  }
  return items;
}

/**
 * 내 채널. 이름·사진과 '좋아요 표시한 동영상' 재생목록 ID 를 함께 준다.
 *
 * 구글 계정에 유튜브 채널이 없을 수 있다. 그때는 items 가 비는데, 로그인은
 * 성공한 상태이므로 이름 없이 로그인된 것으로 본다 —— 화면이 '로그인됨'으로 받는다.
 */
export interface ChannelInfo {
  profile: UserProfile;
  /** 없으면 빈 문자열. */
  likesPlaylistId: string;
}

export async function fetchChannel(accessToken: string): Promise<ChannelInfo> {
  const data = await call(accessToken, 'channels', {
    part: 'snippet,contentDetails',
    mine: 'true',
  });

  const channel = asArray(data.items)[0];
  if (!channel) {
    return {profile: {isLoggedIn: true, name: '', avatarUrl: ''}, likesPlaylistId: ''};
  }

  const snippet = asRecord(channel.snippet);
  const related = asRecord(asRecord(channel.contentDetails).relatedPlaylists);

  return {
    profile: {
      isLoggedIn: true,
      name: asString(snippet.title),
      avatarUrl: bestThumbnail(snippet.thumbnails),
    },
    likesPlaylistId: asString(related.likes),
  };
}

export async function fetchPlaylists(accessToken: string): Promise<Playlist[]> {
  const items = await collect(accessToken, 'playlists', {
    part: 'snippet,contentDetails',
    mine: 'true',
  });

  return items.reduce<Playlist[]>((acc, item) => {
    const id = asString(item.id);
    const snippet = asRecord(item.snippet);
    const title = asString(snippet.title);
    if (!id || !title) {
      return acc;
    }

    const count = asRecord(item.contentDetails).itemCount;
    acc.push({
      id,
      title,
      subtitle: typeof count === 'number' ? `동영상 ${count}개` : '',
      thumbnailUrl: bestThumbnail(snippet.thumbnails),
    });
    return acc;
  }, []);
}

/** ISO 8601 기간(PT3M21S) → 3:21. */
export function formatIsoDuration(value: string): string {
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(value);
  if (!match) {
    return '';
  }
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);
  const mm = hours > 0 ? String(minutes).padStart(2, '0') : String(minutes);
  return `${hours > 0 ? `${hours}:` : ''}${mm}:${String(seconds).padStart(2, '0')}`;
}

/** 재생할 수 없는 항목. 목록에 남겨 두면 눌렀을 때 아무 일도 일어나지 않는다. */
const UNAVAILABLE = new Set(['Private video', 'Deleted video', '비공개 동영상', '삭제된 동영상']);

export async function fetchPlaylistItems(
  accessToken: string,
  playlistId: string,
): Promise<PlaylistTrack[]> {
  const items = await collect(accessToken, 'playlistItems', {
    part: 'snippet,contentDetails',
    playlistId,
  });

  const tracks = items.reduce<PlaylistTrack[]>((acc, item) => {
    const snippet = asRecord(item.snippet);
    const videoId =
      asString(asRecord(item.contentDetails).videoId) ||
      asString(asRecord(snippet.resourceId).videoId);
    const title = asString(snippet.title);

    if (!videoId || !title || UNAVAILABLE.has(title)) {
      return acc;
    }

    acc.push({
      videoId,
      title,
      /* 자동 생성 채널의 꼬리표는 사람이 읽을 이름이 아니다. */
      artist: asString(snippet.videoOwnerChannelTitle)
        .replace(/\s*-\s*Topic$/, '')
        .trim(),
      duration: '',
      thumbnailUrl: bestThumbnail(snippet.thumbnails),
    });
    return acc;
  }, []);

  await attachDurations(accessToken, tracks);
  return tracks;
}

/**
 * 길이를 채운다.
 *
 * playlistItems 는 길이를 주지 않아 videos 를 한 번 더 불러야 한다.
 * 50개씩 묶어 부르므로 100곡짜리 목록도 호출 두 번이다(할당량 2).
 * 실패해도 길이만 비고 재생에는 지장이 없으므로 조용히 넘어간다.
 */
async function attachDurations(accessToken: string, tracks: PlaylistTrack[]): Promise<void> {
  for (let start = 0; start < tracks.length; start += PAGE_SIZE) {
    const chunk = tracks.slice(start, start + PAGE_SIZE);
    try {
      const data = await call(accessToken, 'videos', {
        part: 'contentDetails',
        id: chunk.map(track => track.videoId).join(','),
      });
      const byId = new Map(
        asArray(data.items).map(item => [
          asString(item.id),
          formatIsoDuration(asString(asRecord(item.contentDetails).duration)),
        ]),
      );
      for (const track of chunk) {
        track.duration = byId.get(track.videoId) ?? '';
      }
    } catch {
      /* 길이는 없어도 되는 정보다. */
    }
  }
}
