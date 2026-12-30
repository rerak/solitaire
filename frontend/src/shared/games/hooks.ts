import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import { GAMES, type GameId } from './catalog';

/** 요소의 실제 안쪽 크기. 판을 폭과 높이 모두에 맞추기 위해 쓴다. */
export function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, ...size };
}

export type GameNav = {
  /** 다른 게임을 바로 연다 (로비가 있으면 로비부터) */
  openGame: (id: GameId) => void;
  canOpen: (id: GameId) => boolean;
  /** 오늘의 챌린지에서 들어왔으면 나갈 때도 그곳으로 돌아간다 */
  fromDaily: boolean;
};

export const GameNavContext = createContext<GameNav | null>(null);

export function useGameNav(): GameNav | null {
  return useContext(GameNavContext);
}

/** 나가기 버튼에 쓰는 말 — 누르면 도착하는 곳의 이름 */
export function useExitLabel(game: GameId, override?: string): string {
  const nav = useGameNav();
  if (override) return override;
  if (nav?.fromDaily) return '오늘의 챌린지';
  return GAMES[game].lobbyLabel ?? '게임 목록';
}
