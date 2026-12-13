import {INNERTUBE_URL, UPSTREAM_TIMEOUT_MS, YT_ORIGIN} from '@/config';

import {buildAuthHeader} from './credentials';

/**
 * InnerTube 호출 한 곳.
 *
 * 앱 버전의 BridgeScriptlet 이 하던 일을 서버로 옮긴 것이다. 하는 일은 같다 ——
 * context 를 만들고, SAPISIDHASH 를 붙이고, 응답 JSON 을 받는다.
 * 다른 점은 CORS 도 동일 출처 정책도 없다는 것뿐이다.
 */

/**
 * 어떤 클라이언트인 척할 것인가 —— 보관함·계정 조회는 WEB 하나로 된다.
 *
 * 재생은 여기서 하지 않는다. 재생용 클라이언트를 고르는 일은 PO 토큰·SABR·서명 해독이 얽혀
 * youtubei.js 에 맡겼다(youtubePlayer.ts). 클라이언트별 실측은 README "동작 원리 1".
 */
const WEB_CLIENT = {clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'ko', gl: 'KR'} as const;

export interface InnertubeOptions {
  /** 인증이 필요한 호출이면 쿠키를 준다. 없으면 로그아웃 상태로 호출한다. */
  cookie?: string;
}

/** InnerTube 응답. 모양이 제각각이라 unknown 으로 받고 파서가 좁힌다. */
export type InnertubeResponse = Record<string, unknown>;

export async function innertube(
  endpoint: string,
  payload: Record<string, unknown>,
  options: InnertubeOptions = {},
): Promise<InnertubeResponse> {
  const {cookie} = options;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Origin': YT_ORIGIN,
    Origin: YT_ORIGIN,
    'X-Youtube-Client-Name': '1',
    'X-Youtube-Client-Version': WEB_CLIENT.clientVersion,
  };

  if (cookie) {
    headers.Cookie = cookie;
    const auth = buildAuthHeader(cookie, YT_ORIGIN);
    if (auth) {
      headers.Authorization = auth;
    }
    headers['X-Goog-AuthUser'] = '0';
  }

  const response = await fetch(`${INNERTUBE_URL}/${endpoint}?prettyPrint=false`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      context: {client: WEB_CLIENT},
      contentCheckOk: true,
      racyCheckOk: true,
      ...payload,
    }),
    /* 유튜브 응답을 캐시하면 로그인 상태가 섞인다. */
    cache: 'no-store',
    /* 응답이 작은 JSON 이라 본문까지 포함한 전체 시간에 걸어도 된다. */
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`InnerTube ${endpoint} HTTP ${response.status}`);
  }
  return (await response.json()) as InnertubeResponse;
}

/**
 * 응답이 "로그아웃 상태"라고 말하는가.
 *
 * 앱 버전과 같은 신호를 본다 —— responseContext.mainAppWebResponseContext.loggedOut.
 * 레이아웃과 무관한 값이라 유튜브가 화면을 바꿔도 견딘다.
 */
export function readLoggedOut(data: InnertubeResponse): boolean | undefined {
  const context = (data.responseContext as Record<string, unknown> | undefined)
    ?.mainAppWebResponseContext as Record<string, unknown> | undefined;
  const flag = context?.loggedOut;
  return typeof flag === 'boolean' ? flag : undefined;
}
