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
import { HiOutlineArrowPath, HiOutlineFlag } from 'react-icons/hi2';
import { GameAction, GameFrame, GamePills } from '../../shared/games/GameFrame';
import { GameResult } from '../../shared/games/GameResult';
import { useElementSize } from '../../shared/games/hooks';
import { completeMinesweeperGame } from './api';
import {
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
  const [flagMode, setFlagMode] = useState(false);
  const { ref: fitRef, w: fitW, h: fitH } = useElementSize<HTMLDivElement>();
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

  // 칸 크기 — 난이도별 칸 수를 남은 폭과 높이에 모두 맞춘다.
  const cellSize = Math.max(
    14,
    Math.min(
      60,
      Math.floor(Math.min((fitW - 18 - state.width) / state.width, (fitH - 18 - state.height) / state.height)),
    ),
  );

  return (
    <GameFrame
      game="minesweeper"
      onExit={onEndGame}
      stats={[
        { label: '남은 지뢰', value: remaining },
        { label: '깃발', value: `${state.flagsUsed}/${state.mines}` },
        { label: '시간', value: `${elapsed}초` },
      ]}
      tools={
        <GamePills
          label="난이도"
          value={difficulty}
          options={[
            { value: 'easy', label: '쉬움' },
            { value: 'normal', label: '보통' },
            { value: 'hard', label: '어려움' },
          ]}
          onChange={handleNew}
        />
      }
      actions={
        <>
          <GameAction
            icon={<HiOutlineFlag size={18} />}
            label="깃발 모드"
            active={flagMode}
            onClick={() => setFlagMode((v) => !v)}
            title="켜면 누르는 칸에 깃발을 꽂아요"
          />
          <GameAction icon={<HiOutlineArrowPath size={18} />} label="새 게임" onClick={() => handleNew(difficulty)} />
        </>
      }
      help={
        state.seeded && (
          <p className="ds-game-panel__detail">
            {state.noGuess ? '이번 판은 추측 없이 끝까지 풀 수 있어요.' : '이번 판은 추측이 필요한 곳이 있을 수 있어요.'}
          </p>
        )
      }
      overlay={
        state.isGameOver ? (
          <GameResult
            game="minesweeper"
            tone={state.isWon ? 'win' : 'lose'}
            title={state.isWon ? '지뢰를 모두 피했어요!' : '지뢰를 밟았어요'}
            score={`${elapsed}초`}
            error={reportError}
            primary={{ label: '다시 하기', onClick: () => handleNew(difficulty) }}
            onExit={onEndGame}
          />
        ) : null
      }
    >
      <div ref={fitRef} className="ds-game__fit">
        <div style={{ position: 'relative', maxWidth: '100%' }}>
          <BoardView
            state={state}
            cellSize={cellSize}
            onOpen={async (x, y) => {
              if (flagMode) {
                setState((s) => toggleFlag(s, x, y));
                playSfx('click');
                return;
              }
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
              <div style={{ fontSize: 11, opacity: 0.75 }}>추측 없이 풀 수 있는 판을 찾고 있어요</div>
            </div>
          )}
        </div>
      </div>
    </GameFrame>
  );
}

function countOpen(s: GameState): number {
  let n = 0;
  for (let y = 0; y < s.height; y++) for (let x = 0; x < s.width; x++) if (s.board[y][x].open) n++;
  return n;
}

function BoardView({
  state,
  cellSize,
  onOpen,
  onFlag,
  onChord,
}: {
  state: GameState;
  cellSize: number;
  onOpen: (x: number, y: number) => void;
  onFlag: (x: number, y: number) => void;
  onChord: (x: number, y: number) => void;
}) {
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
