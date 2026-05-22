import { useQuery } from '@tanstack/react-query';
import {
  fetchStats,
  type BreakoutStatsPublic,
  type FreeCellStatsPublic,
  type SolitaireStatsPublic,
  type TetrisStatsPublic,
  type YutnoriStatsPublic,
} from '../api/games';
import { ApiError } from '../api/client';
import { Eyebrow } from './Badge';
import { PageHeader } from './PageHeader';

function formatDuration(seconds: number | null): string {
  if (seconds === null) return '—';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m === 0) return `${s}초`;
  return `${m}분 ${String(s).padStart(2, '0')}초`;
}

function formatPercent(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}

function formatNumber(n: number | null): string {
  return n === null ? '—' : n.toLocaleString('en-US');
}

export function StatsPage() {
  const { data: stats, error } = useQuery({
    queryKey: ['stats'],
    queryFn: fetchStats,
  });

  const errorMessage = error
    ? error instanceof ApiError
      ? error.message
      : '통계를 불러오지 못했습니다.'
    : null;

  return (
    <div className="ds-page">
      <div className="ds-page__inner">
        <PageHeader eyebrow="통계" title="나의 기록" />

        {errorMessage && <div className="ds-field-error">{errorMessage}</div>}
        {!stats && !errorMessage && <div className="ds-caption">불러오는 중…</div>}

        {stats && (
          <>
            <SolitaireSection stats={stats.solitaire} />
            <FreeCellSection stats={stats.freecell} />
            <TetrisSection stats={stats.tetris} />
            <BreakoutSection stats={stats.breakout} />
            <YutnoriSection stats={stats.yutnori} />
          </>
        )}
      </div>
    </div>
  );
}

