import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../shared/auth/AuthContext';
import { triggerFx } from '../../shared/fx/effectsBus';
import { playBgm, playSfx } from '../../shared/fx/sound';
import { matchesBinding } from '../../shared/keybindings';
import { completeTetrisGame } from './api';
import type { GameCompleteResponse } from '../../shared/api/games';
import { Button } from '../../shared/components/Button';
import { Eyebrow } from '../../shared/components/Badge';
import { PageHeader } from '../../shared/components/PageHeader';
import { GARBAGE_COLOR, PIECES } from './pieces';
import {
  createGame,
  ghostY,
  hardDrop,
  holdPiece,
  softDrop,
  speedMultiplier,
  speedTierOf,
  stepDown,
  tickInterval,
  togglePause,
  tryMove,
  tryRotate,
} from './logic';
import type { Cell, GameState, TetrominoType } from './types';
import { BOARD_COLS, BOARD_ROWS } from './types';
import { TetrisTouchControls } from './TetrisTouchControls';
// 3D preview 는 Three.js 를 끌어와 청크가 큼 — lazy 로 분리해 첫 페인트는 가볍게.
const TetrisPiecePreview3D = lazy(() =>
  import('./TetrisPiecePreview3D').then((m) => ({ default: m.TetrisPiecePreview3D })),
);

type Props = {
  onEndGame: () => void;
  /** 처음 시작 시 모드 — 데일리 챌린지 진입 시 'daily' 로 시작. */
  initialMode?: TetrisMode;
};

/**
 * 셀 한 칸의 픽셀 크기. 화면 크기에 맞춰 부드럽게 스케일링.
 * 보드(10열) + 좌우 패딩 + 안전 마진을 고려해 viewport width 기반 계산.
 */
const CELL_DESKTOP = 34;
const CELL_MAX_MOBILE = 32;
const CELL_MIN = 18;

function useCellSize(): number {
  const [size, setSize] = useState(CELL_DESKTOP);
  useEffect(() => {
    const compute = () => {
      const w = window.innerWidth;
      if (w >= 960) {
        // 데스크탑 — 사이드바 정보 패널과 함께. 고정 셀 크기.
        setSize(CELL_DESKTOP);
        return;
      }
      // 모바일/태블릿 — 보드가 화면 폭에 맞춰 줄어든다.
      // 보드 = 10 셀 + 좌우 패딩 32px. 그 외 페이지 좌우 여백 24px.
      const usable = Math.max(0, w - 24);
      const cell = Math.floor((usable - 16) / 10);
      setSize(Math.max(CELL_MIN, Math.min(CELL_MAX_MOBILE, cell)));
    };
    compute();
    window.addEventListener('resize', compute);
    return () => window.removeEventListener('resize', compute);
  }, []);
  return size;
}

export type TetrisMode = 'classic' | 'sprint40' | 'marathon100' | 'daily';
const MODE_TARGET: Record<TetrisMode, number> = {
  classic: Infinity,
  sprint40: 40,
  marathon100: 100,
  daily: Infinity, // 일일은 무한 모드 + 결정적 시드
};
const MODE_LABEL: Record<TetrisMode, string> = {
  classic: '클래식 (무한)',
  sprint40: '스프린트 40줄',
  marathon100: '마라톤 100줄',
  daily: '📅 일일 챌린지',
};

