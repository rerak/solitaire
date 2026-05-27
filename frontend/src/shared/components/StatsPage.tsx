import { useQuery } from '@tanstack/react-query';
import {
  fetchStats,
  type BreakoutStatsPublic,
  type FreeCellStatsPublic,
  type MinesweeperStatsPublic,
  type SolitaireStatsPublic,
  type SudokuStatsPublic,
  type TetrisMultiStatsPublic,
  type TetrisStatsPublic,
  type WordOfTheDayStatsPublic,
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
            <OverviewCharts stats={stats} />
            <SolitaireSection stats={stats.solitaire} />
            <FreeCellSection stats={stats.freecell} />
            <TetrisSection stats={stats.tetris} />
            {stats.tetris_multi && <TetrisMultiSection stats={stats.tetris_multi} />}
            <BreakoutSection stats={stats.breakout} />
            {stats.minesweeper && <MinesweeperSection stats={stats.minesweeper} />}
            {stats.sudoku && <SudokuSection stats={stats.sudoku} />}
            {stats.wordoftheday && <WordOfTheDaySection stats={stats.wordoftheday} />}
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

function TetrisMultiSection({ stats }: { stats: TetrisMultiStatsPublic }) {
  return (
    <section className="ds-section">
      <Eyebrow>테트리스 2인 대전</Eyebrow>
      <h2 className="ds-display-sm mt-2 mb-4">대전 기록</h2>
      {stats.total_games === 0 ? (
        <div
          className="ds-caption p-6"
          style={{
            background: 'var(--color-canvas-elevated)',
            border: '1px solid var(--color-hairline)',
          }}
        >
          아직 대전 경험이 없습니다. 친구를 초대해서 첫 매치를 시작하세요!
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="총 매치" value={String(stats.total_games)} />
          <StatTile label="승" value={String(stats.total_wins)} />
          <StatTile label="승률" value={`${Math.round(stats.win_rate * 100)}%`} />
          <StatTile label="현재 연승" value={`${stats.current_streak}`} />
          <StatTile label="최장 연승" value={`${stats.best_streak}`} />
          <StatTile label="매치 최고 점수" value={formatNumber(stats.best_score)} />
          <StatTile label="매치 최다 라인" value={formatNumber(stats.best_lines)} />
        </div>
      )}
    </section>
  );
}

function MinesweeperSection({ stats }: { stats: MinesweeperStatsPublic }) {
  return (
    <section className="ds-section">
      <Eyebrow>지뢰찾기</Eyebrow>
      <h2 className="ds-display-sm mt-2 mb-4">지뢰찾기 기록</h2>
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
          <StatTile label="생존 횟수" value={String(stats.total_wins)} />
          <StatTile label="생존률" value={`${Math.round(stats.win_rate * 100)}%`} />
          <StatTile label="최단 시간" value={formatDuration(stats.fastest_win_seconds)} />
          <StatTile label="최고 점수" value={formatNumber(stats.best_score)} />
          <StatTile
            label="클리어 난이도"
            value={stats.won_by_difficulty.length > 0 ? stats.won_by_difficulty.join(' · ') : '—'}
          />
        </div>
      )}
    </section>
  );
}

function SudokuSection({ stats }: { stats: SudokuStatsPublic }) {
  return (
    <section className="ds-section">
      <Eyebrow>스도쿠</Eyebrow>
      <h2 className="ds-display-sm mt-2 mb-4">스도쿠 기록</h2>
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
          <StatTile label="완성 횟수" value={String(stats.total_wins)} />
          <StatTile label="완성률" value={`${Math.round(stats.win_rate * 100)}%`} />
          <StatTile label="최단 시간" value={formatDuration(stats.fastest_win_seconds)} />
          <StatTile label="최고 점수" value={formatNumber(stats.best_score)} />
          <StatTile label="무결점 완성" value={`${stats.perfect_wins}회`} />
          <StatTile
            label="클리어 난이도"
            value={stats.won_by_difficulty.length > 0 ? stats.won_by_difficulty.join(' · ') : '—'}
          />
        </div>
      )}
    </section>
  );
}

