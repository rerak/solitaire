/**
 * Match-3 게임 — 인접 타일 swap 으로 3+ 일렬 매치.
 *
 * 입력 모드:
 *  - 데스크탑: 첫 타일 클릭 → 두 번째 인접 타일 클릭 → swap
 *  - 모바일: 타일 위에서 손가락을 인접 방향으로 스와이프
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../shared/auth/AuthContext';
import { triggerFx } from '../../shared/fx/effectsBus';
import { playBgm, playSfx } from '../../shared/fx/sound';
import { Button } from '../../shared/components/Button';
import { Eyebrow } from '../../shared/components/Badge';
import { PageHeader } from '../../shared/components/PageHeader';
import { completeMatch3Game } from './api';
import {
  BOARD_SIZE,
  MAX_MOVES,
  areAdjacent,
  createGame,
  tryApplySwap,
  type GameState,
} from './logic';

type Props = {
  onEndGame: () => void;
  initialMode?: 'classic' | 'daily';
};

/** 5색 — 과일/디저트 이모지. NUM_COLORS = 5 와 동기화. */
const TILE_ICONS = ['🍓', '🍋', '🍇', '🍏', '🫐'];

/** 색 → 카드 배경 (펄스/하이라이트 색 cue). */
const TILE_COLORS = ['#fb7185', '#fbbf24', '#a78bfa', '#86efac', '#60a5fa'];

