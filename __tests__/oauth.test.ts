/**
 * @jest-environment node
 */
import {buildAuthUrl, createPendingAuth, readOauthConfig} from '@/server/oauth';
import {formatIsoDuration} from '@/server/dataApi';

describe('OAuth 설정', () => {
  const env = {...process.env};
  afterEach(() => {
    process.env = {...env};
  });

  /* 설정 전에도 앱이 동작해야 한다. 여기서 던지면 쿠키 방식까지 막힌다. */
  it('설정이 없으면 null 을 돌려준다', () => {
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    expect(readOauthConfig('https://example.com')).toBeNull();
  });

  it('둘 중 하나만 있으면 쓰지 않는다', () => {
    process.env.GOOGLE_CLIENT_ID = 'id';
    delete process.env.GOOGLE_CLIENT_SECRET;
    expect(readOauthConfig('https://example.com')).toBeNull();
  });

  it('돌아올 주소는 요청 origin 에서 만든다', () => {
    process.env.GOOGLE_CLIENT_ID = 'id';
    process.env.GOOGLE_CLIENT_SECRET = 'secret';
    delete process.env.GOOGLE_REDIRECT_URI;

    expect(readOauthConfig('https://music.example.com')?.redirectUri).toBe(
      'https://music.example.com/api/auth/google/callback',
    );
  });

  /* 리버스 프록시 뒤에서는 요청 origin 이 바깥 주소와 다르다. */
  it('환경변수로 돌아올 주소를 덮어쓸 수 있다', () => {
    process.env.GOOGLE_CLIENT_ID = 'id';
    process.env.GOOGLE_CLIENT_SECRET = 'secret';
    process.env.GOOGLE_REDIRECT_URI = 'https://bakkat.example.com/api/auth/google/callback';

    expect(readOauthConfig('http://localhost:3000')?.redirectUri).toBe(
      'https://bakkat.example.com/api/auth/google/callback',
    );
  });
});

describe('로그인 주소', () => {
  const config = {
    clientId: 'my-id',
    clientSecret: 'my-secret',
    redirectUri: 'https://example.com/api/auth/google/callback',
  };

  it('필요한 것만 요청한다', () => {
    const url = new URL(buildAuthUrl(config, createPendingAuth()));

    /* 재생목록을 읽기만 한다. 더 넓은 권한을 달라고 하지 않는다. */
    expect(url.searchParams.get('scope')).toBe('https://www.googleapis.com/auth/youtube.readonly');
    expect(url.searchParams.get('client_id')).toBe('my-id');
    expect(url.searchParams.get('response_type')).toBe('code');
  });

  /* 비밀은 절대 주소에 실리지 않는다. 주소는 브라우저와 로그에 남는다. */
  it('클라이언트 시크릿을 주소에 넣지 않는다', () => {
    expect(buildAuthUrl(config, createPendingAuth())).not.toContain('my-secret');
  });

  /* 서버가 사용자 없이 갱신하려면 refresh token 이 있어야 한다. */
  it('offline 접근과 동의를 요청한다', () => {
    const url = new URL(buildAuthUrl(config, createPendingAuth()));
    expect(url.searchParams.get('access_type')).toBe('offline');
    expect(url.searchParams.get('prompt')).toBe('consent');
  });

  it('PKCE 는 평문 검증자가 아니라 해시를 보낸다', () => {
    const pending = createPendingAuth();
    const url = new URL(buildAuthUrl(config, pending));

    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('code_challenge')).not.toBe(pending.verifier);
    expect(url.searchParams.get('code_challenge')).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  /* 매번 달라야 한다. 같으면 재사용 공격을 막지 못한다. */
  it('state 와 검증자는 호출마다 다르다', () => {
    const a = createPendingAuth();
    const b = createPendingAuth();
    expect(a.state).not.toBe(b.state);
    expect(a.verifier).not.toBe(b.verifier);
  });
});

describe('재생 시간 서식', () => {
  it('ISO 8601 기간을 사람이 읽는 꼴로 바꾼다', () => {
    expect(formatIsoDuration('PT3M21S')).toBe('3:21');
    expect(formatIsoDuration('PT45S')).toBe('0:45');
    expect(formatIsoDuration('PT1H2M3S')).toBe('1:02:03');
  });

  it('시간이 있으면 분을 두 자리로 맞춘다', () => {
    expect(formatIsoDuration('PT2H5M0S')).toBe('2:05:00');
  });

  it('모르는 모양이면 빈 값', () => {
    expect(formatIsoDuration('이상한값')).toBe('');
    expect(formatIsoDuration('')).toBe('');
  });
});
