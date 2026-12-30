/**
 * 스도쿠 — 9×9 그리드. 셀 선택 후 숫자 키 / 패드로 입력.
 *
 * 입력 모드: 일반 / 메모 (Pencil). 토글로 전환.
 * 충돌 표시: 같은 행/열/박스 중복 숫자를 빨강.
 * 정답 검증: 토글로 정답과 다른 셀 표시.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../shared/auth/AuthContext';
import { playBgm, playSfx } from '../../shared/fx/sound';
import { triggerFx } from '../../shared/fx/effectsBus';
import {
  HiOutlineArrowPath,
  HiOutlineExclamationCircle,
  HiOutlineLightBulb,
  HiOutlinePencil,
  HiOutlinePencilSquare,
} from 'react-icons/hi2';
import { GameAction, GameFrame, GamePills } from '../../shared/games/GameFrame';
import { GameResult } from '../../shared/games/GameResult';
import { completeSudokuGame } from './api';
import {
  autoNotes,
  createGame,
  createGameAsync,
  findConflicts,
  giveHint,
  isWrong,
  setCell,
  toggleNote,
  toggleShowErrors,
  type Difficulty,
  type GameState,
} from './logic';

type Props = {
  onEndGame: () => void;
};

export function SudokuGame({ onEndGame }: Props) {
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  // 최초 마운트는 easy puzzle 을 동기적으로 생성 (가벼움), 이후 새 게임은 Worker.
  const [state, setState] = useState<GameState>(() => createGame('easy'));
  const [generating, setGenerating] = useState(false);
  const [selected, setSelected] = useState<{ x: number; y: number } | null>(null);
  const [noteMode, setNoteMode] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const startedAtRef = useRef(Date.now());
  const reportedRef = useRef(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const auth = useAuth();
  const qc = useQueryClient();

  useEffect(() => {
    playBgm('sudoku');
  }, []);

  useEffect(() => {
    if (state.isWon) return;
    const id = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 250);
    return () => clearInterval(id);
  }, [state.isWon]);

  const handleNew = useCallback(async (d: Difficulty) => {
    setDifficulty(d);
    setGenerating(true);
    setSelected(null);
    setReportError(null);
    try {
      const next = await createGameAsync(d);
      setState(next);
      setElapsed(0);
      startedAtRef.current = Date.now();
      reportedRef.current = false;
    } catch (err) {
      // Worker 실패 시 main thread fallback
      console.warn('[sudoku] worker failed, falling back to main thread:', err);
      setState(createGame(d));
      setElapsed(0);
      startedAtRef.current = Date.now();
      reportedRef.current = false;
    } finally {
      setGenerating(false);
    }
  }, []);

  // 9 개가 모두 정답 자리에 들어간 숫자 집합 — 숫자 패드 비활성화 + 키보드 입력 차단에 사용.
  // 키보드 useEffect deps 가 참조하므로 위쪽에 선언.
  const completedDigits = useMemo(() => {
    const counts: Record<number, { placed: number; correct: number }> = {};
    for (let y = 0; y < 9; y++) {
      for (let x = 0; x < 9; x++) {
        const v = state.board[y][x].value;
        if (v === 0) continue;
        if (!counts[v]) counts[v] = { placed: 0, correct: 0 };
        counts[v].placed += 1;
        if (state.solution[y][x] === v) counts[v].correct += 1;
      }
    }
    const done = new Set<number>();
    // 9 개 모두 + 모두 정답일 때만. (오답이 섞여 있으면 아직 미완성)
    for (let n = 1; n <= 9; n++) {
      if (counts[n] && counts[n].placed === 9 && counts[n].correct === 9) done.add(n);
    }
    return done;
  }, [state]);

  // 키보드 입력
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!selected) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const { x, y } = selected;
      if (e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        const n = Number(e.key);
        // 9개 모두 완성된 숫자는 입력 차단 (패드 비활성화와 일관성).
        if (completedDigits.has(n)) return;
        if (noteMode) setState((s) => toggleNote(s, x, y, n));
        else {
          setState((s) => setCell(s, x, y, n));
          playSfx('click');
        }
      } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        e.preventDefault();
        setState((s) => setCell(s, x, y, 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelected({ x, y: Math.max(0, y - 1) });
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelected({ x, y: Math.min(8, y + 1) });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSelected({ x: Math.max(0, x - 1), y });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setSelected({ x: Math.min(8, x + 1), y });
      } else if (e.key.toLowerCase() === 'p') {
        setNoteMode((m) => !m);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, noteMode, completedDigits]);

  // 승리 보고
  useEffect(() => {
    if (!state.isWon || reportedRef.current) return;
    reportedRef.current = true;
    playSfx('gameWin');
    triggerFx('floatText', {
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
      text: '🎉 완성!',
      color: '#fde047',
    });
    triggerFx('sparkle', { x: window.innerWidth / 2, y: window.innerHeight / 2, color: '#fde047', count: 18 });
    completeSudokuGame({
      difficulty: state.difficulty,
      won: true,
      mistakes: state.mistakes,
      duration_seconds: elapsed,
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
  }, [state.isWon, state.difficulty, state.mistakes, elapsed, qc, auth]);

  const conflicts = useMemo(() => findConflicts(state), [state]);

  return (
    <GameFrame
      game="sudoku"
      onExit={onEndGame}
      stats={[
        { label: '시간', value: `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}` },
        { label: '실수', value: `${state.mistakes}회` },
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
            primary
            icon={<HiOutlineLightBulb size={18} />}
            label="힌트"
            onClick={() => setState((s) => giveHint(s))}
            disabled={state.isWon}
          />
          <GameAction
            icon={<HiOutlinePencil size={18} />}
            label="메모"
            active={noteMode}
            onClick={() => setNoteMode((m) => !m)}
            title="단축키: P"
          />
          <GameAction
            icon={<HiOutlinePencilSquare size={18} />}
            label="자동 메모"
            onClick={() => setState((s) => autoNotes(s))}
            disabled={state.isWon}
          />
          <GameAction
            icon={<HiOutlineExclamationCircle size={18} />}
            label="오답 표시"
            active={state.showErrors}
            onClick={() => setState((s) => toggleShowErrors(s))}
          />
          <GameAction icon={<HiOutlineArrowPath size={18} />} label="새 게임" onClick={() => handleNew(difficulty)} />
        </>
      }
      overlay={
        state.isWon ? (
          <GameResult
            game="sudoku"
            tone="win"
            title="완성했어요!"
            score={`${Math.floor(elapsed / 60)}분 ${elapsed % 60}초`}
            detail={`실수 ${state.mistakes}회`}
            error={reportError}
            primary={{ label: '다시 하기', onClick: () => handleNew(difficulty) }}
            onExit={onEndGame}
          />
        ) : null
      }
    >
      <div className="ds-sudoku">
        <div style={{ position: 'relative' }}>
          <BoardView
            state={state}
            selected={selected}
            onSelect={(x, y) => setSelected({ x, y })}
            conflicts={conflicts}
          />
          {generating && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'rgba(0,0,0,0.55)',
                backdropFilter: 'blur(2px)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
                borderRadius: 6,
                color: '#fff',
                fontFamily: 'var(--font-display)',
              }}
            >
              <div style={{ fontSize: 32 }}>🧩</div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>퍼즐 만드는 중…</div>
              <div style={{ fontSize: 11, opacity: 0.75 }}>답이 하나뿐인지 확인하고 있어요</div>
            </div>
          )}
        </div>

        <div className="ds-sudoku__pad">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
            const isComplete = completedDigits.has(n);
            return (
              <button
                key={n}
                type="button"
                onClick={() => {
                  if (!selected || isComplete) return;
                  if (noteMode) setState((s) => toggleNote(s, selected.x, selected.y, n));
                  else {
                    setState((s) => setCell(s, selected.x, selected.y, n));
                    playSfx('click');
                  }
                }}
                disabled={!selected || state.isWon || isComplete}
                title={isComplete ? '9개를 모두 채웠어요' : undefined}
                className={isComplete ? 'is-complete' : undefined}
              >
                {n}
              </button>
            );
          })}
          <button
            type="button"
            className="ds-sudoku__erase"
            onClick={() => {
              if (!selected) return;
              setState((s) => setCell(s, selected.x, selected.y, 0));
            }}
            disabled={!selected || state.isWon}
          >
            지우기
          </button>
          {!selected && <p>칸을 먼저 선택하세요</p>}
        </div>
      </div>
    </GameFrame>
  );
}

function BoardView({
  state,
  selected,
  onSelect,
  conflicts,
}: {
  state: GameState;
  selected: { x: number; y: number } | null;
  onSelect: (x: number, y: number) => void;
  conflicts: boolean[][];
}) {
  const selectedValue =
    selected && state.board[selected.y][selected.x].value > 0
      ? state.board[selected.y][selected.x].value
      : 0;

  return (
    <div
      className="ds-sudoku__board"
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(9, 1fr)',
        background: '#222',
        padding: 2,
        borderRadius: 6,
        userSelect: 'none',
      }}
    >
      {state.board.flatMap((row, y) =>
        row.map((cell, x) => {
          const isSel = selected?.x === x && selected?.y === y;
          const sameRow = selected?.y === y;
          const sameCol = selected?.x === x;
          const sameBox =
            selected &&
            Math.floor(selected.x / 3) === Math.floor(x / 3) &&
            Math.floor(selected.y / 3) === Math.floor(y / 3);
          const isSameValue = selectedValue > 0 && cell.value === selectedValue;
          const wrong = state.showErrors && isWrong(state, x, y);
          const conflict = conflicts[y][x];

          const bgColor = isSel
            ? '#ffe082'
            : isSameValue
              ? '#fff59d'
              : sameRow || sameCol || sameBox
                ? '#fff8e1'
                : '#fff';

          // 박스 경계 굵게.
          const borderRight = x === 2 || x === 5 ? '2px solid #222' : '1px solid #ccc';
          const borderBottom = y === 2 || y === 5 ? '2px solid #222' : '1px solid #ccc';
          const borderLeft = x === 0 ? '2px solid #222' : 'none';
          const borderTop = y === 0 ? '2px solid #222' : 'none';

          return (
            <div
              key={`${y}-${x}`}
              onClick={() => onSelect(x, y)}
              style={{
                background: bgColor,
                color: wrong || conflict ? '#d32f2f' : cell.given ? '#222' : '#1976d2',
                aspectRatio: '1 / 1',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                position: 'relative',
                fontFamily: 'var(--font-display)',
                fontSize: 'min(5cqmin, 32px)',
                fontWeight: cell.given ? 800 : 600,
                cursor: 'pointer',
                borderRight,
                borderBottom,
                borderLeft,
                borderTop,
              }}
            >
              {cell.value > 0 ? (
                cell.value
              ) : cell.notes.size > 0 ? (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gridTemplateRows: 'repeat(3, 1fr)',
                    padding: 2,
                    fontSize: 'min(1.9cqmin, 13px)',
                    color: '#666',
                    fontWeight: 500,
                  }}
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                    <div
                      key={n}
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >
                      {cell.notes.has(n) ? n : ''}
                    </div>
                  ))}
                </div>
              ) : (
                ''
              )}
            </div>
          );
        }),
      )}
    </div>
  );
}