/** 오늘 날짜 → YYYYMMDD 정수. 백엔드 _seed_for() 와 동일한 규칙. */
function todaySeed(): number {
  const d = new Date();
  // UTC 기준으로 통일 — 서버와 클라이언트가 같은 날짜 사용
  return d.getUTCFullYear() * 10_000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
}
function todayDateString(): string {
  const d = new Date();
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function TetrisGame({ onEndGame, initialMode = 'classic' }: Props) {
  const [mode, setMode] = useState<TetrisMode>(initialMode);
  const [state, setState] = useState<GameState>(() =>
    createGame(initialMode === 'daily' ? todaySeed() : undefined),
  );
  // 보드 영역 터치 입력 — 스와이프로 이동/드롭, 탭으로 회전.
  const touchStartRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const cell = useCellSize();
  const stateRef = useRef(state);
  stateRef.current = state;

  // 좌우 이동 DAS/ARR — OS 키 반복(~500ms 지연)에 의존하지 않고 직접 제어.
  //   DAS (Delayed Auto Shift): 키 누른 뒤 자동 반복 시작까지 지연.
  //   ARR (Auto Repeat Rate): 자동 반복 간격.
  // 작게 둘수록 반응 빠르고 부드러움. 표준 테트리스보다 살짝 예민하게.
  const DAS_MS = 110;
  const ARR_MS = 28;
  const dasTimerRef = useRef<number | null>(null);
  const arrTimerRef = useRef<number | null>(null);
  const heldDirRef = useRef<-1 | 0 | 1>(0);

  const queryClient = useQueryClient();
  const auth = useAuth();
  // 한 판당 시작 시간 — 게임오버 시 elapsed 초 계산용
  const startedAtRef = useRef<number>(Date.now());
  // 같은 게임을 두 번 보고하지 않도록 가드
  const reportedRef = useRef<boolean>(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [savedInfo, setSavedInfo] = useState<{ best: boolean } | null>(null);
  // Sprint/Marathon 클리어 시간 (ms). 0 = 아직 미달성.
  const [clearTimeMs, setClearTimeMs] = useState(0);

  // BGM
  useEffect(() => {
    playBgm('tetris');
  }, []);

  // 목표 줄 달성 감지 — 모드별
  useEffect(() => {
    const target = MODE_TARGET[mode];
    if (state.lines >= target && clearTimeMs === 0 && !state.isGameOver) {
      const elapsed = Date.now() - startedAtRef.current;
      setClearTimeMs(elapsed);
      // 게임오버 처리 (보고는 기존 useEffect 가 함)
      setState((s) => ({ ...s, isGameOver: true }));
    }
  }, [state.lines, state.isGameOver, mode, clearTimeMs]);

  // 키보드 입력
  useEffect(() => {
    function clearAutoShift() {
      if (dasTimerRef.current !== null) {
        window.clearTimeout(dasTimerRef.current);
        dasTimerRef.current = null;
      }
      if (arrTimerRef.current !== null) {
        window.clearInterval(arrTimerRef.current);
        arrTimerRef.current = null;
      }
      heldDirRef.current = 0;
    }

    // dir 방향으로 즉시 1칸 이동 + DAS 후 ARR 간격 자동 반복 시작.
    function startAutoShift(dir: -1 | 1) {
      clearAutoShift();
      heldDirRef.current = dir;
      setState(tryMove(stateRef.current, dir, 0)); // 첫 이동 즉시
      dasTimerRef.current = window.setTimeout(() => {
        arrTimerRef.current = window.setInterval(() => {
          const s = stateRef.current;
          if (s.isGameOver || s.isPaused || heldDirRef.current === 0) {
            clearAutoShift();
            return;
          }
          setState(tryMove(s, heldDirRef.current, 0));
        }, ARR_MS);
      }, DAS_MS);
    }

    function handleKey(e: KeyboardEvent) {
      const s = stateRef.current;
      if (s.isGameOver) return;
      // 일시정지 토글은 항상 허용
      if (matchesBinding(e, 'tetris.pause')) {
        e.preventDefault();
        clearAutoShift();
        setState(togglePause(s));
        return;
      }
      if (s.isPaused) return;
      if (matchesBinding(e, 'tetris.left')) {
        e.preventDefault();
        if (e.repeat) return; // OS 반복 무시 — DAS/ARR 로 직접 처리
        startAutoShift(-1);
      } else if (matchesBinding(e, 'tetris.right')) {
        e.preventDefault();
        if (e.repeat) return;
        startAutoShift(1);
      } else if (matchesBinding(e, 'tetris.down')) {
        e.preventDefault();
        setState(softDrop(s));
      } else if (matchesBinding(e, 'tetris.rotate-cw')) {
        e.preventDefault();
        if (e.repeat) return; // 회전은 1회씩
        setState(tryRotate(s, 1));
      } else if (matchesBinding(e, 'tetris.rotate-ccw')) {
        e.preventDefault();
        if (e.repeat) return;
        setState(tryRotate(s, -1));
      } else if (matchesBinding(e, 'tetris.hard-drop')) {
        e.preventDefault();
        if (e.repeat) return; // 하드드롭 1회씩
        setState(hardDrop(s));
      } else if (matchesBinding(e, 'tetris.hold')) {
        e.preventDefault();
        if (e.repeat) return;
        setState(holdPiece(s));
      }
    }

    function handleKeyUp(e: KeyboardEvent) {
      // 누르고 있던 방향키를 떼면 자동 반복 중지.
      if (matchesBinding(e, 'tetris.left') && heldDirRef.current === -1) {
        clearAutoShift();
      } else if (matchesBinding(e, 'tetris.right') && heldDirRef.current === 1) {
        clearAutoShift();
      }
    }

    // 창 포커스 상실 시 자동 반복 중지 — 키 뗀 이벤트를 놓쳐 piece 가
    // 계속 미끄러지는 stuck-key 버그 방지.
    function handleBlur() {
      clearAutoShift();
    }

    window.addEventListener('keydown', handleKey);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      clearAutoShift();
    };
  }, []);

  // 점수 기반 속도 티어 — 500점마다 한 단계.
  // 매 점수 변화마다 인터벌을 재시작하면 자주 끊기니, "티어" 단위로 변할 때만 의존성이 바뀌도록 한다.
  const tier = speedTierOf(state.score);

  // 중력
  useEffect(() => {
    if (state.isGameOver || state.isPaused) return;
    const id = window.setInterval(
      () => setState((s) => stepDown(s)),
      tickInterval(state.level, tier),
    );
    return () => window.clearInterval(id);
  }, [state.level, tier, state.isGameOver, state.isPaused]);

  const handleRestart = useCallback(() => {
    startedAtRef.current = Date.now();
    reportedRef.current = false;
    setReportError(null);
    setSavedInfo(null);
    setClearTimeMs(0);
    setState(createGame(mode === 'daily' ? todaySeed() : undefined));
  }, [mode]);

  function changeMode(m: TetrisMode) {
    setMode(m);
    startedAtRef.current = Date.now();
    reportedRef.current = false;
    setReportError(null);
    setSavedInfo(null);
    setClearTimeMs(0);
    setState(createGame(m === 'daily' ? todaySeed() : undefined));
  }

  // 라인 클리어 시 펫이 dance — 직전 lines 와 비교 + 시각 효과
  const prevLinesRef = useRef(state.lines);
  const boardWrapRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const cleared = state.lines - prevLinesRef.current;
    if (cleared > 0 && !state.isGameOver) {
      const rect = boardWrapRef.current?.getBoundingClientRect();
      const cx = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const cy = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
      // 1줄: 작은 사파이어 입자 / 2줄: 보라 / 3줄: 마젠타 / 4줄(TETRIS): 황금 + 글로우
      if (cleared >= 4) {
        triggerFx('floatText', { x: cx, y: cy, text: 'TETRIS!', color: '#fde047' });
        triggerFx('sparkle', { x: cx, y: cy, color: '#fde047', count: 10 });
        triggerFx('glow', { color: 'rgba(253, 224, 71, 0.22)' });
        playSfx('tetrisLine');
      } else if (cleared >= 2) {
        const label = cleared === 3 ? 'TRIPLE' : 'DOUBLE';
        const col = cleared === 3 ? '#f472b6' : '#a855f7';
        triggerFx('floatText', { x: cx, y: cy, text: label, color: col });
        triggerFx('burst', { x: cx, y: cy, color: col, count: 8 });
        playSfx('lineClear');
      } else {
        triggerFx('burst', { x: cx, y: cy, color: '#22d3ee', count: 5 });
        playSfx('lineClear');
      }
      // T-Spin / Back-to-Back 보너스 텍스트 (라인 클리어 위에 한 번 더)
      if (state.lastWasTSpin) {
        triggerFx('floatText', { x: cx, y: cy - 40, text: 'T-SPIN!', color: '#f472b6' });
      }
      if (state.backToBack && cleared > 0) {
        triggerFx('floatText', { x: cx, y: cy + 40, text: 'BACK-TO-BACK ×1.5', color: '#22d3ee' });
      }
    }
    prevLinesRef.current = state.lines;
  }, [state.lines, state.isGameOver]);

  // 게임 오버 시 백엔드에 점수 보고 (한 번만)
  useEffect(() => {
    if (!state.isGameOver || reportedRef.current) return;
    reportedRef.current = true;
    // 점수 0 이면 시무룩, 그 외엔 환호
    playSfx(state.score > 100 ? 'gameWin' : 'gameLose');
    const elapsed = Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000));
    completeTetrisGame({
      score: state.score,
      lines: state.lines,
      level: state.level,
      duration_seconds: elapsed,
      is_daily: mode === 'daily',
      daily_date: mode === 'daily' ? todayDateString() : undefined,
    })
      .then((resp: GameCompleteResponse) => {
        const best = resp.stats.tetris.best_score;
        setSavedInfo({ best: best !== null && state.score >= best });
        // 통계 페이지가 즉시 최신 값을 반영하도록 cache 갱신 + 무효화.
        queryClient.setQueryData(['stats'], resp.stats);
        queryClient.invalidateQueries({ queryKey: ['stats'] });
        queryClient.invalidateQueries({ queryKey: ['daily-missions'] });
        queryClient.invalidateQueries({ queryKey: ['achievements'] });
        if (resp.progression) auth.updateProgression(resp.progression);
        if (resp.xp_reward) auth.reportReward(resp.xp_reward);
        if (resp.newly_unlocked) auth.reportUnlocks(resp.newly_unlocked);
      })
      .catch((err) => {
        setReportError(err?.message ?? '결과 저장에 실패했습니다.');
      });
  }, [state.isGameOver, state.score, state.lines, state.level, mode, queryClient, auth]);

  const display = useMemo(() => composeDisplay(state), [state]);

  return (
    <div className="ds-page">
      <div className="ds-page__inner" style={{ maxWidth: 720 }}>
        <PageHeader
          eyebrow={`모드 — ${MODE_LABEL[mode]}`}
          title="테트리스"
          actions={
            <>
              <Button
                variant="secondary"
                onClick={() => setState(togglePause(state))}
                disabled={state.isGameOver}
              >
                {state.isPaused ? '계속하기' : '일시정지'}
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

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
            marginBottom: 16,
            alignItems: 'center',
          }}
        >
          {(['classic', 'sprint40', 'marathon100', 'daily'] as TetrisMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => changeMode(m)}
              className="ds-btn ds-btn--secondary"
              style={{
                padding: '6px 12px',
                borderColor: mode === m ? 'var(--color-primary)' : undefined,
                borderWidth: mode === m ? 2 : 1,
              }}
            >
              {MODE_LABEL[m]}
            </button>
          ))}
          {mode !== 'classic' && (
            <span
              className="ds-caption"
              style={{
                flexBasis: '100%',
                marginTop: 4,
                fontSize: 12,
              }}
            >
              목표: {MODE_TARGET[mode]}줄 · 진행: {state.lines}/{MODE_TARGET[mode]}
            </span>
          )}
        </div>

        <div className="ds-tetris-layout">
          {/* 보드 wrapper — 안쪽 .ds-tetris-board (Board 컴포넌트) 를 가운데 정렬.
              wrap 클래스가 .ds-tetris-board 와 다른 이름이어야 grid display 가 안 깨짐. */}
          <div
            className="relative ds-tetris-board-wrap"
            ref={boardWrapRef}
            // 모바일 스와이프 — 보드 자체에서 좌/우/아래/위 swipe = move/소프트드롭/회전, 탭 = 회전, 길게 = 하드드롭
            onTouchStart={(e) => {
              const t = e.touches[0];
              touchStartRef.current = { x: t.clientX, y: t.clientY, t: Date.now() };
            }}
            onTouchEnd={(e) => {
              const start = touchStartRef.current;
              touchStartRef.current = null;
              if (!start) return;
              const t = e.changedTouches[0];
              const dx = t.clientX - start.x;
              const dy = t.clientY - start.y;
              const dt = Date.now() - start.t;
              const absX = Math.abs(dx);
              const absY = Math.abs(dy);
              // 짧은 탭 — 회전
              if (Math.max(absX, absY) < 16 && dt < 300) {
                setState((s) => tryRotate(s, 1));
                return;
              }
              // 빠른 위 스와이프 — 하드 드롭
              if (dy < -40 && absY > absX) {
                setState((s) => hardDrop(s));
                return;
              }
              // 아래 스와이프 — 소프트 드롭
              if (dy > 20 && absY > absX) {
                setState((s) => softDrop(s));
                return;
              }
              // 좌/우 스와이프 — 이동 (큰 스와이프면 여러 칸)
              if (absX > 20) {
                const steps = Math.min(5, Math.floor(absX / 30) + 1);
                const dir = dx > 0 ? 1 : -1;
                setState((s) => {
                  let next = s;
                  for (let i = 0; i < steps; i++) next = tryMove(next, dir, 0);
                  return next;
                });
              }
            }}
            style={{ touchAction: 'none' }}
          >
            <Board cells={display} cellSize={cell} />

            {state.isPaused && !state.isGameOver && (
              <Overlay title="일시정지" subtitle="P 키로 계속" />
            )}
            {state.isGameOver && (
              <Overlay
                title={clearTimeMs > 0 ? '🏁 클리어!' : '게임 오버'}
                subtitle={
                  clearTimeMs > 0
                    ? `${MODE_TARGET[mode]}줄 완료 — ${formatClearTime(clearTimeMs)}`
                    : `최종 점수 ${state.score.toLocaleString('en-US')}`
                }
                badge={
                  reportError
                    ? `저장 실패: ${reportError}`
                    : savedInfo
                      ? savedInfo.best
                        ? '🏆 새 최고 점수'
                        : '통계에 저장됨'
                      : '저장 중…'
                }
                onAction={handleRestart}
                actionLabel="다시 시작"
              />
            )}
          </div>

          {/* 사이드 정보 — 모바일에선 보드 아래로 stack (CSS) */}
          <aside className="ds-tetris-aside flex flex-col gap-4 min-w-[140px]">
            <InfoBox label="점수" value={state.score.toLocaleString('en-US')} large />
            <InfoBox label="레벨" value={String(state.level)} />
            <InfoBox label="라인" value={String(state.lines)} />
            <InfoBox label="속도" value={`${speedMultiplier(state.level, tier).toFixed(2)}×`} />
            {state.combo >= 2 && <ComboMeter combo={state.combo} />}
            <HoldPreview type={state.hold} used={state.holdUsedThisTurn} />
            <NextPreview type={state.next} />
          </aside>
        </div>

        <TetrisTouchControls
          disabled={state.isGameOver || state.isPaused}
          onLeft={() => setState((s) => tryMove(s, -1, 0))}
          onRight={() => setState((s) => tryMove(s, 1, 0))}
          onSoftDrop={() => setState((s) => softDrop(s))}
          onHardDrop={() => setState((s) => hardDrop(s))}
          onRotateCW={() => setState((s) => tryRotate(s, 1))}
          onRotateCCW={() => setState((s) => tryRotate(s, -1))}
          onHold={() => setState((s) => holdPiece(s))}
        />

        <p className="ds-caption mt-6 ds-hidden-on-mobile">
          ← → 좌우 · ↑ 회전 · ↓ 소프트 드롭 · Space 하드 드롭 · Z 반대 회전 · P 일시정지
        </p>
        <p className="ds-caption mt-3 ds-only-on-mobile" style={{ textAlign: 'center', opacity: 0.7 }}>
          탭 = 회전 · ← → 스와이프 = 이동 · ↑ 스와이프 = 하드 드롭 · ↓ 스와이프 = 소프트 드롭
        </p>

        {/* 모바일 전용 컨트롤 패드 — 키보드 없는 환경에서 조작 가능. */}
        <MobileControls
          onLeft={() => setState(tryMove(state, -1, 0))}
          onRight={() => setState(tryMove(state, 1, 0))}
          onSoftDrop={() => setState(softDrop(state))}
          onRotate={() => setState(tryRotate(state, 1))}
          onHardDrop={() => setState(hardDrop(state))}
          onHold={() => setState(holdPiece(state))}
          disabled={state.isGameOver || state.isPaused}
        />
      </div>
    </div>
  );
}

