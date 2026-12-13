/**
 * @jest-environment node
 */
import {STREAM_CACHE_MAX_AGE_MS, STREAM_CACHE_MAX_ENTRIES, STREAM_EXPIRY_MARGIN_MS} from '@/config';
import {UnplayableError, createStreamResolver, pickFormat, usableUntil} from '@/server/stream';
import type {PlayerFormat, PlayerInfo} from '@/server/stream';

/**
 * 스트림 고르기와 기억.
 *
 * 지켜야 할 것: 소리 든 포맷 중 가장 가벼운 것 하나만 해독하고, 재생 불가는 유튜브의
 * 이유로 말하고, 한 번 푼 곡은 주소가 낡기 전까지 다시 묻지 않는다 —— 실패는 기억하지 않는다.
 */

const GV = 'https://rr1---sn-test.googlevideo.com/videoplayback';

function format(itag: number, bitrate: number, hasAudio = true, url = `${GV}?itag=${itag}`) {
  return {
    itag,
    mimeType: `video/mp4; itag=${itag}`,
    bitrate,
    hasAudio,
    decipher: jest.fn(async () => url),
  } satisfies PlayerFormat;
}

function info(overrides: Partial<PlayerInfo> = {}): PlayerInfo {
  return {
    status: 'OK',
    reason: '',
    title: '옥탑방',
    author: 'N.Flying - Topic',
    thumbnails: [
      {url: 'https://i.ytimg.com/small.jpg', width: 120},
      {url: 'https://i.ytimg.com/big.jpg', width: 1280},
      {url: 'https://i.ytimg.com/mid.jpg', width: 480},
    ],
    durationSeconds: 216,
    formats: [format(18, 360_000)],
    ...overrides,
  };
}

/** 곡마다 info 를 돌려주는 가짜 PlayerSource. 몇 번 불렸는지 센다. */
function sourceOf(make: (videoId: string) => PlayerInfo = () => info()) {
  const calls: string[] = [];
  return {
    calls,
    source: {
      info: async (videoId: string) => {
        calls.push(videoId);
        return make(videoId);
      },
    },
  };
}

describe('pickFormat', () => {
  it('소리가 든 것 중 가장 가벼운 것', () => {
    const picked = pickFormat([format(22, 900_000), format(0, 50_000, false), format(18, 360_000)]);
    expect(picked?.itag).toBe(18);
  });

  it('소리 든 것이 없으면 없다', () => {
    expect(pickFormat([format(0, 50_000, false)])).toBeUndefined();
  });
});

describe('usableUntil', () => {
  const now = 1_800_000_000_000;

  it('주소의 만료보다 여유만큼 일찍', () => {
    const expire = (now + 30 * 60_000) / 1000;
    expect(usableUntil(`${GV}?expire=${expire}`, now)).toBe(now + 30 * 60_000 - STREAM_EXPIRY_MARGIN_MS);
  });

  it('만료가 멀어도 최대 보관 시간까지만', () => {
    const expire = (now + 6 * 3_600_000) / 1000;
    expect(usableUntil(`${GV}?expire=${expire}`, now)).toBe(now + STREAM_CACHE_MAX_AGE_MS);
  });

  it('만료가 적혀 있지 않으면 최대 보관 시간', () => {
    expect(usableUntil(GV, now)).toBe(now + STREAM_CACHE_MAX_AGE_MS);
  });
});

