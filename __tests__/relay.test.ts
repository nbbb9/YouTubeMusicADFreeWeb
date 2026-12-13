/**
 * @jest-environment node
 */
import {openAudio, openUpstream, relayFailure} from '@/server/relay';
import {UnplayableError} from '@/server/stream';
import type {AudioStream, StreamResolver} from '@/server/stream';

/**
 * 오디오 중계의 상류 쪽.
 *
 * 지켜야 할 것 둘: 상류가 침묵하면 **기다림이 끝나야** 하고, 상류가 답한 뒤에는
 * **몇 시간짜리 스트리밍도 끊기면 안 된다.**
 */

function fakeFetch(impl: (url: string, init: RequestInit) => Promise<Response>) {
  const mock = jest.fn((input: RequestInfo | URL, init?: RequestInit) => impl(String(input), init ?? {}));
  global.fetch = mock as unknown as typeof fetch;
  return mock;
}

/** signal 이 끊기면 실제 fetch 처럼 거부한다. */
const neverAnswers = (_url: string, init: RequestInit) =>
  new Promise<Response>((_resolve, reject) => {
    init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
  });

const realFetch = global.fetch;
afterEach(() => {
  global.fetch = realFetch;
});

describe('openUpstream', () => {
  it('상류가 침묵하면 시한 뒤 null —— 무한 대기하지 않는다', async () => {
    fakeFetch(neverAnswers);
    await expect(openUpstream('https://gv.test/a', null, 20)).resolves.toBeNull();
  });

  it('응답 헤더가 온 뒤에는 시한이 지나도 본문을 끝까지 읽는다', async () => {
    /* 본문이 시한(20ms)보다 늦게(60ms) 흘러나온다. 시한이 본문까지 걸려 있으면 여기서 끊긴다. */
    fakeFetch(
      async (_url, init) =>
        new Response(
          new ReadableStream<Uint8Array>({
            start(controller) {
              init.signal?.addEventListener('abort', () =>
                controller.error(new DOMException('aborted', 'AbortError')),
              );
              setTimeout(() => {
                controller.enqueue(new TextEncoder().encode('audio-bytes'));
                controller.close();
              }, 60);
            },
          }),
          {status: 206},
        ),
    );

    const upstream = await openUpstream('https://gv.test/a', 'bytes=0-', 20);
    expect(upstream?.status).toBe(206);
    await expect(upstream?.text()).resolves.toBe('audio-bytes');
  });

  it('브라우저의 Range 를 그대로 넘기고, 없으면 붙이지 않는다', async () => {
    const mock = fakeFetch(async () => new Response('', {status: 200}));

    await openUpstream('https://gv.test/a', 'bytes=100-', 1000);
    await openUpstream('https://gv.test/a', null, 1000);

    expect(mock.mock.calls[0][1]?.headers).toEqual({Range: 'bytes=100-'});
    expect(mock.mock.calls[1][1]?.headers).toEqual({});
  });

  it('연결 자체가 실패해도 던지지 않고 null', async () => {
    fakeFetch(() => Promise.reject(new TypeError('fetch failed')));
    await expect(openUpstream('https://gv.test/a', null, 1000)).resolves.toBeNull();
  });
});

describe('relayFailure', () => {
  it('닿지 못했으면 504', () => {
    expect(relayFailure(null)?.status).toBe(504);
  });

  it('200·206 은 넘긴다', () => {
    expect(relayFailure(new Response('', {status: 200}))).toBeNull();
    expect(relayFailure(new Response('', {status: 206}))).toBeNull();
  });

  it('403 은 YouTube 의 거부로 구분해서 말한다', () => {
    const failure = relayFailure(new Response('', {status: 403}));
    expect(failure?.status).toBe(502);
    expect(failure?.message).toContain('거부');
  });

  it('그 밖의 실패는 상태 코드를 담아 502', () => {
    expect(relayFailure(new Response('', {status: 500}))).toEqual({
      status: 502,
      message: expect.stringContaining('500'),
    });
  });
});

