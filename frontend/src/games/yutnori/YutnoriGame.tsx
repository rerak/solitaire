import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '../../shared/components/Button';
import { Eyebrow } from '../../shared/components/Badge';
import { GameAction, GameFrame } from '../../shared/games/GameFrame';
import { GamePause, GameResult } from '../../shared/games/GameResult';
import { HiOutlineClipboard } from 'react-icons/hi2';
import { useAuth } from '../../shared/auth/AuthContext';
import { triggerFx } from '../../shared/fx/effectsBus';
import { playBgm, playSfx } from '../../shared/fx/sound';
import { YutnoriSocket } from './socket';
import { saveActiveYutnoriRoom, clearActiveYutnoriRoom } from './session';
import { YutnoriBoard } from './YutnoriBoard';
import { destinationFor } from './board';
import {
  THROW_DISTANCE,
  THROW_LABEL,
  playerColor,
  type GameState,
  type Piece,
  type PlayerIdx,
  type YutThrow,
} from './types';

// 3D 윷가락 — Three.js 청크 (Tetris 와 공유). 던지기 발생 시점에만 로드.
const YutSticks3D = lazy(() =>
  import('./YutSticks3D').then((m) => ({ default: m.YutSticks3D })),
);

type Props = {
  roomCode: string;
  playerIdx: PlayerIdx;
  displayName: string;
  onLeave: () => void;
};

