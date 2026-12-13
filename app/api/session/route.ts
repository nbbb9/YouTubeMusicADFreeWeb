import {NextResponse} from 'next/server';

import {EMPTY_PROFILE} from '@/config';
import {
  clearCredentials,
  extractCookie,
  missingCookies,
  saveCredentials,
} from '@/server/credentials';
import {innertube} from '@/server/innertube';
import {readOauthConfig} from '@/server/oauth';
import {parseProfile} from '@/server/parse';
import {resolveSource} from '@/server/source';
import {SESSION_COOKIE, clearCookie, deleteUser, readRequestCookie} from '@/server/userStore';

export const dynamic = 'force-dynamic';

/**
 * 지금 이 방문자가 누구인가.
 *
 * 구글 로그인과 쿠키 방식 중 어느 쪽으로 들어왔는지는 resolveSource 가 정한다.
 * 여기서는 그 결과를 화면이 읽을 모양으로 옮기기만 한다.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const origin = new URL(request.url).origin;
  /* 로그인 버튼을 보여 줄지 말지는 서버 설정이 정한다. */
  const canUseGoogleLogin = !!readOauthConfig(origin);

  const {source} = await resolveSource(request);
  if (!source) {
    return NextResponse.json({
      status: 'signedOut',
      profile: EMPTY_PROFILE,
      savedAt: '',
      mode: 'none',
      canUseGoogleLogin,
    });
  }

  try {
    const profile = await source.profile();
    return NextResponse.json({
      status: profile.isLoggedIn ? 'signedIn' : 'signedOut',
      profile,
      savedAt: source.savedAt,
      mode: source.mode,
      canUseGoogleLogin,
    });
  } catch {
    /* 네트워크 실패를 로그아웃으로 단정하지 않는다. 화면이 알아서 판단한다. */
    return NextResponse.json({
      status: 'signedOut',
      profile: EMPTY_PROFILE,
      savedAt: '',
      mode: source.mode,
      canUseGoogleLogin,
    });
  }
}

/** 쿠키 방식으로 연결한다. 구글 로그인을 쓸 수 없는 환경을 위한 받침이다. */
export async function POST(request: Request): Promise<NextResponse> {
  const body: unknown = await request.json().catch(() => null);
  const pasted =
    body && typeof body === 'object' && typeof (body as {value?: unknown}).value === 'string'
      ? (body as {value: string}).value
      : '';

  const cookie = extractCookie(pasted);
  if (!cookie) {
    /*
     * Brave·Safari 는 "Copy as cURL" 에서 쿠키를 지운다. 그래서 "못 찾았다"는
     * 말만으로는 사용자가 무엇을 해야 할지 알 수 없다. 대안을 함께 알려 준다.
     */
    const looksLikeCurl = /^\s*curl\s/i.test(pasted.trim());
    return NextResponse.json(
      {
        error: looksLikeCurl
          ? '붙여넣은 cURL 에 쿠키가 없습니다. Brave·Safari 는 "Copy as cURL" 에서 쿠키를 지웁니다 ' +
            '—— 개발자도구 Application 탭 → Cookies → youtube.com 의 표를 전체 선택해 복사해 주세요.'
          : '쿠키를 찾지 못했습니다. 개발자도구 Application 탭 → Cookies → youtube.com 의 표를 ' +
            '전체 선택해 복사하거나, SAPISID 가 포함된 쿠키 문자열을 붙여넣어 주세요.',
      },
      {status: 400},
    );
  }

  const missing = missingCookies(cookie);
  if (missing.length) {
    return NextResponse.json({error: `필수 쿠키가 없습니다: ${missing.join(', ')}`}, {status: 400});
  }

  try {
    const data = await innertube('account/account_menu', {}, {cookie});
    const profile = parseProfile(data);
    if (!profile.isLoggedIn) {
      return NextResponse.json({error: '이 쿠키로는 로그인되지 않습니다.'}, {status: 400});
    }
    const saved = await saveCredentials(cookie);
    return NextResponse.json({status: 'signedIn', profile, savedAt: saved.savedAt});
  } catch (error) {
    return NextResponse.json(
      {error: `확인 실패: ${error instanceof Error ? error.message : '알 수 없음'}`},
      {status: 502},
    );
  }
}

/**
 * 로그아웃.
 *
 * 구글 로그인으로 들어왔으면 그 사람의 토큰만 지운다 —— 다른 방문자는 그대로다.
 * 쿠키 방식이면 서버 전체의 연결이 끊긴다.
 */
export async function DELETE(request: Request): Promise<NextResponse> {
  const sessionId = readRequestCookie(request, SESSION_COOKIE);

  if (sessionId) {
    await deleteUser(sessionId);
    return NextResponse.json(
      {status: 'signedOut', profile: EMPTY_PROFILE},
      {headers: {'Set-Cookie': clearCookie(SESSION_COOKIE)}},
    );
  }

  await clearCredentials();
  return NextResponse.json({status: 'signedOut', profile: EMPTY_PROFILE});
}