function todaySeed(): number {
  const d = new Date();
  return d.getUTCFullYear() * 10_000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
}
function todayDateString(): string {
  const d = new Date();
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function Match3Game({ onEndGame, initialMode = 'classic' }: Props) {
  const [mode] = useState<'classic' | 'daily'>(initialMode);
  const [state, setState] = useState<GameState>(() =>
    createGame(initialMode === 'daily' ? todaySeed() : undefined),
  );
  const [selected, setSelected] = useState<{ r: number; c: number } | null>(null);
  const [shake, setShake] = useState<{ r: number; c: number } | null>(null);
  const auth = useAuth();
  const queryClient = useQueryClient();
  const startedAtRef = useRef(Date.now());
  const reportedRef = useRef(false);
  const [reportError, setReportError] = useState<string | null>(null);

  useEffect(() => {
    playBgm('hub');
  }, []);

  const handleSwap = useCallback((r1: number, c1: number, r2: number, c2: number) => {
    setState((s) => {
      const next = tryApplySwap(s, r1, c1, r2, c2);
      if (next === null) {
        // 매치 안 됨 — 시각적으로 흔들기 효과
        setShake({ r: r1, c: c1 });
        window.setTimeout(() => setShake(null), 350);
        playSfx('click');
        return s;
      }
      // 성공 — FX
      if (next.lastClearedCount > 0) {
        playSfx('lineClear');
        if (next.lastCascade >= 2) {
          triggerFx('floatText', {
            text: `COMBO x${next.lastCascade}`,
            color: '#f472b6',
          });
        }
      }
      return next;
    });
  }, []);

  function handleTileClick(r: number, c: number) {
    if (state.isOver) return;
    if (!selected) {
      setSelected({ r, c });
      return;
    }
    if (selected.r === r && selected.c === c) {
      setSelected(null);
      return;
    }
    if (areAdjacent(selected.r, selected.c, r, c)) {
      handleSwap(selected.r, selected.c, r, c);
      setSelected(null);
    } else {
      // 인접 아님 — 새 선택으로
      setSelected({ r, c });
    }
  }

  // 터치 스와이프 입력
  const touchStartRef = useRef<{ r: number; c: number; x: number; y: number } | null>(null);
  function handleTileTouchStart(r: number, c: number, e: React.TouchEvent) {
    if (state.isOver) return;
    const t = e.touches[0];
    touchStartRef.current = { r, c, x: t.clientX, y: t.clientY };
  }
  function handleTileTouchEnd(e: React.TouchEvent) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    // 짧은 탭 — 선택 토글
    if (Math.max(absX, absY) < 18) {
      handleTileClick(start.r, start.c);
      return;
    }
    // 스와이프 방향으로 인접 타일과 swap
    let dr = 0;
    let dc = 0;
    if (absX > absY) dc = dx > 0 ? 1 : -1;
    else dr = dy > 0 ? 1 : -1;
    const r2 = start.r + dr;
    const c2 = start.c + dc;
    if (r2 < 0 || r2 >= BOARD_SIZE || c2 < 0 || c2 >= BOARD_SIZE) return;
    handleSwap(start.r, start.c, r2, c2);
    setSelected(null);
  }

  function handleRestart() {
    startedAtRef.current = Date.now();
    reportedRef.current = false;
    setReportError(null);
    setSelected(null);
    setState(createGame(mode === 'daily' ? todaySeed() : undefined));
  }

  // 게임 오버 시 결과 보고
  useEffect(() => {
    if (!state.isOver || reportedRef.current) return;
    reportedRef.current = true;
    playSfx(state.score >= 1000 ? 'gameWin' : 'gameLose');
    const elapsed = Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000));
    completeMatch3Game({
      score: state.score,
      duration_seconds: elapsed,
      is_daily: mode === 'daily',
      daily_date: mode === 'daily' ? todayDateString() : undefined,
    })
      .then((resp) => {
        queryClient.setQueryData(['stats'], resp.stats);
        queryClient.invalidateQueries({ queryKey: ['stats'] });
        queryClient.invalidateQueries({ queryKey: ['daily-missions'] });
        queryClient.invalidateQueries({ queryKey: ['achievements'] });
        if (resp.progression) auth.updateProgression(resp.progression);
        if (resp.xp_reward) auth.reportReward(resp.xp_reward);
      })
      .catch((err) => setReportError(err?.message ?? '결과 저장에 실패했습니다.'));
  }, [state.isOver, state.score, mode, queryClient, auth]);

  return (
    <div className="ds-page">
      <div className="ds-page__inner" style={{ maxWidth: 560 }}>
        <PageHeader
          eyebrow={mode === 'daily' ? '오늘의 챌린지' : '매치 퍼즐'}
          title="과일 매치"
          actions={
            <>
              <Button variant="secondary" onClick={handleRestart}>새 게임</Button>
              <Button variant="ghost-light" onClick={onEndGame}>← 허브</Button>
            </>
          }
        />

        <div
          className="mt-6"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 16,
          }}
        >
          <Stat label="점수" value={state.score.toLocaleString('en-US')} />
          <Stat label="남은 이동" value={`${state.movesLeft} / ${MAX_MOVES}`} />
          {mode === 'daily' && <Stat label="모드" value="📅" />}
        </div>

        {/* 보드 */}
        <div
          role="application"
          aria-label="과일 매치 보드"
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${BOARD_SIZE}, 1fr)`,
            gap: 4,
            padding: 8,
            background: 'var(--color-canvas-elevated)',
            border: '1px solid var(--color-hairline)',
            borderRadius: 12,
            aspectRatio: '1 / 1',
            touchAction: 'none',
          }}
        >
          {state.board.flatMap((row, r) =>
            row.map((tile, c) => {
              const isSelected = selected?.r === r && selected?.c === c;
              const isShaking = shake?.r === r && shake?.c === c;
              const color = tile ? TILE_COLORS[tile.color] : 'transparent';
              return (
                <button
                  key={tile?.id ?? `${r}-${c}`}
                  type="button"
                  onClick={() => handleTileClick(r, c)}
                  onTouchStart={(e) => handleTileTouchStart(r, c, e)}
                  onTouchEnd={handleTileTouchEnd}
                  disabled={state.isOver}
                  className={`ds-match3-tile ${isSelected ? 'ds-match3-tile--selected' : ''} ${
                    isShaking ? 'ds-match3-tile--shake' : ''
                  }`}
                  style={{
                    aspectRatio: '1 / 1',
                    background: color,
                    border: isSelected
                      ? '3px solid var(--color-primary)'
                      : '1px solid rgba(0,0,0,0.15)',
                    borderRadius: 8,
                    fontSize: 24,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'transform 100ms, border-color 100ms',
                    transform: isSelected ? 'scale(1.06)' : 'scale(1)',
                    boxShadow: isSelected ? '0 0 0 2px var(--color-primary) inset' : undefined,
                    padding: 0,
                  }}
                  aria-label={tile ? `행 ${r + 1} 열 ${c + 1} ${TILE_ICONS[tile.color]}` : '빈 칸'}
                >
                  {tile ? TILE_ICONS[tile.color] : ''}
                </button>
              );
            }),
          )}
        </div>

        <p className="ds-caption mt-3" style={{ textAlign: 'center', opacity: 0.7 }}>
          타일을 인접한 타일과 바꿔서 3개 이상 일렬로 만드세요 (탭 또는 스와이프)
        </p>

        {state.isOver && (
          <div
            className="mt-4"
            style={{
              padding: 16,
              border: '1px solid var(--color-hairline)',
              borderRadius: 10,
              background: 'var(--color-surface)',
              textAlign: 'center',
            }}
          >
            <Eyebrow>{state.score >= 1000 ? '🎉 게임 종료' : '게임 종료'}</Eyebrow>
            <h3 className="mt-2" style={{ fontSize: 24, fontWeight: 700 }}>
              {state.score.toLocaleString('en-US')} 점
            </h3>
            <p className="ds-caption mt-1">
              {state.score >= 5000
                ? '🏆 엄청난 점수!'
                : state.score >= 2500
                ? '👍 좋아요!'
                : state.score >= 1000
                ? '잘했어요!'
                : '한 번 더 도전!'}
            </p>
            <div className="mt-3 flex gap-2 justify-center">
              <Button variant="primary" onClick={handleRestart}>다시 도전</Button>
              <Button variant="secondary" onClick={onEndGame}>허브로</Button>
            </div>
            {reportError && <p className="ds-field-error mt-2">{reportError}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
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
