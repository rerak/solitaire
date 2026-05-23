/**
 * "오늘 할 일" 위젯 — 게임 허브 상단에 표시.
 *
 * 3 가지 항목을 한 줄로 묶어줌:
 *  1. 일일 미션 진행 (X/Y)
 *  2. 일일 챌린지 도전 여부 (3 게임 중 몇 개)
 *  3. 안 읽은 알림 수
 *
 * 각 카드 클릭 → 해당 페이지로 이동.
 */
import { useQuery } from '@tanstack/react-query';
import { fetchDailyMissions } from '../api/dailyMissions';
import { fetchAllDailyChallenges } from '../api/daily';
import { fetchUnreadNotifications } from '../api/notifications';
import { useAuth } from '../auth/AuthContext';
import {
  HiOutlineCheckBadge,
  HiOutlineCalendarDays,
  HiOutlineInbox,
  HiOutlineFire,
} from 'react-icons/hi2';

type Props = {
  onGoDaily: () => void;
  onGoNotifications: () => void;
};

export function TodayWidget({ onGoDaily, onGoNotifications }: Props) {
  const { user, isGuest } = useAuth();
  const { data: missions = [] } = useQuery({
    queryKey: ['daily-missions'],
    queryFn: fetchDailyMissions,
    staleTime: 60_000,
    enabled: !isGuest,
  });
  const { data: daily } = useQuery({
    queryKey: ['daily-all'],
    queryFn: fetchAllDailyChallenges,
    staleTime: 60_000,
    enabled: !isGuest,
  });
  const { data: unread } = useQuery({
    queryKey: ['notifications-unread'],
    queryFn: fetchUnreadNotifications,
    enabled: !isGuest,
    refetchInterval: 60_000,
  });

  if (isGuest) return null;

  const missionsDone = missions.filter((m) => m.completed).length;
  const missionsTotal = missions.length;
  const dailyDone = daily ? daily.entries.filter((e) => e.attempted).length : 0;
  const dailyTotal = daily ? daily.entries.length : 0;
  const unreadCount = unread?.count ?? 0;
  const streak = user?.login_streak ?? 0;
  const allDailyDone = dailyTotal > 0 && dailyDone === dailyTotal;
  const allMissionsDone = missionsTotal > 0 && missionsDone === missionsTotal;

  return (
    <div className="ds-today-widget">
      <div className="ds-today-widget__head">
        <span className="ds-eyebrow">오늘 할 일</span>
        {streak > 0 && (
          <span className="ds-today-widget__streak">
            <HiOutlineFire size={14} /> {streak}일 연속
          </span>
        )}
      </div>
      <div className="ds-today-widget__cards">
        <TodayCard
          icon={<HiOutlineCheckBadge size={20} />}
          label="일일 미션"
          progress={`${missionsDone}/${missionsTotal}`}
          status={allMissionsDone ? '완료' : missionsTotal === 0 ? '없음' : '진행 중'}
          done={allMissionsDone}
        />
        <TodayCard
          icon={<HiOutlineCalendarDays size={20} />}
          label="데일리 챌린지"
          progress={`${dailyDone}/${dailyTotal}`}
          status={allDailyDone ? '오늘 끝' : '도전 가능'}
          done={allDailyDone}
          onClick={onGoDaily}
          highlight={!allDailyDone}
        />
        <TodayCard
          icon={<HiOutlineInbox size={20} />}
          label="알림"
          progress={unreadCount > 0 ? `+${unreadCount}` : '0'}
          status={unreadCount > 0 ? '안 읽음' : '모두 읽음'}
          done={unreadCount === 0}
          onClick={onGoNotifications}
          highlight={unreadCount > 0}
        />
      </div>
    </div>
  );
}

function TodayCard({
  icon,
  label,
  progress,
  status,
  done,
  onClick,
  highlight,
}: {
  icon: React.ReactNode;
  label: string;
  progress: string;
  status: string;
  done: boolean;
  onClick?: () => void;
  highlight?: boolean;
}) {
  const interactive = !!onClick;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!interactive}
      className={`ds-today-card ${done ? 'ds-today-card--done' : ''} ${
        highlight ? 'ds-today-card--highlight' : ''
      } ${interactive ? 'ds-today-card--clickable' : ''}`}
    >
      <div className="ds-today-card__icon">{icon}</div>
      <div className="ds-today-card__body">
        <div className="ds-today-card__label">{label}</div>
        <div className="ds-today-card__progress">{progress}</div>
      </div>
      <div className="ds-today-card__status">{status}</div>
    </button>
  );
}
