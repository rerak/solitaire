import { useAuth } from '../auth/AuthContext';
import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchUnreadNotifications } from '../api/notifications';
import {
  HiOutlineSquares2X2,
  HiOutlineChartBar,
  HiOutlineTrophy,
  HiOutlineStar,
  HiOutlineCog6Tooth,
  HiOutlineArrowRightOnRectangle,
  HiOutlinePlay,
  HiOutlineInbox,
  HiOutlineUserGroup,
  HiOutlineCalendarDays,
  HiOutlineShoppingBag,
} from 'react-icons/hi2';

export type NavKey =
  | 'lobby'
  | 'daily'
  | 'shop'
  | 'stats'
  | 'achievements'
  | 'leaderboards'
  | 'notifications'
  | 'friends'
  | 'settings';

type NavDef = {
  key: NavKey;
  label: string;
  Icon: React.ComponentType<{ className?: string; size?: number }>;
};

const NAV: NavDef[] = [
  { key: 'lobby', label: '게임', Icon: HiOutlineSquares2X2 },
  { key: 'daily', label: '오늘의 챌린지', Icon: HiOutlineCalendarDays },
  { key: 'shop', label: '상점', Icon: HiOutlineShoppingBag },
  { key: 'friends', label: '친구', Icon: HiOutlineUserGroup },
  { key: 'stats', label: '통계', Icon: HiOutlineChartBar },
  { key: 'leaderboards', label: '리더보드', Icon: HiOutlineTrophy },
  { key: 'achievements', label: '도전과제', Icon: HiOutlineStar },
  { key: 'notifications', label: '알림', Icon: HiOutlineInbox },
  { key: 'settings', label: '설정', Icon: HiOutlineCog6Tooth },
];

type Props = {
  active: NavKey;
  onNavigate: (key: NavKey) => void;
  /** 게임 진행 중일 때 표시되는 "현재 게임으로" 링크 */
  gameInProgress?: boolean;
  onResumeGame?: () => void;
  /** 브랜드 로고 클릭 시 게임 허브로 — App 이 view 와 game 상태를 모두 리셋. */
  onGoHome?: () => void;
};

export function Sidebar({
  active,
  onNavigate,
  gameInProgress,
  onResumeGame,
  onGoHome,
}: Props) {
  const { user, isGuest, logout } = useAuth();
  const [logoBroken, setLogoBroken] = useState(false);
  const { data: unread } = useQuery({
    queryKey: ['notifications-unread'],
    queryFn: fetchUnreadNotifications,
    enabled: !!user && !isGuest,
    refetchInterval: 60_000, // 1분마다 갱신
    staleTime: 30_000,
  });
  const unreadCount = unread?.count ?? 0;

  return (
    <aside className="ds-sidebar">
      <button
        type="button"
        onClick={onGoHome}
        className="ds-sidebar__brand-button"
        aria-label="Rerak Game Land — 게임 허브로"
      >
        {!logoBroken ? (
          <img
            src="/logo.png"
            alt="Rerak Game Land"
            className="ds-sidebar__logo"
            onError={() => setLogoBroken(true)}
          />
        ) : (
          <span className="ds-sidebar__brand-text">
            <span className="ds-eyebrow">Rerak Game Land</span>
            <span
              className="mt-1"
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 17,
                fontWeight: 600,
                letterSpacing: -0.3,
                lineHeight: 1.2,
              }}
            >
              게임 모음
            </span>
          </span>
        )}
      </button>

      <nav className="ds-sidebar__nav" aria-label="주요 메뉴">
        {NAV.map((item) => (
          <NavItem
            key={item.key}
            active={item.key === active}
            onClick={() => onNavigate(item.key)}
            Icon={item.Icon}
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
            <span className="ds-nav-item__icon" aria-hidden><HiOutlinePlay size={18} /></span>
            <span>게임으로</span>
          </button>
        )}

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => onNavigate('notifications')}
            className="ds-inbox-badge"
            title="안 읽은 알림"
          >
            <span aria-hidden><HiOutlineInbox size={16} /></span>
            <span>새 알림</span>
            <span className="ds-inbox-badge__count">{unreadCount}</span>
          </button>
        )}
      </nav>

      <div className="ds-sidebar__footer">
        {!isGuest && user?.progression && <ProgressBar progression={user.progression} />}
        {isGuest && (
          <div
            className="ds-eyebrow"
            style={{
              color: 'var(--color-primary)',
              padding: '6px 8px',
              border: '1px solid var(--color-hairline)',
              borderRadius: 4,
              textAlign: 'center',
              marginBottom: 6,
            }}
          >
            게스트 모드
          </div>
        )}
        <div className="ds-eyebrow" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {isGuest
            ? '저장되지 않음'
            : user?.display_name?.trim()
            ? user.display_name
            : user?.email ?? '게스트'}
        </div>
        {!isGuest && (user?.login_streak ?? 0) > 0 && (
          <div
            className="ds-eyebrow"
            style={{
              color: 'var(--color-primary)',
              fontSize: 11,
              marginTop: 2,
            }}
            title="연속 출석"
          >
            🔥 {user!.login_streak} 일 연속
          </div>
        )}
        {!isGuest && (user?.coins ?? 0) > 0 && (
          <div
            className="ds-eyebrow"
            style={{
              color: 'var(--color-body-muted)',
              fontSize: 11,
              marginTop: 2,
            }}
            title="상점 코인"
          >
            ● {user!.coins!.toLocaleString('en-US')} 코인
          </div>
        )}
        <button type="button" onClick={logout} className="ds-nav-item" aria-label="로그아웃">
          <span className="ds-nav-item__icon" aria-hidden><HiOutlineArrowRightOnRectangle size={18} /></span>
          <span>{isGuest ? '나가기' : '로그아웃'}</span>
        </button>
      </div>
    </aside>
  );
}

function ProgressBar({
  progression,
}: {
  progression: NonNullable<import('../api/auth').UserPublic['progression']>;
}) {
  const pct = Math.min(
    100,
    Math.max(0, Math.round((progression.xp_into_level / Math.max(1, progression.xp_needed)) * 100)),
  );
  return (
    <div className="ds-progression" aria-label={`레벨 ${progression.level}`}>
      <div className="ds-progression__row">
        <span className="ds-progression__level">Lv {progression.level}</span>
        <span className="ds-progression__xp">
          {progression.xp_into_level} / {progression.xp_needed} XP
        </span>
      </div>
      <div className="ds-progression__bar">
        <div className="ds-progression__fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function NavItem({
  active,
  onClick,
  Icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  Icon: React.ComponentType<{ className?: string; size?: number }>;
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
        <Icon size={18} />
      </span>
      <span>{children}</span>
    </button>
  );
}