function MobileControls({
  onLeft,
  onRight,
  onSoftDrop,
  onRotate,
  onHardDrop,
  onHold,
  disabled,
}: {
  onLeft: () => void;
  onRight: () => void;
  onSoftDrop: () => void;
  onRotate: () => void;
  onHardDrop: () => void;
  onHold: () => void;
  disabled: boolean;
}) {
  return (
    <div className="ds-tetris-pad" aria-label="모바일 컨트롤 패드">
      <button type="button" onClick={onHold} disabled={disabled} className="ds-tetris-pad__btn">HOLD</button>
      <button type="button" onClick={onRotate} disabled={disabled} className="ds-tetris-pad__btn ds-tetris-pad__btn--accent">⟳</button>
      <button type="button" onClick={onHardDrop} disabled={disabled} className="ds-tetris-pad__btn ds-tetris-pad__btn--accent">⤓</button>
      <button type="button" onClick={onLeft} disabled={disabled} className="ds-tetris-pad__btn">←</button>
      <button type="button" onClick={onSoftDrop} disabled={disabled} className="ds-tetris-pad__btn">↓</button>
      <button type="button" onClick={onRight} disabled={disabled} className="ds-tetris-pad__btn">→</button>
    </div>
  );
}

// ---------- 렌더링 ----------

