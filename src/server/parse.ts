import type {Playlist, PlaylistTrack, UserProfile} from '@/types';

import {collectNodes, findNode, isNode, readText, readThumbnail} from './walk';
import type {Node} from './walk';

/**
 * InnerTube 응답 → 도메인 타입.
 *
 * 경로를 박지 않고 구조로 찾는다. 유튜브는 같은 값을 감싸는 껍데기를 수시로 바꾸는데,
 * 경로를 믿으면 그때마다 조용히 빈 목록이 된다(앱 버전에서 실제로 겪은 일이다).
 */

/** 재생목록 항목이 쓰이는 이름들. 앱 버전에서 실기기로 확인한 것과 같다. */
const PLAYLIST_RENDERERS = [
  'playlistRenderer',
  'gridPlaylistRenderer',
  'lockupViewModel',
  'compactPlaylistRenderer',
] as const;

function playlistId(renderer: Node): string {
  if (typeof renderer.playlistId === 'string' && renderer.playlistId) {
    return renderer.playlistId;
  }
  /* 새 UI(lockupViewModel)는 contentId 에 담는다. */
  if (typeof renderer.contentId === 'string' && renderer.contentId) {
    return renderer.contentId;
  }
  const browse = findNode(renderer, node => typeof node.browseId === 'string');
  const id = browse?.browseId;
  return typeof id === 'string' && id.startsWith('VL') ? id.slice(2) : '';
}

/** lockupViewModel 의 제목은 metadata 안쪽에 있다. */
function lockupTitle(renderer: Node): string {
  const metadata = findNode(
    renderer,
    node => isNode(node.title) && 'content' in (node.title as Node),
  );
  const title = metadata?.title;
  return isNode(title) && typeof title.content === 'string' ? title.content : '';
}

function toPlaylist(renderer: Node): Playlist | null {
  const id = playlistId(renderer);
  if (!id) {
    return null;
  }

  const title = readText(renderer.title) || lockupTitle(renderer);
  if (!title) {
    return null;
  }

  /* 영상 수 표시는 자리마다 이름이 다르다. 있는 대로 쓴다. */
  const subtitle =
    readText(renderer.videoCountText) ||
    readText(renderer.videoCountShortText) ||
    readText(renderer.shortBylineText) ||
    readText(renderer.subtitle);

  return {
    id,
    title,
    subtitle,
    thumbnailUrl: readThumbnail(
      renderer.thumbnailRenderer ?? renderer.thumbnail ?? renderer.contentImage ?? renderer,
    ),
  };
}

export function parsePlaylists(data: unknown): Playlist[] {
  const found = collectNodes(data, node => PLAYLIST_RENDERERS.some(name => isNode(node[name])));

  const out: Playlist[] = [];
  const seen = new Set<string>();

  for (const wrapper of found) {
    const name = PLAYLIST_RENDERERS.find(candidate => isNode(wrapper[candidate]));
    if (!name) {
      continue;
    }
    const playlist = toPlaylist(wrapper[name] as Node);
    if (playlist && !seen.has(playlist.id)) {
      seen.add(playlist.id);
      out.push(playlist);
    }
  }
  return out;
}

/** 영상 ID 형식. 아닌 값이 흘러들면 재생도 안 되고 화면만 더럽힌다. */
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** 유튜브가 자동 생성한 채널명의 꼬리표. 사람이 읽을 이름만 남긴다. */
function cleanArtist(name: string): string {
  return name.replace(/\s*-\s*Topic$/, '').trim();
}

function toTrack(renderer: Node): PlaylistTrack | null {
  const videoId = typeof renderer.videoId === 'string' ? renderer.videoId : '';
  if (!VIDEO_ID.test(videoId)) {
    return null;
  }

  const title = readText(renderer.title);
  if (!title) {
    return null;
  }

  const artist =
    readText(renderer.shortBylineText) ||
    readText(renderer.longBylineText) ||
    readText(renderer.ownerText) ||
    readText(renderer.videoInfo);

  const duration =
    readText(renderer.lengthText) ||
    (typeof renderer.lengthSeconds === 'string' ? renderer.lengthSeconds : '');

  return {
    videoId,
    title,
    artist: cleanArtist(artist),
    duration,
    thumbnailUrl: readThumbnail(renderer.thumbnail ?? renderer),
  };
}

/**
 * 곡 목록.
 *
 * 두 가지 모양이 모두 들어온다:
 *   playlistVideoRenderer      재생목록 browse 응답(기본)
 *   playlistPanelVideoRenderer next(재생 큐) 응답
 */
const TRACK_RENDERERS = ['playlistVideoRenderer', 'playlistPanelVideoRenderer'] as const;

export function parseTracks(data: unknown): PlaylistTrack[] {
  const found = collectNodes(data, node => TRACK_RENDERERS.some(name => isNode(node[name])));

  const out: PlaylistTrack[] = [];
  const seen = new Set<string>();

  for (const wrapper of found) {
    const name = TRACK_RENDERERS.find(candidate => isNode(wrapper[candidate]));
    if (!name) {
      continue;
    }
    const track = toTrack(wrapper[name] as Node);
    /* 같은 곡이 목록에 두 번 들어 있을 수 있다. 재생 순서는 첫 등장을 따른다. */
    if (track && !seen.has(track.videoId)) {
      seen.add(track.videoId);
      out.push(track);
    }
  }
  return out;
}

/**
 * 계정 이름과 사진.
 *
 * DOM 에는 안정적으로 노출되지 않아 앱 버전도 account_menu 응답에서 읽었다.
 * 여기서도 같은 엔드포인트를 쓴다.
 */
export function parseProfile(data: unknown): UserProfile {
  const header = findNode(
    data,
    node => isNode(node.accountName) || typeof node.accountName === 'string',
  );
  const name = readText(header?.accountName);
  const photo = readThumbnail(header?.accountPhoto ?? data);

  return {isLoggedIn: !!name, name, avatarUrl: photo};
}

/** 계정 하나. 전환 가능한 다른 계정이 있으면 여기 들어온다. */
export interface AccountOption {
  name: string;
  photoUrl: string;
  isSelected: boolean;
}

export function parseAccounts(data: unknown): AccountOption[] {
  const items = collectNodes(data, node => isNode(node.accountItem));
  const out: AccountOption[] = [];

  for (const wrapper of items) {
    const item = wrapper.accountItem as Node;
    const name = readText(item.accountName);
    if (!name) {
      continue;
    }
    out.push({
      name,
      photoUrl: readThumbnail(item.accountPhoto),
      isSelected: item.isSelected === true,
    });
  }
  return out;
}