describe('createStreamResolver', () => {
  it('곡 정보를 AudioStream 으로 옮긴다 —— "- Topic" 은 떼고, 가장 큰 썸네일', async () => {
    const {source} = sourceOf();
    const stream = await createStreamResolver(source).resolve('v1');

    expect(stream).toEqual({
      videoId: 'v1',
      title: '옥탑방',
      artist: 'N.Flying',
      coverUrl: 'https://i.ytimg.com/big.jpg',
      durationSeconds: 216,
      url: `${GV}?itag=18`,
      mimeType: 'video/mp4; itag=18',
      bitrate: 360_000,
    });
  });

  it('고른 포맷 하나만 해독한다 —— 해독은 플레이어 코드를 돌리는 일이다', async () => {
    const heavy = format(22, 900_000);
    const light = format(18, 360_000);
    const {source} = sourceOf(() => info({formats: [heavy, light]}));

    await createStreamResolver(source).resolve('v1');

    expect(light.decipher).toHaveBeenCalledTimes(1);
    expect(heavy.decipher).not.toHaveBeenCalled();
  });

  it('재생할 수 없으면 유튜브가 준 이유로 UnplayableError', async () => {
    const {source} = sourceOf(() => info({status: 'LOGIN_REQUIRED', reason: '로그인하여 연령을 확인하세요.'}));

    const failure = createStreamResolver(source).resolve('v1');

    await expect(failure).rejects.toBeInstanceOf(UnplayableError);
    await expect(failure).rejects.toMatchObject({
      status: 'LOGIN_REQUIRED',
      message: '로그인하여 연령을 확인하세요.',
    });
  });

  it('이유가 비어 있으면 기본 문구', async () => {
    const {source} = sourceOf(() => info({status: 'ERROR', reason: ''}));
    await expect(createStreamResolver(source).resolve('v1')).rejects.toMatchObject({
      message: '재생할 수 없습니다',
    });
  });

  it('소리 든 포맷이 없으면 NO_AUDIO', async () => {
    const {source} = sourceOf(() => info({formats: [format(0, 50_000, false)]}));
    await expect(createStreamResolver(source).resolve('v1')).rejects.toMatchObject({status: 'NO_AUDIO'});
  });

  it('한 번 푼 곡은 다시 묻지 않는다 —— 곡 정보·오디오·탐색 요청이 한 번의 풀이를 나눠 쓴다', async () => {
    const {source, calls} = sourceOf();
    const streams = createStreamResolver(source);

    await streams.resolve('v1');
    await streams.resolve('v1');

    expect(calls).toEqual(['v1']);
  });

  it('같은 곡을 동시에 물으면 한 번만 푼다', async () => {
    const {source, calls} = sourceOf();
    const streams = createStreamResolver(source);

    const [a, b] = await Promise.all([streams.resolve('v1'), streams.resolve('v1')]);

    expect(calls).toEqual(['v1']);
    expect(a).toBe(b);
  });

  it('실패는 기억하지 않는다 —— 다시 누르면 다시 묻는다', async () => {
    let first = true;
    const {source, calls} = sourceOf(() => {
      if (first) {
        first = false;
        return info({status: 'ERROR', reason: '잠시 후 다시 시도하세요'});
      }
      return info();
    });
    const streams = createStreamResolver(source);

    await expect(streams.resolve('v1')).rejects.toBeInstanceOf(UnplayableError);
    await expect(streams.resolve('v1')).resolves.toMatchObject({videoId: 'v1'});
    expect(calls).toEqual(['v1', 'v1']);
  });

  it('forget 하면 다시 푼다', async () => {
    const {source, calls} = sourceOf();
    const streams = createStreamResolver(source);

    await streams.resolve('v1');
    streams.forget('v1');
    await streams.resolve('v1');

    expect(calls).toEqual(['v1', 'v1']);
  });

  it('주소가 낡기 전까지만 다시 쓴다 —— 만료 시각을 따른다', async () => {
    let clock = 1_800_000_000_000;
    const expire = (clock + 30 * 60_000) / 1000;
    const {source, calls} = sourceOf(() =>
      info({formats: [format(18, 360_000, true, `${GV}?itag=18&expire=${expire}`)]}),
    );
    const streams = createStreamResolver(source, () => clock);
    const usable = 30 * 60_000 - STREAM_EXPIRY_MARGIN_MS;

    await streams.resolve('v1');
    clock += usable - 1;
    await streams.resolve('v1');
    expect(calls).toHaveLength(1);

    clock += 2;
    await streams.resolve('v1');
    expect(calls).toHaveLength(2);
  });

  it('넘치면 가장 먼저 푼 곡부터 버린다', async () => {
    const {source, calls} = sourceOf();
    const streams = createStreamResolver(source);

    for (let i = 0; i <= STREAM_CACHE_MAX_ENTRIES; i += 1) {
      await streams.resolve(`v${i}`);
    }
    calls.length = 0;

    await streams.resolve('v1');
    expect(calls).toEqual([]);
    await streams.resolve('v0');
    expect(calls).toEqual(['v0']);
  });
});