function composeDisplay(
  state: GameState,
): (TetrominoType | { ghost: true; type: TetrominoType } | 0)[][] {
  const out: (TetrominoType | { ghost: true; type: TetrominoType } | 0)[][] = state.board.map(
    (row) => row.slice() as (TetrominoType | 0)[],
  );

  // ghost
  if (!state.isGameOver && !state.isPaused) {
    const gy = ghostY(state);
    const shape = PIECES[state.current.type].shapes[state.current.rotation];
    for (let dy = 0; dy < 4; dy++) {
      for (let dx = 0; dx < 4; dx++) {
        if (!shape[dy][dx]) continue;
        const y = gy + dy;
        const x = state.current.x + dx;
        if (y >= 0 && y < BOARD_ROWS && x >= 0 && x < BOARD_COLS) {
          if (out[y][x] === 0) out[y][x] = { ghost: true, type: state.current.type };
        }
      }
    }
  }

  // current piece (덮어쓰기)
  const shape = PIECES[state.current.type].shapes[state.current.rotation];
  for (let dy = 0; dy < 4; dy++) {
    for (let dx = 0; dx < 4; dx++) {
      if (!shape[dy][dx]) continue;
      const y = state.current.y + dy;
      const x = state.current.x + dx;
      if (y >= 0 && y < BOARD_ROWS && x >= 0 && x < BOARD_COLS) {
        out[y][x] = state.current.type;
      }
    }
  }
  return out;
}

