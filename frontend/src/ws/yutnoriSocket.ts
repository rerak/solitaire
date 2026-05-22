/**
 * 윷놀이 WebSocket 클라이언트.
 *
 * 자동 재연결 지원:
 *   - 의도치 않게 연결이 끊기면 지수 백오프로 5회까지 재시도
 *   - 명시적 close() 후엔 재연결 안 함
 *
 * 사용:
 *   const sock = new YutnoriSocket(roomCode, playerIdx, userId, handlers);
 *   sock.connect();
 *   sock.throw_(); sock.move(...); sock.close();
 */
import type { GameState, PlayerIdx, YutThrow } from '../games/yutnori/types';


export type YutnoriHandlers = {
  onState?: (state: GameState) => void;
  onYutResult?: (thrower: PlayerIdx, throw_: YutThrow) => void;
  onOpponentLeft?: (playerIdx: PlayerIdx) => void;
  onAfkSkip?: (playerIdx: PlayerIdx) => void;
  onError?: (message: string) => void;
  onOpen?: () => void;
  onClose?: () => void;
  onReconnecting?: (attempt: number) => void;
};


function wsUrl(path: string): string {
  const base = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
  if (base) {
    return base.replace(/^http(s?):/, 'ws$1:') + path;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${path}`;
}


export class YutnoriSocket {
  private ws: WebSocket | null = null;
  private url: string;
  private handlers: YutnoriHandlers;
  private closedByUser = false;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private readonly MAX_RECONNECT_ATTEMPTS = 5;

  constructor(roomCode: string, playerIdx: PlayerIdx, userId: number, handlers: YutnoriHandlers) {
    this.url = wsUrl(`/ws/yutnori/${roomCode}?player=${playerIdx}&user_id=${userId}`);
    this.handlers = handlers;
  }

  connect(): void {
    this.closedByUser = false;
    this._openSocket();
  }

  close(): void {
    this.closedByUser = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }

  throw_(): void {
    this._send({ type: 'throw' });
  }

  move(pieceId: number, throwIdx: number): void {
    this._send({ type: 'move', piece_id: pieceId, throw_idx: throwIdx });
  }

  skipTurn(): void {
    this._send({ type: 'skip' });
  }

  rematch(): void {
    this._send({ type: 'rematch' });
  }

  private _openSocket(): void {
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.onopen = () => {
      this.reconnectAttempts = 0;
      this.handlers.onOpen?.();
      ws.send(JSON.stringify({ type: 'hello' }));
    };
    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        this._dispatch(msg);
      } catch {
        // 잘못된 메시지는 무시
      }
    };
    ws.onerror = () => {
      // onclose 가 이어서 호출되므로 여기서 별도 처리 안 함
    };
    ws.onclose = () => {
      this.handlers.onClose?.();
      this.ws = null;
      if (!this.closedByUser && this.reconnectAttempts < this.MAX_RECONNECT_ATTEMPTS) {
        this.reconnectAttempts += 1;
        const delay = Math.min(1000 * 2 ** (this.reconnectAttempts - 1), 8000);
        this.handlers.onReconnecting?.(this.reconnectAttempts);
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          this._openSocket();
        }, delay);
      } else if (!this.closedByUser) {
        this.handlers.onError?.('연결이 끊겼습니다. 새로고침해 주세요.');
      }
    };
  }

  private _send(msg: unknown): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private _dispatch(msg: { type: string;[k: string]: unknown }): void {
    switch (msg.type) {
      case 'state':
        this.handlers.onState?.(msg.state as GameState);
        break;
      case 'yut_result':
        this.handlers.onYutResult?.(msg.thrower as PlayerIdx, msg.throw as YutThrow);
        break;
      case 'opponent_left':
        this.handlers.onOpponentLeft?.(msg.player_idx as PlayerIdx);
        break;
      case 'afk_skip':
        this.handlers.onAfkSkip?.(msg.player_idx as PlayerIdx);
        break;
      case 'error':
        this.handlers.onError?.(String(msg.message ?? '알 수 없는 오류'));
        break;
    }
  }
}
