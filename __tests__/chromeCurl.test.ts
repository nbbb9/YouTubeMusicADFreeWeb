/**
 * @jest-environment node
 */
import {extractCookie, missingCookies} from '@/server/credentials';

/** 크롬이 실제로 내보내는 모양들. */
const PLAIN = `curl 'https://www.youtube.com/youtubei/v1/browse' \\
  -H 'accept: */*' \\
  -H 'cookie: SID=aaa; SAPISID=bbb; __Secure-3PAPISID=ccc' \\
  --data-raw '{}'`;

/* 값에 특수문자가 있으면 크롬은 ANSI-C 인용($'...')을 쓴다. */
const DOLLAR = `curl 'https://www.youtube.com/youtubei/v1/browse' \\
  -H $'accept: */*' \\
  -H $'cookie: SID=aaa; SAPISID=bbb; __Secure-3PAPISID=ccc' \\
  --data-raw $'{}'`;

/* 윈도우 크롬은 cmd 형식으로 내보낸다 —— 큰따옴표에 ^ 줄잇기. */
const WINDOWS = `curl ^"https://www.youtube.com/youtubei/v1/browse^" ^
  -H ^"cookie: SID=aaa; SAPISID=bbb; __Secure-3PAPISID=ccc^" ^
  --data-raw ^"{}^"`;

describe('크롬 cURL 변형', () => {
  it('평범한 작은따옴표', () => {
    expect(extractCookie(PLAIN)).toBe('SID=aaa; SAPISID=bbb; __Secure-3PAPISID=ccc');
  });

  it("ANSI-C 인용($'...')", () => {
    expect(extractCookie(DOLLAR)).toBe('SID=aaa; SAPISID=bbb; __Secure-3PAPISID=ccc');
  });

  it('윈도우 cmd 형식', () => {
    expect(extractCookie(WINDOWS)).toContain('SAPISID=bbb');
    expect(extractCookie(WINDOWS)).not.toContain('curl');
  });

  /*
   * 여기가 핵심이었다. cookie 헤더를 못 찾았는데 폴백으로 흘리면 **명령문 전체가
   * 쿠키인 양** 유튜브로 나간다. 조용히 틀린 값을 보내느니 못 찾았다고 해야 한다.
   */
  /*
   * 샘플에 '=' 가 반드시 있어야 폴백 분기를 실제로 지난다. 진짜 cURL 은 주소의
   * 쿼리스트링이나 --data-raw 때문에 언제나 '=' 를 품고 있다.
   */
  it('cURL 인데 cookie 헤더가 없으면 빈 값', () => {
    const noCookie = `curl 'https://www.youtube.com/youtubei/v1/browse?key=AIza&prettyPrint=false' \\
  -H 'accept: */*' \\
  --data-raw '{"context":{"client":{"clientName":"WEB"}}}'`;

    expect(noCookie).toContain('=');
    expect(extractCookie(noCookie)).toBe('');
  });

  it('추출한 값에 명령문 조각이 섞이지 않는다', () => {
    for (const sample of [PLAIN, DOLLAR, WINDOWS]) {
      const cookie = extractCookie(sample);
      expect(cookie).not.toContain('curl');
      expect(cookie).not.toContain('-H');
      expect(missingCookies(cookie)).toEqual([]);
    }
  });
});
