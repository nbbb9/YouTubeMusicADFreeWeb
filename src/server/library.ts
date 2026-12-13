import {LIBRARY_BROWSE_ID, SPECIAL_PLAYLISTS} from '@/config';
import type {Playlist, PlaylistTrack} from '@/types';

import {innertube} from './innertube';
import {parsePlaylists, parseTracks} from './parse';

/**
 * 보관함.
 *
 * 앱 버전은 화면을 이동시키지 않으려고 InnerTube 를 직접 불렀다. 웹에서는
 * 애초에 화면이란 게 없으니 처음부터 이쪽이 자연스럽다.
 */
export async function fetchLibrary(cookie: string): Promise<Playlist[]> {
  const data = await innertube('browse', {browseId: LIBRARY_BROWSE_ID}, {cookie});
  const playlists = parsePlaylists(data);

  /*
   * '좋아요 표시한 동영상'·'나중에 볼 동영상'은 목록 응답에 안 들어 있다.
   * 계정에 항상 존재하므로 직접 앞에 붙인다. 제목은 조회해 보고 채운다.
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

export async function fetchPlaylistTracks(
  cookie: string,
  playlistId: string,
): Promise<PlaylistTrack[]> {
  const data = await innertube('browse', {browseId: `VL${playlistId}`}, {cookie});
  return parseTracks(data);
}
