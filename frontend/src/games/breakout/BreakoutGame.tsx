import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../shared/auth/AuthContext';
import { triggerFx } from '../../shared/fx/effectsBus';
import { playBgm, playSfx } from '../../shared/fx/sound';
import { Button } from '../../shared/components/Button';
import { Eyebrow } from '../../shared/components/Badge';
import { PageHeader } from '../../shared/components/PageHeader';
import { matchesBinding } from '../../shared/keybindings';
import { completeBreakoutGame } from './api';
import {
  advanceLevel,
  createGame,
  effectsSummary,
  launchStuckBalls,
  maybeShootLaser,
  setBreakoutSeed,
  step,
} from './logic';
import {
  BALL_R,
  BRICK_H,
  BRICK_W,
  FIELD_H,
  FIELD_W,
  ITEM_COLOR,
  ITEM_GLYPH,
  ITEM_H,
  ITEM_LABEL,
  ITEM_W,
  PADDLE_H,
  PADDLE_Y,
  type GameState,
  type ItemType,
} from './types';

type Props = {
  onEndGame: () => void;
};

/** YYYY-MM-DD → 결정적 시드. 모든 유저가 같은 아이템 드롭을 경험. */
function todaySeed(): number {
  const d = new Date().toISOString().slice(0, 10);
  let h = 7;
  for (const ch of d) h = ((h * 31) + ch.charCodeAt(0)) >>> 0;
  return h;
}

