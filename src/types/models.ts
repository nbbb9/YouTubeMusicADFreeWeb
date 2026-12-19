/** 재생목록 하나. */
export interface Playlist {
  id: string;
  title: string;
  subtitle: string;
  thumbnailUrl: string;
}

/** 재생목록 안의 곡 하나. */
export interface PlaylistTrack {
  videoId: string;
  title: string;
  artist: string;
  duration: string;
  thumbnailUrl: string;
}

/** 지금 재생 중인 것. */
export interface TrackState {
  videoId: string;
  title: string;
  artist: string;
  coverUrl: string;
  isPlaying: boolean;
  /** 초 */
  position: number;
  /** 초. 0 이면 아직 모른다. */
  duration: number;
  /** 눌렀지만 아직 소리가 나기 전. */
  isLoading: boolean;
  /**
   * 이 곡이 왜 재생되지 않는가. 비어 있으면 문제없다.
   *
   * 화면이 "준비 중"을 끝낼 수 있게 하는 값이다 —— 이게 없던 시절에는 스트림이
   * 거부돼도 준비 표시가 영원히 남았다.
   */
  error: string;
}

/** 서버에 설정된 유튜브 계정. */
export interface UserProfile {
  isLoggedIn: boolean;
  name: string;
  avatarUrl: string;
}

/**
 * 세션 확인 상태.
 *
 * 'checking' 은 "아직 모른다"이지 "로그아웃"이 아니다. 둘을 한 값으로 뭉치면
 * 확인이 끝나기 전에 로그인 화면이 한 번 번쩍인다.
 */
export type SessionStatus = 'checking' | 'signedIn' | 'signedOut';

/** 서버가 내린 결론. 'checking' 은 올 수 없다 —— 확정됐을 때만 보낸다. */
export type SessionVerdict = Exclude<SessionStatus, 'checking'>;

/** 곡 목록의 한 쪽. 긴 목록은 나뉘어 온다. */
export interface TrackPage {
  tracks: PlaylistTrack[];
  /** 다음 쪽을 부를 때 쓸 표. 비어 있으면 여기가 끝이다. */
  cursor: string;
}

/** 지금까지 이어 붙인 곡 목록. 어느 목록의 것인지 알아야 뒤를 더 부를 수 있다. */
export interface PagedTracks extends TrackPage {
  playlistId: string;
}

/** 재생목록 상세 조회 결과. error 가 비어 있지 않으면 실패다. */
export interface PlaylistTracksPayload extends PagedTracks {
  error: string;
}

/** 곡 목록의 뒤쪽을 이어 받는 상태와, 이어 받게 하는 손잡이. */
export interface LoadMore {
  hasMore: boolean;
  isLoading: boolean;
  /** 이어 받지 못한 이유. 비어 있으면 문제 없다. */
  error: string;
  load(): void;
}
