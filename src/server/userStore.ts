import {randomBytes} from 'node:crypto';
import {mkdir, readFile, unlink, writeFile} from 'node:fs/promises';
import path from 'node:path';

import type {TokenSet} from './oauth';

/**
 * 구글 로그인으로 들어온 사용자 한 명.
 *
 * 쿠키 방식과 달리 **사람마다 따로** 보관한다. 친구들이 각자 자기 재생목록을 본다.
 *
 * 저장하는 것은 범위가 제한된 토큰이다(youtube.readonly). 계정 쿠키와 달리
 * 이것이 새어도 상대가 할 수 있는 일은 "내 재생목록 읽기"뿐이다.
 */
export interface StoredUser {
  refreshToken: string;
  accessToken: string;
  expiresAt: number;
  savedAt: string;
}

/** 우리 도메인에 심는 세션 쿠키 이름. 유튜브 쿠키와는 아무 상관이 없다. */
export const SESSION_COOKIE = 'ytm_session';
/** 로그인 왕복 동안만 쓰이는 임시 쿠키. */
export const PENDING_COOKIE = 'ytm_oauth';

const DATA_DIR = process.env.YTM_DATA_DIR ?? path.join(process.cwd(), '.data');
const USERS_DIR = path.join(DATA_DIR, 'users');

/** 파일 이름이 되므로 경로를 벗어날 수 없는 글자만 허용한다. */
const SAFE_ID = /^[A-Za-z0-9_-]{16,64}$/;

export function createSessionId(): string {
  return randomBytes(24).toString('base64url');
}

function fileFor(sessionId: string): string | null {
  return SAFE_ID.test(sessionId) ? path.join(USERS_DIR, `${sessionId}.json`) : null;
}

export async function readUser(sessionId: string): Promise<StoredUser | null> {
  const file = fileFor(sessionId);
  if (!file) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(await readFile(file, 'utf8'));
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof (parsed as StoredUser).refreshToken === 'string'
    ) {
      return parsed as StoredUser;
    }
  } catch {
    /* 없거나 깨졌으면 로그인하지 않은 것으로 본다. */
  }
  return null;
}

export async function saveUser(sessionId: string, tokens: TokenSet): Promise<void> {
  const file = fileFor(sessionId);
  if (!file) {
    return;
  }
  const existing = await readUser(sessionId);
  const user: StoredUser = {
    /* 갱신 응답에는 refresh token 이 없다. 그때는 갖고 있던 것을 유지한다. */
    refreshToken: tokens.refreshToken || existing?.refreshToken || '',
    accessToken: tokens.accessToken,
    expiresAt: tokens.expiresAt,
    savedAt: existing?.savedAt ?? new Date().toISOString(),
  };
  await mkdir(USERS_DIR, {recursive: true});
  await writeFile(file, JSON.stringify(user, null, 2), {mode: 0o600});
}

export async function deleteUser(sessionId: string): Promise<void> {
  const file = fileFor(sessionId);
  if (!file) {
    return;
  }
  try {
    await unlink(file);
  } catch {
    /* 이미 없으면 할 일이 없다. */
  }
}

/** 세션 쿠키를 심는 Set-Cookie 값. HttpOnly 라 자바스크립트가 읽을 수 없다. */
export function sessionCookie(value: string, maxAgeSeconds: number, secure: boolean): string {
  const parts = [
    `${SESSION_COOKIE}=${value}`,
    'Path=/',
    'HttpOnly',
    /*
     * Lax 여야 한다. 구글에서 돌아오는 리다이렉트는 외부 사이트가 보낸 이동이라,
     * Strict 면 그 요청에 쿠키가 실리지 않아 로그인이 끝나자마자 풀린다.
     */
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (secure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function pendingCookie(value: string, secure: boolean): string {
  const parts = [`${PENDING_COOKIE}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=600'];
  if (secure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function clearCookie(name: string): string {
  return `${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

/** 요청에서 쿠키 하나를 읽는다. */
export function readRequestCookie(request: Request, name: string): string {
  const header = request.headers.get('cookie') ?? '';
  for (const pair of header.split(';')) {
    const index = pair.indexOf('=');
    if (index > 0 && pair.slice(0, index).trim() === name) {
      return pair.slice(index + 1).trim();
    }
  }
  return '';
}
