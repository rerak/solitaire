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
import { Button } from '../../shared/components/Button';
import { Eyebrow } from '../../shared/components/Badge';
import { PageHeader } from '../../shared/components/PageHeader';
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
    <div className="ds-page">
      <div className="ds-page__inner" style={{ maxWidth: 560 }}>
        <PageHeader
          eyebrow="스도쿠"
          title="Sudoku"
          actions={
            <>
              <Button variant="secondary" onClick={() => handleNew(difficulty)}>새 게임</Button>
              <Button variant="ghost-light" onClick={onEndGame}>← 허브</Button>
            </>
          }
        />

        {/* 난이도 + 옵션 */}
        <div style={{ display: 'flex', gap: 6, marginTop: 16, flexWrap: 'wrap' }}>
          {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => (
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
              {d === 'easy' ? '쉬움' : d === 'normal' ? '보통' : '어려움'}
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
          <StatChip label="⏱ 시간" value={`${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`} />
          <StatChip label="❌ 실수" value={String(state.mistakes)} />
          <StatChip label="✏️ 모드" value={noteMode ? '메모' : '입력'} />
        </div>

        {/* 보드 + (생성 중) 오버레이 */}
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
              <div style={{ fontSize: 14, fontWeight: 700 }}>퍼즐 생성 중…</div>
              <div style={{ fontSize: 11, opacity: 0.75 }}>유일한 해 보장 검증 중</div>
            </div>
          )}
        </div>

        {/* 숫자 패드 — 모바일에서 한 줄로 펼쳐지도록 10칸 grid (1-9 + 지우기). */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(10, minmax(0, 1fr))',
            gap: 4,
            marginTop: 12,
            maxWidth: 480,
            marginLeft: 'auto',
            marginRight: 'auto',
          }}
        >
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
                title={isComplete ? '이미 9개 모두 완성' : undefined}
                style={{
                  aspectRatio: '1 / 1',
                  background: 'var(--color-canvas-elevated)',
                  border: '1px solid var(--color-hairline)',
                  borderRadius: 8,
                  cursor: isComplete ? 'default' : 'pointer',
                  fontFamily: 'var(--font-display)',
                  fontWeight: 700,
                  fontSize: 'clamp(13px, 4vw, 18px)',
                  color: 'var(--color-ink-on-canvas)',
                  touchAction: 'manipulation',
                  /* 완성된 숫자는 흐릿하게 + 취소선 — UI 에서 사실상 사라진 것처럼 */
                  opacity: isComplete ? 0.25 : 1,
                  textDecoration: isComplete ? 'line-through' : 'none',
                }}
              >
                {n}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              if (!selected) return;
              setState((s) => setCell(s, selected.x, selected.y, 0));
            }}
            disabled={!selected || state.isWon}
            style={{
              aspectRatio: '1 / 1',
              background: 'var(--color-canvas-elevated)',
              border: '1px solid var(--color-hairline)',
              borderRadius: 8,
              cursor: 'pointer',
              fontSize: 'clamp(10px, 2.6vw, 13px)',
              color: 'var(--color-ink-on-canvas)',
              touchAction: 'manipulation',
            }}
            title="지우기"
          >
            ⌫
          </button>
        </div>

        {/* 컨트롤 */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          <Button variant="ghost-light" onClick={() => setNoteMode((m) => !m)}>
            {noteMode ? '입력 모드' : '메모 모드 (P)'}
          </Button>
          <Button variant="ghost-light" onClick={() => setState((s) => autoNotes(s))}>
            메모 자동 채우기
          </Button>
          <Button variant="ghost-light" onClick={() => setState((s) => giveHint(s))}>
            💡 힌트
          </Button>
          <Button variant="ghost-light" onClick={() => setState((s) => toggleShowErrors(s))}>
            {state.showErrors ? '오답 표시 끄기' : '오답 표시'}
          </Button>
        </div>

        <p className="ds-caption" style={{ marginTop: 10, textAlign: 'center', opacity: 0.7 }}>
          숫자 키 1-9 또는 패드로 입력 · 화살표로 이동 · P 로 메모 모드 전환
        </p>

        {state.isWon && (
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
            <Eyebrow>🎉 완성!</Eyebrow>
            <h3 className="mt-2" style={{ fontSize: 22, fontWeight: 700 }}>
              {Math.floor(elapsed / 60)}분 {elapsed % 60}초 · 실수 {state.mistakes}회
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
          fontSize: 18,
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
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(9, 1fr)',
        gap: 0,
        background: '#222',
        padding: 2,
        borderRadius: 6,
        aspectRatio: '1 / 1',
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
                fontSize: 'clamp(14px, 4vw, 24px)',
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
                    fontSize: 'clamp(7px, 1.5vw, 10px)',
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
