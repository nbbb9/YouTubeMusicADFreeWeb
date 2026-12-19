'use client';

import React, {useCallback, useEffect, useState} from 'react';

import {MINI_PLAYER_HEIGHT, Reveal, ScreenTransition, TAB_BAR_HEIGHT} from '@/design';
import {useLibrary} from '@/core/youtube/useLibrary';
import {usePlayer} from '@/core/youtube/usePlayer';
import {AccountSheet} from '@/features/auth/components/AccountSheet';
import {SignInScreen} from '@/features/auth/screens/SignInScreen';
import {SplashScreen} from '@/features/auth/screens/SplashScreen';
import {useSession} from '@/features/auth/useSession';
import {PlaylistVisibilitySheet} from '@/features/library/components/PlaylistVisibilitySheet';
import {useHiddenPlaylists} from '@/features/library/useHiddenPlaylists';
import {LibraryScreen} from '@/features/library/screens/LibraryScreen';
import {PlaylistDetailScreen} from '@/features/library/screens/PlaylistDetailScreen';
import {MiniPlayer} from '@/features/player/components/MiniPlayer';
import {PlaylistQueueSheet} from '@/features/player/components/PlaylistQueueSheet';
import {SleepTimerSheet} from '@/features/player/components/SleepTimerSheet';
import {useSleepTimer} from '@/features/player/useSleepTimer';
import {PlayerScreen} from '@/features/player/screens/PlayerScreen';
import {SettingsScreen} from '@/features/settings/screens/SettingsScreen';
import {fetchPlaylistTracks} from '@/core/youtube/api';
import type {AppTab, Playlist} from '@/types';

import {AppHeader} from './components/AppHeader';
import {TabBar} from './components/TabBar';
import {useSheetStack} from './navigation/useSheetStack';

/**
 * 화면 조립만 담당한다.
 *
 * 재생 엔진과의 대화는 usePlayer 안에, 서버와의 대화는 useSession/useLibrary 안에
 * 있고, 여기서는 "어떤 탭에 무엇을 그릴지"만 결정한다. 앱 버전의 AppShell 과
 * 같은 자리이고 같은 책임이다.
 */
