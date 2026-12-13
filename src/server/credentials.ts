import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile, unlink} from 'node:fs/promises';
import path from 'node:path';

/**
 * 서버가 보관하는 유튜브 세션.
 *
 * ⚠️ 이 파일에는 구글 세션 쿠키가 평문으로 들어간다. 이 파일을 읽을 수 있는 사람은
 * 계정을 쓸 수 있다. 저장소에 커밋하지 말고, 서버 권한을 좁게 두어야 한다.
 *
 * 앱 버전에서는 WebView 의 CookieManager 가 이 역할을 했다. 웹에서는 브라우저가
 * youtube.com 쿠키를 우리에게 줄 수 없으므로(동일 출처 정책), 서버가 들고 있는다.
 */
export interface YoutubeCredentials {
  /** 요청에 그대로 실을 Cookie 헤더 값. */
  cookie: string;
  /** 저장한 시각(ISO). 화면에 보여 주는 용도. */
  savedAt: string;
}

const DATA_DIR = process.env.YTM_DATA_DIR ?? path.join(process.cwd(), '.data');
const FILE = path.join(DATA_DIR, 'session.json');

/** 세션 식별에 꼭 필요한 쿠키들. 하나라도 없으면 인증이 성립하지 않는다. */
const REQUIRED = ['SAPISID', '__Secure-3PAPISID'];

/**
 * 붙여 넣은 값에서 Cookie 헤더를 뽑는다.
 *
 * 받아야 하는 모양이 생각보다 많다. 크롬은 버전·운영체제마다 다르게 내보낸다:
 *
 *   -H 'cookie: SID=...'      헤더로 (예전 크롬)
 *   -H $'cookie: SID=...'     값에 특수문자가 있을 때 ANSI-C 인용
 *   -b 'SID=...'              **최신 크롬. cookie: 접두사가 없다**
 *   -H ^"cookie: SID=...^"    윈도우 cmd
 *   SID=...; SAPISID=...      쿠키 문자열만 직접
 *
 * 그래서 형식을 하나씩 맞추는 대신 **쿠키 뭉치처럼 보이는 인용 문자열을 찾는다.**
 * 우리가 필요한 이름(SAPISID 계열)이 들어 있는 것이 곧 쿠키 뭉치다.
 * 형식이 또 바뀌어도 이 방식은 견딘다.
 */
