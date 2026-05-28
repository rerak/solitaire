/**
 * 테트리스 2인 멀티 — 분할 화면.
 *
 * 왼쪽: 내 게임 (정상 컨트롤). 오른쪽: 상대 보드 미리보기 (read-only mini).
 * 같은 시드로 시작하므로 조각 순서는 동일 — 누가 더 잘 두느냐의 경쟁.
 * 첫 게임오버가 짐. WebSocket 으로 매 변화마다 보드 snapshot 동기화.
 *
 * 단순화:
 *  - 점수/라인/레벨 표시
 *  - 컨트롤은 1P 와 동일 (키보드 + 모바일 스와이프/패드)
 *  - 게임오버 시 즉시 결과 표시 + 친구에게도 알림
 *  - 채팅/공격 라인 등 고급 기능 없음 (MVP)
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../shared/auth/AuthContext';
import { Button } from '../../shared/components/Button';
import { Eyebrow } from '../../shared/components/Badge';
import { PageHeader } from '../../shared/components/PageHeader';
import { matchesBinding } from '../../shared/keybindings';
import { playBgm, playSfx } from '../../shared/fx/sound';
import { PIECES } from './pieces';
import {
  addGarbageLines,
  computeAttackLines,
  createGame,
  ghostY,
  hardDrop,
  holdPiece,
  softDrop,
  stepDown,
  tickInterval,
  togglePause,
  tryMove,
  tryRotate,
} from './logic';
import type { Cell, GameState, TetrominoType } from './types';
import { BOARD_COLS, BOARD_ROWS } from './types';
import { TetrisTouchControls } from './TetrisTouchControls';
import {
  TetrisMultiSocket,
  completeTetrisMultiGame,
  type ChatMessage,
  type MyState,
  type RoomInfo,
} from './multi';

type Props = {
  roomCode: string;
  seed: number;
  yourIdx: number;
  onLeave: () => void;
};

const CELL_DESKTOP = 26;
const CELL_MOBILE_MAX = 22;
const CELL_MIN = 14;
const MINI_CELL = 10; // 상대 보드는 작게

function useCellSize(): number {
  const [size, setSize] = useState(CELL_DESKTOP);
  useEffect(() => {
    const compute = () => {
      const w = window.innerWidth;
      if (w >= 1100) {
        // 데스크탑 — 두 보드 가로
        setSize(CELL_DESKTOP);
        return;
      }
      if (w <= 640) {
        // 모바일 — 두 보드 세로 스택 (CSS 가 grid-template-columns 1fr 로 전환).
        // 한 보드가 전체 폭을 쓸 수 있으므로 single board 기준으로 cell 계산.
        const usable = Math.max(0, w - 48);
        const cell = Math.floor(usable / 10);
        setSize(Math.max(CELL_MIN, Math.min(CELL_DESKTOP, cell)));
        return;
      }
      // 태블릿 — 가로 두 보드 유지하되 작아짐.
      const usable = Math.max(0, w - 80);
      const cell = Math.floor(usable / 2 / 10);
      setSize(Math.max(CELL_MIN, Math.min(CELL_MOBILE_MAX, cell)));
    };
    compute();
    window.addEventListener('resize', compute);
    return () => window.removeEventListener('resize', compute);
  }, []);
  return size;
}

export function TetrisMultiGame({ roomCode, seed, yourIdx, onLeave }: Props) {
  const auth = useAuth();
  const qc = useQueryClient();
  const userId = auth.user?.id ?? -1;
  const cell = useCellSize();

  const [state, setState] = useState<GameState>(() => createGame(seed));
  const [oppState, setOppState] = useState<MyState | null>(null);
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [verdict, setVerdict] = useState<'won' | 'lost' | null>(null);
  const [opponentLeft, setOpponentLeft] = useState(false);
  /** 카운트다운 — 3,2,1 표시 후 null 되면 게임 시작. */
  const [countdown, setCountdown] = useState<number | null>(null);
  /** 시작 전에는 입력 / 중력 모두 잠금. */
  const [started, setStarted] = useState(false);
  const [chat, setChat] = useState<ChatMessage[]>([]);

  const sockRef = useRef<TetrisMultiSocket | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const startedRef = useRef(false);
  const lastSentRef = useRef<number>(0);
  const gameOverSentRef = useRef(false);
  // 좌우 이동 DAS/ARR — 솔로와 동일. OS 키 반복 대신 직접 제어해 부드러운 이동.
  const dasTimerRef = useRef<number | null>(null);
  const arrTimerRef = useRef<number | null>(null);
  const heldDirRef = useRef<-1 | 0 | 1>(0);
  // 직전 라인 수 기록 → 라인 증가 분으로 공격 라인 산출.
  const prevLinesRef = useRef<number>(0);
  // 매치 시작 시각 — duration_seconds 계산용.
  const matchStartedAtRef = useRef<number>(Date.now());
  // 매치 결과 보고 중복 방지.
  const resultReportedRef = useRef(false);

  useEffect(() => {
    playBgm('tetris');
  }, []);

  // WebSocket 연결
  useEffect(() => {
    if (userId < 0) return;
    const sock = new TetrisMultiSocket(roomCode, userId, {
      onRoom: (r) => setRoom(r),
      onOpponentState: (s, fromIdx) => {
        // 플레이어 모드: 상대 (1 - yourIdx) 의 상태만 받음.
        if (fromIdx !== yourIdx) setOppState(s);
      },
      onOpponentGameOver: () => {
        setVerdict('won');
        playSfx('gameWin');
      },
      onOpponentLeft: () => setOpponentLeft(true),
      onAttackLines: (count) => {
        setState((s) => addGarbageLines(s, count));
        playSfx('brickBreak');
      },
      onCountdown: (secs) => {
        setCountdown(secs);
        playSfx('click');
      },
      onStart: () => {
        setCountdown(null);
        setStarted(true);
        startedRef.current = true;
      },
      onChat: (msg) => setChat((prev) => [...prev, msg].slice(-50)),
      onChatHistory: (hist) => setChat(hist),
      onRematchStart: (newSeed) => {
        // 모든 매치 state 리셋. countdown 은 서버에서 별도 broadcast.
        setState(createGame(newSeed));
        setOppState(null);
        setVerdict(null);
        setOpponentLeft(false);
        setStarted(false);
        startedRef.current = false;
        gameOverSentRef.current = false;
        resultReportedRef.current = false;
        prevLinesRef.current = 0;
        matchStartedAtRef.current = Date.now();
      },
      onError: (m) => console.warn('[tetris-multi]', m),
    });
    sock.connect();
    sockRef.current = sock;
    return () => sock.close();
  }, [roomCode, userId]);

  // 매치 결과 보고 — verdict 가 정해지면 한 번만 백엔드에 기록.
  // 양쪽 모두 자기 입장에서 호출하므로 백엔드에 2건의 게임 row 가 생긴다.
  useEffect(() => {
    if (!verdict || resultReportedRef.current) return;
    resultReportedRef.current = true;
    const duration = Math.max(
      0,
      Math.floor((Date.now() - matchStartedAtRef.current) / 1000),
    );
    completeTetrisMultiGame({
      won: verdict === 'won',
      score: state.score,
      lines: state.lines,
      level: state.level,
      duration_seconds: duration,
    })
      .then((resp) => {
        const r = resp as {
          stats?: unknown;
          progression?: { total_xp: number; level: number; xp_into_level: number; xp_needed: number };
          xp_reward?: { amount: number; source: string; leveled_up: boolean; new_level: number };
          newly_unlocked?: import('../../shared/api/games').AchievementPublic[];
        };
        if (r.stats) qc.setQueryData(['stats'], r.stats);
        qc.invalidateQueries({ queryKey: ['stats'] });
        qc.invalidateQueries({ queryKey: ['achievements'] });
        qc.invalidateQueries({ queryKey: ['leaderboards'] });
        if (r.progression) auth.updateProgression(r.progression);
        if (r.xp_reward) auth.reportReward(r.xp_reward);
        if (r.newly_unlocked) auth.reportUnlocks(r.newly_unlocked);
      })
      .catch((err) => console.warn('[tetris-multi] result report failed:', err));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verdict]);

  // 라인 클리어 감지 → 공격 라인 계산해서 상대에게 전송.
  useEffect(() => {
    const cleared = state.lines - prevLinesRef.current;
    prevLinesRef.current = state.lines;
    if (cleared > 0 && started) {
      const attack = computeAttackLines(
        cleared,
        state.lastWasTSpin,
        state.backToBack && cleared > 0,
      );
      if (attack > 0) sockRef.current?.sendAttack(attack);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.lines]);

  // 보드 변화 시 상대에게 snapshot. throttle ~80ms.
  useEffect(() => {
    const now = Date.now();
    if (now - lastSentRef.current < 80 && !state.isGameOver) return;
    lastSentRef.current = now;
    const snap: MyState = {
      board: state.board as unknown as number[][],
      score: state.score,
      lines: state.lines,
      level: state.level,
      isGameOver: state.isGameOver,
      next: state.next,
      hold: state.hold,
      current: {
        type: state.current.type,
        x: state.current.x,
        y: state.current.y,
        rotation: state.current.rotation,
      },
    };
    sockRef.current?.sendState(snap);
    if (state.isGameOver && !gameOverSentRef.current) {
      gameOverSentRef.current = true;
      sockRef.current?.sendGameOver();
      // 상대가 먼저 졌으면 verdict 가 이미 'won'. 내가 먼저 지면 'lost'.
      setVerdict((v) => v ?? 'lost');
      playSfx('gameLose');
    }
  }, [state]);

  // 중력 — 카운트다운 끝나기 전 (started=false) 에는 떨어지지 X.
  useEffect(() => {
    if (!started || state.isGameOver || state.isPaused) return;
    const interval = tickInterval(state.level, 0);
    const id = window.setInterval(() => {
      setState((s) => stepDown(s));
    }, interval);
    return () => window.clearInterval(id);
  }, [state.level, state.isGameOver, state.isPaused, started]);

  // 키보드 — 좌우는 DAS/ARR 직접 제어 (솔로와 동일).
  useEffect(() => {
    const DAS_MS = 110;
    const ARR_MS = 28;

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

    function startAutoShift(dir: -1 | 1) {
      clearAutoShift();
      heldDirRef.current = dir;
      setState(tryMove(stateRef.current, dir, 0));
      dasTimerRef.current = window.setTimeout(() => {
        arrTimerRef.current = window.setInterval(() => {
          const s = stateRef.current;
          if (s.isGameOver || s.isPaused || !startedRef.current || heldDirRef.current === 0) {
            clearAutoShift();
            return;
          }
          setState(tryMove(s, heldDirRef.current, 0));
        }, ARR_MS);
      }, DAS_MS);
    }

    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.tagName === 'INPUT' || t?.tagName === 'TEXTAREA' || t?.isContentEditable) return;
      const s = stateRef.current;
      if (matchesBinding(e, 'tetris.pause')) {
        e.preventDefault();
        clearAutoShift();
        setState(togglePause(s));
        return;
      }
      if (s.isGameOver || s.isPaused) return;
      // 카운트다운 중에는 입력 무시.
      if (!startedRef.current) return;
      if (matchesBinding(e, 'tetris.left')) {
        e.preventDefault();
        if (e.repeat) return;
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
        if (e.repeat) return;
        setState(tryRotate(s, 1));
      } else if (matchesBinding(e, 'tetris.rotate-ccw')) {
        e.preventDefault();
        if (e.repeat) return;
        setState(tryRotate(s, -1));
      } else if (matchesBinding(e, 'tetris.hard-drop')) {
        e.preventDefault();
        if (e.repeat) return;
        setState(hardDrop(s));
      } else if (matchesBinding(e, 'tetris.hold')) {
        e.preventDefault();
        if (e.repeat) return;
        setState(holdPiece(s));
      }
    }

    function onKeyUp(e: KeyboardEvent) {
      if (matchesBinding(e, 'tetris.left') && heldDirRef.current === -1) {
        clearAutoShift();
      } else if (matchesBinding(e, 'tetris.right') && heldDirRef.current === 1) {
        clearAutoShift();
      }
    }

    function onBlur() {
      clearAutoShift();
    }

    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      clearAutoShift();
    };
  }, []);

  const display = useMemo(() => composeDisplay(state), [state]);

  const oppName = room?.players[1 - yourIdx]?.name ?? '상대';

  return (
    <div className="ds-page">
      <div className="ds-page__inner" style={{ maxWidth: 1200 }}>
        <PageHeader
          eyebrow={
            `방 ${roomCode}` +
            (room?.match_count && room.match_count > 1 ? ` · 매치 ${room.match_count}` : '') +
            ` · ${room?.phase === 'waiting' ? '상대 대기 중…' : '대전 중'}`
          }
          title="테트리스 — 2인 대전"
          actions={<Button variant="primary" onClick={onLeave}>나가기</Button>}
        />

        {room?.phase === 'waiting' && (
          <div
            className="mt-4 p-4"
            style={{
              background: 'var(--color-canvas-elevated)',
              border: '1px dashed var(--color-primary)',
              borderRadius: 10,
              textAlign: 'center',
            }}
          >
            <Eyebrow>방 코드</Eyebrow>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontWeight: 800,
                fontSize: 42,
                letterSpacing: 6,
                color: 'var(--color-primary)',
                marginTop: 4,
              }}
            >
              {roomCode}
            </div>
            <p className="ds-caption mt-2">친구에게 이 코드를 알려주세요. 친구가 참여하면 자동 시작.</p>
          </div>
        )}

        {opponentLeft && (
          <div className="ds-field-error mt-4" role="status">
            상대가 나갔어요.
          </div>
        )}

        {countdown !== null && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(0,0,0,0.55)',
              zIndex: 100,
              pointerEvents: 'none',
            }}
          >
            <div
              style={{
                fontFamily: 'var(--font-display)',
                /* 모바일/landscape 에서도 화면 안에 들어오도록. */
                fontSize: 'clamp(80px, 22vmin, 180px)',
                fontWeight: 900,
                color: 'var(--color-primary)',
                textShadow: '0 0 40px currentColor, 0 0 80px currentColor',
                animation: 'ds-tetris-countdown 1s ease-out',
              }}
              key={countdown}
            >
              {countdown}
            </div>
          </div>
        )}

        {/* 모바일 (≤640px) 에선 두 보드를 세로로 쌓음 — 가로로 두면 셀이 12px 까지 작아져 게임 불가 */}
        <div
          className="mt-4 ds-tetris-multi-layout"
        >
          {/* 내 보드 */}
          <PlayerColumn
            title={`나 — ${auth.user?.display_name ?? auth.user?.email?.split('@')[0] ?? '플레이어'}`}
            isYou
            score={state.score}
            lines={state.lines}
            level={state.level}
            display={display}
            cellSize={cell}
            paused={state.isPaused}
            gameOver={state.isGameOver}
          />

          <div
            style={{
              borderLeft: '1px dashed var(--color-hairline)',
              alignSelf: 'stretch',
              opacity: 0.5,
            }}
          />

          {/* 상대 보드 (mini) */}
          {oppState ? (
            <PlayerColumn
              title={oppName}
              isYou={false}
              score={oppState.score}
              lines={oppState.lines}
              level={oppState.level}
              display={oppState.board as unknown as Cell[][]}
              cellSize={Math.min(cell, MINI_CELL + 4)}
              paused={false}
              gameOver={oppState.isGameOver}
            />
          ) : (
            <div className="ds-caption" style={{ alignSelf: 'center', textAlign: 'center' }}>
              상대 대기 중…
            </div>
          )}
        </div>

        <TetrisTouchControls
          disabled={!started || state.isGameOver || state.isPaused}
          onLeft={() => setState((s) => tryMove(s, -1, 0))}
          onRight={() => setState((s) => tryMove(s, 1, 0))}
          onSoftDrop={() => setState((s) => softDrop(s))}
          onHardDrop={() => setState((s) => hardDrop(s))}
          onRotateCW={() => setState((s) => tryRotate(s, 1))}
          onRotateCCW={() => setState((s) => tryRotate(s, -1))}
          onHold={() => setState((s) => holdPiece(s))}
        />

        {verdict && (
          <VerdictPanel
            verdict={verdict}
            oppName={oppName}
            iWantRematch={(room?.rematch_requested_idx ?? []).includes(yourIdx)}
            theyWantRematch={(room?.rematch_requested_idx ?? []).includes(1 - yourIdx)}
            opponentLeft={opponentLeft}
            onRematch={() => sockRef.current?.sendRematch()}
            onLeave={onLeave}
          />
        )}

        <ChatPanel
          messages={chat}
          spectatorCount={room?.spectator_count ?? 0}
          onSend={(t) => sockRef.current?.sendChat(t)}
        />
      </div>
    </div>
  );
}

