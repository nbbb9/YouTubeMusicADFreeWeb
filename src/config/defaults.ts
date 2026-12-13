import type {TrackState, UserProfile} from '@/types';

export const EMPTY_TRACK: TrackState = {
  videoId: '',
  title: '',
  artist: '',
  coverUrl: '',
  isPlaying: false,
  position: 0,
  duration: 0,
  isLoading: false,
  error: '',
};

/** 서버에 유튜브 세션이 설정되지 않은 상태. */
export const EMPTY_PROFILE: UserProfile = {isLoggedIn: false, name: '', avatarUrl: ''};

/**
 * 재생을 누른 뒤 준비 표시를 유지할 최대 시간(ms).
 * 서버 왕복 + 스트림 첫 바이트까지를 덮는다.
 */
export const PLAYBACK_START_GRACE_MS = 8_000;

/** 보관함 로딩 스피너가 영원히 도는 것을 막는다. */
export const LIBRARY_TIMEOUT_MS = 15_000;

/**
 * 서버가 YouTube 에 묻고 답을 기다릴 한계(ms).
 *
 * 없으면 YouTube 가 침묵할 때 Node 의 기본값(헤더 300초)까지 붙잡혀 있고, 그동안
 * 화면은 "준비 중"이다. InnerTube 호출, youtubei.js 의 모든 요청(timedFetch), 오디오 중계의
 * **첫 바이트**에 쓴다 —— 첫 바이트가 온 뒤의 스트리밍은 몇 시간이든 끊지 않는다.
 */
export const UPSTREAM_TIMEOUT_MS = 15_000;

/**
 * 유튜브 플레이어에서 뽑은 해독 스크립트 한 번에 줄 시간(ms).
 *
 * 남이 준 코드를 서버에서 돌리는 것이라, 무한 루프가 와도 서버가 묶이지 않게 끊는다.
 * 정상이면 몇 ms 다.
 */
export const DECIPHER_TIMEOUT_MS = 5_000;

/**
 * youtubei.js 세션을 새로 만드는 주기(ms).
 *
 * 세션은 유튜브 플레이어 스크립트(해독 규칙)를 들고 있다. 유튜브가 플레이어를 바꾼 뒤에도
 * 옛 규칙으로 풀면 주소가 거부된다. 그 전에 갈아 둔다.
 */
export const PLAYER_SESSION_MAX_AGE_MS = 3 * 60 * 60 * 1000;

/**
 * 한 번 푼 스트림을 다시 쓰는 시간(ms).
 *
 * 곡 정보와 오디오 요청, 그리고 탐색할 때마다 오는 요청이 유튜브를 매번 다시 부르지 않게 한다.
 * 주소에 적힌 만료가 더 이르면 그쪽을 따른다.
 */
export const STREAM_CACHE_MAX_AGE_MS = 60 * 60 * 1000;

/** 주소 만료를 이만큼 앞당겨 본다(ms). 만료 직전의 주소로 긴 곡을 열지 않도록. */
export const STREAM_EXPIRY_MARGIN_MS = 10 * 60 * 1000;

/** 기억해 둘 곡 수. 넘치면 가장 먼저 푼 것부터 버린다. */
export const STREAM_CACHE_MAX_ENTRIES = 100;
