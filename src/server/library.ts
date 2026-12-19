import {LIBRARY_BROWSE_ID, SPECIAL_PLAYLISTS} from '@/config';
import type {Playlist, TrackPage} from '@/types';

import {innertube, readLoggedOut} from './innertube';
import {parseCursor, parsePlaylists, parseTracks} from './parse';
import {census} from './walk';

/** 세션이 풀렸다. 쿠키는 들고 있지만 유튜브가 로그아웃 상태로 답한다. */
export class SignedOutError extends Error {
  constructor() {
    super('로그인이 만료되었습니다. 새로고침한 뒤 다시 연결해 주세요.');
    this.name = 'SignedOutError';
  }
}

/**
 * 보관함.
 *
 * 앱 버전은 화면을 이동시키지 않으려고 InnerTube 를 직접 불렀다. 웹에서는
 * 애초에 화면이란 게 없으니 처음부터 이쪽이 자연스럽다.
 */
export async function fetchLibrary(cookie: string): Promise<Playlist[]> {
  const data = await innertube('browse', {browseId: LIBRARY_BROWSE_ID}, {cookie});
  const playlists = parsePlaylists(data);
  if (playlists.length === 0) {
    reportEmpty('보관함', data.contents);
  }

  /*
   * '좋아요 표시한 동영상'·'나중에 볼 동영상'은 목록 응답에 들어 있기도 하고 빠져
   * 있기도 하다. 계정에 항상 존재하므로, 빠져 있으면 직접 앞에 붙인다.
   */
  const known = new Set(playlists.map(item => item.id));
  const specials: Playlist[] = SPECIAL_PLAYLISTS.filter(item => !known.has(item.id)).map(item => ({
    id: item.id,
    title: item.title,
    subtitle: '',
    thumbnailUrl: '',
  }));

  return [...specials, ...playlists];
}

/**
 * 곡 목록의 한 쪽(최대 100곡). cursor 가 비어 있으면 첫 쪽이고, 다음 쪽은 앞 쪽이 준 표로
 * 부른다. 이어 받는 응답은 본문이 contents 가 아니라 onResponseReceivedActions 에 온다.
 */
export async function fetchPlaylistTracks(
  cookie: string,
  playlistId: string,
  cursor = '',
): Promise<TrackPage> {
  const query = cursor ? {continuation: cursor} : {browseId: `VL${playlistId}`};
  const data = await innertube('browse', query, {cookie});
  const tracks = parseTracks(data);

  if (tracks.length === 0) {
    /*
     * 세션이 풀린 채 비공개 목록을 부르면 유튜브는 오류가 아니라 200 으로 "존재하지 않는
     * 재생목록"을 준다. 그대로 두면 화면이 "곡이 없습니다"라고 말해 원인을 가린다.
     */
    if (readLoggedOut(data) === true) {
      throw new SignedOutError();
    }
    if (cursor) {
      reportEmpty(`재생목록 ${playlistId} 이어 받기`, data.onResponseReceivedActions);
    } else {
      reportEmpty(`재생목록 ${playlistId}`, data.contents);
    }
  }
  return {tracks, cursor: parseCursor(data)};
}

/**
 * 하나도 못 읽었을 때 응답의 모양을 남긴다.
 *
 * 정말 빈 목록일 수도 있고, 유튜브가 모양을 바꿔 파서가 못 알아본 것일 수도 있다.
 * 이 한 줄이 없으면 둘을 구분할 수 없다. 메뉴·단축키 안내가 섞이지 않게 본문만 받는다.
 */
function reportEmpty(what: string, body: unknown): void {
  console.info(`[library] ${what} 0개 / ${census(body) || '본문 없음'}`);
}