export function BreakoutGame({ onEndGame }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDaily, setIsDaily] = useState(false);
  const stateRef = useRef<GameState>(createGame(1));
  const inputRef = useRef<{ paddleX: number; launchRequested: boolean; pauseRequested: boolean }>({
    paddleX: FIELD_W / 2,
    launchRequested: false,
    pauseRequested: false,
  });
  const startedAtRef = useRef<number>(Date.now());
  const reportedRef = useRef<boolean>(false);
  const queryClient = useQueryClient();
  const auth = useAuth();

  // React 가 다시 그리도록 트리거하는 가벼운 tick. 캔버스는 ref 로 그리고
  // HUD 만 60Hz 갱신.
  const [hudTick, setHudTick] = useState(0);
  const [reportError, setReportError] = useState<string | null>(null);
  const [bestInfo, setBestInfo] = useState<{ best: boolean } | null>(null);
  // 펫이 너무 자주 dance 하지 않도록 — 5개 깰 때마다 한 번
  const lastDancedAtRef = useRef(0);

  // BGM
  useEffect(() => {
    playBgm('breakout');
  }, []);

  // 벽돌 깨기 콤보 시 펫이 즐거워함 (HUD tick 시점에 체크)
  useEffect(() => {
    const broken = stateRef.current.bricksBroken;
    if (broken - lastDancedAtRef.current >= 5) {
      lastDancedAtRef.current = broken;
    }
  }, [hudTick]);

  // ====== 입력 ======
  // 마우스: canvas 위치 추적. 키보드: 좌우 키, 스페이스 (launch/pause).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.repeat) return;
      if (matchesBinding(e, 'breakout.launch') || e.key === 'Enter') {
        e.preventDefault();
        inputRef.current.launchRequested = true;
      } else if (matchesBinding(e, 'breakout.pause')) {
        e.preventDefault();
        inputRef.current.pauseRequested = true;
      } else if (matchesBinding(e, 'breakout.left')) {
        keyHeldRef.current.left = true;
      } else if (matchesBinding(e, 'breakout.right')) {
        keyHeldRef.current.right = true;
      }
    }
    function onKeyUp(e: KeyboardEvent) {
      if (matchesBinding(e, 'breakout.left')) keyHeldRef.current.left = false;
      if (matchesBinding(e, 'breakout.right')) keyHeldRef.current.right = false;
    }
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const keyHeldRef = useRef({ left: false, right: false });

  function handleCanvasMouseMove(e: React.MouseEvent<HTMLCanvasElement>) {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * FIELD_W;
    inputRef.current.paddleX = Math.max(0, Math.min(FIELD_W, x));
  }

  function handleCanvasClick() {
    inputRef.current.launchRequested = true;
  }

  // 터치 드래그 추적 — 드래그가 충분히 컸으면 떼는 순간 발사하지 않음 (단순 위치 조정).
  const touchDragRef = useRef<{ startX: number; movedPx: number } | null>(null);

  function handleCanvasTouchMove(e: React.TouchEvent<HTMLCanvasElement>) {
    const c = canvasRef.current;
    if (!c || e.touches.length === 0) return;
    // 페이지 스크롤 방지 — paddle 움직일 때 페이지가 같이 스크롤되지 않게.
    e.preventDefault();
    const rect = c.getBoundingClientRect();
    const x = ((e.touches[0].clientX - rect.left) / rect.width) * FIELD_W;
    inputRef.current.paddleX = Math.max(0, Math.min(FIELD_W, x));
    const drag = touchDragRef.current;
    if (drag) drag.movedPx += Math.abs(x - drag.startX);
  }

  function handleCanvasTouchStart(e: React.TouchEvent<HTMLCanvasElement>) {
    const c = canvasRef.current;
    if (!c || e.touches.length === 0) return;
    const rect = c.getBoundingClientRect();
    const x = ((e.touches[0].clientX - rect.left) / rect.width) * FIELD_W;
    inputRef.current.paddleX = Math.max(0, Math.min(FIELD_W, x));
    touchDragRef.current = { startX: x, movedPx: 0 };
  }

  // 떼는 순간: 드래그 미만(탭) 이면 발사. 드래그가 컸으면 단순 위치 조정.
  function handleCanvasTouchEnd() {
    const drag = touchDragRef.current;
    touchDragRef.current = null;
    if (!drag) return;
    if (drag.movedPx < 14) {
      inputRef.current.launchRequested = true;
    }
  }

  // ====== 게임 루프 ======
  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    function loop(t: number) {
      const dt = Math.min(0.05, (t - last) / 1000); // 50ms 클램프 (탭 비활성 후 점프 방지)
      last = t;
      const s = stateRef.current;
      const now = performance.now();

      // 키 기반 패들 이동. paddleX 자체를 [0, FIELD_W] 로 즉시 clamp 해서
      // 벽에 박은 채로 키를 계속 누르고 있어도 값이 무한 누적되지 않도록.
      // 이렇게 안 하면 다시 방향 바꿀 때 한참 후에야 패들이 움직임.
      if (keyHeldRef.current.left || keyHeldRef.current.right) {
        const dx = (keyHeldRef.current.right ? 1 : 0) - (keyHeldRef.current.left ? 1 : 0);
        inputRef.current.paddleX = Math.max(
          0,
          Math.min(FIELD_W, inputRef.current.paddleX + dx * 540 * dt),
        );
      }

      // 일시정지 요청
      if (inputRef.current.pauseRequested) {
        if (s.phase === 'playing') s.paused = !s.paused;
        inputRef.current.pauseRequested = false;
      }

      // launch / next 단계 진행 / 재시작 등 요청 처리
      if (inputRef.current.launchRequested) {
        inputRef.current.launchRequested = false;
        if (s.phase === 'playing') {
          // 속도 배율은 state.levelSpeedScale + 시간 가속 (stallBoost) 로 자동 적용됨.
          launchStuckBalls(s);
        } else if (s.phase === 'next') {
          stateRef.current = advanceLevel(s);
        }
        // 레이저는 launch 키와 별도지만, 같은 키(space)로 작동시키면 부담 — 자동발사로 처리
      }

      // 레이저 자동 발사
      maybeShootLaser(s, now);

      step(s, dt, { paddleX: inputRef.current.paddleX }, now);

      drawGame(canvasRef.current, s, now);

      // fxQueue 비우면서 viewport 좌표로 변환해 EffectsLayer 로 전송
      if (s.fxQueue.length > 0 && canvasRef.current) {
        const rect = canvasRef.current.getBoundingClientRect();
        const sx = rect.width / FIELD_W;
        const sy = rect.height / FIELD_H;
        for (const ev of s.fxQueue) {
          const vx = rect.left + ev.x * sx;
          const vy = rect.top + ev.y * sy;
          if (ev.kind === 'brick') {
            triggerFx('burst', { x: vx, y: vy, color: ev.color, count: 5 });
            playSfx('brickBreak');
          } else {
            triggerFx('floatText', { x: vx, y: vy, text: ev.label, color: ev.color });
            playSfx('itemGet');
          }
        }
        s.fxQueue.length = 0;
      }

      setHudTick((v) => (v + 1) % 1024);
      raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // ====== 게임 끝 시 결과 저장 ======
  const phase = stateRef.current.phase;
  useEffect(() => {
    if (phase !== 'won' && phase !== 'lost') return;
    if (reportedRef.current) return;
    reportedRef.current = true;
    playSfx(phase === 'won' ? 'gameWin' : 'gameLose');
    const s = stateRef.current;
    const elapsed = Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000));
    completeBreakoutGame({
      score: s.score,
      bricks_broken: s.bricksBroken,
      level: s.level,
      won: phase === 'won',
      duration_seconds: elapsed,
      items_collected: s.itemsCollected,
    })
      .then((resp) => {
        const best = resp.stats.breakout?.best_score;
        setBestInfo({ best: best != null && s.score >= best });
        queryClient.setQueryData(['stats'], resp.stats);
        queryClient.invalidateQueries({ queryKey: ['stats'] });
        queryClient.invalidateQueries({ queryKey: ['daily-missions'] });
        queryClient.invalidateQueries({ queryKey: ['achievements'] });
        if (resp.progression) auth.updateProgression(resp.progression);
        if (resp.xp_reward) auth.reportReward(resp.xp_reward);
        if (resp.newly_unlocked) auth.reportUnlocks(resp.newly_unlocked);
      })
      .catch((err: { message?: string }) => {
        setReportError(err?.message ?? '결과 저장에 실패했습니다.');
      });
  }, [phase, queryClient, auth]);

  const handleRestart = useCallback(() => {
    setBreakoutSeed(isDaily ? todaySeed() : null);
    stateRef.current = createGame(1);
    startedAtRef.current = Date.now();
    reportedRef.current = false;
    setReportError(null);
    setBestInfo(null);
  }, [isDaily]);

  function toggleDaily() {
    const next = !isDaily;
    setIsDaily(next);
    setBreakoutSeed(next ? todaySeed() : null);
    stateRef.current = createGame(1);
    startedAtRef.current = Date.now();
    reportedRef.current = false;
    setReportError(null);
    setBestInfo(null);
  }

  const s = stateRef.current;
  const effects = useMemo(
    () => effectsSummary(s.effects, performance.now()),
    // hudTick 으로 갱신 트리거
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hudTick],
  );

  return (
    <div className="ds-page">
      <div className="ds-page__inner" style={{ maxWidth: 980 }}>
        <PageHeader
          eyebrow={isDaily ? '📅 일일 챌린지' : `스테이지 ${s.level} / 3`}
          title="벽돌깨기"
          actions={
            <>
              <Button
                variant="secondary"
                onClick={toggleDaily}
                title="모든 유저가 같은 아이템 드롭을 경험하는 일일 챌린지"
              >
                {isDaily ? '일반 모드' : '📅 일일'}
              </Button>
              <Button variant="secondary" onClick={handleRestart}>
                다시 시작
              </Button>
              <Button variant="primary" onClick={onEndGame}>
                그만두기
              </Button>
            </>
          }
        />

        {/* 상태 바 */}
        <div
          className="flex flex-wrap items-center gap-4 mb-4 p-3"
          style={{
            background: 'var(--color-canvas-elevated)',
            border: '1px solid var(--color-hairline)',
          }}
        >
          <StatusItem label="점수" value={s.score.toLocaleString('en-US')} />
          <StatusItem label="목숨" value={'♥'.repeat(Math.max(0, s.lives))} />
          <StatusItem label="벽돌" value={`${s.bricksBroken}`} />
          <StatusItem label="아이템" value={`${s.itemsCollected}`} />
          {s.combo >= 2 && <StatusItem label="콤보" value={`×${s.combo}`} />}
          {effects.length > 0 && (
            <div className="flex items-center gap-2 ml-auto flex-wrap">
              {effects.map((e, i) => (
                <span
                  key={i}
                  className="ds-badge"
                  style={{
                    background: e.color,
                    color: '#fff',
                  }}
                >
                  {e.label} {e.secondsLeft}s
                </span>
              ))}
            </div>
          )}
        </div>

        {/* 캔버스 */}
        <div style={{ position: 'relative' }}>
          <canvas
            ref={canvasRef}
            width={FIELD_W}
            height={FIELD_H}
            onMouseMove={handleCanvasMouseMove}
            onClick={handleCanvasClick}
            onTouchStart={handleCanvasTouchStart}
            onTouchMove={handleCanvasTouchMove}
            onTouchEnd={handleCanvasTouchEnd}
            onTouchCancel={handleCanvasTouchEnd}
            style={{
              display: 'block',
              width: '100%',
              maxWidth: 1000,
              height: 'auto',
              aspectRatio: `${FIELD_W} / ${FIELD_H}`,
              background: '#0a0a0e',
              border: '1px solid var(--color-hairline)',
              cursor: 'none',
              touchAction: 'none',
            }}
          />
          {(s.phase === 'lost' || s.phase === 'won' || s.paused || s.phase === 'next') && (
            <Overlay phase={s.phase} state={s} onRestart={handleRestart} bestInfo={bestInfo} error={reportError} />
          )}
        </div>

        <ShortcutsPanel />
        <ItemsLegend />
      </div>
    </div>
  );
}

