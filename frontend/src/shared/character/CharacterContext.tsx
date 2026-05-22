/**
 * 캐릭터 외형 전역 상태 — 3D 허브와 설정 페이지가 같이 본다.
 *
 * 로그인 시 한 번 fetch, 설정 페이지에서 색/머리/액세서리를 바꾸면 즉시
 * 로컬 상태가 갱신되고 (Hub3D 가 바로 반영), 동시에 백엔드에 PUT 으로 저장.
 * 게스트 모드는 mock 응답 덕분에 똑같이 동작 — 다만 새로고침하면 기본값 복귀.
 */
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
  DEFAULT_CHARACTER,
  fetchCharacter,
  updateCharacter,
  type CharacterAppearance,
} from '../api/character';
import { useAuth } from '../auth/AuthContext';

type CharacterContextValue = {
  appearance: CharacterAppearance;
  /** 부분 업데이트 — 즉시 로컬 적용 + 백엔드 PUT (실패해도 로컬은 유지). */
  update: (patch: Partial<CharacterAppearance>) => void;
};

const CharacterContext = createContext<CharacterContextValue | undefined>(undefined);

export function CharacterProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [appearance, setAppearance] = useState<CharacterAppearance>(DEFAULT_CHARACTER);

  // 로그인한 유저가 바뀔 때마다 다시 로드
  useEffect(() => {
    if (!user) {
      setAppearance(DEFAULT_CHARACTER);
      return;
    }
    let cancelled = false;
    fetchCharacter()
      .then((data) => {
        if (!cancelled) setAppearance(data);
      })
      .catch(() => {
        // 실패하면 기본값 유지
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const update = useCallback((patch: Partial<CharacterAppearance>) => {
    setAppearance((cur) => ({ ...cur, ...patch }));
    // fire-and-forget — 저장 실패해도 로컬 상태는 유지
    updateCharacter(patch).catch(() => {
      // 무시
    });
  }, []);

  const value = useMemo<CharacterContextValue>(() => ({ appearance, update }), [appearance, update]);

  return <CharacterContext.Provider value={value}>{children}</CharacterContext.Provider>;
}

export function useCharacter(): CharacterContextValue {
  const ctx = useContext(CharacterContext);
  if (!ctx) throw new Error('useCharacter must be used within CharacterProvider');
  return ctx;
}
