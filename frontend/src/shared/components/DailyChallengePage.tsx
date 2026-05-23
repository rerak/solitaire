/**
 * 오늘의 챌린지 — 게임별 데일리. 모든 플레이어가 같은 시드/덱.
 *
 * 카드 한 개당:
 *  - 게임 이름 + 오늘의 상태 (안 함 / 도전 중 / 우승)
 *  - 시작 버튼 (이미 했으면 잠금)
 *  - 글로벌 / 친구 리더보드 탭
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  fetchAllDailyChallenges,
  fetchDailyLeaderboard,
  type DailyChallengeEntry,
  type DailyGameType,
  type DailyLeaderboardEntry,
} from '../api/daily';
import { Button } from './Button';
import { Eyebrow } from './Badge';
import { PageHeader } from './PageHeader';
import { Skeleton } from './Skeleton';

type Props = {
  onPlaySolitaireDaily: () => void;
  onPlayTetrisDaily: () => void;
  onPlay2048Daily: () => void;
  onPlayMatch3Daily: () => void;
};

const GAME_LABEL: Record<DailyGameType, string> = {
  solitaire: '솔리테어',
  tetris: '테트리스',
  g2048: '2048',
  match3: '과일 매치',
};

const GAME_TAGLINE: Record<DailyGameType, string> = {
  solitaire: '모두 같은 덱 · 빠른 우승 1위',
  tetris: '모두 같은 조각 순서 · 최고 점수 1위',
  g2048: '모두 같은 타일 순서 · 최고 점수 1위',
  match3: '모두 같은 보드 · 최고 점수 1위',
};

export function DailyChallengePage({
  onPlaySolitaireDaily,
  onPlayTetrisDaily,
  onPlay2048Daily,
  onPlayMatch3Daily,
}: Props) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['daily-all'],
    queryFn: fetchAllDailyChallenges,
    staleTime: 30_000,
  });

  function startFor(gt: DailyGameType) {
    if (gt === 'solitaire') onPlaySolitaireDaily();
    else if (gt === 'tetris') onPlayTetrisDaily();
    else if (gt === 'g2048') onPlay2048Daily();
    else if (gt === 'match3') onPlayMatch3Daily();
  }

  return (
    <div className="ds-page">
      <div className="ds-page__inner">
        <PageHeader
          eyebrow="오늘의 챌린지"
          title={data ? `데일리 — ${data.date}` : '오늘의 챌린지'}
        />
        <p className="ds-caption" style={{ marginTop: 4 }}>
          매일 모두에게 같은 시드. 친구와 같은 게임으로 경쟁하세요.
        </p>
        {error && (
          <p className="ds-field-error">데이터를 불러오지 못했습니다.</p>
        )}
        {isLoading && (
          <div className="ds-daily-grid">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="ds-daily-card">
                <Skeleton width="55%" height={20} style={{ marginBottom: 6 }} />
                <Skeleton width="40%" height={14} style={{ marginBottom: 14 }} />
                <Skeleton width="100%" height={100} radius={8} />
              </div>
            ))}
          </div>
        )}
        {data && (
          <div className="ds-daily-grid">
            {data.entries.map((e) => (
              <DailyCard
                key={e.game_type}
                entry={e}
                onPlay={() => startFor(e.game_type as DailyGameType)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function DailyCard({
  entry,
  onPlay,
}: {
  entry: DailyChallengeEntry;
  onPlay: () => void;
}) {
  const gt = entry.game_type as DailyGameType;
  const label = GAME_LABEL[gt] ?? entry.game_type;
  const status = entry.attempted
    ? entry.game_type === 'solitaire'
      ? entry.won
        ? `오늘 우승 · ${entry.duration_seconds ?? 0}초 · ${entry.moves ?? 0}수`
        : '오늘 도전 완료 — 내일 다시'
      : entry.game_type === 'tetris'
      ? `오늘 기록 · ${(entry.score ?? 0).toLocaleString('en-US')}점 · ${entry.lines ?? 0}줄`
      : `오늘 기록 · ${(entry.score ?? 0).toLocaleString('en-US')}점 · 최고 ${entry.lines ?? 0}`
    : GAME_TAGLINE[gt] ?? '같은 시드로 도전';

  return (
    <section className="ds-daily-card">
      <header className="ds-daily-card__head">
        <div>
          <Eyebrow>{entry.game_type === 'solitaire' ? '솔리테어' : '테트리스'} · 데일리</Eyebrow>
          <h3 className="ds-daily-card__title">{label}</h3>
          <p className="ds-daily-card__status">
            {entry.attempted && entry.game_type === 'solitaire' && entry.won && (
              <span className="ds-daily-card__badge ds-daily-card__badge--win">우승</span>
            )}
            {entry.attempted && entry.game_type === 'tetris' && (
              <span className="ds-daily-card__badge">완료</span>
            )}
            {status}
          </p>
        </div>
        <div>
          <Button
            variant={entry.attempted ? 'secondary' : 'primary'}
            onClick={onPlay}
            disabled={entry.attempted}
          >
            {entry.attempted ? '내일 다시' : '▶ 도전하기'}
          </Button>
        </div>
      </header>
      <DailyLeaderboardBox gameType={gt} />
    </section>
  );
}

function DailyLeaderboardBox({ gameType }: { gameType: DailyGameType }) {
  const [scope, setScope] = useState<'global' | 'friends'>('friends');
  const { data, isLoading, error } = useQuery({
    queryKey: ['daily-leaderboard', gameType, scope],
    queryFn: () => fetchDailyLeaderboard(gameType, scope),
    staleTime: 30_000,
  });

  return (
    <div className="ds-daily-card__board">
      <div className="ds-segmented" role="tablist" style={{ alignSelf: 'flex-start' }}>
        <button
          type="button"
          role="tab"
          aria-selected={scope === 'friends'}
          className={`ds-segmented__btn ${scope === 'friends' ? 'ds-segmented__btn--active' : ''}`}
          onClick={() => setScope('friends')}
        >
          <span className="ds-segmented__label">친구</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={scope === 'global'}
          className={`ds-segmented__btn ${scope === 'global' ? 'ds-segmented__btn--active' : ''}`}
          onClick={() => setScope('global')}
        >
          <span className="ds-segmented__label">글로벌</span>
        </button>
      </div>
      <div className="ds-daily-card__board-body">
        {error && <p className="ds-field-error">리더보드를 불러오지 못했습니다.</p>}
        {isLoading && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <Skeleton width="100%" height={20} />
            <Skeleton width="80%" height={18} />
            <Skeleton width="65%" height={18} />
          </div>
        )}
        {data && data.entries.length === 0 && (
          <p className="ds-caption" style={{ opacity: 0.6 }}>
            아직 오늘 기록이 없습니다 — 첫 도전자가 되어보세요!
          </p>
        )}
        {data && data.entries.length > 0 && (
          <ol className="ds-leaderboard__list">
            {data.entries.slice(0, 8).map((e) => (
              <LeaderboardRow
                key={e.user_id}
                entry={e}
                gameType={gameType}
              />
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

function LeaderboardRow({
  entry,
  gameType,
}: {
  entry: DailyLeaderboardEntry;
  gameType: DailyGameType;
}) {
  return (
    <li className="ds-leaderboard__row">
      <span className={`ds-leaderboard__rank ds-leaderboard__rank--${rankClass(entry.rank)}`}>
        {entry.rank === 1 ? '🥇' : entry.rank === 2 ? '🥈' : entry.rank === 3 ? '🥉' : entry.rank}
      </span>
      <span className="ds-leaderboard__name">
        {entry.display_name}
        <span className="ds-leaderboard__level">Lv {entry.level}</span>
      </span>
      <span className="ds-leaderboard__value">{formatValue(gameType, entry)}</span>
    </li>
  );
}

function rankClass(rank: number): string {
  if (rank === 1) return 'gold';
  if (rank === 2) return 'silver';
  if (rank === 3) return 'bronze';
  return 'rest';
}

function formatValue(gameType: DailyGameType, e: DailyLeaderboardEntry): string {
  if (gameType === 'tetris') return `${e.value.toLocaleString('en-US')}점`;
  if (gameType === 'solitaire') {
    if (!e.won) return '실패';
    const m = Math.floor(e.value / 60);
    const s = e.value % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }
  return String(e.value);
}