function SolitaireSection({ stats }: { stats: SolitaireStatsPublic }) {
  return (
    <section className="ds-section">
      <Eyebrow>솔리테어</Eyebrow>
      <h2 className="ds-display-sm mt-2 mb-4">클론다이크 기록</h2>

      <div className="grid gap-4 mb-8 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="총 게임" value={String(stats.total_games)} />
        <StatTile label="총 승수" value={String(stats.total_wins)} />
        <StatTile label="승률" value={formatPercent(stats.win_rate)} />
        <StatTile label="최단 시간" value={formatDuration(stats.fastest_win_seconds)} />
        <StatTile label="현재 연승" value={`${stats.current_streak}`} />
        <StatTile label="최장 연승" value={`${stats.best_streak}`} />
        <StatTile label="일일 도전" value={`${stats.daily_attempt_count}`} />
        <StatTile label="일일 연속" value={`${stats.daily_consecutive_days}일`} />
      </div>

      <Eyebrow>난이도별</Eyebrow>
      <h3 className="ds-display-sm mt-2 mb-4" style={{ fontSize: 18 }}>
        난이도별 기록
      </h3>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.by_difficulty.map((d) => (
          <div
            key={d.difficulty}
            style={{
              background: 'var(--color-canvas-elevated)',
              border: '1px solid var(--color-hairline)',
              padding: 20,
            }}
          >
            <Eyebrow>{d.name}</Eyebrow>
            <div className="mt-3 flex flex-col gap-2 text-sm">
              <Row label="게임" value={String(d.games)} />
              <Row label="승리" value={String(d.wins)} />
              <Row label="승률" value={formatPercent(d.win_rate)} />
              <Row label="최단 시간" value={formatDuration(d.best_time_seconds)} />
              <Row label="최소 이동" value={d.best_moves ? `${d.best_moves}수` : '—'} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function TetrisSection({ stats }: { stats: TetrisStatsPublic }) {
  return (
    <section className="ds-section">
      <Eyebrow>테트리스</Eyebrow>
      <h2 className="ds-display-sm mt-2 mb-4">테트리스 기록</h2>

      {stats.total_games === 0 ? (
        <div
          className="ds-caption p-6"
          style={{
            background: 'var(--color-canvas-elevated)',
            border: '1px solid var(--color-hairline)',
          }}
        >
          아직 플레이한 게임이 없습니다. 한 판 끝내면 기록이 여기에 쌓입니다.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="총 게임" value={String(stats.total_games)} />
          <StatTile label="최고 점수" value={formatNumber(stats.best_score)} />
          <StatTile
            label="평균 점수"
            value={Math.round(stats.average_score).toLocaleString('en-US')}
          />
          <StatTile label="누적 라인" value={String(stats.total_lines)} />
          <StatTile label="한 판 최대 라인" value={formatNumber(stats.best_lines)} />
          <StatTile label="최고 레벨" value={formatNumber(stats.highest_level)} />
          <StatTile label="최장 플레이" value={formatDuration(stats.longest_duration_seconds)} />
        </div>
      )}
    </section>
  );
}

function FreeCellSection({ stats }: { stats: FreeCellStatsPublic }) {
  return (
    <section className="ds-section">
      <Eyebrow>FreeCell</Eyebrow>
      <h2 className="ds-display-sm mt-2 mb-4">프리셀 기록</h2>
      {stats.total_games === 0 ? (
        <div
          className="ds-caption p-6"
          style={{
            background: 'var(--color-canvas-elevated)',
            border: '1px solid var(--color-hairline)',
          }}
        >
          아직 플레이한 게임이 없습니다. 한 판 끝내면 기록이 여기에 쌓입니다.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="총 게임" value={String(stats.total_games)} />
          <StatTile label="총 승수" value={String(stats.total_wins)} />
          <StatTile label="승률" value={`${Math.round(stats.win_rate * 100)}%`} />
          <StatTile label="최단 시간" value={formatDuration(stats.fastest_win_seconds)} />
          <StatTile label="최소 이동" value={stats.best_moves ? `${stats.best_moves}수` : '—'} />
        </div>
      )}
    </section>
  );
}

function BreakoutSection({ stats }: { stats: BreakoutStatsPublic }) {
  return (
    <section className="ds-section">
      <Eyebrow>벽돌깨기</Eyebrow>
      <h2 className="ds-display-sm mt-2 mb-4">벽돌깨기 기록</h2>
      {stats.total_games === 0 ? (
        <div
          className="ds-caption p-6"
          style={{
            background: 'var(--color-canvas-elevated)',
            border: '1px solid var(--color-hairline)',
          }}
        >
          아직 플레이한 게임이 없습니다. 한 판 끝내면 기록이 여기에 쌓입니다.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="총 게임" value={String(stats.total_games)} />
          <StatTile label="완전 클리어" value={String(stats.total_wins)} />
          <StatTile label="최고 점수" value={formatNumber(stats.best_score)} />
          <StatTile
            label="평균 점수"
            value={Math.round(stats.average_score).toLocaleString('en-US')}
          />
          <StatTile label="누적 벽돌" value={String(stats.total_bricks)} />
          <StatTile label="한 판 최대 벽돌" value={formatNumber(stats.best_bricks)} />
          <StatTile label="최고 스테이지" value={formatNumber(stats.highest_level)} />
          <StatTile label="누적 아이템" value={String(stats.total_items)} />
        </div>
      )}
    </section>
  );
}

function YutnoriSection({ stats }: { stats: YutnoriStatsPublic }) {
  return (
    <section className="ds-section">
      <Eyebrow>윷놀이</Eyebrow>
      <h2 className="ds-display-sm mt-2 mb-4">윷놀이 기록</h2>
      {stats.total_games === 0 ? (
        <div
          className="ds-caption p-6"
          style={{
            background: 'var(--color-canvas-elevated)',
            border: '1px solid var(--color-hairline)',
          }}
        >
          아직 플레이한 게임이 없습니다. 친구와 한 판 끝내면 기록이 여기에 쌓입니다.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="총 게임" value={String(stats.total_games)} />
          <StatTile label="총 승수" value={String(stats.total_wins)} />
          <StatTile label="승률" value={`${Math.round(stats.win_rate * 100)}%`} />
          <StatTile
            label="최대 인원"
            value={stats.best_player_count ? `${stats.best_player_count}인` : '—'}
          />
        </div>
      )}
    </section>
  );
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        background: 'var(--color-canvas-elevated)',
        border: '1px solid var(--color-hairline)',
        padding: 20,
      }}
    >
      <Eyebrow>{label}</Eyebrow>
      <div
        className="mt-2"
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: 32,
          fontWeight: 600,
          letterSpacing: -0.5,
          lineHeight: 1.1,
        }}
      >
        {value}
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span style={{ color: 'var(--color-body-muted)' }}>{label}</span>
      <span style={{ color: 'var(--color-ink-on-canvas)' }}>{value}</span>
    </div>
  );
}