export function YutnoriGame({ roomCode, playerIdx, displayName, onLeave }: Props) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [state, setState] = useState<GameState | null>(null);
  const [lastThrow, setLastThrow] = useState<{ thrower: PlayerIdx; throw: YutThrow } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opponentLeft, setOpponentLeft] = useState(false);
  const [selectedThrowIdx, setSelectedThrowIdx] = useState<number | null>(null);
  const [reconnecting, setReconnecting] = useState<number | null>(null);
  const [afkNotice, setAfkNotice] = useState<string | null>(null);
  const [throwing, setThrowing] = useState(false);
  const sockRef = useRef<YutnoriSocket | null>(null);
  const throwingTimer = useRef<number | null>(null);
  // 던지기 시작 시각 — 서버 응답이 빨라도 최소 MIN_THROW_MS 동안 모션을 보여줌.
  const throwStartedAtRef = useRef<number>(0);

  useEffect(() => {
    playBgm('yutnori');
  }, []);

  useEffect(() => {
    saveActiveYutnoriRoom({ roomCode, playerIdx, displayName });
    const sock = new YutnoriSocket(roomCode, playerIdx, user?.id ?? 0, {
      onState: (s) => {
        setState((prev) => {
          // 게임 종료 순간에 한 번만 펫이 환호/시무룩
          if (prev && prev.phase !== 'finished' && s.phase === 'finished') {
            playSfx(s.winner === playerIdx ? 'gameWin' : 'gameLose');
            // 일일 미션 진행도 갱신 — 윷놀이 한 판 완료
            queryClient.invalidateQueries({ queryKey: ['daily-missions'] });
            queryClient.invalidateQueries({ queryKey: ['stats'] });
          }
          return s;
        });
        setOpponentLeft(false);
        setReconnecting(null);
        // 새 throw 가 들어오면 선택 초기화
        if (s.pending_throws.length === 0) setSelectedThrowIdx(null);
        if (s.phase === 'finished') clearActiveYutnoriRoom();
      },
      onYutResult: (thrower, throw_) => {
        // 던지기 애니메이션 최소 노출 시간 보장.
        const MIN_THROW_MS = 900;
        const elapsed = Date.now() - (throwStartedAtRef.current || Date.now());
        const delay = Math.max(0, MIN_THROW_MS - elapsed);
        if (throwingTimer.current !== null) {
          window.clearTimeout(throwingTimer.current);
          throwingTimer.current = null;
        }
        window.setTimeout(() => {
          setLastThrow({ thrower, throw: throw_ });
          setThrowing(false);
          // 윷/모는 한번 더 — 금색으로 강조, 빽도는 분홍색, 나머지는 시안.
          const isLucky = throw_ === 'yut' || throw_ === 'mo';
          const isBack = throw_ === 'back';
          const color = isLucky ? '#fde047' : isBack ? '#f472b6' : '#22d3ee';
          triggerFx('floatText', { text: THROW_LABEL[throw_], color });
          if (isLucky) {
            triggerFx('sparkle', { color, count: 9 });
            playSfx('yutLucky');
          } else {
            playSfx('yutThrow');
          }
          window.setTimeout(() => setLastThrow(null), 1800);
        }, delay);
      },
      onError: (msg) => {
        setError(msg);
        window.setTimeout(() => setError(null), 3000);
      },
      onOpponentLeft: () => setOpponentLeft(true),
      onReconnecting: (attempt) => setReconnecting(attempt),
      onAfkSkip: (idx) => {
        // 새 state 가 이미 도착해서 players 가 갱신된 직후에 호출됨 — 안전하게 이름 조회.
        setAfkNotice(`시간 초과로 자동 패스`);
        window.setTimeout(() => setAfkNotice(null), 2400);
        // 자세한 누가-아는 로그 (이름 조회는 setState 클로저 안에서)
        setState((cur) => {
          if (cur) {
            const name = cur.players[idx]?.name ?? `Player ${idx + 1}`;
            setAfkNotice(`${name} 시간 초과 — 자동 패스`);
          }
          return cur;
        });
      },
    });
    sock.connect();
    sockRef.current = sock;
    return () => {
      sock.close();
      if (throwingTimer.current !== null) {
        window.clearTimeout(throwingTimer.current);
        throwingTimer.current = null;
      }
    };
  }, [roomCode, playerIdx, user?.id, displayName]);

  const myTurn = !!state && state.current_player === playerIdx && state.phase !== 'finished';
  // 결과가 하나뿐이면 고를 필요 없이 바로 말을 누를 수 있게.
  const activeThrowIdx =
    selectedThrowIdx ??
    (myTurn && state?.phase === 'move' && state.pending_throws.length === 1 ? 0 : null);
  const waiting = !state || state.players.length < state.max_players || state.phase === 'waiting';
  const iVotedRematch = !!state && state.rematch_votes.includes(playerIdx);

  function handleRematch() {
    sockRef.current?.rematch();
  }

  const { selectablePieceIds, destinationsByPiece } = useMemo(() => {
    const emptyResult = {
      selectablePieceIds: new Set<string>(),
      destinationsByPiece: new Map<string, number>(),
    };
    if (!state || !myTurn || state.phase !== 'move' || activeThrowIdx === null)
      return emptyResult;
    const throwUsed = state.pending_throws[activeThrowIdx];
    if (!throwUsed) return emptyResult;
    const distance = THROW_DISTANCE[throwUsed];
    const me = state.players[playerIdx];
    const ids = new Set<string>();
    const dest = new Map<string, number>();

    // 보드 위 stack 은 같이 움직이므로 위치당 대표 하나만 선택 가능하게.
    // 출발선(START=20) 의 말들은 stack 이 아니라 대기열이라 따로 처리.
    const startPieces = me.pieces.filter((p) => !p.finished && p.position === 20);
    const onBoard = me.pieces.filter((p) => !p.finished && p.position !== 20);

    // 출발선 — 한 번에 한 개만 내보낼 수 있으니 '첫 번째' 말만 선택 가능.
    // 빽도면 출발선 말은 안 됨.
    if (distance >= 0 && startPieces.length > 0) {
      const p = startPieces[0];
      const key = `${p.owner}-${p.id}`;
      ids.add(key);
      dest.set(key, destinationFor(p.position, distance));
    }

    // 보드 위 — 같은 위치의 말들은 stack 이라 묶여 움직임. 위치당 첫 번째 하나만 표시.
    const seenPositions = new Set<number>();
    for (const p of onBoard) {
      if (seenPositions.has(p.position)) continue;
      seenPositions.add(p.position);
      const key = `${p.owner}-${p.id}`;
      ids.add(key);
      dest.set(key, destinationFor(p.position, distance));
    }
    return { selectablePieceIds: ids, destinationsByPiece: dest };
  }, [state, myTurn, activeThrowIdx, playerIdx]);

  function handleThrow() {
    // 던지기 모션이 보이도록 시작 시각 기록 + 직전 결과 제거.
    setLastThrow(null);
    setThrowing(true);
    throwStartedAtRef.current = Date.now();
    // 즉시 SFX 로 던지는 느낌
    playSfx('yutThrow');
    sockRef.current?.throw_();
    // 안전 장치: 서버 응답이 오지 않으면 4초 후 강제 해제
    if (throwingTimer.current !== null) window.clearTimeout(throwingTimer.current);
    throwingTimer.current = window.setTimeout(() => {
      setThrowing(false);
      throwingTimer.current = null;
    }, 4000);
  }

  function handlePieceClick(p: Piece) {
    if (activeThrowIdx === null) return;
    sockRef.current?.move(p.id, activeThrowIdx);
    setSelectedThrowIdx(null);
  }

  function handleSkip() {
    sockRef.current?.skipTurn();
    setSelectedThrowIdx(null);
  }

  function copyCodeToClipboard() {
    navigator.clipboard?.writeText(roomCode).catch(() => {});
  }

  function leave() {
    clearActiveYutnoriRoom();
    onLeave();
  }
  const finished = !!state && state.winner !== null && state.phase === 'finished';
  const noticeText =
    error ??
    (reconnecting !== null
      ? `다시 연결하는 중… (${reconnecting}/5)`
      : (afkNotice ?? (opponentLeft ? '상대방이 나갔어요. 새로 하려면 다른 방을 만들어 주세요.' : null)));

  return (
    <GameFrame
      game="yutnori"
      mode={`방 ${roomCode}`}
      onExit={leave}
      notice={noticeText}
      actions={
        <GameAction icon={<HiOutlineClipboard size={18} />} label="방 코드 복사" onClick={copyCodeToClipboard} />
      }
      overlay={
        finished && state ? (
          <GameResult
            game="yutnori"
            tone={state.winner === playerIdx ? 'win' : 'lose'}
            title={state.winner === playerIdx ? '이겼어요!' : `${state.players[state.winner!].name} 승리`}
            detail={`다시 하기 ${state.rematch_votes.length}/${state.players.length}명 동의 · 모두 동의하면 새 판을 시작해요`}
            primary={{
              label: iVotedRematch ? '다른 사람을 기다리는 중' : '다시 하기',
              onClick: handleRematch,
              disabled: iVotedRematch,
            }}
            onExit={leave}
          />
        ) : waiting && state ? (
          <GamePause
            title={`방 코드 ${roomCode}`}
            detail={`${state.players.length}/${state.max_players}명이 들어왔어요. 친구에게 코드를 알려 주세요. 모두 모이면 바로 시작해요.`}
            primary={{ label: '코드 복사', onClick: copyCodeToClipboard }}
            extra={{ label: '방 나가기', onClick: leave }}
          />
        ) : null
      }
    >
      {!state && <p className="ds-caption">방에 연결하는 중…</p>}
      {state && (
        <div className="ds-yut">
          <div className="ds-yut__board">
                <YutnoriBoard
                  state={state}
                  selectablePieceIds={selectablePieceIds}
                  destinationsByPiece={destinationsByPiece}
                  myPlayerColor={playerColor(playerIdx)}
                  onPieceClick={handlePieceClick}
                />
                {(throwing || lastThrow) && (
                  <div
                    className={
                      'ds-yut-throw-overlay' + (lastThrow ? ' ds-yut-throw-overlay--result' : '')
                    }
                    key={
                      lastThrow
                        ? `${lastThrow.thrower}-${lastThrow.throw}-${state.pending_throws.length}`
                        : 'throwing'
                    }
                    aria-hidden="true"
                  >
                    <Suspense
                      fallback={
                        <span className="ds-yut-stick-roll">
                          <span /><span /><span /><span />
                        </span>
                      }
                    >
                      <YutSticks3D
                        throwing={throwing && !lastThrow}
                        result={lastThrow ? lastThrow.throw : null}
                        size={260}
                      />
                    </Suspense>
                    {throwing && !lastThrow && (
                      <span className="ds-yut-throw-overlay__text">던지는 중…</span>
                    )}
                    {lastThrow && (
                      <span className="ds-yut-throw-overlay__result">
                        {THROW_LABEL[lastThrow.throw]}
                      </span>
                    )}
                  </div>
                )}
          </div>

          <div className="ds-yut__phase">
            <PhasePanel
              state={state}
              myTurn={myTurn}
              lastThrow={lastThrow}
              throwing={throwing}
              selectedThrowIdx={activeThrowIdx}
              onSelectThrow={setSelectedThrowIdx}
              onThrow={handleThrow}
              onSkip={handleSkip}
            />
          </div>

          <div className="ds-yut__players">
            {state.players.map((p) => (
              <PlayerCard
                key={p.idx}
                name={p.name + (p.idx === playerIdx ? ' (나)' : '')}
                color={playerColor(p.idx)}
                finished={p.finished_count}
                isCurrent={state.current_player === p.idx && state.phase !== 'finished'}
              />
            ))}
          </div>
        </div>
      )}
    </GameFrame>
  );
}

