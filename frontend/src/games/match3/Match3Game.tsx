/**
 * 로얄 정원 — Match-3 퍼즐.
 *
 * 입력 = 드래그/스와이프. 마우스나 손가락을 누른 채 인접 방향으로 끌면
 * 그 방향의 이웃과 swap. 짧은 드래그 (<14px) 는 무시 (의도치 않은 swap 방지).
 *
 * 특수 타일:
 *   가로 4매치  → 세로 폭탄 (수직 화살)
 *   세로 4매치  → 가로 폭탄 (수평 화살)
 *   L/T/+      → 3x3 박스 폭탄
 *   5+ 매치    → 무지개 (color bomb)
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
  createGame,
  tryApplySwap,
  type GameState,
  type Special,
} from './logic';

type Props = {
  onEndGame: () => void;
  initialMode?: 'classic' | 'daily';
};

/** 5색 — 과일 이모지. logic.NUM_COLORS=5 와 동기화. */
const TILE_ICONS = ['🍓', '🍋', '🍇', '🍏', '🫐'];

/** 색 → 배경. */
const TILE_BG = ['#fecdd3', '#fef08a', '#ddd6fe', '#bbf7d0', '#bfdbfe'];

/** 특수 타일 별 가시적 오버레이 — 일반 색 위에 추가로 그림. */
const SPECIAL_LABEL: Record<Special, string> = {
  normal: '',
  'h-bomb': '↔',
  'v-bomb': '↕',
  'box-bomb': '✦',
  rainbow: '🌈',
};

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
        setShake({ r: r1, c: c1 });
        window.setTimeout(() => setShake(null), 350);
        playSfx('click');
        return s;
      }
      if (next.lastClearedCount > 0) {
        playSfx('lineClear');
        if (next.lastCascade >= 2) {
          triggerFx('floatText', {
            text: `COMBO x${next.lastCascade}`,
            color: '#f472b6',
          });
        }
        if (next.lastClearedCount >= 10) {
          triggerFx('sparkle', { color: '#fde047', count: 8 });
        }
      }
      return next;
    });
  }, []);

  // ============================================================
  // 드래그 입력 — Pointer Events (마우스 + 터치 통합)
  // ============================================================
  // 누른 자리, 시작 좌표를 ref 에 저장. move 이벤트마다 이동량 판정.
  const dragRef = useRef<{
    r: number;
    c: number;
    x: number;
    y: number;
    swapped: boolean; // 이번 드래그에서 이미 swap 적용했는지
  } | null>(null);

  /** 보드 컨테이너의 셀 픽셀 크기 측정용. */
  const boardRef = useRef<HTMLDivElement>(null);

  function cellSizePx(): number {
    const el = boardRef.current;
    if (!el) return 40;
    const rect = el.getBoundingClientRect();
    // 보드 8 셀 + 7 gap (4px) + padding (8px*2)
    return (rect.width - 16 - 7 * 4) / 8;
  }

  function handlePointerDown(e: React.PointerEvent, r: number, c: number) {
    if (state.isOver) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    dragRef.current = { r, c, x: e.clientX, y: e.clientY, swapped: false };
  }

  function handlePointerMove(e: React.PointerEvent) {
    const drag = dragRef.current;
    if (!drag || drag.swapped) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    // dead zone — 약간의 손떨림 무시
    const threshold = Math.max(14, cellSizePx() * 0.4);
    if (Math.max(absX, absY) < threshold) return;

    let dr = 0;
    let dc = 0;
    if (absX > absY) dc = dx > 0 ? 1 : -1;
    else dr = dy > 0 ? 1 : -1;

    const r2 = drag.r + dr;
    const c2 = drag.c + dc;
    if (r2 < 0 || r2 >= BOARD_SIZE || c2 < 0 || c2 >= BOARD_SIZE) {
      drag.swapped = true; // out of bounds — 시도 끝
      return;
    }
    drag.swapped = true;
    handleSwap(drag.r, drag.c, r2, c2);
  }

  function handlePointerEnd() {
    dragRef.current = null;
  }

  function handleRestart() {
    startedAtRef.current = Date.now();
    reportedRef.current = false;
    setReportError(null);
    setState(createGame(mode === 'daily' ? todaySeed() : undefined));
  }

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

  // 패시브 false 로 touchmove preventDefault — 페이지 스크롤 방지.
  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const noScroll = (e: TouchEvent) => {
      if (dragRef.current) e.preventDefault();
    };
    el.addEventListener('touchmove', noScroll, { passive: false });
    return () => el.removeEventListener('touchmove', noScroll);
  }, []);

  return (
    <div className="ds-page">
      <div className="ds-page__inner" style={{ maxWidth: 560 }}>
        <PageHeader
          eyebrow={mode === 'daily' ? '오늘의 챌린지' : '매치 퍼즐'}
          title="로얄 정원"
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

        <div
          ref={boardRef}
          role="application"
          aria-label="로얄 정원 보드"
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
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
            userSelect: 'none',
            WebkitUserSelect: 'none',
          }}
        >
          {state.board.flatMap((row, r) =>
            row.map((tile, c) => {
              const isShaking = shake?.r === r && shake?.c === c;
              const bg = tile
                ? tile.special === 'rainbow'
                  ? 'linear-gradient(45deg, #fb7185, #fbbf24, #86efac, #60a5fa, #a78bfa)'
                  : TILE_BG[tile.color]
                : 'transparent';
              const special = tile?.special ?? 'normal';
              return (
                <div
                  key={tile?.id ?? `${r}-${c}`}
                  onPointerDown={(e) => handlePointerDown(e, r, c)}
                  className={`ds-match3-tile ${isShaking ? 'ds-match3-tile--shake' : ''} ds-match3-tile--${special}`}
                  style={{
                    aspectRatio: '1 / 1',
                    background: bg,
                    border: '1px solid rgba(0,0,0,0.12)',
                    borderRadius: 8,
                    fontSize: 22,
                    cursor: 'grab',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    position: 'relative',
                    touchAction: 'none',
                  }}
                  aria-label={tile ? `행 ${r + 1} 열 ${c + 1}` : '빈 칸'}
                >
                  {tile && (
                    <>
                      <span style={{ position: 'relative', zIndex: 1 }}>
                        {tile.special === 'rainbow' ? '🌈' : TILE_ICONS[tile.color]}
                      </span>
                      {special !== 'normal' && special !== 'rainbow' && (
                        <span className="ds-match3-tile__badge">{SPECIAL_LABEL[special]}</span>
                      )}
                    </>
                  )}
                </div>
              );
            }),
          )}
        </div>

        <p className="ds-caption mt-3" style={{ textAlign: 'center', opacity: 0.75 }}>
          타일을 잡고 인접한 방향으로 끌면 swap — 3개 이상 일렬로 만들어 점수를 얻으세요!
        </p>
        <div
          className="ds-caption mt-2"
          style={{
            textAlign: 'center',
            opacity: 0.6,
            fontSize: 11,
            lineHeight: 1.6,
          }}
        >
          가로 4개 = <strong style={{ color: 'var(--color-primary)' }}>↕ 세로폭탄</strong> · 세로 4개 ={' '}
          <strong style={{ color: 'var(--color-primary)' }}>↔ 가로폭탄</strong> · L/T 모양 ={' '}
          <strong style={{ color: 'var(--color-primary)' }}>✦ 3x3 폭탄</strong> · 5개 ={' '}
          <strong style={{ color: 'var(--color-primary)' }}>🌈 무지개</strong>
        </div>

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
              {state.score >= 10000
                ? '🏆 마스터 정원사!'
                : state.score >= 5000
                ? '🌟 환상적인 점수!'
                : state.score >= 2500
                ? '👍 잘했어요!'
                : state.score >= 1000
                ? '좋아요!'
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
