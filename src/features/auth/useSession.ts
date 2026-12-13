'use client';

import {useCallback, useEffect, useMemo, useState} from 'react';

import {EMPTY_PROFILE} from '@/config';
import {connectSession, disconnectSession, fetchSession} from '@/core/youtube/api';
import type {SessionStatus, SessionVerdict, UserProfile} from '@/types';

import {decideSessionStatus, profileForSession} from './sessionPolicy';

/** 서버의 답을 기다리는 한계(ms). 느린 서버가 스플래시에 가두지 않게 한다. */
export const SESSION_TIMEOUT_MS = 8_000;

export interface Session {
  status: SessionStatus;
  profile: UserProfile;
  /** 연결한 시각(ISO). 설정 화면이 보여 준다. */
  savedAt: string;
  /** 어느 방식으로 연결됐는가. */
  mode: 'oauth' | 'cookie' | 'none';
  /** 서버에 OAuth 가 설정돼 있는가. */
  canUseGoogleLogin: boolean;
  error: string;
  isBusy: boolean;
  connect(value: string): Promise<boolean>;
  disconnect(): Promise<void>;
  refresh(): void;
}

/**
 * 서버에 유튜브 세션이 있는지 확인하고, 그 결과로 화면을 가른다.
 *
 * 앱 버전의 useSessionGate 와 같은 자리다. 판단 규칙은 여기 없다 ——
 * sessionPolicy 가 갖고 있다. 여기서는 근거를 모아 오는 일만 한다.
 */
export function useSession(): Session {
  const [serverVerdict, setVerdict] = useState<SessionVerdict | undefined>(undefined);
  const [profile, setProfile] = useState<UserProfile>(EMPTY_PROFILE);
  const [savedAt, setSavedAt] = useState('');
  const [mode, setMode] = useState<'oauth' | 'cookie' | 'none'>('none');
  const [canUseGoogleLogin, setCanUseGoogleLogin] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [error, setError] = useState('');
  const [isBusy, setBusy] = useState(false);

  const refresh = useCallback(() => {
    fetchSession()
      .then(snapshot => {
        setVerdict(snapshot.status);
        setProfile(snapshot.profile);
        setSavedAt(snapshot.savedAt);
        setMode(snapshot.mode);
        setCanUseGoogleLogin(snapshot.canUseGoogleLogin);
      })
      .catch(() => {
        /* 못 물어본 것을 "없다"로 읽지 않는다. 시한이 대신 결론을 낸다. */
      });
  }, []);

  useEffect(refresh, [refresh]);

  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), SESSION_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, []);

  const connect = useCallback(
    async (value: string) => {
      setBusy(true);
      setError('');
      try {
        const result = await connectSession(value);
        if (!result.ok) {
          setError(result.error);
          return false;
        }
        refresh();
        return true;
      } finally {
        /*
         * 무슨 일이 있어도 표시를 걷는다. 예전에는 여기서 던지면 "확인하는 중"이
         * 영원히 남아, 사용자가 무엇이 잘못됐는지 알 길이 없었다.
         */
        setBusy(false);
      }
    },
    [refresh],
  );

  const disconnect = useCallback(async () => {
    await disconnectSession();
    setVerdict('signedOut');
    setProfile(EMPTY_PROFILE);
    setSavedAt('');
    setMode('none');
  }, []);

  const status = useMemo(
    () =>
      decideSessionStatus({
        serverVerdict,
        hasServerSession: serverVerdict === undefined ? undefined : serverVerdict === 'signedIn',
        timedOut,
      }),
    [serverVerdict, timedOut],
  );

  return {
    status,
    profile: profileForSession(profile, status),
    savedAt,
    mode,
    canUseGoogleLogin,
    error,
    isBusy,
    connect,
    disconnect,
    refresh,
  };
}