function TurnCountdown({ deadlineEpoch, myTurn }: { deadlineEpoch: number; myTurn: boolean }) {
  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    Math.max(0, Math.ceil(deadlineEpoch - Date.now() / 1000)),
  );

  useEffect(() => {
    function tick() {
      const left = Math.max(0, Math.ceil(deadlineEpoch - Date.now() / 1000));
      setSecondsLeft(left);
    }
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [deadlineEpoch]);

  const danger = secondsLeft <= 10;
  return (
    <div
      className="mt-2 ds-caption"
      style={{
        color: danger ? 'var(--color-primary)' : 'var(--color-body-muted)',
        fontWeight: danger ? 600 : 400,
      }}
    >
      {myTurn ? '내 시간' : '상대 시간'}: {secondsLeft}초
      {danger && myTurn && ' — 빨리 행동해야 자동 패스를 피할 수 있습니다'}
    </div>
  );
}

function PlayerCard({
  name,
  color,
  finished,
  isCurrent,
}: {
  name: string;
  color: string;
  finished: number;
  isCurrent: boolean;
}) {
  return (
    <div
      className="p-3"
      style={{
        background: 'var(--color-canvas-elevated)',
        border: isCurrent ? `2px solid ${color}` : '1px solid var(--color-hairline)',
        padding: isCurrent ? 11 : 12,
      }}
    >
      <div className="flex items-center gap-2">
        <span
          style={{
            display: 'inline-block',
            flex: 'none',
            width: 12,
            height: 12,
            background: color,
            borderRadius: 9999,
          }}
        />
        <span className="ds-yut__name" title={name}>
          {name}
        </span>
        {isCurrent && <span className="ds-badge ml-auto">차례</span>}
      </div>
      <div className="ds-caption mt-2">완주 {finished} / 4</div>
    </div>
  );
}

