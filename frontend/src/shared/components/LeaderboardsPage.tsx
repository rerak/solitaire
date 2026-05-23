/**
 * 글로벌 리더보드 페이지 — 게임별 상위 10명.
 */
import { useQuery } from '@tanstack/react-query';
import { fetchLeaderboards, type LeaderboardCategory } from '../api/leaderboards';
import { PageHeader } from './PageHeader';

export function LeaderboardsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['leaderboards'],
    queryFn: fetchLeaderboards,
    staleTime: 60_000,
  });

  return (
    <div className="ds-page">
      <div className="ds-page__inner">
        <PageHeader eyebrow="리더보드" title="글로벌 베스트" />
        {isLoading && <p className="ds-caption">불러오는 중…</p>}
        {data && (
          <div className="ds-leaderboards">
            {data.categories.map((cat) => (
              <LeaderboardCard key={`${cat.game_type}-${cat.metric}`} cat={cat} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function LeaderboardCard({ cat }: { cat: LeaderboardCategory }) {
  return (
    <section className="ds-leaderboard">
      <h3 className="ds-leaderboard__title">{cat.label}</h3>
      {cat.entries.length === 0 ? (
        <p className="ds-caption" style={{ opacity: 0.6 }}>
          아직 기록이 없습니다 — 첫 주인공이 되어보세요!
        </p>
      ) : (
        <ol className="ds-leaderboard__list">
          {cat.entries.map((e) => (
            <li key={e.user_id} className="ds-leaderboard__row">
              <span className={`ds-leaderboard__rank ds-leaderboard__rank--${rankClass(e.rank)}`}>
                {e.rank === 1 ? '🥇' : e.rank === 2 ? '🥈' : e.rank === 3 ? '🥉' : e.rank}
              </span>
              <span className="ds-leaderboard__name">
                {e.display_name}
                <span className="ds-leaderboard__level">Lv {e.level}</span>
              </span>
              <span className="ds-leaderboard__value">
                {formatValue(cat.metric, e.value)}
              </span>
            </li>
          ))}
        </ol>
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
  return v.toLocaleString('en-US');
}
