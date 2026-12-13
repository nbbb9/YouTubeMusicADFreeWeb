import {NextResponse} from 'next/server';

import {buildAuthUrl, createPendingAuth, readOauthConfig} from '@/server/oauth';
import {pendingCookie} from '@/server/userStore';

export const dynamic = 'force-dynamic';

/** 구글 로그인 화면으로 보낸다. */
export async function GET(request: Request): Promise<Response> {
  const origin = new URL(request.url).origin;
  const config = readOauthConfig(origin);

  if (!config) {
    return NextResponse.json(
      {error: 'GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET 가 설정되지 않았습니다.'},
      {status: 503},
    );
  }

  const pending = createPendingAuth();

  /*
   * state 와 PKCE 검증자를 쿠키에 담아 둔다. 돌아왔을 때 이 값이 맞아야
   * 우리가 시작한 로그인으로 인정한다 —— 남이 끼워 넣은 code 를 받지 않는다.
   */
  return new Response(null, {
    status: 302,
    headers: {
      Location: buildAuthUrl(config, pending),
      'Set-Cookie': pendingCookie(
        `${pending.state}.${pending.verifier}`,
        origin.startsWith('https://'),
      ),
    },
  });
}
