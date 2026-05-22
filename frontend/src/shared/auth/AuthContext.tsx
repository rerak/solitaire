import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  fetchMe,
  login as loginRequest,
  register as registerRequest,
  type ProgressionPublic,
  type UserPublic,
} from '../api/auth';
import type { XpRewardPublic } from '../api/games';
import { getToken, setToken } from '../api/client';

type AuthContextValue = {
  user: UserPublic | null;
  /** 첫 로딩 중 (저장된 토큰으로 /me 확인 중) */
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string) => Promise<void>;
  logout: () => void;
  /** 게임 완료 응답의 progression 으로 사용자 진행을 즉시 반영. */
  updateProgression: (p: ProgressionPublic) => void;
  /** 최근 XP 적립 — 토스트 알림용. ~6초 후 자동으로 null. */
  lastReward: XpRewardPublic | null;
  reportReward: (r: XpRewardPublic | null | undefined) => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserPublic | null>(null);
  const [loading, setLoading] = useState<boolean>(() => getToken() !== null);
  const [lastReward, setLastReward] = useState<XpRewardPublic | null>(null);

  // 앱 시작 시 저장된 토큰이 있으면 /me 로 검증
  useEffect(() => {
    let cancelled = false;
    if (getToken() === null) {
      setLoading(false);
      return;
    }
    fetchMe()
      .then((me) => {
        if (!cancelled) setUser(me);
      })
      .catch(() => {
        if (!cancelled) {
          setToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 토스트 자동 만료
  useEffect(() => {
    if (!lastReward) return;
    const id = window.setTimeout(() => setLastReward(null), 6000);
    return () => window.clearTimeout(id);
  }, [lastReward]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await loginRequest(email, password);
    setToken(res.access_token);
    setUser(res.user);
  }, []);

  const signup = useCallback(async (email: string, password: string) => {
    const res = await registerRequest(email, password);
    setToken(res.access_token);
    setUser(res.user);
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setLastReward(null);
  }, []);

  const updateProgression = useCallback((p: ProgressionPublic) => {
    setUser((u) => (u ? { ...u, progression: p } : u));
  }, []);

  const reportReward = useCallback((r: XpRewardPublic | null | undefined) => {
    if (r && r.amount > 0) setLastReward(r);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      login,
      signup,
      logout,
      updateProgression,
      lastReward,
      reportReward,
    }),
    [user, loading, login, signup, logout, updateProgression, lastReward, reportReward],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth는 <AuthProvider> 안에서만 사용할 수 있습니다.');
  return ctx;
}
