import vm from 'node:vm';

import {DECIPHER_TIMEOUT_MS} from '@/config';

/**
 * 유튜브 플레이어에서 뽑아 온 해독 스크립트를 돌린다.
 *
 * 스트림 주소의 `n` 값은 플레이어 코드로 바꿔야 받힌다 —— 원본 주소는 403 이다(실측).
 * youtubei.js 가 플레이어 코드에서 그 함수만 잘라 넘겨주고, 실행은 우리에게 맡긴다.
 *
 * 남이 준 코드이므로 서버의 것을 보여 주지 않는다:
 *   - **새 컨텍스트**에서 돈다. require·process·서버 전역이 없다.
 *   - 그 컨텍스트의 전역은 **프로토타입이 없는 객체**다. 평범한 `{}` 를 주면
 *     `this.constructor.constructor('return process')()` 로 서버 쪽 Function 에 닿는다.
 *   - **시간 제한**이 있다. 무한 루프가 와도 서버가 묶이지 않는다.
 * vm 은 완전한 보안 경계가 아니다(Node 문서). 상대가 유튜브 자신이라 이 정도로 둔다.
 *
 * 스크립트는 최상위 `return` 으로 끝나게 만들어져 있어 함수로 감싸야 돈다.
 */
export function runPlayerScript(source: string, timeoutMs: number = DECIPHER_TIMEOUT_MS): unknown {
  return vm.runInNewContext(`(function () {\n${source}\n})()`, Object.create(null), {
    timeout: timeoutMs,
  });
}
