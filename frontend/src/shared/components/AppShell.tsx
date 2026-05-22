import type { ReactNode } from 'react';
import { Sidebar, type NavKey } from './Sidebar';

type Props = {
  active: NavKey;
  onNavigate: (key: NavKey) => void;
  gameInProgress?: boolean;
  onResumeGame?: () => void;
  onGoHome?: () => void;
  children: ReactNode;
};

/**
 * 인증된 사용자의 모든 페이지를 감싸는 레이아웃 — 좌측 사이드바 + 우측 메인.
 *
 * 모바일(<768px)에서는 사이드바가 상단 가로 바로 자동 전환된다 (index.css 미디어 쿼리).
 */
export function AppShell({
  active,
  onNavigate,
  gameInProgress,
  onResumeGame,
  onGoHome,
  children,
}: Props) {
  return (
    <div className="ds-shell">
      <Sidebar
        active={active}
        onNavigate={onNavigate}
        gameInProgress={gameInProgress}
        onResumeGame={onResumeGame}
        onGoHome={onGoHome}
      />
      <main className="ds-shell__main">{children}</main>
    </div>
  );
}