describe('openAudio', () => {
  const stream = (url: string): AudioStream => ({
    videoId: 'v1',
    title: '',
    artist: '',
    coverUrl: '',
    durationSeconds: 0,
    url,
    mimeType: 'video/mp4',
    bitrate: 0,
  });

  /** 부를 때마다 다음 주소를 내주는 가짜. */
  function resolverOf(...urls: string[]) {
    const resolve = jest.fn(async () => stream(urls.shift() ?? 'https://gv.test/none'));
    const forget = jest.fn();
    return {streams: {resolve, forget} as StreamResolver, resolve, forget};
  }

  it('거부되지 않으면 그대로 연다 —— 다시 풀지 않는다', async () => {
    const {streams, resolve, forget} = resolverOf('https://gv.test/a');
    const open = jest.fn(async () => new Response('', {status: 206}));

    const opened = await openAudio(streams, 'v1', 'bytes=0-', open);

    expect(opened.upstream?.status).toBe(206);
    expect(opened.retried).toBeNull();
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith('https://gv.test/a', 'bytes=0-');
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(forget).not.toHaveBeenCalled();
  });

  it('기억해 둔 주소가 거부되면 잊고, 새로 풀어, 같은 범위로 다시 연다', async () => {
    const {streams, forget} = resolverOf('https://gv.test/stale', 'https://gv.test/fresh');
    let cancelled = false;
    const open = jest.fn(async (url: string) =>
      url.endsWith('stale')
        ? new Response(new ReadableStream({cancel: () => void (cancelled = true)}), {status: 403})
        : new Response('', {status: 206}),
    );

    const opened = await openAudio(streams, 'v1', 'bytes=100-', open);

    expect(opened.upstream?.status).toBe(206);
    expect(opened.retried).toBe('rejected');
    expect(opened.stream.url).toBe('https://gv.test/fresh');
    expect(forget).toHaveBeenCalledWith('v1');
    expect(open).toHaveBeenLastCalledWith('https://gv.test/fresh', 'bytes=100-');
    /* 거부된 응답의 연결을 놓아 준다. */
    expect(cancelled).toBe(true);
  });

  it('새로 푼 주소도 거부되면 그 응답을 돌려준다 —— 두 번째에서 멈춘다', async () => {
    const {streams} = resolverOf('https://gv.test/a', 'https://gv.test/b', 'https://gv.test/c');
    const open = jest.fn(async () => new Response('', {status: 403}));

    const opened = await openAudio(streams, 'v1', null, open);

    expect(opened.upstream?.status).toBe(403);
    expect(open).toHaveBeenCalledTimes(2);
  });

  /** 정해 둔 응답을 차례로 내주는 가짜 상류. */
  const answers = (...responses: Array<Response | null>) =>
    jest.fn(async (_url: string, _range: string | null) => responses.shift() ?? null);

  it('답이 없으면 같은 주소, 같은 범위로 한 번 더 연다 —— 다시 풀지는 않는다', async () => {
    const {streams, resolve, forget} = resolverOf('https://gv.test/a', 'https://gv.test/b');
    const open = answers(null, new Response('', {status: 206}));

    const opened = await openAudio(streams, 'v1', 'bytes=6356992-', open);

    expect(opened.upstream?.status).toBe(206);
    expect(opened.retried).toBe('unanswered');
    expect(open).toHaveBeenCalledTimes(2);
    expect(open).toHaveBeenNthCalledWith(1, 'https://gv.test/a', 'bytes=6356992-');
    expect(open).toHaveBeenNthCalledWith(2, 'https://gv.test/a', 'bytes=6356992-');
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(forget).not.toHaveBeenCalled();
  });

  it('다시 열어도 답이 없으면 null —— 거기서 멈춘다(라우트가 504)', async () => {
    const {streams} = resolverOf('https://gv.test/a');
    const open = answers(null, null, new Response('', {status: 206}));

    const opened = await openAudio(streams, 'v1', null, open);

    expect(opened.upstream).toBeNull();
    expect(opened.retried).toBe('unanswered');
    expect(open).toHaveBeenCalledTimes(2);
  });

  it('다시 열기는 한 번뿐이다 —— 답이 없던 뒤의 거부는 그대로 돌려준다', async () => {
    const {streams, resolve, forget} = resolverOf('https://gv.test/a', 'https://gv.test/b');
    const open = answers(null, new Response('', {status: 403}), new Response('', {status: 206}));

    const opened = await openAudio(streams, 'v1', null, open);

    expect(opened.upstream?.status).toBe(403);
    expect(open).toHaveBeenCalledTimes(2);
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(forget).not.toHaveBeenCalled();
  });

  it('곡을 풀지 못하면 예외가 그대로 올라간다 —— 라우트가 422 로 바꾼다', async () => {
    const streams: StreamResolver = {
      resolve: async () => {
        throw new UnplayableError('LOGIN_REQUIRED', '로그인이 필요합니다');
      },
      forget: jest.fn(),
    };
    const open = jest.fn();

    await expect(openAudio(streams, 'v1', null, open)).rejects.toBeInstanceOf(UnplayableError);
    expect(open).not.toHaveBeenCalled();
  });
});
