/**
 * 테트리스 2인 멀티 — 관전 모드.
 *
 * 두 플레이어 보드를 동시에 보여주고 채팅 가능. 입력은 받지 않음.
 * 게임 결과(승부)도 표시.
 */
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../shared/auth/AuthContext';
import { HiOutlineChatBubbleLeftRight } from 'react-icons/hi2';
import { GameAction, GameFrame } from '../../shared/games/GameFrame';
import { useElementSize } from '../../shared/games/hooks';
import { playBgm, playSfx } from '../../shared/fx/sound';
import { PIECES } from './pieces';
import type { Cell, TetrominoType } from './types';
import { BOARD_COLS, BOARD_ROWS } from './types';
import {
  TetrisMultiSocket,
  type ChatMessage,
  type MyState,
  type RoomInfo,
} from './multi';

type Props = {
  roomCode: string;
  onLeave: () => void;
};

export function TetrisMultiSpectate({ roomCode, onLeave }: Props) {
  const auth = useAuth();
  const userId = auth.user?.id ?? -1;
  const myName =
    auth.user?.display_name ?? auth.user?.email?.split('@')[0] ?? '관전자';

  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [stateA, setStateA] = useState<MyState | null>(null);
  const [stateB, setStateB] = useState<MyState | null>(null);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [verdictText, setVerdictText] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const { ref: fitRef, w: fitW, h: fitH } = useElementSize<HTMLDivElement>();

  const sockRef = useRef<TetrisMultiSocket | null>(null);

  useEffect(() => {
    playBgm('tetris');
  }, []);

  useEffect(() => {
    if (userId < 0) return;
    const sock = new TetrisMultiSocket(
      roomCode,
      userId,
      {
        onRoom: (r) => setRoom(r),
        onOpponentState: (s, fromIdx) => {
          if (fromIdx === 0) setStateA(s);
          else if (fromIdx === 1) setStateB(s);
        },
        onOpponentGameOver: () => {
          // 한 쪽이 졌다 — 자세한 정보는 다음 room broadcast 로 옴 (loser_idx).
          playSfx('gameLose');
        },
        onCountdown: (secs) => {
          setCountdown(secs);
          playSfx('click');
        },
        onStart: () => setCountdown(null),
        onChat: (msg) => setChat((prev) => [...prev, msg].slice(-50)),
        onChatHistory: (hist) => setChat(hist),
        onRematchStart: () => {
          // 두 보드 초기화 — 새 매치 시작 카운트다운 이후 첫 state 가 도착.
          setStateA(null);
          setStateB(null);
          setVerdictText(null);
        },
        onError: (m) => setError(m),
      },
      { mode: 'spectator', name: myName },
    );
    sock.connect();
    sockRef.current = sock;
    return () => sock.close();
  }, [roomCode, userId, myName]);

  // verdict 텍스트는 room.loser_idx 로부터 도출.
  useEffect(() => {
    if (!room || room.loser_idx === null) {
      setVerdictText(null);
      return;
    }
    const winnerIdx = 1 - room.loser_idx;
    const winnerName = room.players[winnerIdx]?.name ?? `Player ${winnerIdx + 1}`;
    setVerdictText(`🏆 ${winnerName} 승리`);
  }, [room]);

  const nameA = room?.players[0]?.name ?? '플레이어 1';
  const nameB = room?.players[1]?.name ?? '플레이어 2';

  const wide = fitW >= 700;
  const cell = Math.max(
    6,
    Math.min(32, Math.floor(Math.min((fitH - 86) / BOARD_ROWS, (fitW - (wide ? 340 : 76)) / (BOARD_COLS * 2)))),
  );

  return (
    <GameFrame
      game="tetris"
      mode={`관전 · 방 ${roomCode}`}
      onExit={onLeave}
      exitLabel="방 선택"
      notice={error ?? verdictText}
      actions={
        // 넓은 화면에서는 채팅이 항상 보이므로 버튼이 필요 없다.
        wide ? undefined : (
          <GameAction
            icon={<HiOutlineChatBubbleLeftRight size={18} />}
            label="채팅"
            active={chatOpen}
            onClick={() => setChatOpen((v) => !v)}
          />
        )
      }
    >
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

      <div ref={fitRef} className="ds-versus">
        <BoardColumn name={nameA} st={stateA} loser={room?.loser_idx === 0} cell={cell} />
        <BoardColumn name={nameB} st={stateB} loser={room?.loser_idx === 1} cell={cell} />
        <div className={`ds-versus__chat${chatOpen ? ' ds-versus__chat--open' : ''}`}>
          <ChatPanel
            messages={chat}
            spectatorCount={room?.spectator_count ?? 0}
            onSend={(t) => sockRef.current?.sendChat(t)}
          />
        </div>
      </div>
    </GameFrame>
  );
}

function BoardColumn({
  name,
  st,
  loser,
  cell,
}: {
  name: string;
  st: MyState | null;
  loser: boolean;
  cell: number;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
      <div className="ds-eyebrow" style={{ fontWeight: 700 }}>
        {name}
        {loser && <span style={{ color: '#ef4444', marginLeft: 6 }}>💥 패배</span>}
      </div>
      {st ? (
        <>
          <div style={{ display: 'flex', gap: 12, fontSize: 12, color: 'var(--color-body-muted)' }}>
            <span>점수 <b style={{ color: 'var(--color-ink-on-canvas)' }}>{st.score.toLocaleString('en-US')}</b></span>
            <span>라인 <b style={{ color: 'var(--color-ink-on-canvas)' }}>{st.lines}</b></span>
            <span>Lv <b style={{ color: 'var(--color-ink-on-canvas)' }}>{st.level}</b></span>
          </div>
          <div
            style={{
              padding: 4,
              background: '#0a0a0c',
              border: '1px solid var(--color-hairline)',
              borderRadius: 6,
            }}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${BOARD_COLS}, ${cell}px)`,
                gridTemplateRows: `repeat(${BOARD_ROWS}, ${cell}px)`,
                gap: 1,
              }}
            >
              {(st.board as unknown as Cell[][]).flatMap((row, ry) =>
                row.map((c, cx) => <MiniCell key={`${ry}-${cx}`} cell={c} size={cell} />),
              )}
            </div>
          </div>
        </>
      ) : (
        <div className="ds-caption" style={{ opacity: 0.6, padding: 24 }}>
          보드를 기다리는 중…
        </div>
      )}
    </div>
  );
}

function MiniCell({ cell, size }: { cell: Cell; size: number }) {
  if (cell === 0 || cell == null) {
    return <div style={{ width: size, height: size, background: 'rgba(255,255,255,0.025)' }} />;
  }
  if (typeof cell === 'string' && cell in PIECES) {
    const color = PIECES[cell as TetrominoType].color;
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
  if (cell === 'G') {
    return (
      <div
        style={{
          width: size,
          height: size,
          background: '#6b7280',
          boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.25)',
        }}
      />
    );
  }
  // ghost 등은 무시.
  return <div style={{ width: size, height: size, background: 'rgba(255,255,255,0.025)' }} />;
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
      className="ds-chat"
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
        <span className="ds-eyebrow">💬 채팅 (관전)</span>
        <span style={{ fontSize: 11, color: 'var(--color-body-muted)' }}>
          👁 관전자 {spectatorCount}
        </span>
      </div>
      <div
        ref={listRef}
        style={{
          flex: 1,
          minHeight: 0,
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
            대화가 비어있습니다.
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