function Board({
  cells,
  cellSize,
}: {
  cells: (TetrominoType | { ghost: true; type: TetrominoType } | 0)[][];
  cellSize: number;
}) {
  return (
    <div
      className="ds-tetris-board"
      style={{
        gridTemplateColumns: `repeat(${BOARD_COLS}, ${cellSize}px)`,
        gridTemplateRows: `repeat(${BOARD_ROWS}, ${cellSize}px)`,
      }}
    >
      {cells.flatMap((row, ry) => row.map((c, cx) => <TetrisCell key={`${ry}-${cx}`} cell={c} />))}
    </div>
  );
}

function TetrisCell({ cell }: { cell: TetrominoType | { ghost: true; type: TetrominoType } | 0 | 'G' }) {
  if (cell === 0) return <div className="ds-tetris-cell" />;
  if (cell === 'G') {
    return (
      <div
        className="ds-tetris-cell ds-tetris-cell--filled"
        style={{ background: GARBAGE_COLOR }}
      />
    );
  }
  if (typeof cell === 'object' && 'ghost' in cell) {
    return (
      <div
        className="ds-tetris-cell ds-tetris-cell--ghost"
        style={{ borderColor: PIECES[cell.type].color }}
      />
    );
  }
  return (
    <div
      className="ds-tetris-cell ds-tetris-cell--filled"
      style={{ background: PIECES[cell].color }}
    />
  );
}

