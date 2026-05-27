/**
 * 리더보드 페이지 — 게임별 상위 10명 + 본인 순위 + 글로벌/친구 탭.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import {
  fetchLeaderboards,
  type LeaderboardCategory,
  type LeaderboardSeason,
} from '../api/leaderboards';
import { PageHeader } from './PageHeader';
import { Skeleton } from './Skeleton';

export function LeaderboardsPage() {
  const { user } = useAuth();
  const [scope, setScope] = useState<'global' | 'friends'>('global');
  const [season, setSeason] = useState<LeaderboardSeason>('all');
  const { data, isLoading } = useQuery({
    queryKey: ['leaderboards', scope, season],
    queryFn: () => fetchLeaderboards(scope, season),
    staleTime: 60_000,
  });

  return (
    <div className="ds-page">
      <div className="ds-page__inner">
        <PageHeader eyebrow="리더보드" title="베스트 플레이어" />

        <div
          className="ds-segmented mt-3"
          role="tablist"
          style={{ alignSelf: 'flex-start', marginBottom: 8, maxWidth: 320 }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={scope === 'global'}
            className={`ds-segmented__btn ${scope === 'global' ? 'ds-segmented__btn--active' : ''}`}
            onClick={() => setScope('global')}
          >
            <span className="ds-segmented__label">🌐 글로벌</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={scope === 'friends'}
            className={`ds-segmented__btn ${scope === 'friends' ? 'ds-segmented__btn--active' : ''}`}
            onClick={() => setScope('friends')}
          >
            <span className="ds-segmented__label">👥 친구</span>
          </button>
        </div>

        {/* 시즌 선택 — 주간 / 월간 / 전체 */}
        <div
          style={{ display: 'flex', gap: 6, marginBottom: 16, flexWrap: 'wrap' }}
        >
          {(
            [
              { id: 'week', label: '주간 시즌' },
              { id: 'month', label: '월간 시즌' },
              { id: 'all', label: '역대' },
            ] as { id: LeaderboardSeason; label: string }[]
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSeason(opt.id)}
              style={{
                padding: '4px 12px',
                background: season === opt.id ? 'var(--color-primary)' : 'var(--color-canvas-elevated)',
                color: season === opt.id ? '#fff' : 'var(--color-ink-on-canvas)',
                border: `1px solid ${season === opt.id ? 'var(--color-primary)' : 'var(--color-hairline)'}`,
                borderRadius: 999,
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {isLoading && (
          <div className="ds-leaderboards">
            {Array.from({ length: 4 }).map((_, i) => (
              <section key={i} className="ds-leaderboard">
                <Skeleton width="50%" height={20} style={{ marginBottom: 12 }} />
                <Skeleton width="100%" height={180} />
              </section>
            ))}
          </div>
        )}

        {data && (
          <div className="ds-leaderboards">
            {data.categories.map((cat) => (
              <LeaderboardCard
                key={`${cat.game_type}-${cat.metric}`}
                cat={cat}
                myUserId={user?.id ?? -999}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function LeaderboardCard({
  cat,
  myUserId,
}: {
  cat: LeaderboardCategory;
  myUserId: number;
}) {
  const myInTop = cat.entries.some((e) => e.user_id === myUserId);
  return (
    <section className="ds-leaderboard">
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <h3 className="ds-leaderboard__title">{cat.label}</h3>
        <span
          className="ds-eyebrow"
          style={{ color: 'var(--color-body-muted)', fontSize: 11 }}
        >
          {cat.total_players} 명
        </span>
      </header>

      {cat.entries.length === 0 ? (
        <p className="ds-caption" style={{ opacity: 0.6 }}>
          아직 기록이 없습니다 — 첫 주인공이 되어보세요!
        </p>
      ) : (
        <ol className="ds-leaderboard__list">
          {cat.entries.map((e) => (
            <li
              key={e.user_id}
              className={`ds-leaderboard__row ${
                e.user_id === myUserId ? 'ds-leaderboard__row--me' : ''
              }`}
            >
              <span className={`ds-leaderboard__rank ds-leaderboard__rank--${rankClass(e.rank)}`}>
                {e.rank === 1 ? '🥇' : e.rank === 2 ? '🥈' : e.rank === 3 ? '🥉' : e.rank}
              </span>
              <span className="ds-leaderboard__name">
                {e.display_name}
                {e.user_id === myUserId && (
                  <span
                    className="ds-eyebrow"
                    style={{ marginLeft: 6, color: 'var(--color-primary)' }}
                  >
                    나
                  </span>
                )}
                <span className="ds-leaderboard__level">Lv {e.level}</span>
              </span>
              <span className="ds-leaderboard__value">{formatValue(cat.metric, e.value)}</span>
            </li>
          ))}
        </ol>
      )}

      {cat.my_rank !== null && cat.my_value !== null && !myInTop && (
        <div
          className="ds-leaderboard__me-strip"
          style={{
            marginTop: 12,
            padding: '8px 12px',
            background: 'var(--color-canvas-elevated)',
            border: '1px dashed var(--color-primary)',
            borderRadius: 8,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: 13,
          }}
        >
          <span>
            <span className="ds-eyebrow" style={{ color: 'var(--color-primary)' }}>
              나
            </span>{' '}
            #{cat.my_rank} / {cat.total_players}
          </span>
          <span style={{ fontWeight: 600 }}>{formatValue(cat.metric, cat.my_value)}</span>
        </div>
      )}

      {cat.my_rank === null && cat.entries.length > 0 && (
        <p className="ds-caption" style={{ marginTop: 8, opacity: 0.6, fontSize: 12 }}>
          아직 이 카테고리에 기록이 없습니다.
        </p>
      )}
    </section>
  );
}

function rankClass(rank: number): string {
  if (rank === 1) return 'gold';
  if (rank === 2) return 'silver';
  if (rank === 3) return 'bronze';
  return 'rest';
}

function formatValue(metric: string, v: number): string {
  if (metric === 'fastest_win') {
    const m = Math.floor(v / 60);
    const s = v % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }
  if (metric === 'wins') return `${v}승`;
  if (metric === 'fewest_moves') return `${v}회`;
  if (metric === 'highest_level') return `${v}단계`;
  // best_lines: 테트리스 라인 / 2048 최고 타일 모두 숫자만으로 충분.
  return v.toLocaleString('en-US');
}
