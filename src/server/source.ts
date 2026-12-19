import {SPECIAL_PLAYLISTS} from '@/config';
import type {Playlist, TrackPage, UserProfile} from '@/types';

import {readCredentials} from './credentials';
import {fetchChannel, fetchPlaylistItems, fetchPlaylists} from './dataApi';
import {innertube, readLoggedOut} from './innertube';
import {fetchLibrary, fetchPlaylistTracks} from './library';
import {readOauthConfig, refreshAccessToken} from './oauth';
import {parseProfile} from './parse';
import {SESSION_COOKIE, readRequestCookie, readUser, saveUser} from './userStore';

/**
 * 보관함을 어디서 읽는가.
 *
 * 두 가지 출처가 있고, 라우트는 어느 쪽인지 몰라도 된다. 이 인터페이스 하나만 본다.
 * 덕분에 구글 로그인을 붙이면서 기존 쿠키 방식을 **한 줄도 건드리지 않았다.**
 */
export interface LibrarySource {
  /** 어느 방식으로 들어왔는가. 화면이 안내 문구를 고르는 데 쓴다. */
  readonly mode: 'oauth' | 'cookie';
  /** 언제 연결했는가(ISO). */
  readonly savedAt: string;
  profile(): Promise<UserProfile>;
  playlists(): Promise<Playlist[]>;
  /** 곡 목록의 한 쪽. cursor 는 앞 쪽이 준 표이고, 비어 있으면 첫 쪽이다. */
  tracks(playlistId: string, cursor: string): Promise<TrackPage>;
}

/* ── 구글 로그인 ──────────────────────────────────────────── */

class OauthSource implements LibrarySource {
  readonly mode = 'oauth' as const;

  constructor(
    private readonly accessToken: string,
    readonly savedAt: string,
  ) {}

  /** '좋아요 표시한 동영상'은 채널 정보에 딸려 온다. 두 번 부르지 않는다. */
  private channel = async () => fetchChannel(this.accessToken);

  async profile(): Promise<UserProfile> {
    return (await this.channel()).profile;
  }

  async playlists(): Promise<Playlist[]> {
    const [channel, playlists] = await Promise.all([
      this.channel(),
      fetchPlaylists(this.accessToken),
    ]);

    /*
     * '나중에 볼 동영상'(WL)은 넣지 않는다. 2020년에 Data API 에서 제거되어
     * 조회하면 빈 목록이 온다 —— 눌러도 아무것도 없는 줄을 보여 주면 고장으로 읽힌다.
     * 쿠키 방식에는 그대로 남아 있다.
     */
    const likes = channel.likesPlaylistId;
    if (!likes || playlists.some(item => item.id === likes)) {
      return playlists;
    }
    const title = SPECIAL_PLAYLISTS.find(item => item.id === 'LL')?.title ?? 'Liked videos';
    return [{id: likes, title, subtitle: '', thumbnailUrl: ''}, ...playlists];
  }

  /** Data API 쪽은 한 번에 모아서 준다(dataApi 의 상한까지). 이어 받을 표가 없다. */
  async tracks(playlistId: string): Promise<TrackPage> {
    return {tracks: await fetchPlaylistItems(this.accessToken, playlistId), cursor: ''};
  }
}

/* ── 붙여 넣은 쿠키 ───────────────────────────────────────── */

class CookieSource implements LibrarySource {
  readonly mode = 'cookie' as const;

  constructor(
    private readonly cookie: string,
    readonly savedAt: string,
  ) {}

  async profile(): Promise<UserProfile> {
    const data = await innertube('account/account_menu', {}, {cookie: this.cookie});
    if (readLoggedOut(data) === true) {
      return {isLoggedIn: false, name: '', avatarUrl: ''};
    }
    return parseProfile(data);
  }

  playlists(): Promise<Playlist[]> {
    return fetchLibrary(this.cookie);
  }

  tracks(playlistId: string, cursor: string): Promise<TrackPage> {
    return fetchPlaylistTracks(this.cookie, playlistId, cursor);
  }
}

/* ── 고르기 ───────────────────────────────────────────────── */

export interface ResolvedSource {
  source: LibrarySource | null;
  /** 토큰을 갱신했으면 저장해야 한다. 라우트가 응답 전에 처리한다. */
  refreshed: boolean;
}

/**
 * 이 요청을 누구로 처리할 것인가.
 *
 * 구글 로그인이 우선이다 —— 사람마다 자기 계정을 보는 쪽이 맞고,
 * 쿠키 방식은 그게 없을 때의 받침이다.
 */
export async function resolveSource(request: Request): Promise<ResolvedSource> {
  const sessionId = readRequestCookie(request, SESSION_COOKIE);

  if (sessionId) {
    const user = await readUser(sessionId);
    if (user) {
      /* 만료됐으면 조용히 갱신한다. 사용자는 다시 로그인하지 않는다. */
      if (user.expiresAt > Date.now()) {
        return {source: new OauthSource(user.accessToken, user.savedAt), refreshed: false};
      }

      const config = readOauthConfig(new URL(request.url).origin);
      if (config && user.refreshToken) {
        try {
          const tokens = await refreshAccessToken(config, user.refreshToken);
          await saveUser(sessionId, tokens);
          return {source: new OauthSource(tokens.accessToken, user.savedAt), refreshed: true};
        } catch {
          /* 갱신이 막혔으면(동의 철회·7일 만료) 로그아웃된 것으로 본다. */
        }
      }
    }
  }

  const credentials = await readCredentials();
  return {
    source: credentials ? new CookieSource(credentials.cookie, credentials.savedAt) : null,
    refreshed: false,
  };
}
