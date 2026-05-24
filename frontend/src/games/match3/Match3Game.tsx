/**
 * 로얄 정원 — Match-3 퍼즐 with 시각 효과.
 *
 * 시각 효과:
 *  - 드래그: 잡은 타일 lift + glow, 드래그 방향이 정해지면 그 이웃 타일 강조
 *  - 스왑: 두 타일이 280ms 동안 실제로 자리를 바꾸는 transform 애니메이션
 *  - 매치 안 됨: 한 번 더 바뀌어 원위치 (revert)
 *  - 매치/폭탄 발동: 폭발 자리에서 sparkle + burst + (특수 타일별로) line flash
 *  - 3D: perspective + active 시 translateZ + 약간의 tilt
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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

// 5종 — 모양 + 색이 모두 명확히 다른 정원 테마 (이전 과일은 색이 비슷해서 구분 어려움).
const TILE_ICONS = ['🌹', '🌻', '🍀', '🌸', '🔮'];
const TILE_BG = ['#fecaca', '#fef3c7', '#bbf7d0', '#fbcfe8', '#ddd6fe'];
const SPECIAL_LABEL: Record<Special, string> = {
  normal: '',
  'h-bomb': '↔',
  'v-bomb': '↕',
  'box-bomb': '✦',
  rainbow: '🌈',
};

/** Swap 애니메이션 duration (ms). */
const SWAP_MS = 280;
/** 폭발 이펙트가 보이는 동안 보드 입력 잠금 (ms). 폭발 keyframe (360ms) 과 맞춤. */
const FX_HOLD_MS = 380;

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

type PendingSwap = {
  from: { r: number; c: number };
  to: { r: number; c: number };
  phase: 'forward' | 'revert';
};