export const AppShell = () => {
  const session = useSession();
  const isSignedIn = session.status === 'signedIn';

  const library = useLibrary(isSignedIn);
  const player = usePlayer();
  const hidden = useHiddenPlaylists();
  const sheets = useSheetStack();

  const [tab, setTab] = useState<AppTab>('PLAYER');
  const [openedPlaylist, setOpenedPlaylist] = useState<Playlist | null>(null);

  /*
   * 구글이 실패를 알려 올 때는 주소에 실어 보낸다. 한 번 읽고 주소에서 지운다 ——
   * 새로고침할 때마다 지난 실패가 다시 뜨면 안 된다.
   */
  const [authError, setAuthError] = useState('');
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reason = params.get('authError');
    if (reason) {
      setAuthError(reason);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const sleep = useSleepTimer({
    setVolume: player.actions.setVolume,
    pausePlayback: player.actions.pause,
    isAudible: player.track.isPlaying && !player.track.isLoading,
  });

  /** 재생목록을 통째로 건다. 첫 곡부터 시작한다. */
  const playPlaylist = useCallback(
    async (playlistId: string) => {
      const result = await fetchPlaylistTracks(playlistId);
      if (result.tracks.length) {
        player.actions.play(result.tracks, 0, {playlistId, cursor: result.cursor});
        setTab('PLAYER');
      }
    },
    [player.actions],
  );

  /** 열어 둔 재생목록을 그 곡부터 건다. 아직 안 받은 뒤쪽은 대기열이 이어 받는다. */
  const playOpened = (index: number) => {
    const opened = library.tracks;
    if (opened?.tracks.length) {
      player.actions.play(opened.tracks, index, opened);
      setTab('PLAYER');
    }
  };

  const handleSleepStart = useCallback(() => {
    void playPlaylist(sleep.settings.playlistId);
    sleep.start();
    sheets.sleep.close();
  }, [playPlaylist, sleep, sheets]);

  const handleOpenPlaylist = useCallback(
    (playlist: Playlist) => {
      setOpenedPlaylist(playlist);
      library.open(playlist.id);
    },
    [library],
  );

  /* 뒤로가기(브라우저)로도 시트와 상세 화면이 닫히게 한다. */
  useEffect(() => {
    const onPopState = () => {
      if (sheets.closeTopmost()) {
        return;
      }
      if (openedPlaylist) {
        setOpenedPlaylist(null);
        return;
      }
      if (tab !== 'PLAYER') {
        setTab('PLAYER');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [sheets, openedPlaylist, tab]);

  /*
   * 오디오 엘리먼트는 **어느 화면에서나 같은 하나**여야 한다.
   * 화면을 옮길 때마다 새로 만들면 재생이 끊기고, iOS 에서는 두 번째 곡부터
   * 소리가 나지 않는다(사용자 제스처로 열린 엘리먼트만 이후 재생이 허용된다).
   */
  const audio = <audio ref={player.audioRef} preload="auto" playsInline />;

  if (session.status === 'checking') {
    return (
      <main className="h-dvh">
        <SplashScreen />
        {audio}
      </main>
    );
  }

  if (session.status === 'signedOut') {
    return (
      <main className="h-dvh">
        <SignInScreen
          canUseGoogleLogin={session.canUseGoogleLogin}
          onConnectCookie={session.connect}
          isBusy={session.isBusy}
          error={session.error}
          authError={authError}
        />
        {audio}
      </main>
    );
  }

  const showMiniPlayer = tab !== 'PLAYER' && !!player.track.videoId;
  const visiblePlaylists = hidden.visible(library.playlists);

  const renderLibraryTab = () => {
    if (openedPlaylist) {
      return (
        <PlaylistDetailScreen
          playlist={openedPlaylist}
          data={library.tracks}
          more={library.more}
          isLoading={library.isTracksLoading}
          currentVideoId={player.track.videoId}
          onBack={() => setOpenedPlaylist(null)}
          onPlayAll={() => playOpened(0)}
          onSelectTrack={playOpened}
        />
      );
    }

    return (
      <LibraryScreen
        playlists={visiblePlaylists}
        isLoading={library.isLoading}
        isSignedIn={isSignedIn}
        onOpen={handleOpenPlaylist}
        onPlay={playlist => void playPlaylist(playlist.id)}
        onRefresh={library.refresh}
        onEditVisibility={sheets.visibility.open}
      />
    );
  };

  return (
    <main className="flex h-dvh flex-col">
      <AppHeader
        profile={session.profile}
        onProfileClick={sheets.account.open}
        onSleepClick={sheets.sleep.open}
        isSleepTimerRunning={sleep.status.isRunning || sleep.status.isWaitingForPlayback}
      />

      <div
        className="min-h-0 flex-1"
        style={{paddingBottom: showMiniPlayer ? MINI_PLAYER_HEIGHT : 0}}>
        <ScreenTransition id={openedPlaylist ? `${tab}:${openedPlaylist.id}` : tab}>
          {tab === 'PLAYER' ? (
            <PlayerScreen
              track={player.track}
              onToggle={player.actions.toggle}
              onNext={player.actions.next}
              onPrev={player.actions.prev}
              onSeek={player.actions.seek}
              onOpenQueue={sheets.queue.open}
              onOpenLibrary={() => setTab('LIBRARY')}
            />
          ) : tab === 'SETTINGS' ? (
            <SettingsScreen savedAt={session.savedAt} />
          ) : (
            renderLibraryTab()
          )}
        </ScreenTransition>
      </div>

      <div className="fixed inset-x-0 z-20" style={{bottom: TAB_BAR_HEIGHT}}>
        <Reveal visible={showMiniPlayer}>
          <MiniPlayer
            track={player.track}
            onExpand={() => setTab('PLAYER')}
            onToggle={player.actions.toggle}
            onNext={player.actions.next}
            onPrev={player.actions.prev}
          />
        </Reveal>
      </div>

      <TabBar current={tab} onSelect={setTab} />

      <PlaylistQueueSheet
        visible={sheets.queue.isOpen}
        tracks={player.queue}
        more={player.more}
        currentVideoId={player.track.videoId}
        onClose={sheets.queue.close}
        onSelect={index => {
          player.actions.select(index);
          sheets.queue.close();
        }}
      />

      <PlaylistVisibilitySheet
        visible={sheets.visibility.isOpen}
        playlists={library.playlists}
        hiddenIds={hidden.hiddenIds}
        onClose={sheets.visibility.close}
        onConfirm={ids => {
          hidden.replace(ids);
          sheets.visibility.close();
        }}
      />

      <SleepTimerSheet
        visible={sheets.sleep.isOpen}
        playlists={visiblePlaylists}
        settings={sleep.settings}
        status={sleep.status}
        onClose={sheets.sleep.close}
        onChange={sleep.update}
        onStart={handleSleepStart}
        onStop={sleep.stop}
      />

      <AccountSheet
        visible={sheets.account.isOpen}
        profile={session.profile}
        savedAt={session.savedAt}
        onClose={sheets.account.close}
        onSignOut={() => {
          sheets.account.close();
          void session.disconnect();
        }}
      />

      {audio}
    </main>
  );
};
