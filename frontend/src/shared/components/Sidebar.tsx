import { useAuth } from '../auth/AuthContext';
import type { ReactNode } from 'react';

export type NavKey = 'lobby' | 'stats' | 'achievements' | 'settings';

type NavDef = {
  key: NavKey;
  label: string;
  icon: string;
};

const NAV: NavDef[] = [
  { key: 'lobby', label: '게임', icon: '◇' },
  { key: 'stats', label: '통계', icon: '▤' },
  { key: 'achievements', label: '도전과제', icon: '★' },
  { key: 'settings', label: '설정', icon: '⚙' },
];

type Props = {
  active: NavKey;
  onNavigate: (key: NavKey) => void;
  /** 게임 진행 중일 때 표시되는 "현재 게임으로" 링크 */
  gameInProgress?: boolean;
  onResumeGame?: () => void;
};

export function Sidebar({ active, onNavigate, gameInProgress, onResumeGame }: Props) {
  const { user, logout } = useAuth();

  return (
    <aside className="ds-sidebar">
      <div className="ds-sidebar__brand">
        <div className="ds-eyebrow">Modena × Cupertino</div>
        <div
          className="mt-1"
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: 17,
            fontWeight: 600,
            letterSpacing: -0.3,
            lineHeight: 1.2,
          }}
        >
          클론다이크 솔리테어
        </div>
      </div>

      <nav className="ds-sidebar__nav" aria-label="주요 메뉴">
        {NAV.map((item) => (
          <NavItem
            key={item.key}
            active={item.key === active}
            onClick={() => onNavigate(item.key)}
            icon={item.icon}
          >
            {item.label}
          </NavItem>
        ))}

        {gameInProgress && onResumeGame && (
          <button
            type="button"
            onClick={onResumeGame}
            className="ds-nav-item mt-3"
            style={{ color: 'var(--color-primary)' }}
          >
            <span className="ds-nav-dot" />
            <span>게임으로</span>
          </button>
        )}
      </nav>

      <div className="ds-sidebar__footer">
        <div className="ds-eyebrow" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {user?.email ?? '게스트'}
        </div>
        <button
          type="button"
          onClick={logout}
          className="ds-nav-item"
          aria-label="로그아웃"
        >
          <span className="ds-nav-item__icon">⎋</span>
          <span>로그아웃</span>
        </button>
      </div>
    </aside>
  );
}

function NavItem({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`ds-nav-item ${active ? 'ds-nav-item--active' : ''}`}
      aria-current={active ? 'page' : undefined}
    >
      <span className="ds-nav-item__icon" aria-hidden>
        {icon}
      </span>
      <span>{children}</span>
    </button>
  );
}
