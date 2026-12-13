/**
 * 재생 엔진이 **어떤 실패에서도 "준비 중"에 갇히지 않는가.**
 *
 * 실제로 있었던 일: YouTube 가 스트림을 거부하자 <audio> 가 error 를 냈는데, 엔진은
 * 준비 표시를 내리지 않았고 오류는 화면 어디에도 그려지지 않았다. 사용자에게는
 * 무한 로딩으로만 보였다.
 */
import {act, render} from '@testing-library/react';
import React from 'react';

import {usePlayer} from '@/core/youtube/usePlayer';
import type {Player} from '@/core/youtube/usePlayer';
import {I18nProvider, en, ja, ko} from '@/i18n';
import type {PlaylistTrack} from '@/types';

/** 화면 언어는 브라우저가 정한다. 어느 사전의 문구든 그 문구이기만 하면 된다. */
const GENERIC_FAILURE = [ko, en, ja].map(messages => messages['player.streamFailed']);

const trackA: PlaylistTrack = {videoId: 'aaaaaaaaaaa', title: 'A', artist: 'a', duration: '3:00', thumbnailUrl: ''};
const trackB: PlaylistTrack = {videoId: 'bbbbbbbbbbb', title: 'B', artist: 'b', duration: '3:00', thumbnailUrl: ''};

let player: Player;
const Harness = () => {
  player = usePlayer();
  return <audio data-testid="audio" ref={player.audioRef} />;
};

/** 우리 서버의 /api/track 응답 흉내. getJson 이 읽는 것만 갖춘다. */
const reply = (status: number, body: unknown) =>
  Promise.resolve({ok: status >= 200 && status < 300, status, json: async () => body} as Response);

const detailOf = (track: PlaylistTrack) =>
  reply(200, {videoId: track.videoId, title: track.title, artist: track.artist, coverUrl: '', durationSeconds: 180});

let fetchMock: jest.Mock;
function serveTrack(handler: (videoId: string) => Promise<Response>) {
  fetchMock = jest.fn((input: RequestInfo | URL) =>
    handler(decodeURIComponent(String(input).split('/').pop() ?? '')),
  );
  global.fetch = fetchMock as unknown as typeof fetch;
}

function mount() {
  const view = render(
    <I18nProvider>
      <Harness />
    </I18nProvider>,
  );
  return view.getByTestId('audio') as HTMLAudioElement;
}

/** 걸려 있는 프라미스(메타데이터 응답)를 모두 흘려보낸다. */
const settle = () => act(async () => {});

