import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../shared/auth/AuthContext';
import { triggerFx } from '../../shared/fx/effectsBus';
import { playBgm, playSfx } from '../../shared/fx/sound';
import {
  HiOutlineArrowPath,
  HiOutlineArrowUturnLeft,
  HiOutlineFilm,
  HiOutlineStop,
} from 'react-icons/hi2';
import { GameAction, GameFrame } from '../../shared/games/GameFrame';
import { GameResult } from '../../shared/games/GameResult';
import { complete2048Game } from './api';
import { BOARD_SIZE, createGame, continueAfterWin, maxTile, tryMove, type Direction, type GameState } from './logic';
import { loadLastReplay, saveReplay, type Replay2048 } from './replay';

type Props = {
  onEndGame: () => void;
  initialMode?: 'classic' | 'daily';
};

const TILE_COLORS: Record<number, { bg: string; fg: string }> = {
  0: { bg: 'rgba(238, 228, 218, 0.35)', fg: 'transparent' },
  2: { bg: '#eee4da', fg: '#776e65' },
  4: { bg: '#ede0c8', fg: '#776e65' },
  8: { bg: '#f2b179', fg: '#f9f6f2' },
  16: { bg: '#f59563', fg: '#f9f6f2' },
  32: { bg: '#f67c5f', fg: '#f9f6f2' },
  64: { bg: '#f65e3b', fg: '#f9f6f2' },
  128: { bg: '#edcf72', fg: '#f9f6f2' },
  256: { bg: '#edcc61', fg: '#f9f6f2' },
  512: { bg: '#edc850', fg: '#f9f6f2' },
  1024: { bg: '#edc53f', fg: '#f9f6f2' },
  2048: { bg: '#edc22e', fg: '#f9f6f2' },
};

function tileColor(v: number) {
  if (v <= 2048) return TILE_COLORS[v] ?? TILE_COLORS[2048];
  return { bg: '#3c3a32', fg: '#f9f6f2' };
}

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

/** 새 시드 생성 — classic 모드용. daily 는 todaySeed() 사용. */
function freshSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}

