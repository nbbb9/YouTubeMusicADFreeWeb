/**
 * @jest-environment node
 */
import {SignedOutError, fetchLibrary, fetchPlaylistTracks} from '@/server/library';

/**
 * 보관함 조회.
 *
 * "하나도 없다"는 세 가지 뜻일 수 있다 —— 정말 비었거나, 로그인이 풀렸거나, 유튜브가
 * 모양을 바꿔 파서가 못 알아봤거나. 셋이 화면에 똑같이 보이면 원인을 찾을 수 없다.
 */

/** 유튜브가 이렇게 답했다고 하자. 무엇을 물었는지도 돌려준다. 이어 받는 응답은 actions 에 온다. */
function youtubeAnswers(
  contents: unknown,
  loggedOut: boolean | undefined = false,
  actions?: unknown,
) {
  const mock = jest.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
    Response.json({
      responseContext: {mainAppWebResponseContext: {loggedOut}},
      contents,
      onResponseReceivedActions: actions,
      /* 본문이 아닌 것. 모든 응답에 딸려 오고 개수도 많아 로그에 섞이면 단서를 덮는다. */
      topbar: {desktopTopbarRenderer: {}},
    }),
  );
  global.fetch = mock as unknown as typeof fetch;
  return () =>
    JSON.parse(String(mock.mock.calls[0][1]?.body)) as {browseId?: string; continuation?: string};
}

const playlist = (playlistId: string) => ({
  playlistRenderer: {playlistId, title: {simpleText: `제목 ${playlistId}`}},
});
const track = {playlistVideoRenderer: {videoId: 'abc123XYZ01', title: {simpleText: '비밀 제목'}}};
const nextMark = {continuationItemRenderer: {continuationEndpoint: {token: '둘째 쪽'}}};

const realFetch = global.fetch;
let log: jest.SpyInstance;
beforeEach(() => {
  log = jest.spyOn(console, 'info').mockImplementation(() => undefined);
});
afterEach(() => {
  global.fetch = realFetch;
  log.mockRestore();
});

describe('fetchLibrary', () => {
  it('좋아요·나중에 볼 목록이 응답에 없으면 앞에 붙인다', async () => {
    youtubeAnswers([playlist('PLmine0000001')]);
    const ids = (await fetchLibrary('cookie')).map(item => item.id);
    expect(ids).toEqual(['LL', 'WL', 'PLmine0000001']);
  });

  /* 겹쳐 넣으면 같은 줄이 두 번 보이고, 썸네일이 있는 응답 쪽이 빈 줄에 밀린다. */
  it('응답에 이미 있으면 응답의 것을 자리 그대로 쓴다', async () => {
    youtubeAnswers([playlist('LL'), playlist('PLmine0000001'), playlist('WL')]);
    const list = await fetchLibrary('cookie');
    expect(list.map(item => item.id)).toEqual(['LL', 'PLmine0000001', 'WL']);
    expect(list[0]?.title).toBe('제목 LL');
  });

  it('하나도 못 읽었으면 응답의 모양을 남긴다', async () => {
    youtubeAnswers({brandNewShelfRenderer: {items: []}});
    await fetchLibrary('cookie');
    expect(log).toHaveBeenCalledWith('[library] 보관함 0개 / brandNewShelfRenderer=1');
  });

  it('읽었으면 아무것도 남기지 않는다', async () => {
    youtubeAnswers([playlist('PLmine0000001')]);
    await fetchLibrary('cookie');
    expect(log).not.toHaveBeenCalled();
  });
});

describe('fetchPlaylistTracks', () => {
  it('재생목록 ID 앞에 VL 을 붙여 묻는다', async () => {
    const asked = youtubeAnswers([track]);
    await expect(fetchPlaylistTracks('cookie', 'LL')).resolves.toMatchObject({
      tracks: [{videoId: 'abc123XYZ01'}],
      cursor: '',
    });
    expect(asked()).toMatchObject({browseId: 'VLLL'});
    expect(asked()).not.toHaveProperty('continuation');
  });

  it('뒤가 더 있으면 다음 쪽을 부를 표를 함께 준다', async () => {
    youtubeAnswers([track, nextMark]);
    await expect(fetchPlaylistTracks('cookie', 'LL')).resolves.toMatchObject({cursor: '둘째 쪽'});
  });

  it('표를 주면 목록 ID 가 아니라 그 표로 묻는다', async () => {
    const asked = youtubeAnswers(undefined, false, [track]);
    const page = await fetchPlaylistTracks('cookie', 'LL', '둘째 쪽');
    expect(page.tracks).toHaveLength(1);
    expect(asked()).toMatchObject({continuation: '둘째 쪽'});
    expect(asked()).not.toHaveProperty('browseId');
  });

  it('이어 받는 도중 로그인이 풀려도 조용히 끝난 척하지 않는다', async () => {
    youtubeAnswers(undefined, true);
    await expect(fetchPlaylistTracks('cookie', 'LL', '둘째 쪽')).rejects.toThrow(SignedOutError);
  });

  it('이어 받은 응답을 못 알아봤으면 그쪽 본문의 이름을 남긴다', async () => {
    youtubeAnswers({tabRenderer: {}}, false, {futureListViewModel: {}});
    await fetchPlaylistTracks('cookie', 'LL', '둘째 쪽');
    expect(log).toHaveBeenCalledWith('[library] 재생목록 LL 이어 받기 0개 / futureListViewModel=1');
  });

  /* 유튜브는 이때도 200 을 준다. 빈 목록으로 넘기면 화면이 "곡이 없습니다"라고 말한다. */
  it('로그인이 풀려서 빈 것이면 실패로 알린다', async () => {
    youtubeAnswers(undefined, true);
    await expect(fetchPlaylistTracks('cookie', 'LL')).rejects.toThrow(SignedOutError);
  });

  it('로그인이 풀렸어도 공개 목록은 그대로 열린다', async () => {
    youtubeAnswers([track], true);
    const page = await fetchPlaylistTracks('cookie', 'PLpublic00001');
    expect(page.tracks).toHaveLength(1);
  });

  it.each([false, null])(
    '로그인이 풀렸다는 말이 없으면(%s) 빈 목록은 실패가 아니다',
    async flag => {
      youtubeAnswers(undefined, flag as boolean);
      await expect(fetchPlaylistTracks('cookie', 'WL')).resolves.toEqual({tracks: [], cursor: ''});
      expect(log).toHaveBeenCalledWith('[library] 재생목록 WL 0개 / 본문 없음');
    },
  );

  it('못 알아본 모양이면 이름과 개수만 남긴다 —— 제목은 새지 않는다', async () => {
    const unknown = {futureVideoViewModel: {title: {content: '비밀 제목'}}};
    youtubeAnswers({itemSectionRenderer: {contents: [unknown, unknown]}});
    await fetchPlaylistTracks('cookie', 'LL');

    expect(log).toHaveBeenCalledWith(
      '[library] 재생목록 LL 0개 / futureVideoViewModel=2 itemSectionRenderer=1',
    );
  });

  it('이름이 아주 많아도 많은 것부터 열둘만 남긴다', async () => {
    const names = Object.fromEntries(Array.from({length: 20}, (_, i) => [`n${i}Renderer`, {}]));
    youtubeAnswers([names, {n19Renderer: {}}]);
    await fetchPlaylistTracks('cookie', 'LL');
    const listed = String(log.mock.calls[0][0]).split(' / ')[1].split(' ');
    expect(listed).toHaveLength(12);
    expect(listed[0]).toBe('n19Renderer=2');
  });
});
