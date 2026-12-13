import {MIN_FADE_MINUTES, SleepTimerService, canFadeOut} from '@/features/player/SleepTimerService';
import type {SleepTimerSnapshot} from '@/features/player/SleepTimerService';

const MINUTE = 60_000;

const setup = () => {
  let now = 0;
  const volumes: number[] = [];
  const pauses: number[] = [];
  const snapshots: SleepTimerSnapshot[] = [];

  const service = new SleepTimerService(
    {
      setVolume: level => volumes.push(level),
      pause: () => pauses.push(now),
    },
    snapshot => snapshots.push(snapshot),
    () => now,
  );

  return {
    /** 예약하고 곧바로 소리가 났다고 알린다. 대부분의 테스트가 이 조합을 쓴다. */
    startNow: (durationMs: number, fadeOut: boolean) => {
      service.arm(durationMs, fadeOut);
      service.begin();
    },
    service,
    volumes,
    pauses,
    snapshots,
    advance: (ms: number) => {
      now += ms;
    },
    at: () => now,
  };
};

describe('SleepTimerService', () => {
  it('예약만 하면 세지 않는다 — 광고와 로딩이 시간에 들어가면 안 된다', () => {
    /*
     * 실기기에서 2분을 걸고 1분 45초 만에 끝났다. 15초짜리 프리롤이 그 시간에
     * 포함됐기 때문이다. 소리가 나기 전에는 세지 않아야 한다.
     */
    const {service, pauses, snapshots, advance} = setup();

    service.arm(2 * MINUTE, false);

    advance(15_000); // 광고가 흐르는 동안
    service.tick();

    expect(pauses).toHaveLength(0);
    expect(snapshots[snapshots.length - 1]).toMatchObject({
      isRunning: false,
      isWaitingForPlayback: true,
    });
  });

  it('소리가 난 시점부터 온전히 센다', () => {
    const {service, pauses, advance} = setup();

    service.arm(2 * MINUTE, false);
    advance(15_000); // 광고
    service.begin();

    /* 예약 시점 기준이면 여기서 끝났을 것이다. */
    advance(2 * MINUTE - 15_000);
    service.tick();
    expect(pauses).toHaveLength(0);

    advance(15_000);
    service.tick();
    expect(pauses).toHaveLength(1);
  });

  it('이미 세고 있으면 begin 은 시계를 되돌리지 않는다', () => {
    const {service, pauses, advance} = setup();

    service.arm(2 * MINUTE, false);
    service.begin();
    advance(MINUTE);
    service.begin(); // 소리 신호가 한 번 더 와도

    advance(MINUTE);
    service.tick();
    expect(pauses).toHaveLength(1);
  });

  it('예약만 된 상태에서도 중지할 수 있다', () => {
    const {service, snapshots, advance} = setup();

    service.arm(2 * MINUTE, false);
    service.stop();

    advance(2 * MINUTE);
    service.begin(); // 취소했으므로 시작되지 않아야 한다
    service.tick();

    expect(snapshots[snapshots.length - 1].isRunning).toBe(false);
    expect(snapshots[snapshots.length - 1].isWaitingForPlayback).toBe(false);
  });

  it('시간이 다 되는 순간 멈춘다 — 그 전에는 멈추지 않는다', () => {
    const {startNow, service, pauses, advance} = setup();

    startNow(10 * MINUTE, false);

    advance(9 * MINUTE);
    service.tick();
    expect(pauses).toHaveLength(0);

    advance(MINUTE);
    service.tick();
    expect(pauses).toHaveLength(1);
  });

  it('페이드아웃을 끄면 음량을 건드리지 않는다', () => {
    const {startNow, service, volumes, advance} = setup();

    startNow(10 * MINUTE, false);
    volumes.length = 0; // 시작 시 1로 맞추는 것은 제외

    for (let minute = 0; minute < 10; minute++) {
      advance(MINUTE);
      service.tick();
    }

    /* 끝에서 되돌리는 1 하나만 있어야 한다. */
    expect(volumes).toEqual([1]);
  });

  it('페이드아웃을 켜면 마지막 구간에서 음량이 단조롭게 줄어든다', () => {
    const {startNow, service, volumes, advance} = setup();

    startNow(10 * MINUTE, true);
    volumes.length = 0;

    /* 페이드 구간(마지막 90초) 전에는 건드리지 않는다. */
    advance(8 * MINUTE);
    service.tick();
    expect(volumes).toEqual([]);

    advance(MINUTE + 45_000); // 남은 15초
    service.tick();
    const first = volumes[volumes.length - 1];
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(1);

    advance(10_000); // 남은 5초
    service.tick();
    const second = volumes[volumes.length - 1];
    expect(second).toBeLessThan(first);
  });

  it('끝나면 음량을 되돌린다 — 다음에 직접 틀었을 때 조용하면 안 된다', () => {
    const {startNow, service, volumes, advance} = setup();

    startNow(2 * MINUTE, true);
    advance(2 * MINUTE);
    service.tick();

    expect(volumes[volumes.length - 1]).toBe(1);
  });

  it(`${MIN_FADE_MINUTES}분 미만이면 켜 두어도 페이드를 걸지 않는다`, () => {
    const {startNow, service, volumes, advance} = setup();

    startNow(60_000, true); // 1분
    volumes.length = 0;

    /* 끝 직전까지 음량을 건드리지 않아야 한다. */
    advance(55_000);
    service.tick();
    expect(volumes).toEqual([]);

    advance(5_000);
    service.tick();
    /* 끝에서 되돌리는 1 하나뿐. */
    expect(volumes).toEqual([1]);
  });

  it('짧은 타이머는 페이드 구간을 절반으로 줄인다', () => {
    const {startNow, service, volumes, advance} = setup();

    /* 2분짜리. 90초를 그대로 쓰면 시작 30초 만에 줄어들기 시작한다. */
    startNow(120_000, true);
    volumes.length = 0;

    advance(40_000); // 남은 80초 — 절반(60초)보다 이르다
    service.tick();
    expect(volumes).toEqual([]);

    advance(40_000); // 남은 40초 — 페이드 구간
    service.tick();
    expect(volumes[volumes.length - 1]).toBeLessThan(1);
  });

  it('사용자가 끄면 그 자리에서 멈추고 음량을 되돌린다', () => {
    const {startNow, service, volumes, pauses, snapshots, advance} = setup();

    startNow(10 * MINUTE, true);
    advance(9 * MINUTE + 40_000);
    service.tick();
    volumes.length = 0;

    service.stop();

    expect(volumes).toEqual([1]);
    /* 사용자가 직접 껐으므로 재생을 멈추지는 않는다. */
    expect(pauses).toHaveLength(0);
    expect(snapshots[snapshots.length - 1].isRunning).toBe(false);
  });

  it('돌고 있지 않으면 tick 은 아무 일도 하지 않는다', () => {
    const {service, volumes, pauses} = setup();

    service.tick();
    service.tick();

    expect(volumes).toEqual([]);
    expect(pauses).toEqual([]);
  });

  it('0 이하의 시간으로는 시작하지 않는다', () => {
    const {startNow, snapshots} = setup();

    startNow(0, true);

    expect(snapshots).toEqual([]);
  });

  it('남은 시간은 tick 횟수가 아니라 시계로 센다', () => {
    const {startNow, service, snapshots, advance} = setup();

    startNow(10 * MINUTE, false);
    advance(3 * MINUTE);
    service.tick();

    expect(snapshots[snapshots.length - 1].remainingMs).toBe(7 * MINUTE);
  });
});

