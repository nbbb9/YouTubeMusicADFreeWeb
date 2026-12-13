import {EMPTY_PROFILE} from '@/config';
import {decideSessionStatus, profileForSession} from '@/features/auth/sessionPolicy';

describe('세션 판단 규칙', () => {
  it('아무 근거도 없으면 아직 확인 중이다', () => {
    expect(decideSessionStatus({timedOut: false})).toBe('checking');
  });

  /* 이 한 줄이 깜빡임의 유무를 가른다. 쿠키가 있는 동안은 결론을 미룬다. */
  it('세션이 있어도 서버 답이 없으면 아직 확인 중이다', () => {
    expect(decideSessionStatus({hasServerSession: true, timedOut: false})).toBe('checking');
  });

  it('서버의 결론이 최종심이다', () => {
    expect(
      decideSessionStatus({hasServerSession: true, serverVerdict: 'signedOut', timedOut: false}),
    ).toBe('signedOut');
    expect(
      decideSessionStatus({hasServerSession: false, serverVerdict: 'signedIn', timedOut: false}),
    ).toBe('signedIn');
  });

  /* 서버에 세션이 없다고 확인됐으면 기다릴 이유가 없다. */
  it('서버에 세션이 없으면 기다리지 않고 로그아웃으로 본다', () => {
    expect(decideSessionStatus({hasServerSession: false, timedOut: false})).toBe('signedOut');
  });

  /*
   * "못 물어봤다"와 "없다"는 다르다. 뭉치면 멀쩡히 연결된 서버를 두고
   * 설정 화면이 뜬다.
   */
  it('못 물어본 것은 없는 것과 다르다', () => {
    expect(decideSessionStatus({hasServerSession: undefined, timedOut: false})).toBe('checking');
  });

  describe('끝내 답이 없을 때', () => {
    it('세션이 있으면 들여보낸다', () => {
      expect(decideSessionStatus({hasServerSession: true, timedOut: true})).toBe('signedIn');
    });

    it('못 물어봤으면 설정 화면으로 보낸다', () => {
      expect(decideSessionStatus({timedOut: true})).toBe('signedOut');
    });
  });
});

describe('판정에 맞춘 프로필', () => {
  /*
   * 사용자가 본 깜빡임의 정체. 세션 확인은 끝났는데 계정 이름이 아직 안 와서
   * profile.isLoggedIn 이 false 로 남아 있던 그 순간이다.
   */
  it('로그인으로 판정났으면 이름이 없어도 로그인 상태다', () => {
    const profile = profileForSession({...EMPTY_PROFILE, name: ''}, 'signedIn');

    expect(profile.isLoggedIn).toBe(true);
    /* 모르는 것을 지어내지는 않는다. */
    expect(profile.name).toBe('');
  });

  it('이미 받은 이름과 사진은 그대로 둔다', () => {
    const source = {isLoggedIn: true, name: 'yt brave', avatarUrl: 'https://a/1.png'};

    expect(profileForSession(source, 'signedIn')).toEqual(source);
  });

  it('확인 중이거나 로그아웃이면 원본을 그대로 쓴다', () => {
    expect(profileForSession(EMPTY_PROFILE, 'checking')).toBe(EMPTY_PROFILE);
    expect(profileForSession(EMPTY_PROFILE, 'signedOut')).toBe(EMPTY_PROFILE);
  });
});
