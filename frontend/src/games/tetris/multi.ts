/**
 * 테트리스 2인 멀티 — REST + WebSocket 클라이언트.
 *
 * 흐름:
 *  1) createTetrisRoom (호스트) 또는 joinTetrisRoom (게스트) 으로 4자 코드 + 시드 받음.
 *  2) TetrisMultiSocket 으로 /ws/tetris-multi/{code} 연결. 양쪽 다 모이면 서버가 3-2-1
 *     카운트다운 broadcast 후 'start' — 두 시계 거의 동시.
 *  3) 매 보드 변화마다 sendState() (~80ms throttle). 서버는 상대에게 relay (게임 시뮬은 X).
 *  4) 라인 클리어 시 computeAttackLines 로 공격 라인 산출 → sendAttack(). 서버 relay,
 *     상대 클라이언트가 addGarbageLines() 로 받음.
 *  5) game_over 송신 시 서버가 'opponent_game_over' broadcast — 먼저 진 쪽이 패.
 *  6) 채팅 / 재대전 / 관전 모드도 같은 WS 채널에서 처리.
 *
 * 서버는 in-memory room state 만 보유 (게임 시뮬레이션 X). 둘 다 같은 시드라서 piece
 * 순서는 deterministic — '공정한 대전' 보장.
 *
 * Spectator: 'spectator' 모드로 attach 하면 양쪽 보드 + 채팅 수신만. state/attack 송신 차단.
 */
import { apiRequest, getToken } from '../../shared/api/client';

export type RoomInfo = {
  code: string;
  seed: number;
  phase: 'waiting' | 'playing' | 'finished';
  loser_idx: number | null;
  players: { idx: number; name: string; connected: boolean }[];
  spectator_count?: number;
  rematch_requested_idx?: number[];
  match_count?: number;
};

export type ChatMessage = {
  sender: string;
  text: string;
  ts: number;
  from_kind: 'player' | 'spectator';
};

export type RoomCreateResp = { code: string; seed: number; your_idx: number };
export type RoomJoinResp = { code: string; seed: number; your_idx: number };

export function createTetrisRoom(): Promise<RoomCreateResp> {
  return apiRequest<RoomCreateResp>('/api/tetris-multi/rooms', { method: 'POST' });
}

export function joinTetrisRoom(code: string): Promise<RoomJoinResp> {
  return apiRequest<RoomJoinResp>(`/api/tetris-multi/rooms/${encodeURIComponent(code)}/join`, {
    method: 'POST',
  });
}

export function fetchTetrisRoom(code: string): Promise<RoomInfo> {
  return apiRequest<RoomInfo>(`/api/tetris-multi/rooms/${encodeURIComponent(code)}`);
}

export function inviteFriendToTetris(friendId: number): Promise<{ code: string; seed: number }> {
  return apiRequest('/api/tetris-multi/invite', {
    method: 'POST',
    body: { friend_id: friendId },
  });
}

/** 멀티 매치 결과 보고 — 양쪽 모두 자기 입장에서 호출. won = 내가 이겼나. */
export function completeTetrisMultiGame(body: {
  won: boolean;
  score: number;
  lines: number;
  level: number;
  duration_seconds: number;
}) {
  return apiRequest('/api/games/complete', {
    method: 'POST',
    body: {
      game_type: 'tetris-multi',
      won: body.won,
      score: body.score,
      lines: body.lines,
      level: body.level,
      duration_seconds: body.duration_seconds,
      is_daily: false,
    },
  });
}

// ============================================================
// WebSocket
// ============================================================

export type MyState = {
  board: number[][]; // 압축된 색 인덱스 — 0=empty, 1..7 = piece color id (간단화)
  current?: { type: string; x: number; y: number; rotation: number };
  next?: string;
  hold?: string | null;
  score: number;
  lines: number;
  level: number;
  isGameOver: boolean;
};

export type ServerMessage =
  | { type: 'room'; room: RoomInfo }
  | { type: 'opponent_state'; state: MyState; from_idx: number }
  | { type: 'opponent_game_over'; loser_idx: number }
  | { type: 'opponent_left'; from_idx: number }
  | { type: 'attack_lines'; count: number; from_idx: number }
  | { type: 'countdown'; secs: number }
  | { type: 'start' }
  | { type: 'chat'; chat: ChatMessage }
  | { type: 'chat_history'; history: ChatMessage[] }
  | { type: 'rematch_start'; seed: number; match_count: number }
  | { type: 'pong' }
  | { type: 'error'; message: string };

