/**
 * 긴 재생목록을 걸었을 때 대기열이 끝까지 이어지는가.
 *
 * 목록은 100곡씩 나뉘어 온다. 첫 쪽만 받은 채 "전체 재생"을 누르는 것이 보통이므로, 대기열이
 * 스스로 뒤를 이어 받지 않으면 100번째 곡에서 소리가 멎는다.
 */
import {act, render} from '@testing-library/react';
import React from 'react';

import {fetchPlaylistTracks, fetchTrackDetail} from '@/core/youtube/api';
import {usePlayer} from '@/core/youtube/usePlayer';
import type {Player} from '@/core/youtube/usePlayer';
import {I18nProvider} from '@/i18n';
import type {PlaylistTrack} from '@/types';

jest.mock('@/core/youtube/api');

const tracks = (prefix: string, count: number): PlaylistTrack[] =>
  Array.from({length: count}, (_, at) => ({
    videoId: `${prefix}${at + 1}`,
    title: `${prefix}${at + 1}`,
    artist: '',
    duration: '',
    thumbnailUrl: '',
  }));

const first = tracks('a', 10);
const rest = {playlistId: 'PL', cursor: 'p2'};

let player: Player;
const Harness = () => {
  player = usePlayer();
  return <audio data-testid="audio" ref={player.audioRef} />;
};

const mount = () =>
  render(
    <I18nProvider>
      <Harness />
    </I18nProvider>,
  ).getByTestId('audio') as HTMLAudioElement;

/** 시키고, 걸려 있는 응답까지 모두 흘려보낸다. */
const run = (action: () => void) => act(async () => action());

beforeEach(() => {
  jest.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  jest.mocked(fetchTrackDetail).mockReset();
  jest.mocked(fetchTrackDetail).mockRejectedValue(new Error('이 시험과 무관'));
  jest.mocked(fetchPlaylistTracks).mockReset();
  jest
    .mocked(fetchPlaylistTracks)
    .mockResolvedValue({tracks: tracks('b', 10), cursor: '', error: ''});
});
afterEach(() => {
  jest.restoreAllMocks();
});

it('여유가 있을 때는 부르지 않고, 다섯 곡 남으면 다음 쪽을 붙인다', async () => {
  mount();
  await run(() => player.actions.play(first, 3, rest));
  await run(() => player.actions.next());
  expect(player.track.videoId).toBe('a5');
  expect(fetchPlaylistTracks).not.toHaveBeenCalled();

  await run(() => player.actions.next());
  expect(fetchPlaylistTracks).toHaveBeenCalledWith('PL', 'p2');
  expect(player.queue).toHaveLength(20);
  expect(player.track.videoId).toBe('a6');
});

it('첫 쪽의 마지막 곡이 끝나면 이어 받은 곡으로 넘어간다', async () => {
  const audio = mount();
  await run(() => player.actions.play(first, 9, rest));
  await run(() => audio.dispatchEvent(new Event('ended')));
  expect(player.track.videoId).toBe('b1');
});

it('이어 받기가 실패하면 다음 곡으로 넘어갈 때 다시 해 본다', async () => {
  jest.mocked(fetchPlaylistTracks).mockRejectedValueOnce(new Error('HTTP 502'));
  mount();
  await run(() => player.actions.play(first, 7, rest));
  expect(fetchPlaylistTracks).toHaveBeenCalledTimes(1);
  expect(player.queue).toHaveLength(10);

  await run(() => player.actions.next());
  expect(player.queue).toHaveLength(20);
});

it('뒤가 없는 목록은 끝까지 가도 아무것도 부르지 않는다', async () => {
  mount();
  await run(() => player.actions.play(first, 9));
  await run(() => player.actions.next());
  expect(fetchPlaylistTracks).not.toHaveBeenCalled();
  expect(player.track.videoId).toBe('a10');
});

it('대기열 안에서 곡을 골라도 뒤를 이어 받는다', async () => {
  mount();
  await run(() => player.actions.play(first, 0, rest));
  await run(() => player.actions.select(9));
  expect(player.track.videoId).toBe('a10');
  expect(player.queue).toHaveLength(20);
});

it('다른 목록을 걸면 앞 목록의 뒤쪽은 붙지 않는다', async () => {
  let answer = () => {};
  jest.mocked(fetchPlaylistTracks).mockImplementationOnce(
    () =>
      new Promise(resolve => {
        answer = () => resolve({tracks: tracks('b', 10), cursor: '', error: ''});
      }),
  );
  mount();
  await run(() => player.actions.play(first, 9, rest));
  await run(() => player.actions.play(tracks('z', 2), 0));
  await run(answer);
  expect(player.queue.map(item => item.videoId)).toEqual(['z1', 'z2']);
});
