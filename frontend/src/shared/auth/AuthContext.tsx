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
import type { AchievementPublic, XpRewardPublic } from '../api/games';
import { getToken, GUEST_TOKEN, isGuestMode, setToken } from '../api/client';

type AuthContextValue = {
  user: UserPublic | null;
  /** 첫 로딩 중 (저장된 토큰으로 /me 확인 중) */
  loading: boolean;
  /** 게스트 모드 — 백엔드 저장 없이 게임만 즐기는 임시 세션. */
  isGuest: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string) => Promise<void>;
  loginAsGuest: () => void;
  logout: () => void;
  /** 게임 완료 응답의 progression 으로 사용자 진행을 즉시 반영. */
  updateProgression: (p: ProgressionPublic) => void;
  /** 최근 XP 적립 — 토스트 알림용. ~6초 후 자동으로 null. */
  lastReward: XpRewardPublic | null;
  reportReward: (r: XpRewardPublic | null | undefined) => void;
  /** 새로 해금된 도전과제 큐 — 토스트로 하나씩 노출 후 dismiss. */
  unlockQueue: AchievementPublic[];
  reportUnlocks: (achievements: AchievementPublic[] | null | undefined) => void;
  dismissUnlock: (code: string) => void;
  /** 코인 / 잠금해제 변화 후 user 정보를 재조회. */
  refreshMe: () => Promise<void>;
};

/** 게스트 세션의 가짜 유저 — UI 가 user 가 있을 때처럼 자연스럽게 동작하도록. */
const GUEST_USER: UserPublic = {
  id: -1,
  email: 'guest@local',
  created_at: new Date().toISOString(),
  progression: {
    total_xp: 0,
    level: 1,
    xp_into_level: 0,
    xp_needed: 100,
  },
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserPublic | null>(() =>
    isGuestMode() ? GUEST_USER : null,
  );
  const [loading, setLoading] = useState<boolean>(
    () => getToken() !== null && !isGuestMode(),
  );
  const [lastReward, setLastReward] = useState<XpRewardPublic | null>(null);
  const [unlockQueue, setUnlockQueue] = useState<AchievementPublic[]>([]);

  // 앱 시작 시 저장된 토큰이 있으면 /me 로 검증. 게스트면 그 단계를 건너뛴다.
  useEffect(() => {
    let cancelled = false;
    if (getToken() === null || isGuestMode()) {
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

  const loginAsGuest = useCallback(() => {
    setToken(GUEST_TOKEN);
    setUser(GUEST_USER);
    setLastReward(null);
    setUnlockQueue([]);
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setLastReward(null);
    setUnlockQueue([]);
  }, []);

  const updateProgression = useCallback((p: ProgressionPublic) => {
    setUser((u) => (u ? { ...u, progression: p } : u));
  }, []);

  const reportReward = useCallback((r: XpRewardPublic | null | undefined) => {
    if (r && r.amount > 0) setLastReward(r);
  }, []);

  const reportUnlocks = useCallback((items: AchievementPublic[] | null | undefined) => {
    if (!items || items.length === 0) return;
    setUnlockQueue((prev) => {
      // 중복 방지 — 같은 code 가 이미 큐에 있으면 무시.
      const seen = new Set(prev.map((a) => a.code));
      const merged = [...prev];
      for (const a of items) if (!seen.has(a.code)) merged.push(a);
      return merged;
    });
  }, []);

  const dismissUnlock = useCallback((code: string) => {
    setUnlockQueue((prev) => prev.filter((a) => a.code !== code));
  }, []);

  const refreshMe = useCallback(async () => {
    if (isGuestMode()) return;
    try {
      const me = await fetchMe();
      setUser(me);
    } catch {
      // 토큰 만료 등 — 조용히 무시. 다음 인증 시점에 처리됨.
    }
  }, []);

  const isGuest = user?.id === -1;

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      isGuest,
      login,
      signup,
      loginAsGuest,
      logout,
      updateProgression,
      lastReward,
      reportReward,
      unlockQueue,
      reportUnlocks,
      dismissUnlock,
      refreshMe,
    }),
    [
      user,
      loading,
      isGuest,
      login,
      signup,
      loginAsGuest,
      logout,
      updateProgression,
      lastReward,
      reportReward,
      unlockQueue,
      reportUnlocks,
      dismissUnlock,
      refreshMe,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth는 <AuthProvider> 안에서만 사용할 수 있습니다.');
  return ctx;
}