// ====== 컨트롤 / 아이템 안내 ======

function KeyCap({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <span
      className="ds-keycap"
      style={{
        minWidth: wide ? 64 : 32,
      }}
    >
      {children}
    </span>
  );
}

function ShortcutsPanel() {
  return (
    <section
      className="mt-5 p-4"
      style={{
        background: 'var(--color-canvas-elevated)',
        border: '1px solid var(--color-hairline)',
      }}
    >
      <div className="ds-eyebrow mb-3">조작</div>
      <div className="grid gap-3 sm:grid-cols-2">
        <ShortcutRow label="좌우 이동 (마우스로도 가능)">
          <KeyCap>←</KeyCap>
          <KeyCap>→</KeyCap>
          <span className="ds-caption" style={{ marginLeft: 4 }}>
            또는
          </span>
          <KeyCap>A</KeyCap>
          <KeyCap>D</KeyCap>
        </ShortcutRow>
        <ShortcutRow label="공 발사 · 다음 스테이지">
          <KeyCap wide>Space</KeyCap>
          <span className="ds-caption" style={{ marginLeft: 4 }}>
            또는
          </span>
          <KeyCap wide>Click</KeyCap>
        </ShortcutRow>
        <ShortcutRow label="일시정지">
          <KeyCap>P</KeyCap>
        </ShortcutRow>
        <ShortcutRow label="레이저 (자동 발사)">
          <span className="ds-caption">아이템 받으면 자동</span>
        </ShortcutRow>
      </div>
    </section>
  );
}

function ShortcutRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <div className="flex items-center gap-1.5">{children}</div>
      <span className="ds-caption" style={{ marginLeft: 4 }}>
        {label}
      </span>
    </div>
  );
}

function ItemsLegend() {
  const items: { color: string; glyph: string; name: string; note: string }[] = [
    { color: '#22c55e', glyph: '↔', name: '확장', note: '패들 +50% 15초' },
    { color: '#f97316', glyph: '><', name: '축소', note: '패들 -30% 10초 (위험)' },
    { color: '#ec4899', glyph: '♥', name: '+1 목숨', note: '즉시' },
    { color: '#a855f7', glyph: '✦', name: '멀티볼', note: '공 2개 추가' },
    { color: '#facc15', glyph: '⚡', name: '가속', note: '공 속도 ×1.5 8초' },
    { color: '#2997ff', glyph: '↑', name: '레이저', note: '10초 자동 발사' },
  ];
  return (
    <section
      className="mt-3 p-4"
      style={{
        background: 'var(--color-canvas-elevated)',
        border: '1px solid var(--color-hairline)',
      }}
    >
      <div className="ds-eyebrow mb-3">아이템 (벽돌 깰 때 떨어짐)</div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((it) => (
          <div key={it.name} className="flex items-center gap-3">
            <span
              aria-hidden
              style={{
                width: 28,
                height: 28,
                background: it.color,
                color: '#0a0a0e',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: 'var(--font-display)',
                fontWeight: 700,
                fontSize: 14,
                borderRadius: 4,
                boxShadow: `0 0 12px ${it.color}66`,
                flexShrink: 0,
              }}
            >
              {it.glyph}
            </span>
            <div className="flex flex-col leading-tight">
              <span style={{ fontWeight: 600, fontSize: 14 }}>{it.name}</span>
              <span className="ds-caption" style={{ fontSize: 12 }}>
                {it.note}
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function StatusItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col leading-tight">
      <span className="ds-eyebrow">{label}</span>
      <span
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: 16,
          fontWeight: 600,
          color: 'var(--color-ink-on-canvas)',
        }}
      >
        {value}
      </span>
    </div>
  );
}

