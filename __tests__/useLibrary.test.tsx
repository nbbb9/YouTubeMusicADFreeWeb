/**
 * 긴 재생목록을 이어 받는 규칙.
 *
 * 응답은 순서대로 오지 않는다. 다음 쪽을 기다리는 사이 다른 목록을 열 수 있고, 먼저 연 목록의
 * 첫 쪽이 나중에 올 수도 있다. 어느 경우에도 **다른 목록의 곡이 섞이면 안 된다.**
 */
import {act, renderHook} from '@testing-library/react';

import {fetchPlaylistTracks} from '@/core/youtube/api';
import {useLibrary} from '@/core/youtube/useLibrary';
import type {PlaylistTrack, TrackPage} from '@/types';

jest.mock('@/core/youtube/api');

type Answer = TrackPage & {error: string};

const track = (name: string): PlaylistTrack => ({
  videoId: name,
  title: name,
  artist: '',
  duration: '',
  thumbnailUrl: '',
});
const page = (names: string, cursor = ''): Answer => ({
  tracks: names.split(' ').map(track),
  cursor,
  error: '',
});

/** 요청을 붙잡아 두었다가 시험이 고른 때에 답한다. 열쇠는 "목록/표" 다. */
let waiting: Record<string, {answer(value: Answer): Promise<void>; fail(): Promise<void>}>;
beforeEach(() => {
  waiting = {};
  jest.mocked(fetchPlaylistTracks).mockReset();
  jest.mocked(fetchPlaylistTracks).mockImplementation(
    (id, cursor = '') =>
      new Promise<Answer>((resolve, reject) => {
        waiting[`${id}/${cursor}`] = {
          answer: value => act(async () => resolve(value)),
          fail: () => act(async () => reject(new Error('HTTP 502'))),
        };
      }),
  );
});

/* 보관함 목록 자체는 이 시험의 관심사가 아니다. enabled=false 면 부르지 않는다. */
const setup = () => renderHook(() => useLibrary(false)).result;
const names = (library: ReturnType<typeof setup>) =>
  library.current.tracks?.tracks.map(item => item.videoId).join(' ');

it('다음 쪽을 뒤에 붙이고, 마지막 쪽에서 멈춘다', async () => {
  const library = setup();
  act(() => library.current.open('A'));
  await waiting['A/'].answer(page('a1 a2', 'p2'));
  expect(library.current.more.hasMore).toBe(true);

  act(() => library.current.more.load());
  expect(library.current.more.isLoading).toBe(true);
  await waiting['A/p2'].answer(page('a3'));

  expect(names(library)).toBe('a1 a2 a3');
  expect(library.current.more).toMatchObject({hasMore: false, isLoading: false, error: ''});

  act(() => library.current.more.load());
  expect(fetchPlaylistTracks).toHaveBeenCalledTimes(2);
});

it('두 쪽에 걸쳐 같은 곡이 있으면 첫 등장만 남긴다', async () => {
  const library = setup();
  act(() => library.current.open('A'));
  await waiting['A/'].answer(page('a1 a2', 'p2'));
  act(() => library.current.more.load());
  await waiting['A/p2'].answer(page('a2 a3'));
  expect(names(library)).toBe('a1 a2 a3');
});

it('받는 중에 또 불러도 요청은 하나다', async () => {
  const library = setup();
  act(() => library.current.open('A'));
  await waiting['A/'].answer(page('a1', 'p2'));
  act(() => {
    library.current.more.load();
    library.current.more.load();
  });
  expect(fetchPlaylistTracks).toHaveBeenCalledTimes(2);
});

/* 화면은 끝이 보이는 한 계속 부른다. 같은 표가 돌아오면 유튜브를 끝없이 두드리게 된다. */
it('방금 쓴 표가 다시 오면 끝으로 본다', async () => {
  const library = setup();
  act(() => library.current.open('A'));
  await waiting['A/'].answer(page('a1', 'p2'));
  act(() => library.current.more.load());
  await waiting['A/p2'].answer(page('a2', 'p2'));
  expect(library.current.more.hasMore).toBe(false);
});

it('실패하면 받은 곡은 두고 이유를 남기며, 다시 부르면 이어진다', async () => {
  const library = setup();
  act(() => library.current.open('A'));
  await waiting['A/'].answer(page('a1', 'p2'));

  act(() => library.current.more.load());
  await waiting['A/p2'].fail();
  expect(names(library)).toBe('a1');
  expect(library.current.more).toMatchObject({hasMore: true, isLoading: false});
  expect(library.current.more.error).not.toBe('');

  act(() => library.current.more.load());
  expect(library.current.more).toMatchObject({isLoading: true, error: ''});
  await waiting['A/p2'].answer({tracks: [], cursor: '', error: '로그인이 만료되었습니다.'});
  expect(library.current.more.error).toBe('로그인이 만료되었습니다.');

  act(() => library.current.more.load());
  await waiting['A/p2'].answer(page('a2'));
  expect(names(library)).toBe('a1 a2');
});

describe('늦게 온 응답', () => {
  it('다른 목록을 연 뒤에 온 다음 쪽은 버린다', async () => {
    const library = setup();
    act(() => library.current.open('A'));
    await waiting['A/'].answer(page('a1', 'p2'));
    act(() => library.current.more.load());

    act(() => library.current.open('B'));
    await waiting['B/'].answer(page('b1', 'p2'));
    await waiting['A/p2'].answer(page('a2'));

    expect(names(library)).toBe('b1');
    expect(library.current.more).toMatchObject({hasMore: true, isLoading: false});
  });

  it('앞 목록의 실패가 지금 목록의 진행 표시를 끄지 않는다', async () => {
    const library = setup();
    act(() => library.current.open('A'));
    await waiting['A/'].answer(page('a1', 'p2'));
    act(() => library.current.more.load());
    act(() => library.current.open('B'));
    await waiting['B/'].answer(page('b1', 'p2'));
    act(() => library.current.more.load());

    await waiting['A/p2'].fail();
    expect(library.current.more).toMatchObject({isLoading: true, error: ''});
  });

  it('먼저 연 목록의 첫 쪽이 나중에 와도 지금 연 목록을 덮지 않는다', async () => {
    const library = setup();
    act(() => library.current.open('A'));
    act(() => library.current.open('B'));
    await waiting['A/'].answer(page('a1'));
    expect(library.current.isTracksLoading).toBe(true);

    await waiting['B/'].answer(page('b1'));
    expect(names(library)).toBe('b1');
    expect(library.current.isTracksLoading).toBe(false);
  });
});
