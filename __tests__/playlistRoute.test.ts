/**
 * @jest-environment node
 */
import {fetchPlaylistTracks} from '@/core/youtube/api';
import {SignedOutError} from '@/server/library';
import {resolveSource} from '@/server/source';
import type {TrackPage} from '@/types';

import {GET} from '../app/api/playlist/[id]/route';

/**
 * 곡 목록이 서버와 화면 사이를 제대로 오가는가.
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

/** 화면의 요청을 라우트로 바로 잇는다. 목록 출처(유튜브)만 가짜다. */
function serve(tracks: jest.Mock<Promise<TrackPage>, [string, string]>) {
  jest.mocked(resolveSource).mockResolvedValue({source: {tracks} as never, refreshed: false});
  global.fetch = (path => {
    const url = new URL(String(path), 'http://localhost');
    const id = decodeURIComponent(url.pathname.split('/').pop() ?? '');
    return GET(new Request(url), {params: Promise.resolve({id})});
  }) as typeof fetch;
}

const failWith = (failure: Error) =>
  serve(jest.fn<Promise<TrackPage>, [string, string]>().mockRejectedValue(failure));

it('다음 쪽 표가 글자 하나 안 바뀌고 오간다', async () => {
  const track = {videoId: 'abc123XYZ01', title: '곡', artist: '', duration: '', thumbnailUrl: ''};
  const tracks = jest.fn<Promise<TrackPage>, [string, string]>();
  serve(tracks.mockResolvedValue({tracks: [track], cursor: '셋째 쪽'}));

  /* 유튜브의 표에는 이미 %3D 가 들어 있다. 한 번 더 풀리거나 + 가 빈칸이 되면 거절당한다. */
  const token = '4qmFsg+a/b&c=d%3D%3D';
  await expect(fetchPlaylistTracks('LL', token)).resolves.toEqual({
    tracks: [track],
    cursor: '셋째 쪽',
    error: '',
  });
  expect(tracks).toHaveBeenCalledWith('LL', token);
});

it('첫 쪽은 빈 표로 묻는다', async () => {
  const tracks = jest.fn<Promise<TrackPage>, [string, string]>();
  serve(tracks.mockResolvedValue({tracks: [], cursor: ''}));
  await fetchPlaylistTracks('LL');
  expect(tracks).toHaveBeenCalledWith('LL', '');
});

it('로그인이 풀렸으면 그 이유가 화면에 나온다', async () => {
  failWith(new SignedOutError());
  await expect(fetchPlaylistTracks('LL')).resolves.toEqual({
    tracks: [],
    cursor: '',
    error: expect.stringContaining('로그인이 만료'),
  });
});

it('그 밖의 실패는 예전처럼 던진다', async () => {
  failWith(new Error('InnerTube browse HTTP 500'));
  await expect(fetchPlaylistTracks('LL')).rejects.toThrow('HTTP 502');
});