export function extractCookie(pasted: string): string {
  /* 윈도우 크롬(cmd)은 따옴표를 ^ 로 탈출시킨다: -H ^"cookie: ...^" */
  const text = pasted.trim().replace(/\^(["^])/g, '$1');
  if (!text) {
    return '';
  }

  if (!/^\s*curl\s/i.test(text)) {
    /* 개발자도구 Application 탭의 쿠키 표를 그대로 붙여 넣은 경우. */
    const fromTable = fromCookieTable(text);
    if (fromTable) {
      return fromTable;
    }
    /* 쿠키 문자열을 직접 준 경우. */
    return text.includes('=') ? normalize(text.replace(/^cookie:\s*/i, '')) : '';
  }

  /*
   * 인용된 인자를 전부 꺼내 본다. -H / -b 중 무엇에 붙었는지, cookie: 접두사가
   * 있는지는 보지 않는다 —— 내용으로 판단한다.
   */
  for (const candidate of quotedArguments(text)) {
    const value = normalize(unescapeAnsiC(candidate).replace(/^cookie:\s*/i, ''));
    if (looksLikeCookieJar(value)) {
      return value;
    }
  }
  return '';
}

/**
 * 개발자도구 Application 탭의 쿠키 표를 붙여 넣은 것을 읽는다.
 *
 * 줄마다 `이름<탭>값<탭>도메인<탭>…` 꼴이다. 이 길이 필요한 이유:
 * **Brave 는 "Copy as cURL" 에서 쿠키를 지운다.** 그래도 이 표에는 HttpOnly 까지
 * 전부 보이므로, 어떤 브라우저에서든 통하는 방법이 된다.
 */
function fromCookieTable(text: string): string {
  const pairs: string[] = [];

  for (const line of text.split('\n')) {
    const cells = line.split('\t');
    if (cells.length < 2) {
      continue;
    }
    const name = cells[0].trim();
    const value = cells[1].trim();
    /* 표의 머리글 줄과 빈 줄을 거른다. 쿠키 이름에 공백은 올 수 없다. */
    if (!name || !value || /\s/.test(name) || name.toLowerCase() === 'name') {
      continue;
    }
    pairs.push(`${name}=${value}`);
  }

  const cookie = pairs.join('; ');
  return looksLikeCookieJar(cookie) ? cookie : '';
}

/** `'...'`, `"..."`, `$'...'` 안의 내용을 순서대로 꺼낸다. */
function quotedArguments(text: string): string[] {
  const out: string[] = [];
  const pattern = /\$?(['"])([\s\S]*?)\1/g;
  let match = pattern.exec(text);
  while (match) {
    out.push(match[2]);
    match = pattern.exec(text);
  }
  return out;
}

/**
 * 쿠키 뭉치인가.
 *
 * 우리가 인증에 쓰는 이름이 들어 있어야 한다. 이 검사가 없으면 User-Agent 처럼
 * '=' 를 품은 다른 헤더를 쿠키로 착각한다.
 */
function looksLikeCookieJar(value: string): boolean {
  return /(?:^|[;\s])(?:SAPISID|__Secure-3PAPISID)=/.test(value);
}

/** ANSI-C 인용 안의 이스케이프를 되돌린다. */
function unescapeAnsiC(value: string): string {
  return value.replace(/\\(['"\\])/g, '$1');
}

/** 줄바꿈과 셸 줄잇기 기호를 지우고 한 줄로 만든다. */
function normalize(value: string): string {
  return value
    .replace(/[\\^]\s*\n/g, ' ')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** 필요한 쿠키가 다 들어 있는가. 없는 이름을 돌려준다. */
export function missingCookies(cookie: string): string[] {
  const names = new Set(
    cookie
      .split(';')
      .map(pair => pair.split('=')[0]?.trim())
      .filter(Boolean) as string[],
  );
  return REQUIRED.filter(name => !names.has(name));
}

export function readCookieValue(cookie: string, name: string): string {
  for (const pair of cookie.split(';')) {
    const [key, ...rest] = pair.split('=');
    if (key?.trim() === name) {
      return rest.join('=').trim();
    }
  }
  return '';
}

/**
 * 유튜브 웹 클라이언트가 매 요청에 붙이는 인증 헤더를 똑같이 만든다.
 *
 *   SAPISIDHASH <ts>_<SHA1(ts + " " + SAPISID + " " + origin)>
 *
 * 앱 버전에서는 WebView 안의 스크립트가 WebCrypto 로 계산했다. 서버에서는
 * node:crypto 로 같은 값을 만든다 —— 알고리즘은 동일하다.
 */
export function buildAuthHeader(cookie: string, origin: string): string {
  const sapisid =
    readCookieValue(cookie, '__Secure-3PAPISID') || readCookieValue(cookie, 'SAPISID');
  if (!sapisid) {
    return '';
  }
  const timestamp = Math.floor(Date.now() / 1000);
  const digest = createHash('sha1').update(`${timestamp} ${sapisid} ${origin}`).digest('hex');
  return `SAPISIDHASH ${timestamp}_${digest}`;
}

export async function readCredentials(): Promise<YoutubeCredentials | null> {
  try {
    const raw = await readFile(FILE, 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof (parsed as YoutubeCredentials).cookie === 'string'
    ) {
      return parsed as YoutubeCredentials;
    }
  } catch {
    /* 없거나 깨졌으면 설정되지 않은 것으로 본다. */
  }
  return null;
}

export async function saveCredentials(cookie: string): Promise<YoutubeCredentials> {
  const credentials: YoutubeCredentials = {cookie, savedAt: new Date().toISOString()};
  await mkdir(DATA_DIR, {recursive: true});
  /* 소유자만 읽게 한다. 같은 서버의 다른 사용자에게 노출되지 않도록. */
  await writeFile(FILE, JSON.stringify(credentials, null, 2), {mode: 0o600});
  return credentials;
}

export async function clearCredentials(): Promise<void> {
  try {
    await unlink(FILE);
  } catch {
    /* 이미 없으면 할 일이 없다. */
  }
}