function PhasePanel({
  state,
  myTurn,
  lastThrow,
  throwing,
  selectedThrowIdx,
  onSelectThrow,
  onThrow,
  onSkip,
}: {
  state: GameState;
  myTurn: boolean;
  lastThrow: { thrower: PlayerIdx; throw: YutThrow } | null;
  throwing: boolean;
  selectedThrowIdx: number | null;
  onSelectThrow: (idx: number) => void;
  onThrow: () => void;
  onSkip: () => void;
}) {
  if (state.phase === 'finished') return null;

  return (
    <div
      className="p-4"
      style={{
        background: 'var(--color-canvas-elevated)',
        border: '1px solid var(--color-hairline)',
      }}
    >
      <Eyebrow>{myTurn ? '내 차례' : '상대 차례'}</Eyebrow>

      {state.turn_deadline_epoch !== null && (
        <TurnCountdown deadlineEpoch={state.turn_deadline_epoch} myTurn={myTurn} />
      )}

      {/* 던지기 모션 + 결과 텍스트는 보드 위 overlay 에서 보여줌 (이중 노출 방지).
          여기엔 작은 결과 라벨 + thrower 이름만 유지. */}
      {lastThrow && (
        <div
          key={`${lastThrow.thrower}-${lastThrow.throw}-${state.pending_throws.length}`}
          className="ds-caption mt-2"
          style={{ color: 'var(--color-primary)', fontWeight: 700 }}
        >
          {THROW_LABEL[lastThrow.throw]} — {state.players[lastThrow.thrower]?.name ?? '?'}
        </div>
      )}

      {state.phase === 'throw' && myTurn && (
        <Button variant="primary" onClick={onThrow} disabled={throwing} className="w-full mt-3">
          {throwing ? '던지는 중…' : '윷 던지기'}
        </Button>
      )}

      {state.phase === 'move' && state.pending_throws.length > 0 && (
        <div className="mt-3">
          <div className="ds-eyebrow mb-2">
            {!myTurn ? '남은 결과' : state.pending_throws.length === 1 ? '옮길 말을 누르세요' : '결과를 고르고 말을 누르세요'}
          </div>
          <div className="flex flex-wrap gap-2">
            {state.pending_throws.map((t, i) => (
              <button
                key={i}
                type="button"
                onClick={() => myTurn && onSelectThrow(i)}
                disabled={!myTurn}
                className="ds-btn ds-btn--secondary"
                style={{
                  height: 32,
                  padding: '6px 12px',
                  borderColor: selectedThrowIdx === i ? 'var(--color-primary)' : undefined,
                  borderWidth: selectedThrowIdx === i ? 2 : 1,
                }}
              >
                {THROW_LABEL[t]} ({THROW_DISTANCE[t] > 0 ? '+' : ''}
                {THROW_DISTANCE[t]})
              </button>
            ))}
          </div>
          {myTurn && !state.has_valid_move && (
            <>
              <div
                className="ds-caption mt-3 p-2"
                style={{
                  background: 'var(--color-canvas)',
                  borderLeft: '3px solid var(--color-primary)',
                }}
                role="status"
              >
                현재 결과로는 움직일 수 있는 말이 없습니다. "턴 넘기기"를 눌러 주세요.
              </div>
              {/* "턴 넘기기" 는 표준 윷놀이 룰에서 옮길 수 없을 때만 허용된다.
                  이전엔 항상 노출되어 사용자가 결과를 무시하고 턴을 넘길 수 있었음 — 룰 위반.
                  이제 has_valid_move = false 일 때만 보인다. */}
              <Button variant="secondary" onClick={onSkip} className="w-full mt-3">
                이동 불가 → 턴 넘기기
              </Button>
            </>
          )}
        </div>
      )}

      {!myTurn && (
        <p className="ds-caption mt-2">상대가 두면 바로 화면에 나타나요.</p>
      )}
    </div>
  );
}
