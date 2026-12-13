/**
 * 요청마다 시간 제한을 거는 fetch.
 *
 * youtubei.js 는 세션을 만들 때, 플레이어 코드를 받을 때, 곡 정보를 물을 때 모두 넘겨받은
 * fetch 하나로 요청한다. 제한이 없으면 YouTube 가 침묵할 때 Node 의 기본값(헤더 300초)까지
 * 붙잡혀 있고, 그동안 화면은 "준비 중"이다(UPSTREAM_TIMEOUT_MS).
 *
 * 본문까지 포함한 시간이다 —— 곡 정보 JSON 과 플레이어 코드(수 MB)만 오가는 길이라 괜찮다.
 * 오디오 스트림에는 쓰면 안 된다. 그쪽은 첫 바이트까지만 잰다(relay.ts 의 openUpstream).
 */
export function timedFetch(
  timeoutMs: number,
  fetchImpl: typeof fetch = (input, init) => fetch(input, init),
): typeof fetch {
  return (input, init) => {
    /* 부른 쪽이 건 취소 신호도 살린다. Request 로 넘어오면 신호는 그 안에 있다. */
    const callerSignal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    const timeout = AbortSignal.timeout(timeoutMs);
    return fetchImpl(input, {
      ...init,
      signal: callerSignal ? AbortSignal.any([callerSignal, timeout]) : timeout,
    });
  };
}