beforeEach(() => {
  /* jsdom 에는 미디어 재생이 없다. 엔진이 부르는 것만 막아 둔다. */
  jest.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('재생 실패는 준비 표시를 끝내고 이유를 남긴다', () => {
  it('스트림이 거부되어 <audio> 가 error 를 내면 —— 무한 로딩 회귀', async () => {
    serveTrack(() => detailOf(trackA));
    const audio = mount();

    await act(async () => player.actions.play([trackA], 0));
    await settle();
    expect(player.track.isLoading).toBe(true);

    act(() => {
      audio.dispatchEvent(new Event('error'));
    });

    expect(player.track.isLoading).toBe(false);
    expect(player.track.isPlaying).toBe(false);
    expect(GENERIC_FAILURE).toContain(player.track.error);
  });

  it('서버가 재생 불가라고 말하면 그 이유를 쓰고, 뒤따르는 뭉뚱그린 오류가 덮어쓰지 않는다', async () => {
    serveTrack(() => reply(422, {error: '동영상을 재생할 수 없음', status: 'UNPLAYABLE'}));
    const audio = mount();

    await act(async () => player.actions.play([trackA], 0));
    await settle();
    expect(player.track.error).toBe('동영상을 재생할 수 없음');
    expect(player.track.isLoading).toBe(false);

    act(() => {
      audio.dispatchEvent(new Event('error'));
    });
    expect(player.track.error).toBe('동영상을 재생할 수 없음');
  });

  it('뭉뚱그린 오류가 먼저 와도, 뒤이어 온 서버의 구체적 이유로 바뀐다 —— 순서는 경쟁이다', async () => {
    let answer: (response: Response) => void = () => {};
    serveTrack(
      () =>
        new Promise<Response>(resolve => {
          answer = resolve;
        }),
    );
    const audio = mount();

    await act(async () => player.actions.play([trackA], 0));
    act(() => {
      audio.dispatchEvent(new Event('error'));
    });
    expect(GENERIC_FAILURE).toContain(player.track.error);

    await act(async () => {
      answer({
        ok: false,
        status: 422,
        json: async () => ({error: '동영상을 재생할 수 없음', status: 'UNPLAYABLE'}),
      } as Response);
    });
    expect(player.track.error).toBe('동영상을 재생할 수 없음');
    expect(player.track.isLoading).toBe(false);
  });

  it('메타데이터 요청이 터져도 예외가 새지 않고, 그것만으로 곡을 실패로 못박지 않는다', async () => {
    serveTrack(() => Promise.reject(new TypeError('network down')));
    mount();

    await act(async () => player.actions.play([trackA], 0));
    await settle();

    /* 소리는 다른 요청이라 아직 날 수 있다. 실패 판정은 오디오 쪽 몫이다. */
    expect(player.track.error).toBe('');
  });
});

describe('늦게 온 응답은 지금 곡을 건드리지 않는다', () => {
  it('다른 재생목록의 같은 번호 곡으로 넘어간 뒤 도착한 이전 곡의 실패', async () => {
    let rejectA: (response: Response) => void = () => {};
    serveTrack(videoId =>
      videoId === trackA.videoId
        ? new Promise<Response>(resolve => {
            rejectA = resolve;
          })
        : detailOf(trackB),
    );
    mount();

    /* 둘 다 0번 곡 —— 인덱스로는 가릴 수 없는 경우다. */
    await act(async () => player.actions.play([trackA], 0));
    await act(async () => player.actions.play([trackB], 0));
    await settle();

    await act(async () => {
      rejectA({ok: false, status: 422, json: async () => ({error: 'A 는 재생 불가'})} as Response);
    });

    expect(player.track.videoId).toBe(trackB.videoId);
    expect(player.track.error).toBe('');
  });
});

describe('play() 거부', () => {
  it('자동재생 정책에 막히면 소리가 날 일이 없으니 준비 표시를 끝낸다', async () => {
    serveTrack(() => detailOf(trackA));
    jest
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockRejectedValue(new DOMException('blocked', 'NotAllowedError'));
    mount();

    await act(async () => player.actions.play([trackA], 0));
    await settle();

    expect(player.track.isLoading).toBe(false);
    expect(player.track.error).toBe('');
  });

  it('곡을 바꾸느라 끊긴 것(AbortError)이면 새 곡의 준비 상태를 건드리지 않는다', async () => {
    serveTrack(() => detailOf(trackA));
    jest
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockRejectedValue(new DOMException('interrupted', 'AbortError'));
    mount();

    await act(async () => player.actions.play([trackA], 0));
    await settle();

    expect(player.track.isLoading).toBe(true);
  });
});

describe('실패한 곡에서 재생을 다시 누르면', () => {
  it('처음부터 다시 시도한다 —— 오류를 비우고 곡을 다시 건다', async () => {
    serveTrack(() => detailOf(trackA));
    const audio = mount();

    await act(async () => player.actions.play([trackA], 0));
    await settle();
    act(() => {
      audio.dispatchEvent(new Event('error'));
    });
    expect(player.track.error).not.toBe('');

    /* 오류 상태의 엘리먼트. jsdom 은 스스로 채우지 않으므로 직접 세운다. */
    Object.defineProperty(audio, 'error', {configurable: true, value: {code: 4}});
    const callsBefore = fetchMock.mock.calls.length;

    await act(async () => player.actions.toggle());
    await settle();

    expect(fetchMock.mock.calls.length).toBeGreaterThan(callsBefore);
    expect(player.track.error).toBe('');
    expect(player.track.isLoading).toBe(true);
  });
});
