import {UPSTREAM_TIMEOUT_MS} from '@/config';

import type {AudioStream, StreamResolver} from './stream';

/**
 * 오디오 중계의 상류(googlevideo) 쪽.
 *
 * 라우트 파일은 HTTP 메서드 말고는 내보낼 수 없어서, 시험할 수 있도록 여기 둔다.
 */

/** 상류 응답을 브라우저에 넘길 수 없을 때 돌려줄 것. */
export interface RelayFailure {
  status: number;
  message: string;
}

/**
 * googlevideo 에 요청을 연다. 닿지 못했으면 null.
 *
 * **첫 바이트(응답 헤더)까지만** 시간 제한을 건다. 그 뒤의 본문 스트리밍은 몇 시간짜리
 * 곡이라도 끊지 않는다. AbortSignal.timeout() 을 쓰면 안 되는 이유가 이것이다 ——
 * 그 신호는 본문을 읽는 도중에도 터져서 재생이 15초 만에 끊긴다.
 */
export async function openUpstream(
  url: string,
  range: string | null,
  timeoutMs: number = UPSTREAM_TIMEOUT_MS,
): Promise<Response | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      headers: range ? {Range: range} : {},
      cache: 'no-store',
      signal: controller.signal,
    });
  } catch {
    /* 시간 초과든 연결 실패든 —— 상류에 닿지 못했다. */
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 상류 응답이 실패면 무엇을 돌려줄지. 넘겨도 되면 null.
 *
 * 브라우저의 <audio> 는 이 본문을 읽지 않는다. 운영자가 서버 로그와 curl 로 이유를
 * 볼 수 있게 하려는 것이다.
 */
export function relayFailure(upstream: Response | null): RelayFailure | null {
  if (!upstream) {
    return {status: 504, message: '스트림 서버가 응답하지 않습니다.'};
  }
  if (upstream.ok) {
    return null;
  }
  if (upstream.status === 403) {
    /* 만료·IP 변경·플레이어 교체로 낡은 주소, 또는 PO 토큰을 요구하는 포맷이 받는 응답이다. */
    return {status: 502, message: 'YouTube 가 이 곡의 스트림을 거부했습니다.'};
  }
  return {status: 502, message: `스트림을 받지 못했습니다 (HTTP ${upstream.status}).`};
}

/** 다시 연 이유. 'unanswered' = 상류가 답하지 않았다, 'rejected' = 상류가 거부했다(403). */
export type RetryReason = 'unanswered' | 'rejected';

export interface OpenedAudio {
  stream: AudioStream;
  /** 상류 응답. 닿지 못했으면 null —— relayFailure 가 판정한다. */
  upstream: Response | null;
  /** 한 번 더 열었으면 그 이유. 처음에 열렸으면 null. 라우트가 로그에 남긴다. */
  retried: RetryReason | null;
}

/**
 * 곡의 바이트를 연다. 처음 연 것이 실패하면 **한 번만** 다시 연다 —— 사용자에게는
 * 기다림으로만 보인다(답이 없을 때는 시한 두 번, 최대 30초).
 *
 *   - 답이 없으면(시간 초과·연결 실패) **같은 주소로.** 실측: googlevideo 가 한 곡을 초당
 *     150–400KB 로 느리게 내주던 동안, 뒤쪽 구간 요청이 15초 넘게 응답 헤더를 주지 않은 적이
 *     있다. 곧이어 다시 연 요청은 2.2초 만에 206 을 받았다. 주소를 새로 풀어도 같은 배포
 *     서버로 가므로(실측, 8곡 모두) 다시 풀지는 않는다.
 *   - 거부되면(403) **새로 푼 주소로.** 기억해 둔 주소가 만료됐거나, 서버 IP 가 바뀌었거나,
 *     유튜브가 플레이어를 바꾼 경우다.
 *
 * 다시 연 결과는 무엇이든 그대로 돌려준다. 그래도 실패면 정말로 막힌 것이다.
 * 곡을 풀지 못하면(재생 불가 등) 예외가 그대로 올라간다.
 */
export async function openAudio(
  streams: StreamResolver,
  videoId: string,
  range: string | null,
  open: typeof openUpstream = openUpstream,
): Promise<OpenedAudio> {
  const stream = await streams.resolve(videoId);
  const upstream = await open(stream.url, range);
  if (!upstream) {
    return {stream, upstream: await open(stream.url, range), retried: 'unanswered'};
  }
  if (upstream.status !== 403) {
    return {stream, upstream, retried: null};
  }

  await upstream.body?.cancel();
  streams.forget(videoId);
  const fresh = await streams.resolve(videoId);
  return {stream: fresh, upstream: await open(fresh.url, range), retried: 'rejected'};
}
