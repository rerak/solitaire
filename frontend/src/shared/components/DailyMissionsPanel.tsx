/**
 * 일일 미션 패널 — 각 게임마다 한 가지 미션을 칩으로 표시.
 *
 * 모두 "한 판 플레이" 같은 가벼운 목표라 무조건 클리어 가능.
 * GameHub 가 게임 종료 후 invalidateQueries(['daily-missions']) 만 부르면
 * 자동으로 진행도 갱신.
 */
import { useQuery } from '@tanstack/react-query';
import { fetchDailyMissions, type DailyMission } from '../api/dailyMissions';

const ICON: Record<DailyMission['game_type'], string> = {
  solitaire: '♠',
  freecell: '♥',
  tetris: '◫',
  g2048: '⊞',
  match3: '🍓',
  breakout: '⬢',
  minesweeper: '💣',
  sudoku: '🔢',
  yutnori: '⚂',
};

export function DailyMissionsPanel() {
  const { data: missions } = useQuery({
    queryKey: ['daily-missions'],
    queryFn: fetchDailyMissions,
    // 분마다 자정 변경 가능성을 고려해 가볍게 stale.
    staleTime: 60_000,
  });
  if (!missions || missions.length === 0) return null;
  const done = missions.filter((m) => m.completed).length;
  return (
    <div className="ds-daily-missions" role="region" aria-label="일일 미션">
      <div className="ds-daily-missions__header">
        <span className="ds-eyebrow">오늘의 미션</span>
        <span className="ds-daily-missions__count">
          {done} / {missions.length}
        </span>
      </div>
      <div className="ds-daily-missions__list">
        {missions.map((m) => (
          <div
            key={m.game_type}
            className={`ds-daily-missions__item${m.completed ? ' ds-daily-missions__item--done' : ''}`}
          >
            <span className="ds-daily-missions__icon" aria-hidden>
              {m.completed ? '✓' : ICON[m.game_type]}
            </span>
            <span className="ds-daily-missions__label">{m.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
