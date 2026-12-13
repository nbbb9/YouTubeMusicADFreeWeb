/**
 * 외부 주소. 여기 외의 곳에 URL 을 하드코딩하지 않는다.
 *
 * 앱 버전과 같은 대상(순수 유튜브)을 보지만, 접근 방식이 다르다.
 * 앱은 WebView 로 페이지를 띄웠고, 웹은 서버가 InnerTube 를 직접 호출한다.
 */
export const YT_ORIGIN = 'https://www.youtube.com';

export const INNERTUBE_URL = `${YT_ORIGIN}/youtubei/v1`;

/**
 * 계정에 항상 존재하는 특수 재생목록.
 * 일반 재생목록 목록(browse)에는 안 들어 있어서 직접 넣어 줘야 한다.
 */
export const SPECIAL_PLAYLISTS = [
  {id: 'LL', title: '좋아요 표시한 동영상'},
  {id: 'WL', title: '나중에 볼 동영상'},
] as const;

/** 보관함(내 재생목록) browse ID. */
export const LIBRARY_BROWSE_ID = 'FEplaylist_aggregation';
