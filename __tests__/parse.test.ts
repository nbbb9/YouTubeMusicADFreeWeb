/**
 * @jest-environment node
 */
import {
  parseAccounts,
  parseCursor,
  parsePlaylists,
  parseProfile,
  parseTracks,
} from '@/server/parse';

/**
 * 응답 모양은 앱 버전에서 실기기로 확인한 것을 그대로 쓴다.
 *
 * 중요한 것은 **경로를 박지 않는다**는 점이다. 아래 픽스처들은 일부러 서로 다른
 * 깊이에 같은 값을 넣어 두었다 —— 유튜브가 껍데기를 바꿔도 견뎌야 한다.
 */

const thumb = (url: string) => ({thumbnails: [{url, width: 480}]});

/*
 * 새 레이아웃(…ViewModel)의 항목. 2026-12-13 에 공개 응답에서 본 모양을 줄인 것이다.
 *
 * 이 파일에는 원래 손으로 지어낸 lockupViewModel 이 있었다. 그림을 thumbnails 에 담아
 * 두어서, 실제로는 sources 로 오는 썸네일을 하나도 못 읽는데도 테스트는 통과했다.
 */
const icon = (imageName: string) => ({sources: [{clientResource: {imageName}}]});
const badge = (text: string) => ({thumbnailBadgeViewModel: {icon: icon('MUSIC'), text}});
const row = (...texts: string[]) => ({
  metadataParts: texts.map(content => ({text: {content}})),
});

const playlistLockup = (contentId: string, title: string, url: string) => ({
  lockupViewModel: {
    contentImage: {
      collectionThumbnailViewModel: {
        primaryThumbnail: {
          thumbnailViewModel: {
            image: {sources: [{url, width: 480, height: 270}]},
            overlays: [{thumbnailOverlayBadgeViewModel: {thumbnailBadges: [badge('동영상 11개')]}}],
          },
        },
      },
    },
    metadata: {
      lockupMetadataViewModel: {
        title: {content: title},
        metadata: {contentMetadataViewModel: {metadataRows: [row('재생목록')]}},
      },
    },
    contentId,
    contentType: 'LOCKUP_CONTENT_TYPE_PLAYLIST',
  },
});

const videoLockup = (contentId: string, over: {badgeText?: string} = {}) => ({
  lockupViewModel: {
    contentImage: {
      thumbnailViewModel: {
        image: {
          sources: [
            {url: `https://i.ytimg.com/${contentId}/small.jpg`, width: 168},
            {url: `https://i.ytimg.com/${contentId}/large.jpg`, width: 336},
            {url: `https://i.ytimg.com/${contentId}/medium.jpg`, width: 246},
          ],
        },
        overlays: [
          {thumbnailBottomOverlayViewModel: {badges: [badge(over.badgeText ?? '3:21:42')]}},
        ],
      },
    },
    metadata: {
      lockupMetadataViewModel: {
        title: {content: '새 화면의 곡'},
        image: {
          decoratedAvatarViewModel: {
            avatar: {
              avatarViewModel: {image: {sources: [{url: 'https://yt3.test/채널.jpg', width: 900}]}},
            },
          },
        },
        metadata: {
          contentMetadataViewModel: {
            metadataRows: [row('채널 이름 - Topic'), row('조회수 10만회', '1년 전')],
          },
        },
      },
    },
    contentId,
    contentType: 'LOCKUP_CONTENT_TYPE_VIDEO',
  },
});