describe('canFadeOut', () => {
  it(`${MIN_FADE_MINUTES}분 미만이면 서서히 줄이기를 쓸 수 없다`, () => {
    expect(canFadeOut(1)).toBe(false);
  });

  it(`${MIN_FADE_MINUTES}분부터 쓸 수 있다`, () => {
    expect(canFadeOut(MIN_FADE_MINUTES)).toBe(true);
    expect(canFadeOut(30)).toBe(true);
  });
});

/* ── 저장소 ──────────────────────────────────────────────── */

/* ── 저장소 ─────────────────────────────────────────────── */

import {
  DEFAULT_SLEEP_TIMER,
  readSleepTimerSettings,
  saveSleepTimerSettings,
} from '@/features/player/sleepTimerStorage';

describe('sleepTimerStorage', () => {
  beforeEach(() => window.localStorage.clear());

  it('저장한 설정을 그대로 읽어 온다', () => {
    const settings = {playlistId: 'PLabc', durationMinutes: 45, fadeOut: false};
    saveSleepTimerSettings(settings);
    expect(readSleepTimerSettings()).toEqual(settings);
  });

  it('저장된 적이 없으면 기본값', () => {
    expect(readSleepTimerSettings()).toEqual(DEFAULT_SLEEP_TIMER);
  });

  /* 값이 망가져 있어도 앱이 죽으면 안 된다. */
  it('망가진 값은 기본값으로 넘어간다', () => {
    window.localStorage.setItem('ytm.sleepTimer', '{망가진 JSON');
    expect(readSleepTimerSettings()).toEqual(DEFAULT_SLEEP_TIMER);
  });

  it('일부만 들어 있으면 나머지는 기본값으로 채운다', () => {
    window.localStorage.setItem('ytm.sleepTimer', JSON.stringify({playlistId: 'PLx'}));
    expect(readSleepTimerSettings()).toEqual({...DEFAULT_SLEEP_TIMER, playlistId: 'PLx'});
  });
});