function HoldPreview({ type, used }: { type: TetrominoType | null; used: boolean }) {
  return (
    <div
      style={{
        background: 'var(--color-canvas-elevated)',
        border: '1px solid var(--color-hairline)',
        padding: 12,
        opacity: used ? 0.5 : 1,
      }}
    >
      <Eyebrow>HOLD (Q)</Eyebrow>
      <div style={{ marginTop: 8, display: 'flex', justifyContent: 'center' }}>
        <Suspense fallback={<div style={{ width: 84, height: 84 }} />}>
          <TetrisPiecePreview3D
            type={type}
            size={84}
            /* HOLD used 상태는 정지 — 사용 불가 신호 */
            spinSpeed={used ? 0 : 0.5}
          />
        </Suspense>
      </div>
    </div>
  );
}

function NextPreview({ type }: { type: TetrominoType }) {
  // 셀 trim 계산은 더 이상 필요 없음 — 3D Canvas 가 자체 중앙 정렬.
  const shape = PIECES[type].shapes[0];
  void shape;

  return (
    <div
      style={{
        background: 'var(--color-canvas-elevated)',
        border: '1px solid var(--color-hairline)',
        padding: 16,
      }}
    >
      <Eyebrow>다음 조각</Eyebrow>
      <div className="mt-3" style={{ display: 'flex', justifyContent: 'center' }}>
        <Suspense fallback={<div style={{ width: 96, height: 96 }} />}>
          <TetrisPiecePreview3D type={type} size={96} spinSpeed={0.7} />
        </Suspense>
      </div>
    </div>
  );
}

