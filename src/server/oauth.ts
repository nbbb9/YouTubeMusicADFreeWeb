import {createHash, randomBytes} from 'node:crypto';

/**
 * 구글 OAuth.
 *
 * 쿠키 방식과 하는 일은 같다 —— "이 사용자의 재생목록을 읽을 권한"을 얻는 것.
 * 다른 점은 **무엇을 받느냐**다. 쿠키는 계정 전체를 쓸 수 있는 열쇠고,
 * 토큰은 허락한 범위(youtube.readonly)만 쓸 수 있는 열쇠다.
 *
 * 쿠키를 돌려받을 수는 없다. 브라우저는 다른 사이트의 쿠키를 우리에게 보내지
 * 않는다 —— 그게 가능하면 아무 웹사이트나 방문자의 구글 세션을 가져갈 수 있다.
 * 그래서 구글은 쿠키 대신 일회용 코드를 돌려주고, 서버가 그것을 토큰으로 바꾼다.
 */

/** 재생목록을 읽기만 한다. 더 넓은 권한을 요구할 이유가 없다. */
export const SCOPE = 'https://www.googleapis.com/auth/youtube.readonly';

const AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';

export interface OauthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

/**
 * 설정이 있으면 OAuth 를 쓸 수 있다.
 *
 * 없으면 조용히 쿠키 방식만 남는다 —— 설정 전에도 앱이 동작해야 하므로
 * 여기서 던지지 않는다.
 */
export function readOauthConfig(origin: string): OauthConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return null;
  }
  return {
    clientId,
    clientSecret,
    /*
     * 돌아올 주소. 콘솔에 등록한 값과 **글자 하나까지 같아야** 구글이 받아 준다.
     * 환경변수로 덮어쓸 수 있게 둔다 —— 리버스 프록시 뒤에서는 요청의 origin 이
     * 바깥에서 보이는 주소와 다를 수 있다.
     */
    redirectUri: process.env.GOOGLE_REDIRECT_URI ?? `${origin}/api/auth/google/callback`,
  };
}

export interface PendingAuth {
  state: string;
  verifier: string;
}

const base64url = (buffer: Buffer): string =>
  buffer.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** CSRF 방지용 state 와 PKCE 검증자. 둘 다 추측할 수 없어야 한다. */
export function createPendingAuth(): PendingAuth {
  return {state: base64url(randomBytes(24)), verifier: base64url(randomBytes(48))};
}

export function buildAuthUrl(config: OauthConfig, pending: PendingAuth): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: SCOPE,
    /* 서버가 사용자 없이도 갱신할 수 있어야 한다. */
    access_type: 'offline',
    /*
     * 매번 동의를 받는다. 두 번째 로그인부터 구글이 refresh token 을 생략하는데,
     * 그러면 토큰이 만료된 뒤 되살릴 방법이 없다.
     */
    prompt: 'consent',
    include_granted_scopes: 'true',
    state: pending.state,
    code_challenge: base64url(createHash('sha256').update(pending.verifier).digest()),
    code_challenge_method: 'S256',
  });
  return `${AUTH_ENDPOINT}?${params.toString()}`;
}

export interface TokenSet {
  accessToken: string;
  /** 없을 수 있다 —— 갱신 응답에는 들어오지 않는다. */
  refreshToken: string;
  /** 만료 시각(epoch ms). */
  expiresAt: number;
}

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

async function requestToken(config: OauthConfig, body: Record<string, string>): Promise<TokenSet> {
  const response = await fetch(TOKEN_ENDPOINT, {
    method: 'POST',
    headers: {'Content-Type': 'application/x-www-form-urlencoded'},
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      ...body,
    }).toString(),
    cache: 'no-store',
  });

  const data = (await response.json()) as TokenResponse;
  if (!response.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || `토큰 요청 실패 (${response.status})`);
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? '',
    /* 만료 직전에 쓰다 실패하지 않도록 1분 당겨 둔다. */
    expiresAt: Date.now() + ((data.expires_in ?? 3600) - 60) * 1000,
  };
}

export function exchangeCode(
  config: OauthConfig,
  code: string,
  verifier: string,
): Promise<TokenSet> {
  return requestToken(config, {
    code,
    redirect_uri: config.redirectUri,
    grant_type: 'authorization_code',
    code_verifier: verifier,
  });
}

export function refreshAccessToken(config: OauthConfig, refreshToken: string): Promise<TokenSet> {
  return requestToken(config, {refresh_token: refreshToken, grant_type: 'refresh_token'});
}
