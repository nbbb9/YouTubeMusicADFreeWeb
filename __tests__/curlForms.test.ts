/**
 * @jest-environment node
 */
import {extractCookie} from '@/server/credentials';

/* 크롬 최신 버전은 쿠키를 -b 로 내보낸다. cookie: 접두사가 없다. */
const DASH_B = `curl 'https://www.youtube.com/youtubei/v1/guide' \\
  -H 'accept: */*' \\
  -b 'SID=aaa; SAPISID=bbb; __Secure-3PAPISID=ccc' \\
  -H 'sec-ch-ua-arch: "arm"'`;

/* User-Agent 처럼 '=' 를 품은 헤더가 섞여 있어도 쿠키로 착각하면 안 된다. */
const NOISY = `curl 'https://www.youtube.com/youtubei/v1/guide?key=AIza&prettyPrint=false' \\
  -H 'sec-ch-ua-arch: "arm"' \\
  -H 'User-Agent: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36' \\
  -b 'VISITOR_INFO1_LIVE=xx; SID=aaa; SAPISID=bbb; __Secure-3PAPISID=ccc' \\
  -H 'sec-ch-ua-platform-version: "27.2.1"'`;

describe('크롬이 내보내는 쿠키 형식', () => {
  it('-b 바로 값 (접두사 없음) — 최신 크롬', () => {
    expect(extractCookie(DASH_B)).toBe('SID=aaa; SAPISID=bbb; __Secure-3PAPISID=ccc');
  });

  it('다른 헤더가 잔뜩 섞여 있어도 쿠키 뭉치만 고른다', () => {
    const cookie = extractCookie(NOISY);
    expect(cookie).toContain('SAPISID=bbb');
    expect(cookie).not.toContain('Mozilla');
    expect(cookie).not.toContain('sec-ch-ua');
  });

  /*
   * 쿠키가 아예 없는 요청을 복사했을 수 있다(이미지·폰트 등 다른 도메인).
   * 그때는 '찾았다'고 하면 안 된다.
   */
  it('쿠키 없는 cURL 은 빈 값', () => {
    const noCookie = `curl 'https://i.ytimg.com/vi/abc/hq.jpg?v=1' -H 'accept: image/*'`;
    expect(extractCookie(noCookie)).toBe('');
  });

  /* SAPISID 가 없는 쿠키는 인증에 못 쓴다 —— 찾은 척하면 나중에 더 헷갈린다. */
  it('SAPISID 계열이 없는 쿠키 뭉치는 고르지 않는다', () => {
    const weak = `curl 'https://www.youtube.com/' -b 'VISITOR_INFO1_LIVE=xx; YSC=yy'`;
    expect(extractCookie(weak)).toBe('');
  });
});

/**
 * Brave 는 "Copy as cURL" 에서 쿠키를 지운다. 그래서 개발자도구 Application 탭의
 * 쿠키 표를 그대로 붙여 넣는 길을 열어 두었다 —— 어느 브라우저에서나 통한다.
 */
describe('쿠키 표 붙여넣기', () => {
  const TABLE = [
    'Name\tValue\tDomain\tPath\tExpires\tSize\tHttpOnly\tSecure',
    'SID\tg.a000abc\t.youtube.com\t/\t2027-01-01\t120\t\t✓',
    '__Secure-3PAPISID\tzzz111\t.youtube.com\t/\t2027-01-01\t60\t\t✓',
    'SAPISID\tyyy222\t.youtube.com\t/\t2027-01-01\t60\t\t✓',
  ].join('\n');

  it('표를 쿠키 문자열로 바꾼다', () => {
    const cookie = extractCookie(TABLE);
    expect(cookie).toContain('SID=g.a000abc');
    expect(cookie).toContain('SAPISID=yyy222');
    expect(cookie).toContain('__Secure-3PAPISID=zzz111');
  });

  it('머리글 줄은 쿠키로 넣지 않는다', () => {
    expect(extractCookie(TABLE)).not.toContain('Name=Value');
  });

  /* 도메인·만료일 같은 나머지 칸이 값에 섞이면 안 된다. */
  it('두 번째 칸까지만 쓴다', () => {
    expect(extractCookie(TABLE)).not.toContain('.youtube.com');
    expect(extractCookie(TABLE)).not.toContain('2027');
  });

  it('SAPISID 계열이 없는 표는 받지 않는다', () => {
    const weak = 'VISITOR_INFO1_LIVE\txx\t.youtube.com\n YSC\tyy\t.youtube.com';
    expect(extractCookie(weak)).toBe('');
  });
});

/* Brave 가 쿠키를 지운 cURL —— 쿠키가 하나도 없다. */
describe('쿠키가 제거된 cURL', () => {
  const BRAVE = `curl --url 'https://www.youtube.com/' \\
  -H 'Accept: text/html,application/xhtml+xml' \\
  -H 'sec-ch-ua: "Chromium";v="158", "Not.A/Brand";v="24", "Brave";v="158"' \\
  -H 'sec-ch-ua-platform: "macOS"'`;

  it('찾은 척하지 않는다', () => {
    expect(extractCookie(BRAVE)).toBe('');
  });
});