function ComboMeter({ combo }: { combo: number }) {
  const color =
    combo >= 5 ? '#fde047' : combo >= 3 ? '#f472b6' : combo >= 2 ? '#a855f7' : '#22d3ee';
  const mult = combo >= 5 ? '×3' : combo >= 3 ? '×2' : combo >= 2 ? '×1.5' : '×1';
  return (
    <div
      style={{
        padding: 14,
        background: `linear-gradient(135deg, ${color}33 0%, transparent 80%)`,
        border: `2px solid ${color}`,
        borderRadius: 8,
        boxShadow: `0 0 24px ${color}55`,
        animation: 'ds-combo-pulse 0.8s ease-in-out infinite',
      }}
    >
      <Eyebrow>콤보</Eyebrow>
      <div
        className="mt-1 ds-tracking-tight ds-leading-tight"
        style={{
          fontSize: 'var(--text-2xl)',
          fontWeight: 'var(--weight-black)',
          color,
        }}
      >
        ×{combo}
      </div>
      <div className="ds-text-xs ds-weight-semibold" style={{ color, marginTop: 4 }}>
        점수 {mult}
      </div>
    </div>
  );
}

function InfoBox({ label, value, large }: { label: string; value: string; large?: boolean }) {
  return (
    <div
      style={{
        background: 'var(--color-canvas-elevated)',
        border: '1px solid var(--color-hairline)',
        padding: 16,
      }}
    >
      <Eyebrow>{label}</Eyebrow>
      <div
        className="mt-1"
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: large ? 28 : 20,
          fontWeight: 600,
          letterSpacing: -0.5,
          lineHeight: 1.1,
          color: 'var(--color-ink-on-canvas)',
        }}
      >
        {value}
      </div>
    </div>
  );
}

function Overlay({
  title,
  subtitle,
  badge,
  onAction,
  actionLabel,
}: {
  title: string;
  subtitle?: string;
  badge?: string;
  onAction?: () => void;
  actionLabel?: string;
}) {
  return (
    <div className="ds-win-overlay" style={{ position: 'absolute', inset: 0 }}>
      <div className="ds-win-overlay__panel">
        <Eyebrow>{title === '게임 오버' ? '레이스 종료' : '잠시 멈춤'}</Eyebrow>
        <div className="ds-display-md" style={{ marginTop: 8 }}>
          {title}
        </div>
        {subtitle && (
          <div className="mt-2 text-white" style={{ opacity: 0.85 }}>
            {subtitle}
          </div>
        )}
        {badge && (
          <div
            className="mt-3 ds-eyebrow"
            style={{ color: '#fff', opacity: 0.95, letterSpacing: 1.1 }}
          >
            {badge}
          </div>
        )}
        {onAction && actionLabel && (
          <Button variant="ghost-light" onClick={onAction} style={{ marginTop: 24 }}>
            {actionLabel}
          </Button>
        )}
      </div>
    </div>
  );
}

// 사용하지 않는 import 정리
const _unused: Cell = 0;
void _unused;

function formatClearTime(ms: number): string {
  const totalSec = ms / 1000;
  const m = Math.floor(totalSec / 60);
  const s = (totalSec - m * 60).toFixed(2);
  return m > 0 ? `${m}분 ${s}초` : `${s}초`;
}
