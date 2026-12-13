/**
 * @jest-environment node
 */
import {timedFetch} from '@/server/timedFetch';

/**
 * youtubei.js 가 쓰는 fetch.
 *
 * 지킬 것: YouTube 가 침묵해도 **기다림이 끝나야** 하고, 부른 쪽의 취소도 먹어야 한다.
 */
describe('timedFetch', () => {
  /** 신호가 끊길 때까지 답하지 않는 가짜 상류. */
  const silent: typeof fetch = (_input, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
    });

  /** 이만큼 지나도 끝나지 않으면 '아직 기다림'. */
  const within = <T>(promise: Promise<T>, ms: number) =>
    Promise.race([promise, new Promise(resolve => setTimeout(() => resolve('아직 기다림'), ms))]);

  it('상류가 침묵하면 제한 시간에 끊는다 —— "준비 중"에 멈추지 않는다', async () => {
    await expect(within(timedFetch(50, silent)('https://yt.test/'), 1_000)).rejects.toMatchObject({
      name: 'TimeoutError',
    });
  });

  it('제한 안에 오면 응답을 그대로 돌려주고, 요청 내용은 건드리지 않는다', async () => {
    const answer = jest.fn(async () => new Response('ok'));

    const response = await timedFetch(1_000, answer)('https://yt.test/', {method: 'POST', body: 'x'});

    expect(await response.text()).toBe('ok');
    expect(answer).toHaveBeenCalledWith(
      'https://yt.test/',
      expect.objectContaining({method: 'POST', body: 'x'}),
    );
  });

  it('부른 쪽이 init 으로 건 취소도 먹는다', async () => {
    const caller = new AbortController();
    const pending = timedFetch(10_000, silent)('https://yt.test/', {signal: caller.signal});

    caller.abort(new Error('취소'));

    await expect(within(pending, 1_000)).rejects.toThrow('취소');
  });

  it('Request 안에 든 취소 신호도 먹는다 —— youtubei.js 는 Request 로 부른다', async () => {
    const caller = new AbortController();
    const pending = timedFetch(10_000, silent)(
      new Request('https://yt.test/', {signal: caller.signal}),
      {method: 'POST'},
    );

    caller.abort(new Error('취소'));

    await expect(within(pending, 1_000)).rejects.toThrow('취소');
  });
});