export function Match3Game({ onEndGame, initialMode = 'classic' }: Props) {
  const [mode] = useState<'classic' | 'daily'>(initialMode);
  const [state, setState] = useState<GameState>(() =>
    createGame(initialMode === 'daily' ? todaySeed() : undefined),
  );
  const [pendingSwap, setPendingSwap] = useState<PendingSwap | null>(null);
  const [exploding, setExploding] = useState<Set<string>>(new Set());
  /** 드래그 중인 source / target 셀. UI 강조용. */
  const [dragHover, setDragHover] = useState<{ source: string; target: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  /** 큰 cascade 발동 시 표시하는 화려한 콤보 텍스트. */
  const [comboLabel, setComboLabel] = useState<string | null>(null);
  const auth = useAuth();
  const queryClient = useQueryClient();
  const startedAtRef = useRef(Date.now());
  const reportedRef = useRef(false);
  const [reportError, setReportError] = useState<string | null>(null);

  useEffect(() => {
    playBgm('match3');
  }, []);

  // ============================================================
  // 보드 / 셀 사이즈 측정
  // ============================================================
  const boardRef = useRef<HTMLDivElement>(null);
  const [cellSize, setCellSize] = useState(40);

  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      // 8 cells + 7 gaps (4px) + padding (8px each side)
      const size = Math.max(20, (w - 16 - 7 * 4) / 8);
      setCellSize(size);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // 셀의 화면 좌표 (board 의 viewport 기준) — fx 트리거용.
  const cellViewportXY = useCallback(
    (r: number, c: number) => {
      const el = boardRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      const step = cellSize + 4; // gap
      const x = rect.left + 8 + c * step + cellSize / 2;
      const y = rect.top + 8 + r * step + cellSize / 2;
      return { x, y };
    },
    [cellSize],
  );

  // ============================================================
  // Swap 실행 — 애니메이션 + state update + fx
  // ============================================================
  const performSwap = useCallback(
    (r1: number, c1: number, r2: number, c2: number) => {
      if (busy) return;
      setBusy(true);
      setPendingSwap({ from: { r: r1, c: c1 }, to: { r: r2, c: c2 }, phase: 'forward' });

      window.setTimeout(() => {
        // 280ms 후 실제 swap 시도
        const next = tryApplySwap(state, r1, c1, r2, c2);

        if (next === null) {
          // 매치 없음 — 원위치 애니메이션
          setPendingSwap({ from: { r: r1, c: c1 }, to: { r: r2, c: c2 }, phase: 'revert' });
          playSfx('click');
          window.setTimeout(() => {
            setPendingSwap(null);
            setBusy(false);
          }, SWAP_MS);
          return;
        }

        // 성공 — pendingSwap 해제 + 폭발 이펙트
        setPendingSwap(null);
        triggerExplosionFx(next);
        // 매치/폭발한 자리들 short-duration scale 효과
        if (next.lastAffectedKeys.length > 0) {
          setExploding(new Set(next.lastAffectedKeys));
          window.setTimeout(() => setExploding(new Set()), FX_HOLD_MS);
        }
        setState(next);
        window.setTimeout(() => setBusy(false), FX_HOLD_MS);
      }, SWAP_MS);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, busy],
  );

  const triggerExplosionFx = useCallback(
    (next: GameState) => {
      if (next.lastClearedCount === 0) return;
      playSfx('lineClear');

      // 평균 위치 + 셀별 sparkle
      let sx = 0;
      let sy = 0;
      let n = 0;
      for (const k of next.lastAffectedKeys) {
        const [r, c] = k.split(',').map(Number);
        const xy = cellViewportXY(r, c);
        if (xy) {
          sx += xy.x;
          sy += xy.y;
          n++;
        }
      }
      const cx = n > 0 ? sx / n : window.innerWidth / 2;
      const cy = n > 0 ? sy / n : window.innerHeight / 2;

      // 가운데에서 burst
      const sparkleColors = ['#fde047', '#fb7185', '#a78bfa', '#86efac', '#22d3ee'];
      const color = sparkleColors[Math.floor(Math.random() * sparkleColors.length)];

      // 특수 타일별 추가 효과
      if (next.lastSpecialsTriggered.includes('rainbow')) {
        triggerFx('floatText', { x: cx, y: cy, text: '🌈 RAINBOW!', color: '#f472b6' });
        triggerFx('sparkle', { x: cx, y: cy, color: '#f472b6', count: 18 });
        triggerFx('glow', { color: 'rgba(244, 114, 182, 0.28)' });
      } else if (next.lastSpecialsTriggered.includes('box-bomb')) {
        triggerFx('floatText', { x: cx, y: cy, text: '💥 BOMB!', color: '#f43f5e' });
        triggerFx('sparkle', { x: cx, y: cy, color: '#f43f5e', count: 14 });
        triggerFx('glow', { color: 'rgba(244, 63, 94, 0.22)' });
      } else if (
        next.lastSpecialsTriggered.includes('h-bomb') ||
        next.lastSpecialsTriggered.includes('v-bomb')
      ) {
        triggerFx('floatText', { x: cx, y: cy, text: '⚡ LINE!', color: '#fbbf24' });
        triggerFx('sparkle', { x: cx, y: cy, color: '#fbbf24', count: 12 });
      } else {
        triggerFx('burst', { x: cx, y: cy, color, count: Math.min(12, next.lastClearedCount) });
      }

      // cascade combo 텍스트 + 화면 중앙 콤보 라벨 (캐스케이드 ≥3 부터)
      if (next.lastCascade >= 2) {
        triggerFx('floatText', {
          x: cx,
          y: cy - 40,
          text: `COMBO ×${next.lastCascade}`,
          color: '#22d3ee',
        });
      }
      // 화려한 콤보 등급 (≥3) — Sweet/Great/Awesome/Sugar Crush
      if (next.lastCascade >= 3 || next.lastClearedCount >= 15) {
        const label = pickComboLabel(next.lastCascade, next.lastClearedCount);
        if (label) {
          setComboLabel(label);
          window.setTimeout(() => setComboLabel(null), 1500);
        }
      }

      // 큰 매치 추가 sparkle
      if (next.lastClearedCount >= 8) {
        triggerFx('sparkle', { x: cx, y: cy, color: '#fde047', count: 10 });
      }
    },
    [cellViewportXY],
  );

  // ============================================================
  // 드래그 입력 — Pointer Events
  // ============================================================
  const dragRef = useRef<{
    r: number;
    c: number;
    x: number;
    y: number;
    swapped: boolean;
  } | null>(null);

  function handlePointerDown(e: React.PointerEvent, r: number, c: number) {
    if (state.isOver || busy) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    dragRef.current = { r, c, x: e.clientX, y: e.clientY, swapped: false };
    setDragHover({ source: `${r},${c}`, target: null });
  }

  function handlePointerMove(e: React.PointerEvent) {
    const drag = dragRef.current;
    if (!drag || drag.swapped) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    const threshold = Math.max(14, cellSize * 0.4);

    // dead zone 미만이면 target hover 없음 (source 만 강조)
    if (Math.max(absX, absY) < threshold * 0.6) {
      setDragHover({ source: `${drag.r},${drag.c}`, target: null });
      return;
    }

    let dr = 0;
    let dc = 0;
    if (absX > absY) dc = dx > 0 ? 1 : -1;
    else dr = dy > 0 ? 1 : -1;
    const r2 = drag.r + dr;
    const c2 = drag.c + dc;
    const inBounds = r2 >= 0 && r2 < BOARD_SIZE && c2 >= 0 && c2 < BOARD_SIZE;

    if (Math.max(absX, absY) < threshold) {
      // 방향은 정해졌지만 임계 미달 — target hover 만
      if (inBounds) {
        setDragHover({ source: `${drag.r},${drag.c}`, target: `${r2},${c2}` });
      } else {
        setDragHover({ source: `${drag.r},${drag.c}`, target: null });
      }
      return;
    }

    // 임계 도달 — swap 실행
    if (!inBounds) {
      drag.swapped = true;
      return;
    }
    drag.swapped = true;
    setDragHover(null);
    performSwap(drag.r, drag.c, r2, c2);
  }

  function handlePointerEnd(e?: React.PointerEvent) {
    // pointer capture 해제 — iOS Safari 에서 release 안하면 다음 탭이 ghost 가 됨.
    if (e) {
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
      } catch {
        // ignore
      }
    }
    dragRef.current = null;
    setDragHover(null);
  }

  function handleRestart() {
    startedAtRef.current = Date.now();
    reportedRef.current = false;
    setReportError(null);
    setState(createGame(mode === 'daily' ? todaySeed() : undefined));
    setBusy(false);
    setPendingSwap(null);
    setExploding(new Set());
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
        if (resp.newly_unlocked) auth.reportUnlocks(resp.newly_unlocked);
      })
      .catch((err) => setReportError(err?.message ?? '결과 저장에 실패했습니다.'));
  }, [state.isOver, state.score, mode, queryClient, auth]);

  // 페이지 스크롤 방지 — pointermove 가 보드 위일 때만.
  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const noScroll = (e: TouchEvent) => {
      if (dragRef.current) e.preventDefault();
    };
    el.addEventListener('touchmove', noScroll, { passive: false });
    return () => el.removeEventListener('touchmove', noScroll);
  }, []);

  // ============================================================
  // 렌더링
  // ============================================================
  const swapTransform = useMemo(() => {
    if (!pendingSwap) return null;
    const step = cellSize + 4;
    const dirR = pendingSwap.to.r - pendingSwap.from.r;
    const dirC = pendingSwap.to.c - pendingSwap.from.c;
    // forward 단계: source 가 target 자리로, target 이 source 자리로.
    // revert 단계: 같은 방향. (전체 cycle 으로 보면 0 → forward 위치 → forward 위치 → ... 이지만
    //  revert 시점에 transform 을 0 으로 되돌리면 forward 위치에서 0 으로 다시 transition 됨.)
    const phase = pendingSwap.phase;
    return {
      source: {
        x: phase === 'forward' ? dirC * step : 0,
        y: phase === 'forward' ? dirR * step : 0,
      },
      target: {
        x: phase === 'forward' ? -dirC * step : 0,
        y: phase === 'forward' ? -dirR * step : 0,
      },
    };
  }, [pendingSwap, cellSize]);

  return (
    <div className="ds-page">
      <div className="ds-page__inner" style={{ maxWidth: 560 }}>
        <PageHeader
          eyebrow={mode === 'daily' ? '오늘의 챌린지' : '매치 퍼즐'}
          title="로얄 정원"
          actions={
            <>
              <Button variant="ghost-light" onClick={() => setHelpOpen(true)}>? 도움말</Button>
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
          className="ds-match3-board"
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
              const key = `${r},${c}`;
              const isSource = pendingSwap
                ? pendingSwap.from.r === r && pendingSwap.from.c === c
                : dragHover?.source === key;
              const isTarget = pendingSwap
                ? pendingSwap.to.r === r && pendingSwap.to.c === c
                : dragHover?.target === key;
              const isExploding = exploding.has(key);

              const bg = tile
                ? tile.special === 'rainbow'
                  ? 'linear-gradient(45deg, #fb7185, #fbbf24, #86efac, #60a5fa, #a78bfa)'
                  : TILE_BG[tile.color]
                : 'transparent';
              const special = tile?.special ?? 'normal';

              // Swap 변환
              let transform = '';
              if (pendingSwap && swapTransform) {
                if (isSource) {
                  transform = `translate3d(${swapTransform.source.x}px, ${swapTransform.source.y}px, 12px)`;
                } else if (isTarget) {
                  transform = `translate3d(${swapTransform.target.x}px, ${swapTransform.target.y}px, 12px)`;
                }
              } else if (isSource && !isTarget) {
                // 드래그 중 source — lift
                transform = 'translate3d(0, -6px, 12px) scale(1.08)';
              } else if (isTarget) {
                // 드래그 hover target — 살짝 들썩
                transform = 'translate3d(0, -2px, 6px) scale(1.03)';
              }

              return (
                <div
                  key={tile?.id ?? key}
                  onPointerDown={(e) => handlePointerDown(e, r, c)}
                  className={`ds-match3-tile ds-match3-tile--${special}${
                    isExploding ? ' ds-match3-tile--exploding' : ''
                  }${isSource && !pendingSwap ? ' ds-match3-tile--source' : ''}${
                    isTarget && !pendingSwap ? ' ds-match3-tile--target' : ''
                  }${pendingSwap && (isSource || isTarget) ? ' ds-match3-tile--moving' : ''}`}
                  style={{
                    aspectRatio: '1 / 1',
                    background: bg,
                    border: '1px solid rgba(0,0,0,0.12)',
                    borderRadius: 8,
                    fontSize: 22,
                    cursor: busy ? 'default' : 'grab',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    position: 'relative',
                    touchAction: 'none',
                    transform: transform || undefined,
                    transition: pendingSwap
                      ? `transform ${SWAP_MS}ms cubic-bezier(0.4, 0.0, 0.2, 1)`
                      : 'transform 120ms cubic-bezier(0.4, 0.0, 0.2, 1)',
                    transformStyle: 'preserve-3d',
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

      {comboLabel && <ComboBanner text={comboLabel} />}
      {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}
    </div>
  );
}

function pickComboLabel(cascade: number, cleared: number): string | null {
  if (cleared >= 30 || cascade >= 6) return '🍬 SUGAR CRUSH!';
  if (cleared >= 20 || cascade >= 5) return '⚡ AWESOME!';
  if (cleared >= 15 || cascade >= 4) return '✨ GREAT!';
  if (cascade >= 3) return '👍 SWEET!';
  return null;
}

function ComboBanner({ text }: { text: string }) {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 50,
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: 'clamp(36px, 9vw, 80px)',
          fontWeight: 900,
          background: 'linear-gradient(90deg, #fb7185, #fbbf24, #86efac, #60a5fa, #a78bfa)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          backgroundClip: 'text',
          textShadow: '0 0 32px rgba(255, 255, 255, 0.4)',
          animation: 'ds-match3-combo-pop 1.5s ease-out forwards',
        }}
      >
        {text}
      </div>
    </div>
  );
}

function HelpModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.72)',
        backdropFilter: 'blur(6px)',
        zIndex: 200,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: 'var(--color-canvas-elevated)',
          border: '1px solid var(--color-hairline)',
          borderRadius: 14,
          padding: 28,
          maxWidth: 540,
          maxHeight: '80vh',
          overflowY: 'auto',
          width: '100%',
          color: 'var(--color-ink-on-canvas)',
        }}
      >
        <h2
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: 22,
            fontWeight: 800,
            marginBottom: 6,
          }}
        >
          🌷 특수 캔디 만들기
        </h2>
        <p className="ds-caption" style={{ marginBottom: 16 }}>
          3매치 이상은 사라지지만, 4매치 이상이나 특수 모양으로 매치하면 강력한 특수 캔디가 생깁니다.
        </p>

        <HelpRow
          icon="↔"
          color="#fbbf24"
          title="가로 폭탄"
          desc="세로로 4개 매치하면 생성. 활성화 시 같은 행 전체를 제거."
        />
        <HelpRow
          icon="↕"
          color="#fbbf24"
          title="세로 폭탄"
          desc="가로로 4개 매치하면 생성. 활성화 시 같은 열 전체를 제거."
        />
        <HelpRow
          icon="✦"
          color="#f43f5e"
          title="박스 폭탄"
          desc="L / T / + 모양 매치 (가로+세로 동시) 로 생성. 주변 3×3 영역을 제거."
        />
        <HelpRow
          icon="🌈"
          color="#a78bfa"
          title="무지개 캔디"
          desc="가로 또는 세로 5개 매치로 생성. 일반 캔디와 swap 하면 그 색 모두 제거."
        />

        <h3
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: 17,
            fontWeight: 800,
            marginTop: 20,
            marginBottom: 8,
          }}
        >
          🔥 특수 캔디 콤보 (둘을 swap)
        </h3>
        <ComboHint label="↔ + ↕" desc="해당 행 + 열 동시 (십자가)" />
        <ComboHint label="↔ + ↔" desc="가로 두 줄 동시" />
        <ComboHint label="✦ + ✦" desc="6×6 거대 폭발" />
        <ComboHint label="🌈 + 일반" desc="그 색 전부 제거" />
        <ComboHint label="🌈 + 폭탄" desc="그 색 전부를 폭탄으로 바꿔 동시 발동" />
        <ComboHint label="🌈 + 🌈" desc="💥 보드 전체 제거" />

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 18 }}>
          <Button variant="primary" onClick={onClose}>닫기</Button>
        </div>
      </div>
    </div>
  );
}

function HelpRow({
  icon,
  color,
  title,
  desc,
}: {
  icon: string;
  color: string;
  title: string;
  desc: string;
}) {
  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', marginBottom: 12 }}>
      <div
        style={{
          width: 36,
          height: 36,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: `${color}22`,
          border: `1.5px solid ${color}`,
          borderRadius: 8,
          color,
          fontSize: 18,
          fontWeight: 800,
        }}
      >
        {icon}
      </div>
      <div>
        <div style={{ fontWeight: 700, fontSize: 14 }}>{title}</div>
        <div style={{ fontSize: 12, color: 'var(--color-body-muted)', marginTop: 2 }}>{desc}</div>
      </div>
    </div>
  );
}

function ComboHint({ label, desc }: { label: string; desc: string }) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        gap: 12,
        padding: '6px 10px',
        background: 'var(--color-canvas)',
        border: '1px solid var(--color-hairline)',
        borderRadius: 6,
        marginBottom: 4,
        fontSize: 13,
      }}
    >
      <span style={{ fontWeight: 700 }}>{label}</span>
      <span style={{ color: 'var(--color-body-muted)' }}>{desc}</span>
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