const shortLockup = (videoId: string) => ({
  shortsLockupViewModel: {
    entityId: '289F4A46DF0A30D2',
    onTap: {
      innertubeCommand: {
        reelWatchEndpoint: {videoId, thumbnail: thumb('https://i.ytimg.com/frame0.jpg')},
      },
    },
    thumbnailViewModel: {
      thumbnailViewModel: {image: {sources: [{url: 'https://i.ytimg.com/short.jpg', width: 405}]}},
    },
    overlayMetadata: {
      primaryText: {content: '쇼츠 제목'},
      secondaryText: {content: '조회수 1만회'},
    },
  },
});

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
            ...playlistLockup('PLnewui000001', '새 UI 목록', 'https://i.ytimg.com/b.jpg'),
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

  /* 아이콘도 sources 에 담겨 온다. 주소가 없는 그것을 그림으로 집으면 썸네일이 빈다. */
  it('아이콘이 그림보다 먼저 나와도 그림을 고른다', () => {
    const item = {
      lockupViewModel: {
        contentId: 'PLicon0000001',
        metadata: {title: {content: '아이콘 먼저'}},
        contentImage: {
          badge: icon('PLAYLISTS'),
          image: {sources: [{url: 'https://i.ytimg.com/d.jpg', width: 480}]},
        },
      },
    };
    expect(parsePlaylists(item)[0]?.thumbnailUrl).toBe('https://i.ytimg.com/d.jpg');
  });

  /* 영상도 같은 이름(lockupViewModel)으로 온다. 재생목록인 척 올라오면 열 수 없는 줄이 된다. */
  it('영상 항목은 재생목록으로 읽지 않는다', () => {
    const data = [videoLockup('vid123XYZ01'), playlistLockup('PLreal0000001', '진짜 목록', '')];
    expect(parsePlaylists(data).map(item => item.id)).toEqual(['PLreal0000001']);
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

  it('새 레이아웃(lockupViewModel)의 곡을 읽는다', () => {
    const data = {sectionListRenderer: {contents: [videoLockup('vid123XYZ01')]}};

    expect(parseTracks(data)).toEqual([
      {
        videoId: 'vid123XYZ01',
        title: '새 화면의 곡',
        artist: '채널 이름',
        duration: '3:21:42',
        thumbnailUrl: 'https://i.ytimg.com/vid123XYZ01/large.jpg',
      },
    ]);
  });

  /* 항목 안에는 채널 사진이나 버튼 문구도 들어 있다. 제자리에 있는 것만 읽어야 한다. */
  it('그림이 없을 때 채널 사진을 대신 쓰지 않고, 그림 쪽 문구를 제목으로 읽지 않는다', () => {
    const {lockupViewModel} = videoLockup('vid123XYZ01');
    const item = {
      lockupViewModel: {
        ...lockupViewModel,
        contentImage: {dialog: {title: {content: '버튼 안내'}}},
      },
    };
    expect(parseTracks(item)[0]).toMatchObject({title: '새 화면의 곡', thumbnailUrl: ''});
  });

  it('배지가 길이가 아니면 길이를 비운다', () => {
    expect(parseTracks(videoLockup('live23XYZ01', {badgeText: '라이브'}))[0]?.duration).toBe('');
  });

  it('쇼츠도 읽는다 —— 영상 ID 는 entityId 가 아니라 눌렀을 때 갈 곳에 있다', () => {
    expect(parseTracks({richItemRenderer: {content: shortLockup('sht123XYZ01')}})).toEqual([
      {
        videoId: 'sht123XYZ01',
        title: '쇼츠 제목',
        artist: '',
        duration: '',
        thumbnailUrl: 'https://i.ytimg.com/short.jpg',
      },
    ]);
  });

  it('재생목록 항목은 곡으로 읽지 않는다', () => {
    /* ID 길이만으로는 못 거른다. 11자짜리 재생목록 ID 도 있을 수 있다. */
    expect(parseTracks(playlistLockup('PLshort0001', '목록', ''))).toEqual([]);
  });

  /* 같은 목록 안에서 모양이 섞여도 화면 순서는 응답 순서를 따라야 한다. */
  it('옛 모양과 새 모양이 섞여도 순서를 지킨다', () => {
    const old = {playlistVideoRenderer: {videoId: 'old123XYZ01', title: {simpleText: '옛 모양'}}};
    const data = {contents: [videoLockup('new123XYZ01'), old, shortLockup('sht123XYZ01')]};
    expect(parseTracks(data).map(item => item.videoId)).toEqual([
      'new123XYZ01',
      'old123XYZ01',
      'sht123XYZ01',
    ]);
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

  it('제목이 없으면 버린다', () => {
    expect(parseTracks({playlistVideoRenderer: {videoId: 'abc123XYZ01'}})).toEqual([]);
  });

  it('같은 곡이 두 번 들어 있으면 첫 등장만 남긴다', () => {
    const item = {playlistVideoRenderer: {videoId: 'dup123XYZ01', title: {simpleText: '중복'}}};
    expect(parseTracks({contents: [item, item]})).toHaveLength(1);
  });
});

/*
 * 새 모양의 이어보기는 실측(2026-12-13). 옛 모양은 이 시험 환경에서 받아 볼 수 없어
 * youtubei.js 18.3 과 yt-dlp 가 읽는 자리를 따랐다. 명령이 한 겹인 것과 묶음인 것 둘 다 있다.
 */
const nextMark = (token: string) => ({
  continuationItemViewModel: {
    trigger: 'CONTINUATION_TRIGGER_ON_ITEM_SHOWN',
    continuationCommand: {innertubeCommand: {continuationCommand: {token}}},
  },
});
const oldMark = (continuationEndpoint: unknown) => ({
  continuationItemRenderer: {continuationEndpoint},
});

describe('다음 쪽 표', () => {
  const track = videoLockup('vid123XYZ01');
  const page = (items: unknown[], ...below: unknown[]) => ({
    contents: {
      sectionListRenderer: {contents: [{itemSectionRenderer: {contents: items}}, ...below]},
    },
  });

  /* 목록 아래의 추천 선반도 같은 모양의 이어보기를 단다. 그것을 집으면 추천이 곡으로 섞인다. */
  it('이어보기가 둘이면 곡과 나란히 있는 쪽을 고른다', () => {
    expect(parseCursor(page([track, track, nextMark('곡')], nextMark('추천')))).toBe('곡');
  });

  it.each([
    ['여러 곡', [track, videoLockup('vid123XYZ02')]],
    ['한 곡', [track]],
  ])('추천 쪽 이어보기만 있으면 끝으로 본다(%s)', (_name, items) => {
    expect(parseCursor(page(items, nextMark('추천')))).toBe('');
  });

  it('재생목록들과 나란히 있는 이어보기는 곡의 것이 아니다', () => {
    const shelf = [playlistLockup('PLshelf000001', '추천 목록', ''), nextMark('추천')];
    expect(parseCursor(page([track], {shelf}))).toBe('');
  });

  it('이어 받은 응답에서도 찾고, 마지막 쪽이면 비운다', () => {
    const next = (continuationItems: unknown[]) => ({
      onResponseReceivedActions: [{appendContinuationItemsAction: {continuationItems}}],
    });
    expect(parseCursor(next([track, nextMark('셋째 쪽')]))).toBe('셋째 쪽');
    expect(parseCursor(next([track]))).toBe('');
  });

  it.each([
    ['한 겹', {continuationCommand: {token: '둘째 쪽'}}],
    [
      '묶음',
      {
        commandExecutorCommand: {
          commands: [
            {playlistVotingRefreshPopupCommand: {command: {}}},
            {continuationCommand: {token: '둘째 쪽'}},
          ],
        },
      },
    ],
  ])('옛 모양(playlistVideoRenderer)의 이어보기도 읽는다 — %s', (_name, endpoint) => {
    const old = {playlistVideoRenderer: {videoId: 'old123XYZ01', title: {simpleText: '옛 모양'}}};
    const list = {playlistVideoListRenderer: {contents: [old, oldMark(endpoint)]}};
    expect(parseCursor(page([list], oldMark({continuationCommand: {token: '추천'}})))).toBe(
      '둘째 쪽',
    );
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

  /* 사진 자리를 못 찾으면 응답 전체에서 찾는다. 그때 새 레이아웃의 그림이 끼어들면 안 된다. */
  it('응답 전체에서 찾을 때도 옛 자리의 사진이 먼저다', () => {
    const data = {
      promo: {image: {sources: [{url: 'https://yt3.example/광고.jpg', width: 900}]}},
      header: {accountName: {simpleText: 'yt brave'}},
      photo: thumb('https://yt3.example/a.jpg'),
    };
    expect(parseProfile(data).avatarUrl).toBe('https://yt3.example/a.jpg');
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
