/**
 * 윷놀이 WebSocket 클라이언트.
 *
 * 사용:
 *   const sock = new YutnoriSocket(roomCode, playerIdx, {
 *     onState: (state) => ...,
 *     onYutResult: (thrower, throw) => ...,
 *     onOpponentLeft: () => ...,
 *     onError: (msg) => ...,
 *   });
 *   sock.connect();
 *   sock.throw();
 *   sock.move(pieceId, throwIdx);
 *   sock.close();
 *
 * 운영 / 개발 모두에서 자동으로 올바른 WS URL 결정:
 *   - VITE_API_URL 환경변수 있으면 그 호스트 + ws:// or wss://
 *   - 없으면 현재 페이지 호스트 (Vite dev 서버는 /ws 도 프록시)
 */
import type { GameState, PlayerIdx, YutThrow } from '../games/yutnori/types';


export type YutnoriHandlers = {
  onState?: (state: GameState) => void;
  onYutResult?: (thrower: PlayerIdx, throw_: YutThrow) => void;
  onOpponentLeft?: (playerIdx: PlayerIdx) => void;
  onError?: (message: string) => void;
  onOpen?: () => void;
  onClose?: () => void;
};


function wsUrl(path: string): string {
  const base = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
  if (base) {
    // https://xxx.onrender.com → wss://xxx.onrender.com
    return base.replace(/^http(s?):/, 'ws$1:') + path;
  }
  // dev: 현재 페이지 host. Vite dev server 가 /ws/* 도 proxy
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${path}`;
}


export class YutnoriSocket {
  private ws: WebSocket | null = null;
  private url: string;
  private handlers: YutnoriHandlers;

  constructor(roomCode: string, playerIdx: PlayerIdx, handlers: YutnoriHandlers) {
    this.url = wsUrl(`/ws/yutnori/${roomCode}?player=${playerIdx}`);
    this.handlers = handlers;
  }

  connect(): void {
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.onopen = () => {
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
      this.handlers.onError?.('연결에 문제가 있습니다.');
    };
    ws.onclose = () => {
      this.handlers.onClose?.();
      this.ws = null;
    };
  }

  close(): void {
    this.ws?.close();
    this.ws = null;
  }

  // ----- 클라이언트 액션 -----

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

  // ----- 내부 -----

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
      case 'error':
        this.handlers.onError?.(String(msg.message ?? '알 수 없는 오류'));
        break;
    }
  }

  // 재연결 로직(closedByUser 추적 등) 은 향후 확장 시 추가.
}
