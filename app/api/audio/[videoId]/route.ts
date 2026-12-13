import {audioStreams} from '@/server/playback';
import {openAudio, relayFailure} from '@/server/relay';
import {UnplayableError} from '@/server/stream';

export const dynamic = 'force-dynamic';

/**
 * 오디오 중계.
 *
 * 브라우저가 googlevideo.com 주소를 직접 받을 수 없어서 서버가 바이트를 흘려 준다.
 * 이유가 둘이다:
 *   1. 그 주소는 **요청한 IP 에 묶여 있다.** 서버가 받은 주소로 브라우저가 받으면 403.
 *   2. 수 시간이면 만료된다.
 *
 * 대신 이 앱의 모든 오디오 대역폭이 서버를 통과한다. 개인 서버로 몇 명이 듣는
 * 규모라면 문제없지만, 공개할 성질의 것은 아니다.
 *
 * Range 를 그대로 넘기는 것이 중요하다. 이게 없으면 브라우저가 탐색(seek)을 못 하고
 * <audio> 는 처음부터 다시 받는다.
 *
 * 탐색할 때마다 요청이 새로 오므로 주소는 잠시 기억해 다시 쓴다(stream.ts). 상류가 답하지
 * 않거나 거부하면 한 번 다시 연다(relay.ts 의 openAudio).
 */
export async function GET(
  request: Request,
  {params}: {params: Promise<{videoId: string}>},
): Promise<Response> {
  const {videoId} = await params;
  const range = request.headers.get('range');

  let opened;
  try {
    opened = await openAudio(audioStreams, videoId, range);
  } catch (error) {
    const message = error instanceof Error ? error.message : '재생할 수 없습니다.';
    return new Response(message, {status: error instanceof UnplayableError ? 422 : 502});
  }
  const {stream, upstream, retried} = opened;
  if (retried) {
    /* 얼마나 자주 일어나는지 운영자가 볼 수 있게. 다시 연 결과는 아래에서 따로 남는다. */
    const why = retried === 'unanswered' ? '상류가 답하지 않아' : '상류가 거부해 주소를 새로 풀어';
    console.info(`[audio] ${videoId} ${why} 한 번 더 열었습니다 (range=${range ?? '-'})`);
  }

  const failure = relayFailure(upstream);
  if (failure || !upstream) {
    const {status, message} = failure ?? {status: 504, message: ''};
    /* 운영자가 이유를 볼 수 있게. 스트림 주소는 남기지 않는다 —— 서버 IP 에 묶인 서명이 들어 있다. */
    console.warn(`[audio] ${videoId} ${status} ${message} (range=${range ?? '-'})`);
    await upstream?.body?.cancel();
    return new Response(message, {status});
  }

  const headers = new Headers();
  headers.set('Content-Type', stream.mimeType);
  headers.set('Accept-Ranges', 'bytes');
  /* 길이·구간 정보를 그대로 넘겨야 브라우저가 탐색 막대를 그린다. */
  for (const name of ['content-length', 'content-range']) {
    const value = upstream.headers.get(name);
    if (value) {
      headers.set(name, value);
    }
  }
  /* 사적인 내용이다. 중간 캐시에 남기지 않는다. */
  headers.set('Cache-Control', 'private, no-store');

  return new Response(upstream.body, {status: upstream.status, headers});
}
