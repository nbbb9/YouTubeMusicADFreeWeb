/**
 * @jest-environment node
 */
import {
  buildAuthHeader,
  extractCookie,
  missingCookies,
  readCookieValue,
} from '@/server/credentials';

describe('쿠키 추출', () => {
  /* 손으로 조립하라고 하면 거의 틀린다. 개발자도구 복사본을 그대로 받는다. */
  it('Copy as cURL 붙여넣기에서 쿠키만 뽑는다', () => {
    const pasted = [
      `curl 'https://www.youtube.com/youtubei/v1/browse' \\`,
      `  -H 'accept: */*' \\`,
      `  -H 'cookie: SID=aaa; HSID=bbb; SAPISID=ccc' \\`,
      `  -H 'user-agent: Mozilla/5.0'`,
    ].join('\n');

    expect(extractCookie(pasted)).toBe('SID=aaa; HSID=bbb; SAPISID=ccc');
  });

  it('쿠키 문자열을 그대로 줘도 받는다', () => {
    expect(extractCookie('SID=aaa; SAPISID=ccc')).toBe('SID=aaa; SAPISID=ccc');
  });

  it('cookie: 머리말이 붙어 있어도 떼어 낸다', () => {
    expect(extractCookie('cookie: SID=aaa')).toBe('SID=aaa');
  });

  it('여러 줄로 붙여 넣어도 한 줄로 만든다', () => {
    expect(extractCookie('SID=aaa;\n  SAPISID=ccc')).toBe('SID=aaa; SAPISID=ccc');
  });

  it('쿠키가 아니면 빈 값', () => {
    expect(extractCookie('안녕하세요')).toBe('');
    expect(extractCookie('   ')).toBe('');
  });
});

describe('필수 쿠키 확인', () => {
  /*
   * SAPISID 계열이 없으면 SAPISIDHASH 를 만들 수 없다 —— 인증 자체가 성립하지 않는다.
   * 저장하기 전에 걸러 내야, 나중에 "왜 목록이 비었지"로 헤매지 않는다.
   */
  it('SAPISID 가 없으면 집어낸다', () => {
    expect(missingCookies('SID=aaa; HSID=bbb')).toEqual(['SAPISID', '__Secure-3PAPISID']);
  });

  it('둘 중 하나라도 있으면 그것은 빠진 것이 아니다', () => {
    expect(missingCookies('SAPISID=ccc')).toEqual(['__Secure-3PAPISID']);
  });

  it('다 있으면 빈 목록', () => {
    expect(missingCookies('SAPISID=ccc; __Secure-3PAPISID=ddd')).toEqual([]);
  });
});

describe('쿠키 값 읽기', () => {
  it('이름이 정확히 맞는 것만 읽는다', () => {
    const cookie = 'SAPISID=real; __Secure-3PAPISID=other';
    expect(readCookieValue(cookie, 'SAPISID')).toBe('real');
    expect(readCookieValue(cookie, '__Secure-3PAPISID')).toBe('other');
    expect(readCookieValue(cookie, 'SID')).toBe('');
  });

  it('값에 = 가 들어 있어도 자르지 않는다', () => {
    expect(readCookieValue('TOKEN=a=b=c', 'TOKEN')).toBe('a=b=c');
  });
});

describe('SAPISIDHASH', () => {
  /*
   * 시계를 고정한다. 해시에 타임스탬프가 들어가므로, 두 호출이 초 경계를 넘으면
   * 값이 달라져 테스트가 가끔 깨진다 —— 구현이 아니라 시계 때문에.
   */
  beforeEach(() => {
    jest.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
  });
  afterEach(() => jest.restoreAllMocks());

  /* 유튜브 웹이 매 요청에 붙이는 값과 같은 모양이어야 한다. */
  it('SAPISIDHASH <ts>_<sha1> 모양이다', () => {
    const header = buildAuthHeader('SAPISID=secret', 'https://www.youtube.com');
    expect(header).toMatch(/^SAPISIDHASH \d{10}_[0-9a-f]{40}$/);
  });

  it('__Secure-3PAPISID 를 먼저 쓴다', () => {
    const both = buildAuthHeader(
      'SAPISID=wrong; __Secure-3PAPISID=right',
      'https://www.youtube.com',
    );
    const only = buildAuthHeader('__Secure-3PAPISID=right', 'https://www.youtube.com');
    expect(both).toBe(only);

    /* 반대쪽을 썼다면 값이 달라야 한다 —— 그래야 이 테스트가 뭔가를 지킨다. */
    const wrong = buildAuthHeader('SAPISID=wrong', 'https://www.youtube.com');
    expect(both).not.toBe(wrong);
  });

  it('쿠키가 없으면 헤더를 만들지 않는다', () => {
    expect(buildAuthHeader('SID=aaa', 'https://www.youtube.com')).toBe('');
  });
});