function VerdictPanel({
  verdict,
  oppName,
  iWantRematch,
  theyWantRematch,
  opponentLeft,
  onRematch,
  onLeave,
}: {
  verdict: 'won' | 'lost';
  oppName: string;
  iWantRematch: boolean;
  theyWantRematch: boolean;
  opponentLeft: boolean;
  onRematch: () => void;
  onLeave: () => void;
}) {
  const rematchDisabled = opponentLeft || iWantRematch;
  let rematchHint: string | null = null;
  if (opponentLeft) {
    rematchHint = '상대가 나갔어요. 재대전 불가.';
  } else if (iWantRematch && theyWantRematch) {
    rematchHint = '둘 다 준비 완료 — 곧 새 매치 시작!';
  } else if (iWantRematch) {
    rematchHint = `${oppName} 응답 대기 중…`;
  } else if (theyWantRematch) {
    rematchHint = `🔥 ${oppName} 가 재대전을 원합니다!`;
  }

  return (
    <div
      className="mt-6 p-4"
      style={{
        background: 'var(--color-canvas-elevated)',
        border: '1px solid var(--color-primary)',
        borderRadius: 10,
        textAlign: 'center',
      }}
    >
      <Eyebrow>{verdict === 'won' ? '🏆 승리' : '💥 패배'}</Eyebrow>
      <h3
        className="mt-2"
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: 28,
          fontWeight: 800,
          color: 'var(--color-primary)',
        }}
      >
        {verdict === 'won' ? `${oppName} 가 먼저 졌어요!` : '내가 먼저 졌어요'}
      </h3>
      {rematchHint && (
        <p
          className="mt-2"
          style={{
            fontSize: 13,
            color: theyWantRematch && !iWantRematch ? 'var(--color-primary)' : 'var(--color-body-muted)',
            fontWeight: theyWantRematch && !iWantRematch ? 700 : 400,
          }}
        >
          {rematchHint}
        </p>
      )}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 12, flexWrap: 'wrap' }}>
        <Button
          variant="primary"
          onClick={onRematch}
          disabled={rematchDisabled}
        >
          {iWantRematch ? '✓ 재대전 요청함' : '🔁 다시 대전'}
        </Button>
        <Button variant="secondary" onClick={onLeave}>나가기</Button>
      </div>
    </div>
  );
}

