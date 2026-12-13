/**
 * @jest-environment node
 */
import {parseAccounts, parsePlaylists, parseProfile, parseTracks} from '@/server/parse';

/**
 * 응답 모양은 앱 버전에서 실기기로 확인한 것을 그대로 쓴다.
 *
 * 중요한 것은 **경로를 박지 않는다**는 점이다. 아래 픽스처들은 일부러 서로 다른
 * 깊이에 같은 값을 넣어 두었다 —— 유튜브가 껍데기를 바꿔도 견뎌야 한다.
 */

const thumb = (url: string) => ({thumbnails: [{url, width: 480}]});

describe('재생목록 파싱', () => {
  it('playlistRenderer 에서 뽑는다', () => {
    const data = {
      contents: {
        items: [
          {
            playlistRenderer: {
              playlistId: 'PLabcdef123456',
              title: {simpleText: '내 플레이리스트'},
              videoCountText: {runs: [{text: '동영상 42개'}]},
              thumbnail: thumb('https://i.ytimg.com/a.jpg'),
            },
          },
        ],
      },
    };

    expect(parsePlaylists(data)).toEqual([
      {
        id: 'PLabcdef123456',
        title: '내 플레이리스트',
        subtitle: '동영상 42개',
        thumbnailUrl: 'https://i.ytimg.com/a.jpg',
      },
    ]);
  });

  /* 새 UI. id 는 contentId, 제목은 metadata 안쪽에 들어간다. */
  it('lockupViewModel 에서도 뽑는다', () => {
    const data = {
      deeply: {
        nested: {
          wrapper: {
            lockupViewModel: {
              contentId: 'PLnewui000001',
              metadata: {
                lockupMetadataViewModel: {title: {content: '새 UI 목록'}},
              },
              contentImage: thumb('https://i.ytimg.com/b.jpg'),
            },
          },
        },
      },
    };

    expect(parsePlaylists(data)).toEqual([
      {
        id: 'PLnewui000001',
        title: '새 UI 목록',
        subtitle: '',
        thumbnailUrl: 'https://i.ytimg.com/b.jpg',
      },
    ]);
  });

  /* 열 수 없는 항목을 목록에 올리면 눌렀을 때 아무 일도 일어나지 않는다. */
  it('id 나 제목이 없으면 버린다', () => {
    const data = {
      items: [
        {playlistRenderer: {title: {simpleText: 'id 없음'}}},
        {playlistRenderer: {playlistId: 'PLnotitle0001'}},
      ],
    };
    expect(parsePlaylists(data)).toEqual([]);
  });

  it('같은 목록이 두 번 나와도 한 번만 넣는다', () => {
    const one = {
      playlistRenderer: {playlistId: 'PLsame0000001', title: {simpleText: '같은 것'}},
    };
    expect(parsePlaylists({a: [one], b: [one]})).toHaveLength(1);
  });
});

describe('곡 목록 파싱', () => {
  it('playlistVideoRenderer 에서 뽑고 - Topic 을 떼어 낸다', () => {
    const data = {
      contents: [
        {
          playlistVideoRenderer: {
            videoId: 'abc123XYZ01',
            title: {runs: [{text: '곡 제목'}]},
            shortBylineText: {runs: [{text: '아티스트 - Topic'}]},
            lengthText: {simpleText: '3:21'},
            thumbnail: thumb('https://i.ytimg.com/c.jpg'),
          },
        },
      ],
    };

    expect(parseTracks(data)).toEqual([
      {
        videoId: 'abc123XYZ01',
        title: '곡 제목',
        artist: '아티스트',
        duration: '3:21',
        thumbnailUrl: 'https://i.ytimg.com/c.jpg',
      },
    ]);
  });

  it('재생 큐(playlistPanelVideoRenderer)도 읽는다', () => {
    const data = {
      playlist: {
        contents: [
          {playlistPanelVideoRenderer: {videoId: 'qqq111WWW22', title: {simpleText: '큐의 곡'}}},
        ],
      },
    };
    expect(parseTracks(data)[0]?.videoId).toBe('qqq111WWW22');
  });

  /*
   * 영상 ID 형식이 아닌 값이 흘러들면 재생도 안 되고 목록만 더럽힌다.
   * 앱 버전에서 광고가 끼어들 때 실제로 겪은 일이다.
   */
  it('영상 ID 형식이 아니면 버린다', () => {
    const data = {
      contents: [
        {playlistVideoRenderer: {videoId: 'LtYl8CtL3PC2짧지않음', title: {simpleText: 'x'}}},
        {playlistVideoRenderer: {videoId: 'short', title: {simpleText: 'y'}}},
      ],
    };
    expect(parseTracks(data)).toEqual([]);
  });

  it('같은 곡이 두 번 들어 있으면 첫 등장만 남긴다', () => {
    const item = {playlistVideoRenderer: {videoId: 'dup123XYZ01', title: {simpleText: '중복'}}};
    expect(parseTracks({contents: [item, item]})).toHaveLength(1);
  });
});

describe('계정 파싱', () => {
  it('이름과 사진을 읽는다', () => {
    const data = {
      actions: [
        {
          openPopupAction: {
            popup: {
              multiPageMenuRenderer: {
                header: {
                  activeAccountHeaderRenderer: {
                    accountName: {simpleText: 'yt brave'},
                    accountPhoto: thumb('https://yt3.example/a.jpg'),
                    email: 'brave@example.com',
                  },
                },
              },
            },
          },
        },
      ],
    };

    expect(parseProfile(data)).toEqual({
      isLoggedIn: true,
      name: 'yt brave',
      avatarUrl: 'https://yt3.example/a.jpg',
    });
  });

  it('이름이 없으면 로그인으로 보지 않는다', () => {
    expect(parseProfile({})).toEqual({isLoggedIn: false, name: '', avatarUrl: ''});
  });

  it('계정 목록을 읽는다', () => {
    const data = {
      sections: [
        {
          accountItemSectionRenderer: {
            contents: [
              {accountItem: {accountName: {simpleText: '첫 계정'}, isSelected: true}},
              {accountItem: {accountName: {simpleText: '둘째 계정'}, isSelected: false}},
            ],
          },
        },
      ],
    };

    expect(parseAccounts(data).map(item => item.name)).toEqual(['첫 계정', '둘째 계정']);
    expect(parseAccounts(data)[0]?.isSelected).toBe(true);
  });
});
