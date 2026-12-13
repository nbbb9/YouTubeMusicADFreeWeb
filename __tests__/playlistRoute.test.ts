/**
 * @jest-environment node
 */
import {fetchPlaylistTracks} from '@/core/youtube/api';
import {SignedOutError} from '@/server/library';
import {resolveSource} from '@/server/source';

import {GET} from '../app/api/playlist/[id]/route';

/**
 * 곡 목록을 못 읽은 이유가 화면까지 가는가.
 *
 * 서버가 이유를 정확히 적어 보내도, 화면 쪽이 읽지 않는 상태 코드에 실으면 사라진다.
 * 그래서 라우트의 응답을 화면이 쓰는 함수에 그대로 흘려 넣어 양쪽을 함께 본다.
 */

/* 진짜 세션 파일(.data/)을 건드리지 않는다. */
jest.mock('@/server/source');

const realFetch = global.fetch;
afterEach(() => {
  global.fetch = realFetch;
});

/** 서버가 이렇게 실패했을 때 화면이 받는 값. */
function openOnScreen(failure: Error) {
  jest.mocked(resolveSource).mockResolvedValue({
    source: {tracks: () => Promise.reject(failure)} as never,
    refreshed: false,
  });
  global.fetch = (path => {
    const url = `http://localhost${String(path)}`;
    return GET(new Request(url), {params: Promise.resolve({id: 'LL'})});
  }) as typeof fetch;
  return fetchPlaylistTracks('LL');
}

it('로그인이 풀렸으면 그 이유가 화면에 나온다', async () => {
  const shown = await openOnScreen(new SignedOutError());
  expect(shown).toEqual({tracks: [], error: expect.stringContaining('로그인이 만료')});
});

it('그 밖의 실패는 예전처럼 던진다', async () => {
  await expect(openOnScreen(new Error('InnerTube browse HTTP 500'))).rejects.toThrow('HTTP 502');
});
