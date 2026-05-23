/**
 * 통합 알림 페이지 — 방명록 / 도전과제 / 레벨업 등 모든 알림을 한곳에서.
 *
 * 진입 시 자동으로 모두 읽음 처리 — 사이드바 배지가 즉시 사라지도록.
 */
import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchNotifications,
  markNotificationsSeen,
  type Notification,
} from '../api/notifications';
import { PageHeader } from './PageHeader';
import { Skeleton } from './Skeleton';
import {
  HiOutlineChatBubbleOvalLeft,
  HiOutlineStar,
  HiOutlineSparkles,
  HiOutlineHome,
  HiOutlineBellAlert,
  HiOutlineUserGroup,
  HiOutlineFire,
  HiOutlineTrophy,
} from 'react-icons/hi2';

export function NotificationsPage() {
  const qc = useQueryClient();
  const { data: items = [], isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: fetchNotifications,
    staleTime: 30_000,
  });
  const markSeen = useMutation({
    mutationFn: markNotificationsSeen,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notifications-unread'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  // 진입 시 자동 읽음 처리
  useEffect(() => {
    markSeen.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="ds-page">
      <div className="ds-page__inner">
        <PageHeader eyebrow="알림" title="최근 활동" />
        {isLoading && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 16 }}>
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                style={{
                  display: 'flex',
                  gap: 12,
                  padding: 12,
                  background: 'var(--color-surface)',
                  border: '1px solid var(--color-hairline)',
                  borderRadius: 10,
                }}
              >
                <Skeleton width={28} height={28} radius={14} />
                <div style={{ flex: 1 }}>
                  <Skeleton width="60%" height={14} style={{ marginBottom: 6 }} />
                  <Skeleton width="30%" height={11} />
                </div>
              </div>
            ))}
          </div>
        )}
        {!isLoading && items.length === 0 && (
          <p className="ds-caption" style={{ opacity: 0.6, marginTop: 16 }}>
            아직 받은 알림이 없습니다. 도전과제를 풀거나 방명록에 메시지를 받으면 여기에 표시됩니다.
          </p>
        )}
        <div className="ds-notifications">
          {items.map((n) => (
            <NotificationItem key={n.id} n={n} />
          ))}
        </div>
      </div>
    </div>
  );
}

function NotificationItem({ n }: { n: Notification }) {
  const Icon = iconFor(n.kind);
  const color = colorFor(n.kind);
  return (
    <div className={`ds-notification${n.seen ? ' ds-notification--seen' : ''}`}>
      <div className="ds-notification__icon" style={{ color }}>
        <Icon size={18} />
      </div>
      <div className="ds-notification__body">
        <div className="ds-notification__msg">{n.message}</div>
        <div className="ds-notification__time">{relativeTime(new Date(n.created_at))}</div>
      </div>
      {!n.seen && <div className="ds-notification__dot" style={{ background: color }} />}
    </div>
  );
}

function iconFor(kind: string) {
  switch (kind) {
    case 'guestbook':
      return HiOutlineChatBubbleOvalLeft;
    case 'achievement':
      return HiOutlineStar;
    case 'level_up':
      return HiOutlineSparkles;
    case 'room_visit':
      return HiOutlineHome;
    case 'friend_achievement':
    case 'friend_level_up':
    case 'friend_request':
    case 'friend_accepted':
      return HiOutlineUserGroup;
    case 'friend_daily_win':
      return HiOutlineTrophy;
    case 'streak_reward':
      return HiOutlineFire;
    default:
      return HiOutlineBellAlert;
  }
}

function colorFor(kind: string): string {
  switch (kind) {
    case 'guestbook':
      return '#22d3ee';
    case 'achievement':
      return '#fde047';
    case 'level_up':
      return '#a855f7';
    case 'room_visit':
      return '#22c55e';
    case 'friend_achievement':
      return '#fde047';
    case 'friend_level_up':
      return '#a855f7';
    case 'friend_daily_win':
      return '#22d3ee';
    case 'friend_request':
      return '#ec4899';
    case 'friend_accepted':
      return '#22c55e';
    case 'streak_reward':
      return '#f97316';
    default:
      return '#f472b6';
  }
}

function relativeTime(d: Date): string {
  const diff = Date.now() - d.getTime();
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return '방금 전';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}분 전`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}시간 전`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}일 전`;
  return d.toLocaleDateString('ko-KR');
}