export type TetrisMultiSocketHandlers = {
  onRoom?: (room: RoomInfo) => void;
  /** from_idx: 보낸 사람 (관전자에게는 0/1 두 명 모두 옴) */
  onOpponentState?: (state: MyState, fromIdx: number) => void;
  onOpponentGameOver?: () => void;
  onOpponentLeft?: () => void;
  onAttackLines?: (count: number) => void;
  onCountdown?: (secs: number) => void;
  onStart?: () => void;
  onChat?: (chat: ChatMessage) => void;
  onChatHistory?: (history: ChatMessage[]) => void;
  onRematchStart?: (seed: number, matchCount: number) => void;
  onError?: (msg: string) => void;
  onClose?: () => void;
};

type SocketMode = 'player' | 'spectator';

export class TetrisMultiSocket {
  private ws: WebSocket | null = null;
  private code: string;
  private userId: number;
  private handlers: TetrisMultiSocketHandlers;
  private closedManually = false;
  private mode: SocketMode;
  /** 관전자 모드일 때 표시 이름. */
  private spectatorName: string;

  constructor(
    code: string,
    userId: number,
    handlers: TetrisMultiSocketHandlers,
    opts: { mode?: SocketMode; name?: string } = {},
  ) {
    this.code = code;
    this.userId = userId;
    this.handlers = handlers;
    this.mode = opts.mode ?? 'player';
    this.spectatorName = opts.name ?? '관전자';
  }

  connect(): void {
    // 운영 (Vercel) 에서는 VITE_API_URL 이 Render 백엔드 URL — 그쪽으로 직접 WebSocket.
    //   Vercel 은 WebSocket proxy 를 안 하므로 location.host 로는 백엔드 못 가요.
    // 로컬 dev 에서는 VITE_API_URL 빈 값 → 상대 경로 → Vite proxy 가 처리.
    const apiBase = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
    const wsBase = apiBase
      ? apiBase.replace(/^http(s?):/, 'ws$1:')
      : `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}`;
    const tok = getToken();
    const base = `${wsBase}/ws/tetris-multi/${encodeURIComponent(this.code)}`;
    const suffix = this.mode === 'spectator' ? '/spectate' : '';
    const params = new URLSearchParams();
    params.set('user_id', String(this.userId));
    if (this.mode === 'spectator') params.set('name', this.spectatorName);
    if (tok) params.set('token', tok);
    const url = `${base}${suffix}?${params.toString()}`;
    this.ws = new WebSocket(url);
    this.ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data) as ServerMessage;
        switch (msg.type) {
          case 'room':
            this.handlers.onRoom?.(msg.room);
            break;
          case 'opponent_state':
            this.handlers.onOpponentState?.(msg.state, msg.from_idx);
            break;
          case 'opponent_game_over':
            this.handlers.onOpponentGameOver?.();
            break;
          case 'opponent_left':
            this.handlers.onOpponentLeft?.();
            break;
          case 'attack_lines':
            this.handlers.onAttackLines?.(msg.count);
            break;
          case 'countdown':
            this.handlers.onCountdown?.(msg.secs);
            break;
          case 'start':
            this.handlers.onStart?.();
            break;
          case 'chat':
            this.handlers.onChat?.(msg.chat);
            break;
          case 'chat_history':
            this.handlers.onChatHistory?.(msg.history);
            break;
          case 'rematch_start':
            this.handlers.onRematchStart?.(msg.seed, msg.match_count);
            break;
          case 'error':
            this.handlers.onError?.(msg.message);
            break;
        }
      } catch {
        // ignore
      }
    };
    this.ws.onclose = () => {
      if (!this.closedManually) this.handlers.onClose?.();
    };
    this.ws.onerror = () => {
      this.handlers.onError?.('연결 오류');
    };
  }

  sendState(state: MyState): void {
    if (this.mode === 'spectator') return;
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'state', state }));
  }

  sendGameOver(): void {
    if (this.mode === 'spectator') return;
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'game_over' }));
  }

  sendAttack(count: number): void {
    if (this.mode === 'spectator') return;
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'attack_lines', count }));
  }

  sendChat(text: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const trimmed = text.trim();
    if (!trimmed) return;
    this.ws.send(JSON.stringify({ type: 'chat', text: trimmed }));
  }

  sendRematch(): void {
    if (this.mode === 'spectator') return;
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'rematch' }));
  }

  close(): void {
    this.closedManually = true;
    this.ws?.close();
    this.ws = null;
  }
}