function ChatPanel({
  messages,
  spectatorCount,
  onSend,
}: {
  messages: ChatMessage[];
  spectatorCount: number;
  onSend: (text: string) => void;
}) {
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // 새 메시지 도착 시 맨 아래로 스크롤.
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  function submit() {
    const t = text.trim();
    if (!t) return;
    onSend(t);
    setText('');
  }

  return (
    <div
      className="mt-6"
      style={{
        border: '1px solid var(--color-hairline)',
        borderRadius: 10,
        background: 'var(--color-surface)',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          padding: '8px 12px',
          borderBottom: '1px solid var(--color-hairline)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <span className="ds-eyebrow">💬 채팅</span>
        {spectatorCount > 0 && (
          <span style={{ fontSize: 11, color: 'var(--color-body-muted)' }}>
            👁 관전자 {spectatorCount}
          </span>
        )}
      </div>
      <div
        ref={listRef}
        style={{
          maxHeight: 160,
          overflowY: 'auto',
          padding: '6px 12px',
          fontSize: 13,
          lineHeight: 1.55,
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
        }}
      >
        {messages.length === 0 && (
          <p className="ds-caption" style={{ opacity: 0.5, fontSize: 12 }}>
            아직 메시지가 없습니다. 인사부터 보내보세요!
          </p>
        )}
        {messages.map((m, i) => (
          <div key={i}>
            <span
              style={{
                color: m.from_kind === 'spectator' ? 'var(--color-body-muted)' : 'var(--color-primary)',
                fontWeight: 700,
                marginRight: 6,
              }}
            >
              {m.from_kind === 'spectator' ? `👁 ${m.sender}` : m.sender}
            </span>
            <span>{m.text}</span>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 6, padding: 8, borderTop: '1px solid var(--color-hairline)' }}>
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="메시지를 입력하고 Enter"
          maxLength={200}
          style={{
            flex: 1,
            background: 'var(--color-canvas)',
            border: '1px solid var(--color-hairline)',
            borderRadius: 6,
            padding: '6px 10px',
            color: 'var(--color-ink-on-canvas)',
            fontSize: 13,
            outline: 'none',
          }}
        />
        <button
          type="button"
          onClick={submit}
          className="ds-btn ds-btn--primary"
          style={{ padding: '6px 14px', fontSize: 13 }}
        >
          전송
        </button>
      </div>
    </div>
  );
}

function PlayerColumn({
  title,
  isYou,
  score,
  lines,
  level,
  display,
  cellSize,
  paused,
  gameOver,
}: {
  title: string;
  isYou: boolean;
  score: number;
  lines: number;
  level: number;
  display: Cell[][];
  cellSize: number;
  paused: boolean;
  gameOver: boolean;
}) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
      }}
    >
      <div
        className="ds-eyebrow"
        style={{
          color: isYou ? 'var(--color-primary)' : 'var(--color-body-muted)',
          fontWeight: 700,
        }}
      >
        {title}
      </div>
      <div style={{ display: 'flex', gap: 12, fontSize: 12, color: 'var(--color-body-muted)' }}>
        <span>점수 <b style={{ color: 'var(--color-ink-on-canvas)' }}>{score.toLocaleString('en-US')}</b></span>
        <span>라인 <b style={{ color: 'var(--color-ink-on-canvas)' }}>{lines}</b></span>
        <span>Lv <b style={{ color: 'var(--color-ink-on-canvas)' }}>{level}</b></span>
      </div>
      <div
        style={{
          position: 'relative',
          padding: 4,
          background: '#0a0a0c',
          border: '1px solid var(--color-hairline)',
          borderRadius: 6,
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${BOARD_COLS}, ${cellSize}px)`,
            gridTemplateRows: `repeat(${BOARD_ROWS}, ${cellSize}px)`,
            gap: 1,
          }}
        >
          {display.flatMap((row, ry) =>
            row.map((c, cx) => <MiniCell key={`${ry}-${cx}`} cell={c} size={cellSize} />),
          )}
        </div>
        {(paused || gameOver) && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(0,0,0,0.6)',
              color: '#fff',
              fontWeight: 700,
              fontSize: 18,
              borderRadius: 6,
            }}
          >
            {gameOver ? 'GAME OVER' : 'PAUSED'}
          </div>
        )}
      </div>
    </div>
  );
}

function MiniCell({ cell, size }: { cell: Cell; size: number }) {
  if (cell === 0 || cell == null) {
    return <div style={{ width: size, height: size, background: 'rgba(255,255,255,0.025)' }} />;
  }
  let color = '#888';
  if (typeof cell === 'object' && cell !== null && 'ghost' in (cell as object)) {
    const ghostType = (cell as { ghost: true; type: TetrominoType }).type;
    return (
      <div
        style={{
          width: size,
          height: size,
          border: `1px dashed ${PIECES[ghostType].color}`,
          background: 'transparent',
        }}
      />
    );
  }
  if (typeof cell === 'string' && cell in PIECES) {
    color = PIECES[cell as TetrominoType].color;
  }
  return (
    <div
      style={{
        width: size,
        height: size,
        background: color,
        boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.25)',
      }}
    />
  );
}

function composeDisplay(state: GameState): Cell[][] {
  const out: Cell[][] = state.board.map((row) => row.slice());
  if (!state.isGameOver && !state.isPaused) {
    const gy = ghostY(state);
    const shape = PIECES[state.current.type].shapes[state.current.rotation];
    for (let dy = 0; dy < 4; dy++) {
      for (let dx = 0; dx < 4; dx++) {
        if (!shape[dy][dx]) continue;
        const y = gy + dy;
        const x = state.current.x + dx;
        if (y >= 0 && y < BOARD_ROWS && x >= 0 && x < BOARD_COLS) {
          if (out[y][x] === 0) {
            out[y][x] = { ghost: true, type: state.current.type } as unknown as Cell;
          }
        }
      }
    }
    for (let dy = 0; dy < 4; dy++) {
      for (let dx = 0; dx < 4; dx++) {
        if (!shape[dy][dx]) continue;
        const y = state.current.y + dy;
        const x = state.current.x + dx;
        if (y >= 0 && y < BOARD_ROWS && x >= 0 && x < BOARD_COLS) {
          out[y][x] = state.current.type as Cell;
        }
      }
    }
  }
  return out;
}