function WordOfTheDaySection({ stats }: { stats: WordOfTheDayStatsPublic }) {
  return (
    <section className="ds-section">
      <Eyebrow>오늘의 단어</Eyebrow>
      <h2 className="ds-display-sm mt-2 mb-4">단어 추측 기록</h2>
      {stats.total_wins === 0 ? (
        <div
          className="ds-caption p-6"
          style={{
            background: 'var(--color-canvas-elevated)',
            border: '1px solid var(--color-hairline)',
          }}
        >
          아직 맞춘 단어가 없습니다. 한 단어를 맞히면 기록이 여기에 쌓입니다.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="총 정답" value={`${stats.total_wins}회`} />
          <StatTile
            label="최소 추측"
            value={stats.best_guess_count !== null ? `${stats.best_guess_count}회` : '—'}
          />
          <StatTile label="평균 추측" value={`${stats.average_guess_count.toFixed(1)}회`} />
          <StatTile label="최고 연속" value={`${stats.best_streak}일`} />
          <StatTile label="현재 연속" value={`${stats.current_streak}일`} />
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

// =====================================================================
// 차트 — Overview (게임별 플레이 비율 + 승률 막대)
// =====================================================================

type CombinedStats = {
  solitaire: SolitaireStatsPublic;
  freecell: FreeCellStatsPublic;
  tetris: TetrisStatsPublic;
  breakout: BreakoutStatsPublic;
  yutnori: YutnoriStatsPublic;
  minesweeper?: MinesweeperStatsPublic | null;
  sudoku?: SudokuStatsPublic | null;
};

const GAME_COLORS: Record<string, string> = {
  solitaire: '#22d3ee',
  freecell: '#a855f7',
  tetris: '#fde047',
  breakout: '#f97316',
  yutnori: '#22c55e',
  minesweeper: '#94a3b8',
  sudoku: '#60a5fa',
};
const GAME_LABELS: Record<string, string> = {
  solitaire: '솔리테어',
  freecell: 'FreeCell',
  tetris: '테트리스',
  breakout: '벽돌깨기',
  yutnori: '윷놀이',
  minesweeper: '지뢰찾기',
  sudoku: '스도쿠',
};

function OverviewCharts({ stats }: { stats: CombinedStats }) {
  const counts = [
    { key: 'solitaire', value: stats.solitaire.total_games },
    { key: 'freecell', value: stats.freecell.total_games },
    { key: 'tetris', value: stats.tetris.total_games },
    { key: 'breakout', value: stats.breakout.total_games },
    { key: 'minesweeper', value: stats.minesweeper?.total_games ?? 0 },
    { key: 'sudoku', value: stats.sudoku?.total_games ?? 0 },
    { key: 'yutnori', value: stats.yutnori.total_games },
  ];
  const total = counts.reduce((s, c) => s + c.value, 0);

  // 승률 (테트리스/벽돌깨기는 score 기반 — 승률 없음)
  const winRates = [
    { key: 'solitaire', rate: stats.solitaire.win_rate, plays: stats.solitaire.total_games },
    { key: 'freecell', rate: stats.freecell.win_rate, plays: stats.freecell.total_games },
    { key: 'minesweeper', rate: stats.minesweeper?.win_rate ?? 0, plays: stats.minesweeper?.total_games ?? 0 },
    { key: 'sudoku', rate: stats.sudoku?.win_rate ?? 0, plays: stats.sudoku?.total_games ?? 0 },
    { key: 'yutnori', rate: stats.yutnori.win_rate, plays: stats.yutnori.total_games },
  ];

  if (total === 0) {
    return (
      <section className="ds-section">
        <div className="ds-section__header">
          <Eyebrow>한눈에 보기</Eyebrow>
          <h2 className="ds-display-sm" style={{ marginTop: 6 }}>아직 기록이 없습니다</h2>
          <p className="ds-caption" style={{ marginTop: 6 }}>
            게임을 한 판이라도 끝내면 여기 차트가 채워집니다.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="ds-section">
      <div className="ds-section__header">
        <Eyebrow>한눈에 보기</Eyebrow>
        <h2 className="ds-display-sm" style={{ marginTop: 6 }}>플레이 분포 · 승률</h2>
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: 16,
        }}
      >
        <ChartCard title="게임별 플레이 비율" subtitle={`총 ${total}판`}>
          <Donut data={counts} total={total} />
        </ChartCard>
        <ChartCard title="카드/보드 게임 승률" subtitle="플레이가 결과형인 게임만">
          <WinRateBars data={winRates} />
        </ChartCard>
      </div>
    </section>
  );
}

function ChartCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        padding: 18,
        background: 'var(--color-canvas-elevated)',
        border: '1px solid var(--color-hairline)',
        borderRadius: 8,
      }}
    >
      <div className="ds-eyebrow">{title}</div>
      {subtitle && (
        <p className="ds-caption" style={{ marginTop: 4, fontSize: 11 }}>
          {subtitle}
        </p>
      )}
      <div style={{ marginTop: 12 }}>{children}</div>
    </div>
  );
}

