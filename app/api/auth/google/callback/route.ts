import {exchangeCode, readOauthConfig} from '@/server/oauth';
import {
  PENDING_COOKIE,
  clearCookie,
  createSessionId,
  readRequestCookie,
  saveUser,
  sessionCookie,
} from '@/server/userStore';

export const dynamic = 'force-dynamic';

/** 세션을 얼마나 오래 유지할 것인가. 토큰 갱신은 서버가 알아서 한다. */
const SESSION_DAYS = 180;

function back(origin: string, error?: string): Response {
  const target = error ? `${origin}/?authError=${encodeURIComponent(error)}` : `${origin}/`;
  return new Response(null, {status: 302, headers: {Location: target}});
}

/** 구글이 돌려보낸 코드를 토큰으로 바꾼다. */
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const origin = url.origin;

  const denied = url.searchParams.get('error');
  if (denied) {
    return back(origin, denied);
  }

  const config = readOauthConfig(origin);
  if (!config) {
    return back(origin, 'not_configured');
  }

  const code = url.searchParams.get('code') ?? '';
  const state = url.searchParams.get('state') ?? '';
  const [savedState, verifier] = readRequestCookie(request, PENDING_COOKIE).split('.');

  /*
   * 우리가 시작한 로그인인지 확인한다. 이 검사가 없으면 공격자가 자기 코드를
   * 끼워 넣어 피해자를 **공격자의 계정으로** 로그인시킬 수 있다.
   */
  if (!code || !state || !savedState || state !== savedState || !verifier) {
    return back(origin, 'state_mismatch');
  }

  try {
    const tokens = await exchangeCode(config, code, verifier);
    const sessionId = createSessionId();
    await saveUser(sessionId, tokens);

    return new Response(null, {
      status: 302,
      headers: [
        ['Location', `${origin}/`],
        [
          'Set-Cookie',
          sessionCookie(sessionId, SESSION_DAYS * 24 * 3600, origin.startsWith('https://')),
        ],
        /* 임시 쿠키는 역할이 끝났다. */
        ['Set-Cookie', clearCookie(PENDING_COOKIE)],
      ],
    });
  } catch (error) {
    return back(origin, error instanceof Error ? error.message : 'exchange_failed');
  }
}
