/**
 * 곡 목록 화면의 자동 이어 받기.
 *
 * jsdom 에는 화면 배치가 없어 "끝이 보인다"를 흉내 낸다. 실제 스크롤은 브라우저에서 따로 본다.
 */
import {act, fireEvent, render, screen} from '@testing-library/react';
import React from 'react';

import {TrackList} from '@/features/library/components/TrackList';
import {PlaylistDetailScreen} from '@/features/library/screens/PlaylistDetailScreen';
import {I18nProvider, en, ja, ko, translate} from '@/i18n';
import type {LoadMore, PlaylistTrack} from '@/types';

/** 행을 몇 번 그렸는지 센다. */
const drawn = jest.fn();
jest.mock('@/features/library/components/TrackRow', () => ({
  TrackRow: (props: {track: PlaylistTrack; isCurrent: boolean; onClick(): void}) => {
    drawn();
    return (
      <button type="button" aria-current={props.isCurrent} onClick={props.onClick}>
        {props.track.title}
      </button>
    );
  },
}));

/** 끝의 띠가 화면에 걸려 있는가. 브라우저처럼, 새로 살피기 시작하면 지금 상태를 곧장 알려 준다. */
let endIsVisible = false;
let watching: Set<(visible: boolean) => void>;
const scrollToEnd = () =>
  act(() => {
    endIsVisible = true;
    watching.forEach(notify => notify(true));
  });

beforeEach(() => {
  drawn.mockClear();
  endIsVisible = false;
  watching = new Set();
  global.IntersectionObserver = class {
    private readonly notify: (visible: boolean) => void;
    constructor(callback: IntersectionObserverCallback) {
      this.notify = isIntersecting =>
        callback([{isIntersecting} as IntersectionObserverEntry], this as never);
    }
    observe() {
      watching.add(this.notify);
      this.notify(endIsVisible);
    }
    disconnect() {
      watching.delete(this.notify);
    }
  } as unknown as typeof IntersectionObserver;
});

const tracks = ['가', '나', '다'].map(title => ({
  videoId: title,
  title,
  artist: '',
  duration: '',
  thumbnailUrl: '',
}));
const more = (over: Partial<LoadMore> = {}): LoadMore => ({
  hasMore: true,
  isLoading: false,
  error: '',
  load: jest.fn(),
  ...over,
});

const list = (over: Partial<React.ComponentProps<typeof TrackList>> = {}) => (
  <I18nProvider>
    <TrackList tracks={tracks} currentVideoId="나" onSelect={() => {}} more={more()} {...over} />
  </I18nProvider>
);

/** 화면 언어는 브라우저가 정한다. 어느 사전의 문구든 그 문구이기만 하면 된다. */
const anyLanguage = (key: Parameters<typeof translate>[1], values?: {count: number}) =>
  [ko, en, ja].map(messages => translate(messages, key, values ?? {}));
const oneOf = (texts: string[]) => (_: string, element: Element | null) =>
  texts.includes(element?.textContent ?? '');

describe('끝에 가까워지면', () => {
  it('그때 한 번 이어 받는다', () => {
    const state = more();
    render(list({more: state}));
    expect(state.load).not.toHaveBeenCalled();
    scrollToEnd();
    expect(state.load).toHaveBeenCalledTimes(1);
  });

  /* 빠르게 내리면 한 쪽을 받아도 여전히 끝이 보인다. 다시 움직이기를 기다리면 거기서 멈춘다. */
  it('받은 뒤에도 끝이 보이면 스크롤하지 않아도 이어 간다', () => {
    const load = jest.fn();
    const view = render(list({more: more({load})}));
    scrollToEnd();
    view.rerender(list({more: more({load, isLoading: true})}));
    expect(load).toHaveBeenCalledTimes(1);
    view.rerender(list({more: more({load})}));
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('더 없으면 부르지 않고, 기다리는 표시도 없다', () => {
    const state = more({hasMore: false});
    render(list({more: state}));
    scrollToEnd();
    expect(state.load).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).toBeNull();
  });
});

it('실패하면 저절로 다시 부르지 않고, 이유와 다시 시도 버튼을 보여 준다', () => {
  const state = more({error: '로그인이 만료되었습니다.'});
  render(list({more: state}));
  scrollToEnd();
  expect(state.load).not.toHaveBeenCalled();
  expect(screen.getByText(/로그인이 만료되었습니다\./)).toBeTruthy();

  const label = screen.getByRole('button', {
    name: name => anyLanguage('playlist.retry').includes(name),
  });
  fireEvent.click(label);
  expect(state.load).toHaveBeenCalledTimes(1);
});

describe('다시 그리기', () => {
  /* 재생 중에는 초당 네댓 번 다시 그려진다. 수백 줄이 매번 따라 그려지면 버벅인다. */
  it('목록도 지금 곡도 그대로면 행을 다시 그리지 않는다', () => {
    const view = render(list());
    expect(drawn).toHaveBeenCalledTimes(3);
    view.rerender(list({onSelect: () => {}}));
    expect(drawn).toHaveBeenCalledTimes(3);
  });

  it('그래도 누르면 가장 최근에 받은 처리기가 불린다', () => {
    const latest = jest.fn();
    const view = render(list());
    view.rerender(list({onSelect: latest}));
    fireEvent.click(screen.getByText('다'));
    expect(latest).toHaveBeenCalledWith(2);
  });

  it('지금 곡이 바뀌거나 곡이 더해지면 다시 그린다', () => {
    const view = render(list());
    view.rerender(list({currentVideoId: '다'}));
    expect(screen.getByText('다').getAttribute('aria-current')).toBe('true');
    view.rerender(list({tracks: [...tracks, {...tracks[0], videoId: '라', title: '라'}]}));
    expect(screen.getByText('라')).toBeTruthy();
  });
});

/* 100곡만 받아 놓고 "100곡"이라고 쓰면 그게 전부인 줄 안다. */
it.each([
  [true, 'playlist.trackCountMore'],
  [false, 'playlist.trackCount'],
] as const)('머리글의 곡 수는 뒤가 더 있는지(%s)를 말한다', (hasMore, key) => {
  render(
    <I18nProvider>
      <PlaylistDetailScreen
        playlist={{id: 'LL', title: '좋아요', subtitle: '', thumbnailUrl: ''}}
        data={{playlistId: 'LL', tracks, cursor: '', error: ''}}
        more={more({hasMore})}
        isLoading={false}
        currentVideoId=""
        onBack={() => {}}
        onPlayAll={() => {}}
        onSelectTrack={() => {}}
      />
    </I18nProvider>,
  );
  expect(screen.getByText(oneOf(anyLanguage(key, {count: 3})))).toBeTruthy();
});