function Donut({
  data,
  total,
}: {
  data: { key: string; value: number }[];
  total: number;
}) {
  const SIZE = 180;
  const R = 70;
  const STROKE = 28;
  const CX = SIZE / 2;
  const CY = SIZE / 2;
  const C = 2 * Math.PI * R;
  let acc = 0;
  const arcs = data
    .filter((d) => d.value > 0)
    .map((d) => {
      const frac = d.value / total;
      const offset = -acc * C;
      const len = frac * C;
      acc += frac;
      return { ...d, offset, len, frac };
    });

  return (
    <div className="flex items-center gap-4 flex-wrap">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width={SIZE} height={SIZE}>
        <circle
          cx={CX}
          cy={CY}
          r={R}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth={STROKE}
        />
        {arcs.map((a) => (
          <circle
            key={a.key}
            cx={CX}
            cy={CY}
            r={R}
            fill="none"
            stroke={GAME_COLORS[a.key]}
            strokeWidth={STROKE}
            strokeDasharray={`${a.len} ${C - a.len}`}
            strokeDashoffset={a.offset}
            transform={`rotate(-90 ${CX} ${CY})`}
            style={{ transition: 'stroke-dasharray 400ms ease' }}
          />
        ))}
        <text
          x={CX}
          y={CY - 4}
          textAnchor="middle"
          fill="var(--color-ink-on-canvas)"
          fontSize="28"
          fontWeight="700"
        >
          {total}
        </text>
        <text
          x={CX}
          y={CY + 16}
          textAnchor="middle"
          fill="var(--color-body-muted)"
          fontSize="11"
        >
          총 게임
        </text>
      </svg>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: 12, lineHeight: 1.7 }}>
        {data.map((d) => (
          <li key={d.key} className="flex items-center gap-2">
            <span
              style={{
                display: 'inline-block',
                width: 10,
                height: 10,
                borderRadius: 2,
                background: GAME_COLORS[d.key],
              }}
            />
            <span style={{ color: 'var(--color-body-muted)', minWidth: 70 }}>
              {GAME_LABELS[d.key]}
            </span>
            <span style={{ color: 'var(--color-ink-on-canvas)', fontWeight: 600 }}>{d.value}</span>
            {d.value > 0 && (
              <span style={{ color: 'var(--color-body-muted)', fontSize: 11 }}>
                ({Math.round((d.value / total) * 100)}%)
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function WinRateBars({
  data,
}: {
  data: { key: string; rate: number; plays: number }[];
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {data.map((d) => {
        const pct = d.plays === 0 ? 0 : Math.round(d.rate * 100);
        return (
          <div key={d.key}>
            <div className="flex items-baseline justify-between" style={{ marginBottom: 4 }}>
              <span style={{ fontSize: 12, color: 'var(--color-body-muted)' }}>
                {GAME_LABELS[d.key]}
              </span>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                {d.plays === 0 ? '—' : `${pct}%`}
                <span style={{ color: 'var(--color-body-muted)', marginLeft: 6, fontSize: 11 }}>
                  ({d.plays}판)
                </span>
              </span>
            </div>
            <div
              style={{
                height: 8,
                background: 'rgba(255,255,255,0.06)',
                borderRadius: 4,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${pct}%`,
                  background: GAME_COLORS[d.key],
                  borderRadius: 4,
                  transition: 'width 400ms ease',
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