export function Game2048({ onEndGame, initialMode = 'classic' }: Props) {
  const [mode] = useState<'classic' | 'daily'>(initialMode);
  /** 현재 게임의 시드 — 리플레이 저장용. */
  const [seed, setSeed] = useState<number>(() =>
    initialMode === 'daily' ? todaySeed() : freshSeed(),
  );
  const [state, setState] = useState<GameState>(() => createGame(seed));
  /** undo 한 번 — 마지막 직전 state 보관. 사용하면 null. 새 게임 시 null. */
  const [undoSnapshot, setUndoSnapshot] = useState<GameState | null>(null);
  /** 이전 보드 — spawn/merge 셀 감지용. */
  const prevBoardRef = useRef<number[][] | null>(null);
  /** 이번 게임의 이동 기록 — 리플레이용. */
  const moveLogRef = useRef<Direction[]>([]);
  /** 리플레이 재생 중 (false 면 일반 플레이). */
  const [replayingFrom, setReplayingFrom] = useState<Replay2048 | null>(null);
  const [hasSavedReplay, setHasSavedReplay] = useState(false);
  const auth = useAuth();
  const queryClient = useQueryClient();
  const startedAtRef = useRef(Date.now());
  const reportedRef = useRef(false);
  const [reportError, setReportError] = useState<string | null>(null);

  // 마지막 저장된 리플레이 존재 여부 체크.
  useEffect(() => {
    void loadLastReplay().then((r) => setHasSavedReplay(r !== null));
  }, []);

  useEffect(() => {
    playBgm('g2048');
  }, []);

  const handleMove = useCallback(
    (dir: Direction) => {
      // 리플레이 재생 중엔 사용자 입력 무시.
      if (replayingFrom) return;
      setState((s) => {
        const next = tryMove(s, dir);
        if (next !== s) {
          if (next.lastMergeMax > 0) playSfx('lineClear');
          // 이번 이동을 undo 후보로 저장 (이동 직전 state).
          setUndoSnapshot(s);
          prevBoardRef.current = s.board.map((row) => row.slice());
          // 리플레이 로그에 추가.
          moveLogRef.current.push(dir);
        }
        return next;
      });
    },
    [replayingFrom],
  );

  const handleUndo = useCallback(() => {
    if (!undoSnapshot) return;
    setState(undoSnapshot);
    setUndoSnapshot(null);
    prevBoardRef.current = null;
    // 마지막 이동도 로그에서 제거 — 시드 + 로그가 곧 상태와 일치해야 정확한 리플레이.
    moveLogRef.current.pop();
  }, [undoSnapshot]);

  const handleReset = useCallback(() => {
    startedAtRef.current = Date.now();
    reportedRef.current = false;
    setReportError(null);
    setUndoSnapshot(null);
    prevBoardRef.current = null;
    moveLogRef.current = [];
    const nextSeed = mode === 'daily' ? todaySeed() : freshSeed();
    setSeed(nextSeed);
    setState(createGame(nextSeed));
    setReplayingFrom(null);
  }, [mode]);

  /** 마지막 리플레이 불러와서 재생 — 이동 사이 220ms 간격, 보드는 시드부터 다시 시작. */
  const handlePlayReplay = useCallback(async () => {
    const r = await loadLastReplay();
    if (!r) return;
    setReplayingFrom(r);
    setUndoSnapshot(null);
    prevBoardRef.current = null;
    moveLogRef.current = []; // 리플레이 중엔 새 로그 안 만듦 (handleMove 가 일찍 return)
    setSeed(r.seed);
    setState(createGame(r.seed));
    // 다음 tick 부터 이동 재생.
    let s = createGame(r.seed);
    for (let i = 0; i < r.moves.length; i++) {
      await new Promise((res) => setTimeout(res, 220));
      // 사용자가 리플레이를 중간에 중단(재생 도중 새 게임 등) 했으면 멈춤.
      // moveLogRef.current 에 새 항목이 생긴 경우 = 사용자 입력. setReplayingFrom(null) 도 가능.
      // 단순화: 매번 ref 검사.
      if (moveLogRef.current.length > 0) break;
      const next = tryMove(s, r.moves[i]);
      if (next === s) break;
      s = next;
      prevBoardRef.current = s.board.map((row) => row.slice());
      setState(s);
    }
    setReplayingFrom(null);
  }, []);

  // 키보드
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.tagName === 'INPUT' || t?.tagName === 'TEXTAREA' || t?.isContentEditable) return;
      switch (e.key) {
        case 'ArrowUp':
        case 'w':
        case 'W':
          e.preventDefault();
          handleMove('up');
          break;
        case 'ArrowDown':
        case 's':
        case 'S':
          e.preventDefault();
          handleMove('down');
          break;
        case 'ArrowLeft':
        case 'a':
        case 'A':
          e.preventDefault();
          handleMove('left');
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          e.preventDefault();
          handleMove('right');
          break;
        case 'z':
        case 'Z':
          e.preventDefault();
          handleUndo();
          break;
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleMove, handleUndo]);

  // 터치 (모바일 스와이프)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  function handleTouchStart(e: React.TouchEvent) {
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  }
  function handleTouchEnd(e: React.TouchEvent) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    if (Math.max(absX, absY) < 30) return; // dead zone
    if (absX > absY) handleMove(dx > 0 ? 'right' : 'left');
    else handleMove(dy > 0 ? 'down' : 'up');
  }

  // 2048 달성 FX
  const reach2048Ref = useRef(false);
  useEffect(() => {
    if (state.hasReached2048 && !reach2048Ref.current) {
      reach2048Ref.current = true;
      triggerFx('floatText', {
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
        text: '2048!',
        color: '#fde047',
      });
      triggerFx('sparkle', { x: window.innerWidth / 2, y: window.innerHeight / 2, color: '#fde047', count: 14 });
      triggerFx('glow', { color: 'rgba(253, 224, 71, 0.22)' });
      playSfx('gameWin');
    }
  }, [state.hasReached2048]);

  // 게임오버 보고
  useEffect(() => {
    if (!state.isGameOver || reportedRef.current) return;
    reportedRef.current = true;
    playSfx(state.hasReached2048 ? 'gameWin' : 'gameLose');
    const elapsed = Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000));

    // 리플레이 저장 — 일반 플레이 중 종료된 경우만 (리플레이 재생 중엔 저장 X)
    if (!replayingFrom && moveLogRef.current.length > 0) {
      void saveReplay({
        mode,
        seed,
        moves: [...moveLogRef.current],
        score: state.score,
        maxTile: maxTile(state),
        startedAt: startedAtRef.current,
        endedAt: Date.now(),
      }).then(() => setHasSavedReplay(true));
    }

    complete2048Game({
      score: state.score,
      highest_tile: maxTile(state),
      reached_2048: state.hasReached2048,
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
  }, [state.isGameOver, state.score, state.hasReached2048, mode, queryClient, auth]);

  const highest = useMemo(() => maxTile(state), [state]);

  const canContinue = state.hasReached2048 && !state.continued;

  return (
    <GameFrame
      game="g2048"
      mode={mode === 'daily' ? '오늘의 챌린지' : undefined}
      onExit={onEndGame}
      stats={[
        { label: '점수', value: state.score.toLocaleString('en-US') },
        { label: '최고 타일', value: highest.toLocaleString('en-US') },
      ]}
      tools={
        replayingFrom ? (
          <>
            <span className="ds-game__tag">다시 보는 중 · {replayingFrom.score.toLocaleString('en-US')}점</span>
            <GameAction icon={<HiOutlineStop size={16} />} label="그만 보기" onClick={handleReset} />
          </>
        ) : hasSavedReplay ? (
          <GameAction icon={<HiOutlineFilm size={16} />} label="지난 판 보기" onClick={handlePlayReplay} />
        ) : undefined
      }
      actions={
        <>
          <GameAction
            primary
            icon={<HiOutlineArrowUturnLeft size={18} />}
            label="되돌리기"
            onClick={handleUndo}
            disabled={!undoSnapshot || state.isGameOver || !!replayingFrom}
            title="단축키: Z"
          />
          <GameAction icon={<HiOutlineArrowPath size={18} />} label="새 게임" onClick={handleReset} />
        </>
      }
      overlay={
        state.isGameOver && !replayingFrom ? (
          <GameResult
            game="g2048"
            tone={state.hasReached2048 ? 'win' : 'lose'}
            title={state.hasReached2048 ? '2048 달성!' : '게임 오버'}
            score={`${state.score.toLocaleString('en-US')}점`}
            detail={`최고 타일 ${highest}`}
            error={reportError}
            primary={
              canContinue
                ? { label: '계속하기', onClick: () => setState((s) => continueAfterWin(s)) }
                : { label: '다시 하기', onClick: handleReset }
            }
            extra={
              canContinue
                ? { label: '새 게임', onClick: handleReset }
                : hasSavedReplay
                  ? { label: '이 판 다시 보기', onClick: handlePlayReplay }
                  : null
            }
            onExit={onEndGame}
          />
        ) : null
      }
    >
      <div
        className="ds-fit-square"
        role="application"
        aria-label="2048 보드"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        style={{
          padding: 'min(2cqmin, 12px)',
          background: '#bbada0',
          borderRadius: 12,
          display: 'grid',
          gridTemplateColumns: `repeat(${BOARD_SIZE}, 1fr)`,
          gap: 'min(1.8cqmin, 10px)',
          touchAction: 'none',
        }}
      >
          {state.board.flatMap((row, y) =>
            row.map((v, x) => {
              const c = tileColor(v);
              const prev = prevBoardRef.current?.[y]?.[x] ?? v;
              // spawn: 이전엔 0이고 지금 값이 있음.
              const isSpawn = prev === 0 && v !== 0;
              // merge: 값이 이번 lastMergeMax 와 같고, 이전과 다르거나 변화 있을 때.
              const isMerge =
                v !== 0 && v === state.lastMergeMax && prev !== v && !isSpawn;
              const animClass = isSpawn
                ? 'ds-2048-spawn'
                : isMerge
                  ? 'ds-2048-merge'
                  : '';
              return (
                <div
                  key={`${y}-${x}-${v}`}
                  className={animClass}
                  style={{
                    background: c.bg,
                    color: c.fg,
                    borderRadius: 8,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontFamily: 'var(--font-display)',
                    /* 판 크기에 비례 — 큰 숫자일수록 작게 해 칸을 넘지 않게. */
                    fontSize:
                      v >= 1024 ? 'min(6cqmin, 38px)' : v >= 128 ? 'min(7.5cqmin, 46px)' : 'min(9cqmin, 56px)',
                    fontWeight: 700,
                    aspectRatio: '1 / 1',
                    transition: 'background 120ms',
                  }}
                >
                  {v > 0 ? v : ''}
                </div>
              );
            }),
          )}
      </div>
    </GameFrame>
  );
}

