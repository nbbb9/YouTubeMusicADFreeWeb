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

/**
 * 새 레이아웃은 재생목록도 영상도 같은 이름(lockupViewModel)으로 온다.
 * 무엇인지는 이름이 아니라 contentType 이 말한다.
 */
const isVideoLockup = (renderer: Node): boolean =>
  renderer.contentType === 'LOCKUP_CONTENT_TYPE_VIDEO';

/** lockupViewModel 의 제목은 metadata 안쪽에 있다. */
function lockupTitle(renderer: Node): string {
  const metadata = findNode(
    renderer.metadata ?? renderer,
    node => isNode(node.title) && 'content' in (node.title as Node),
  );
  return readText(metadata?.title);
}

function toPlaylist(renderer: Node): Playlist | null {
  const id = playlistId(renderer);
  if (!id || isVideoLockup(renderer)) {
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

/** 재생할 수 있는 곡만 통과시킨다. 어느 모양에서 읽었든 기준은 같다. */
function playable(track: PlaylistTrack): PlaylistTrack | null {
  if (!VIDEO_ID.test(track.videoId) || !track.title) {
    return null;
  }
  return {...track, artist: cleanArtist(track.artist)};
}

/** 옛 렌더러(…VideoRenderer)의 한 줄. */
function rendererToTrack(renderer: Node): PlaylistTrack | null {
  return playable({
    videoId: typeof renderer.videoId === 'string' ? renderer.videoId : '',
    title: readText(renderer.title),
    artist:
      readText(renderer.shortBylineText) ||
      readText(renderer.longBylineText) ||
      readText(renderer.ownerText) ||
      readText(renderer.videoInfo),
    duration:
      readText(renderer.lengthText) ||
      (typeof renderer.lengthSeconds === 'string' ? renderer.lengthSeconds : ''),
    thumbnailUrl: readThumbnail(renderer.thumbnail ?? renderer),
  });
}

/** 배지에는 길이 말고 '라이브' 같은 말도 온다. 3:21 · 1:02:33 꼴만 길이로 본다. */
const DURATION = /^\d+(:\d{2}){1,2}$/;

/** 새 레이아웃의 한 줄. */
function lockupToTrack(renderer: Node): PlaylistTrack | null {
  if (!isVideoLockup(renderer)) {
    return null;
  }

  /* 첫 줄의 첫 칸이 채널 이름이다. 그다음 줄은 조회수와 올린 때. */
  const row = findNode(renderer.metadata, node => Array.isArray(node.metadataParts));
  const [channel] = (row?.metadataParts ?? []) as unknown[];
  const badge = findNode(renderer.contentImage, node => DURATION.test(readText(node.text)));

  return playable({
    videoId: readText(renderer.contentId),
    title: lockupTitle(renderer),
    artist: isNode(channel) ? readText(channel.text) : '',
    duration: readText(badge?.text),
    /* 채널 사진도 sources 에 담겨 있다. 항목 전체가 아니라 그림 자리만 본다. */
    thumbnailUrl: readThumbnail(renderer.contentImage),
  });
}

/** 새 레이아웃의 쇼츠. 채널과 길이는 실려 오지 않고, 영상 ID 는 눌렀을 때 갈 곳에만 있다. */
function shortToTrack(renderer: Node): PlaylistTrack | null {
  const target = findNode(renderer.onTap, node => typeof node.videoId === 'string');
  const overlay = renderer.overlayMetadata;

  return playable({
    videoId: readText(target?.videoId),
    title: isNode(overlay) ? readText(overlay.primaryText) : '',
    artist: '',
    duration: '',
    thumbnailUrl: readThumbnail(renderer.thumbnailViewModel),
  });
}

/**
 * 곡 목록에 들어오는 모양들과 각각을 읽는 법. 유튜브가 모양을 더하면 여기 한 줄을 더한다.
 *
 * 같은 주소(browse VL…)라도 목록에 따라 모양이 다르다 —— 한 계정 안에서 어떤 목록은
 * 옛 렌더러로 39곡이 읽히는데 '좋아요 표시한 동영상'만 0곡인 일이 있었다.
 */
const TRACK_READERS: Record<string, (renderer: Node) => PlaylistTrack | null> = {
  playlistVideoRenderer: rendererToTrack,
  playlistPanelVideoRenderer: rendererToTrack,
  lockupViewModel: lockupToTrack,
  shortsLockupViewModel: shortToTrack,
};
const TRACK_NAMES = Object.keys(TRACK_READERS);

/** 이 노드가 곡 한 줄을 싸고 있으면 그 곡. */
function readTrack(wrapper: Node): PlaylistTrack | null {
  const name = TRACK_NAMES.find(candidate => isNode(wrapper[candidate]));
  return name ? TRACK_READERS[name](wrapper[name] as Node) : null;
}

export function parseTracks(data: unknown): PlaylistTrack[] {
  const found = collectNodes(data, node => TRACK_NAMES.some(name => isNode(node[name])));

  const out: PlaylistTrack[] = [];
  const seen = new Set<string>();

  for (const wrapper of found) {
    const track = readTrack(wrapper);
    /* 같은 곡이 목록에 두 번 들어 있을 수 있다. 재생 순서는 첫 등장을 따른다. */
    if (track && !seen.has(track.videoId)) {
      seen.add(track.videoId);
      out.push(track);
    }
  }
  return out;
}

/** 이어보기 표시. 옛 모양과 새 모양. */
const CONTINUATION_NAMES = ['continuationItemRenderer', 'continuationItemViewModel'] as const;

const isContinuation = (item: unknown): boolean =>
  isNode(item) && CONTINUATION_NAMES.some(name => isNode(item[name]));

/** 곡과 이어보기 표시가 나란히 든 배열. */
const isPagedTrackList = (value: unknown): value is unknown[] =>
  Array.isArray(value) &&
  value.some(isContinuation) &&
  value.some(item => isNode(item) && readTrack(item) !== null);

/**
 * 곡 목록의 다음 쪽을 부를 표(continuation token). 마지막 쪽이면 ''.
 *
 * 이어보기 표시는 한 응답에 **둘** 들어 있다. 하나는 곡의 다음 쪽이고, 다른 하나는 목록
 * 아래에 붙는 추천 선반이다 —— 40곡뿐인 목록에도 추천 쪽은 있다. 아무거나 집으면 추천이
 * 곡으로 섞이므로 **곡과 같은 배열에 있는 것**만 본다.
 */
export function parseCursor(data: unknown): string {
  const holder = findNode(data, node => Object.values(node).some(isPagedTrackList));
  const marker = Object.values(holder ?? {})
    .find(isPagedTrackList)
    ?.find(isContinuation);
  /* 표를 감싸는 명령은 모양마다 겹 수가 다르다. 표를 직접 든 것을 찾는다. */
  const command = findNode(marker, node => typeof node.token === 'string');
  return readText(command?.token);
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