function Overlay({
  phase,
  state,
  onRestart,
  bestInfo,
  error,
}: {
  phase: GameState['phase'] | 'paused';
  state: GameState;
  onRestart: () => void;
  bestInfo: { best: boolean } | null;
  error: string | null;
}) {
  const isPaused = state.paused && state.phase === 'playing';
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: 'rgba(0,0,0,0.55)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
      }}
    >
      <div
        style={{
          background: 'var(--color-canvas-elevated)',
          border: '1px solid var(--color-hairline)',
          padding: '28px 40px',
          textAlign: 'center',
          minWidth: 280,
        }}
      >
        {isPaused ? (
          <>
            <Eyebrow>일시정지</Eyebrow>
            <div className="ds-display-sm mt-2">P 키를 다시 누르세요</div>
          </>
        ) : phase === 'next' ? (
          <>
            <Eyebrow>스테이지 클리어</Eyebrow>
            <div className="ds-display-sm mt-2">다음 스테이지!</div>
            <div className="ds-caption mt-3">
              스페이스 키 또는 클릭으로 진행 — 누적 점수 {state.score.toLocaleString('en-US')}
            </div>
          </>
        ) : phase === 'won' ? (
          <>
            <Eyebrow>레이스 우승</Eyebrow>
            <div className="ds-display-md mt-2" style={{ color: 'var(--color-primary)' }}>
              모두 클리어
            </div>
            <div className="ds-caption mt-3">
              점수 {state.score.toLocaleString('en-US')} · 벽돌 {state.bricksBroken} · 아이템{' '}
              {state.itemsCollected}
            </div>
            {bestInfo?.best && (
              <div className="mt-2" style={{ color: 'var(--color-primary)', fontWeight: 600 }}>
                ✦ 신기록!
              </div>
            )}
            {error && <div className="ds-field-error mt-3">{error}</div>}
            <div className="mt-5">
              <Button variant="primary" onClick={onRestart}>
                다시 시작
              </Button>
            </div>
          </>
        ) : (
          // lost
          <>
            <Eyebrow>게임 오버</Eyebrow>
            <div className="ds-display-md mt-2">스테이지 {state.level}</div>
            <div className="ds-caption mt-3">
              점수 {state.score.toLocaleString('en-US')} · 벽돌 {state.bricksBroken}
            </div>
            {bestInfo?.best && (
              <div className="mt-2" style={{ color: 'var(--color-primary)', fontWeight: 600 }}>
                ✦ 신기록!
              </div>
            )}
            {error && <div className="ds-field-error mt-3">{error}</div>}
            <div className="mt-5">
              <Button variant="primary" onClick={onRestart}>
                다시 시작
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}


// ====== 캔버스 그리기 ======

function drawGame(canvas: HTMLCanvasElement | null, s: GameState, now: number): void {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, FIELD_W, FIELD_H);

  // 배경 그라데이션 살짝
  const bg = ctx.createLinearGradient(0, 0, 0, FIELD_H);
  bg.addColorStop(0, '#0a0a0e');
  bg.addColorStop(1, '#13131a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);

  // 벽돌
  for (const br of s.bricks) {
    const w = br.isBoss ? (br.bossW ?? BRICK_W) : BRICK_W;
    const h = br.isBoss ? (br.bossH ?? BRICK_H) : BRICK_H;

    if (br.kind === 'indestructible') {
      // 무적 벽돌 — 회색 강철 느낌, hatch 패턴, 진한 테두리
      ctx.fillStyle = br.color;
      ctx.fillRect(br.x, br.y, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      for (let dx = -h; dx < w; dx += 6) {
        ctx.fillRect(br.x + dx, br.y, 2, h);
      }
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 2;
      ctx.strokeRect(br.x + 1, br.y + 1, w - 2, h - 2);
    } else if (br.kind === 'explosive') {
      // 폭발 벽돌 — 빨강 펄스 + 💥 글리프
      const pulse = 0.78 + 0.22 * Math.sin(performance.now() / 240);
      ctx.fillStyle = withAlpha(br.color, pulse);
      ctx.fillRect(br.x, br.y, w, h);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(br.x + 1, br.y + 1, w - 2, h - 2);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px var(--font-sans, sans-serif)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('💥', br.x + w / 2, br.y + h / 2 + 1);
    } else {
      // 일반 벽돌
      const alpha = 0.65 + 0.35 * (br.hp / br.maxHp);
      ctx.fillStyle = withAlpha(br.color, alpha);
      ctx.fillRect(br.x, br.y, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(br.x, br.y, w, 3);
    }

    // 보스 HP 텍스트
    if (br.isBoss) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 18px var(--font-sans, sans-serif)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`👹 ${br.hp} / ${br.maxHp}`, br.x + w / 2, br.y + h / 2);
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 3;
      ctx.strokeRect(br.x, br.y, w, h);
    }
  }

  // 아이템
  for (const it of s.items) {
    drawItem(ctx, it.type, it.x, it.y);
  }

  // 레이저
  ctx.fillStyle = '#fde047';
  for (const l of s.lasers) {
    ctx.fillRect(l.x - 1, l.y - 10, 2, 10);
  }

  // 패들 — 효과 색
  let paddleColor = '#e5e7eb';
  if (s.effects.paddleSize) {
    paddleColor = s.effects.paddleSize.multiplier > 1 ? '#22c55e' : '#f97316';
  }
  if (s.effects.laser) paddleColor = '#2997ff';
  ctx.fillStyle = paddleColor;
  ctx.fillRect(s.paddle.x - s.paddle.w / 2, PADDLE_Y, s.paddle.w, PADDLE_H);
  // 하이라이트
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(s.paddle.x - s.paddle.w / 2, PADDLE_Y, s.paddle.w, 3);

  // 공
  for (const b of s.balls) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
    ctx.fill();
    if (s.effects.ballSpeed) {
      // 공 빛나는 효과
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, BALL_R + 3, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // 일시정지 / 게임 오버 시 캔버스에 별도 표시는 React 오버레이가 처리.

  void now;
}

function drawItem(ctx: CanvasRenderingContext2D, type: ItemType, x: number, y: number): void {
  ctx.fillStyle = ITEM_COLOR[type];
  ctx.fillRect(x, y, ITEM_W, ITEM_H);
  // 텍스트
  ctx.fillStyle = '#0a0a0e';
  ctx.font = '600 14px var(--font-display, system-ui)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ITEM_GLYPH[type], x + ITEM_W / 2, y + ITEM_H / 2 + 1);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(x, y, ITEM_W, 2);
  // label 은 너무 작아 안 그림. ITEM_LABEL 은 stats/legend 용으로만.
  void ITEM_LABEL;
}

function withAlpha(hex: string, alpha: number): string {
  // 단순화 — 6자리 hex 가정.
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
