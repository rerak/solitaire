/**
 * 테트리스 2인 멀티 — REST + WebSocket 클라이언트.
 */
import { apiRequest, getToken } from '../../shared/api/client';

export type RoomInfo = {
  code: string;
  seed: number;
  phase: 'waiting' | 'playing' | 'finished';
  loser_idx: number | null;
  players: { idx: number; name: string; connected: boolean }[];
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
  | { type: 'pong' }
  | { type: 'error'; message: string };

export type TetrisMultiSocketHandlers = {
  onRoom?: (room: RoomInfo) => void;
  onOpponentState?: (state: MyState) => void;
  onOpponentGameOver?: () => void;
  onOpponentLeft?: () => void;
  onAttackLines?: (count: number) => void;
  onCountdown?: (secs: number) => void;
  onStart?: () => void;
  onError?: (msg: string) => void;
  onClose?: () => void;
};

export class TetrisMultiSocket {
  private ws: WebSocket | null = null;
  private code: string;
  private userId: number;
  private handlers: TetrisMultiSocketHandlers;
  private closedManually = false;

  constructor(code: string, userId: number, handlers: TetrisMultiSocketHandlers) {
    this.code = code;
    this.userId = userId;
    this.handlers = handlers;
  }

  connect(): void {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    // Vite proxy 가 /ws 를 백엔드로 전달. 운영에서는 같은 origin.
    const tok = getToken();
    const url = `${proto}//${location.host}/ws/tetris-multi/${encodeURIComponent(
      this.code,
    )}?user_id=${this.userId}${tok ? `&token=${encodeURIComponent(tok)}` : ''}`;
    this.ws = new WebSocket(url);
    this.ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data) as ServerMessage;
        switch (msg.type) {
          case 'room':
            this.handlers.onRoom?.(msg.room);
            break;
          case 'opponent_state':
            this.handlers.onOpponentState?.(msg.state);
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
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'state', state }));
  }

  sendGameOver(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'game_over' }));
  }

  sendAttack(count: number): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'attack_lines', count }));
  }

  close(): void {
    this.closedManually = true;
    this.ws?.close();
    this.ws = null;
  }
}
