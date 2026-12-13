import type {SessionStatus, SessionVerdict, UserProfile} from '@/types';

/**
 * 세션을 판단할 때 손에 쥔 근거들.
 *
 * undefined 는 "아직 모른다"이지 "아니다"가 아니다. 이 구분이 이 파일의 전부다.
 */
export interface SessionEvidence {
  /**
   * 서버가 유튜브 세션을 들고 있는가.
   *
   * undefined 면 확인할 수 없었다는 뜻이다(요청 실패 등). 그때는 근거로 쓰지
   * 않는다 —— "못 물어봤다"를 "없다"로 읽으면 멀쩡히 연결된 서버를 두고
   * 설정 화면을 띄운다.
   */
  hasServerSession?: boolean;
  /** 서버가 내린 결론. 확정됐을 때만 들어온다. */
  serverVerdict?: SessionVerdict;
  /** 서버의 답을 기다릴 만큼 기다렸는가. */
  timedOut: boolean;
}

/**
 * 근거를 모아 화면을 어디로 보낼지 정한다.
 *
 * 순서에 이유가 있다:
 *
 *  1. 서버의 결론이 최종심이다. 유튜브에 실제로 물어본 결과이기 때문이다.
 *  2. 서버에 세션이 없다고 확인됐으면 기다릴 것 없이 설정 화면으로 보낸다.
 *  3. 끝내 답이 없으면(서버가 느리거나 끊김) 세션 유무로 추정한다. 있는데
 *     설정 화면을 띄우면 멀쩡한 사용자를 쫓아내는 셈이라, 본 화면으로
 *     들여보내고 목록은 나중에 채우게 둔다.
 *  4. 그 밖에는 아직 모른다.
 */
export function decideSessionStatus(evidence: SessionEvidence): SessionStatus {
  if (evidence.serverVerdict) {
    return evidence.serverVerdict;
  }
  if (evidence.hasServerSession === false) {
    return 'signedOut';
  }
  if (evidence.timedOut) {
    return evidence.hasServerSession ? 'signedIn' : 'signedOut';
  }
  return 'checking';
}

/**
 * 판정에 맞춘 프로필.
 *
 * 세션 확인과 계정 이름이 같은 응답에서 오지만, 재조회 중에는 비어 있을 수 있다.
 * 그 사이 원본을 그대로 넘기면 헤더가 잠깐 "로그인이 필요합니다"를 보여 준다.
 *
 * 이름·사진은 손대지 않는다. 아직 모르는 것을 지어내지는 않는다.
 */
export function profileForSession(profile: UserProfile, status: SessionStatus): UserProfile {
  return status === 'signedIn' ? {...profile, isLoggedIn: true} : profile;
}
