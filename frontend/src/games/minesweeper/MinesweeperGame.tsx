/**
 * 마인스위퍼 — 클릭으로 열기, 우클릭/길게 누름으로 깃발, 숫자 클릭으로 chord.
 *
 * 모바일: 길게 누르기(450ms) = 깃발. 짧게 = 열기.
 * 데스크탑: 좌클릭=열기, 우클릭=깃발, 휠/중간/숫자 더블=chord.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../shared/auth/AuthContext';
import { playBgm, playSfx } from '../../shared/fx/sound';
import { triggerFx } from '../../shared/fx/effectsBus';
import { Button } from '../../shared/components/Button';
import { Eyebrow } from '../../shared/components/Badge';
import { PageHeader } from '../../shared/components/PageHeader';
import { completeMinesweeperGame } from './api';
import {
  PRESETS,
  chord,
  createGame,
  openCell,
  remainingMines,
  seedMinesAsync,
  toggleFlag,
  type Cell,
  type Difficulty,
  type GameState,
} from './logic';

type Props = {
  onEndGame: () => void;
};

const NUMBER_COLORS = ['#000', '#1976d2', '#388e3c', '#d32f2f', '#7b1fa2', '#ff8f00', '#0097a7', '#000', '#616161'];

export function MinesweeperGame({ onEndGame }: Props) {
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [state, setState] = useState<GameState>(() => createGame('easy'));
  const [elapsed, setElapsed] = useState(0);
  const [seeding, setSeeding] = useState(false);
  const startedAtRef = useRef<number | null>(null);
  const reportedRef = useRef(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const auth = useAuth();
  const qc = useQueryClient();

  useEffect(() => {
    playBgm('minesweeper');
  }, []);

  // 타이머 — 첫 클릭 후부터 게임 종료까지.
  useEffect(() => {
    if (!state.seeded || state.isGameOver) return;
    if (startedAtRef.current == null) startedAtRef.current = Date.now();
    const id = setInterval(() => {
      if (startedAtRef.current != null)
        setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 250);
    return () => clearInterval(id);
  }, [state.seeded, state.isGameOver]);

  const handleNew = useCallback(
    (d: Difficulty) => {
      setDifficulty(d);
      setState(createGame(d));
      setElapsed(0);
      startedAtRef.current = null;
      reportedRef.current = false;
      setReportError(null);
    },
    [],
  );

  // 게임 종료 후 결과 보고.
  useEffect(() => {
    if (!state.isGameOver || reportedRef.current) return;
    reportedRef.current = true;
    const duration = elapsed;
    if (state.isWon) {
      playSfx('gameWin');
      triggerFx('floatText', {
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
        text: '🎉 클리어!',
        color: '#fde047',
      });
      triggerFx('sparkle', { x: window.innerWidth / 2, y: window.innerHeight / 2, color: '#fde047', count: 14 });
    } else {
      playSfx('gameLose');
    }
    completeMinesweeperGame({
      difficulty: state.difficulty,
      won: state.isWon,
      cells_opened: countOpen(state),
      flags_used: state.flagsUsed,
      duration_seconds: duration,
    })
      .then((resp) => {
        qc.setQueryData(['stats'], resp.stats);
        qc.invalidateQueries({ queryKey: ['stats'] });
        qc.invalidateQueries({ queryKey: ['achievements'] });
        qc.invalidateQueries({ queryKey: ['daily-missions'] });
        if (resp.progression) auth.updateProgression(resp.progression);
        if (resp.xp_reward) auth.reportReward(resp.xp_reward);
        if (resp.newly_unlocked) auth.reportUnlocks(resp.newly_unlocked);
      })
      .catch((err) => setReportError(err?.message ?? '결과 저장에 실패했습니다.'));
  }, [state.isGameOver, state.isWon, state.difficulty, state.flagsUsed, state, elapsed, qc, auth]);

  const remaining = remainingMines(state);

  return (
    <div className="ds-page">
      <div className="ds-page__inner" style={{ maxWidth: 720 }}>
        <PageHeader
          eyebrow="지뢰찾기"
          title="Minesweeper"
          actions={
            <>
              <Button variant="secondary" onClick={() => handleNew(difficulty)}>새 게임</Button>
              <Button variant="ghost-light" onClick={onEndGame}>← 허브</Button>
            </>
          }
        />

        {/* 난이도 선택 */}
        <div style={{ display: 'flex', gap: 6, marginTop: 16, flexWrap: 'wrap' }}>
          {(Object.keys(PRESETS) as Difficulty[]).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleNew(d)}
              style={{
                padding: '6px 14px',
                background: difficulty === d ? 'var(--color-primary)' : 'var(--color-canvas-elevated)',
                color: difficulty === d ? '#fff' : 'var(--color-ink-on-canvas)',
                border: `1px solid ${difficulty === d ? 'var(--color-primary)' : 'var(--color-hairline)'}`,
                borderRadius: 999,
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              {PRESETS[d].label}
            </button>
          ))}
        </div>

        {/* HUD */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 12,
            marginTop: 16,
            marginBottom: 12,
          }}
        >
          <StatChip label="💣 남은 폭탄" value={String(remaining)} />
          <StatChip label="⏱ 시간" value={`${elapsed}s`} />
          <StatChip label="🚩 깃발" value={`${state.flagsUsed}/${state.mines}`} />
        </div>

        {state.seeded && (
          <p
            style={{
              fontSize: 11,
              color: state.noGuess ? '#22c55e' : 'var(--color-body-muted)',
              textAlign: 'center',
              marginBottom: 6,
              fontWeight: state.noGuess ? 700 : 400,
            }}
          >
            {state.noGuess
              ? '🧠 추측 없이 풀 수 있는 보드'
              : '⚠ 일부 단계에서 추측이 필요할 수 있어요'}
          </p>
        )}

        {/* 보드 + 첫 클릭 시 시드 생성 오버레이 (어려움 보드의 no-guess 검증이 1~3 회 걸릴 수 있음) */}
        <div style={{ position: 'relative' }}>
          <BoardView
            state={state}
            onOpen={async (x, y) => {
              if (!state.seeded) {
                setSeeding(true);
                try {
                  const seededState = await seedMinesAsync(state, x, y);
                  // seed 직후 첫 클릭도 같이 처리.
                  setState(openCell(seededState, x, y));
                } catch (err) {
                  console.warn('[minesweeper] worker failed:', err);
                  setState((s) => openCell(s, x, y));
                } finally {
                  setSeeding(false);
                }
              } else {
                setState((s) => openCell(s, x, y));
              }
            }}
            onFlag={(x, y) => {
              setState((s) => toggleFlag(s, x, y));
              playSfx('click');
            }}
            onChord={(x, y) => setState((s) => chord(s, x, y))}
          />
          {seeding && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'rgba(0,0,0,0.5)',
                backdropFilter: 'blur(2px)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                color: '#fff',
                fontFamily: 'var(--font-display)',
              }}
            >
              <div style={{ fontSize: 28 }}>🧠</div>
              <div style={{ fontSize: 13, fontWeight: 700 }}>보드 분석 중…</div>
              <div style={{ fontSize: 11, opacity: 0.75 }}>추측 없이 풀 수 있는 deal 찾는 중</div>
            </div>
          )}
        </div>

        <p className="ds-caption" style={{ marginTop: 10, textAlign: 'center', opacity: 0.7 }}>
          왼쪽 클릭=열기 · 오른쪽 클릭=깃발 · 숫자 더블클릭=주변 열기 (chord) · 모바일은 길게 눌러 깃발
        </p>

        {state.isGameOver && (
          <div
            style={{
              marginTop: 14,
              padding: 14,
              border: '1px solid var(--color-hairline)',
              borderRadius: 10,
              background: 'var(--color-surface)',
              textAlign: 'center',
            }}
          >
            <Eyebrow>{state.isWon ? '🎉 클리어!' : '💥 게임 오버'}</Eyebrow>
            <h3 className="mt-2" style={{ fontSize: 22, fontWeight: 700 }}>
              {state.isWon ? `${elapsed}초만에 완료` : '폭탄을 밟았어요'}
            </h3>
            <Button variant="primary" onClick={() => handleNew(difficulty)} className="mt-3">
              다시 도전
            </Button>
            {reportError && <p className="ds-field-error mt-2">{reportError}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

function useResponsiveCellSize(boardWidth: number): number {
  const [size, setSize] = useState(() => defaultSize(boardWidth));
  useEffect(() => {
    function recompute() {
      // 보드는 양옆 16px 패딩 + cell 사이 1px gap. 사용 가능 폭 ≈ window.innerWidth - 48.
      const usable = Math.max(160, window.innerWidth - 48);
      const perCell = Math.floor((usable - (boardWidth - 1)) / boardWidth);
      const desktopMax = boardWidth > 20 ? 22 : boardWidth > 12 ? 26 : 30;
      setSize(Math.max(14, Math.min(desktopMax, perCell)));
    }
    recompute();
    window.addEventListener('resize', recompute);
    return () => window.removeEventListener('resize', recompute);
  }, [boardWidth]);
  return size;
}

function defaultSize(boardWidth: number): number {
  if (typeof window === 'undefined') return 22;
  const usable = Math.max(160, window.innerWidth - 48);
  const perCell = Math.floor((usable - (boardWidth - 1)) / boardWidth);
  const desktopMax = boardWidth > 20 ? 22 : boardWidth > 12 ? 26 : 30;
  return Math.max(14, Math.min(desktopMax, perCell));
}

function countOpen(s: GameState): number {
  let n = 0;
  for (let y = 0; y < s.height; y++) for (let x = 0; x < s.width; x++) if (s.board[y][x].open) n++;
  return n;
}

function StatChip({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        flex: 1,
        background: 'var(--color-surface)',
        border: '1px solid var(--color-hairline)',
        borderRadius: 10,
        padding: '8px 12px',
        textAlign: 'center',
      }}
    >
      <div className="ds-eyebrow">{label}</div>
      <div
        style={{
          fontFamily: 'var(--font-display)',
          fontWeight: 700,
          fontSize: 20,
          marginTop: 2,
        }}
      >
        {value}
      </div>
    </div>
  );
}

function BoardView({
  state,
  onOpen,
  onFlag,
  onChord,
}: {
  state: GameState;
  onOpen: (x: number, y: number) => void;
  onFlag: (x: number, y: number) => void;
  onChord: (x: number, y: number) => void;
}) {
  // 셀 픽셀 크기 — 좁은 화면에선 보드 폭 + 좌우 padding(32px) + cell gap 을 고려해
  // 동적으로 줄여서 가로 스크롤이 안 생기게.
  const cellSize = useResponsiveCellSize(state.width);

  return (
    <div
      style={{
        overflowX: 'auto',
        padding: 8,
        background: '#bdbdbd',
        borderRadius: 6,
        display: 'flex',
        justifyContent: 'center',
        touchAction: 'manipulation',
        userSelect: 'none',
        WebkitUserSelect: 'none',
      }}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${state.width}, ${cellSize}px)`,
          gap: 1,
          background: '#7b7b7b',
          padding: 1,
        }}
      >
        {state.board.flatMap((row, y) =>
          row.map((c, x) => (
            <CellView
              key={`${y}-${x}`}
              c={c}
              size={cellSize}
              onOpen={() => onOpen(x, y)}
              onFlag={() => onFlag(x, y)}
              onChord={() => onChord(x, y)}
              isExploded={state.exploded?.x === x && state.exploded?.y === y}
              isLost={state.isGameOver && !state.isWon}
            />
          )),
        )}
      </div>
    </div>
  );
}

function CellView({
  c,
  size,
  onOpen,
  onFlag,
  onChord,
  isExploded,
  isLost,
}: {
  c: Cell;
  size: number;
  onOpen: () => void;
  onFlag: () => void;
  onChord: () => void;
  isExploded: boolean;
  isLost: boolean;
}) {
  const longPressRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);

  const handlePointerDown = (e: React.PointerEvent) => {
    longPressFiredRef.current = false;
    if (e.pointerType === 'touch') {
      longPressRef.current = window.setTimeout(() => {
        longPressFiredRef.current = true;
        onFlag();
      }, 450);
    }
  };
  const handlePointerUp = () => {
    if (longPressRef.current != null) {
      clearTimeout(longPressRef.current);
      longPressRef.current = null;
    }
  };
  const handleClick = (e: React.MouseEvent) => {
    if (longPressFiredRef.current) {
      longPressFiredRef.current = false;
      return;
    }
    if (e.detail >= 2 && c.open) {
      onChord();
      return;
    }
    if (c.open) {
      // 이미 열린 숫자 클릭 → chord 시도.
      if (c.count > 0) onChord();
      return;
    }
    onOpen();
  };
  const handleContext = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!c.open) onFlag();
  };

  const baseStyle: React.CSSProperties = {
    width: size,
    height: size,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontFamily: 'var(--font-display)',
    fontWeight: 700,
    fontSize: Math.max(11, size * 0.55),
    cursor: c.open && c.count <= 0 ? 'default' : 'pointer',
    userSelect: 'none',
    WebkitUserSelect: 'none',
  };

  if (!c.open) {
    return (
      <div
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onClick={handleClick}
        onContextMenu={handleContext}
        style={{
          ...baseStyle,
          background: 'linear-gradient(135deg, #e0e0e0, #bdbdbd)',
          borderTop: '2px solid #fff',
          borderLeft: '2px solid #fff',
          borderRight: '2px solid #7b7b7b',
          borderBottom: '2px solid #7b7b7b',
        }}
      >
        {c.flag ? '🚩' : ''}
      </div>
    );
  }

  if (c.mine) {
    return (
      <div
        style={{
          ...baseStyle,
          background: isExploded ? '#ff5252' : isLost ? '#ef9a9a' : '#bdbdbd',
        }}
      >
        💣
      </div>
    );
  }

  return (
    <div
      onClick={handleClick}
      onContextMenu={handleContext}
      style={{
        ...baseStyle,
        background: '#cfcfcf',
        color: c.count > 0 ? NUMBER_COLORS[c.count] : 'transparent',
        border: '1px solid #b0b0b0',
      }}
    >
      {c.count > 0 ? c.count : ''}
    </div>
  );
}
