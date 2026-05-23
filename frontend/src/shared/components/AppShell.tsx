import type { ReactNode } from 'react';
import { GameHubBackground } from './GameHubBackground';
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
 * 동적 우주 배경(`GameHubBackground`)을 전역 fixed 레이어로 깐다. 사이드바와
 * 메인 콘텐츠 모두 그 위에 떠 있어, 어느 페이지든 같은 정거장 안에 있는 느낌.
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
      <GameHubBackground />
      <Sidebar
        active={active}
        onNavigate={onNavigate}
        gameInProgress={gameInProgress}
        onResumeGame={onResumeGame}
        onGoHome={onGoHome}
      />
      {/* key 를 active 로 두면 페이지 전환 시 main 이 unmount/remount 되어
          CSS 진입 애니메이션 (ds-page-enter) 이 자연스럽게 재생된다. */}
      <main key={active} className="ds-shell__main ds-page-enter">{children}</main>
    </div>
  );
}
