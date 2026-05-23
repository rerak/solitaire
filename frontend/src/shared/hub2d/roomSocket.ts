/**
 * 룸 실시간 동기화 WebSocket 클라이언트.
 *
 * 같은 방(room_code) 안의 모든 방문자 위치를 공유. yutnori 패턴과 같이
 * 자동 재연결 (최대 5회 지수 백오프) 지원.
 */
import type { CharacterAppearance } from '../api/character';

export type Visitor = {
  user_id: number;
  name: string;
  level: number;
  appearance: CharacterAppearance;
  x: number;
  y: number;
  facing: 'down' | 'up' | 'left' | 'right';
};

export type ChatMessage = {
  user_id: number;
  name: string;
  message: string;
  at: number; // 클라 수신 시각 (ms)
};

export type RoomSocketHandlers = {
  onPresence?: (visitors: Visitor[]) => void;
  onJoined?: (v: Visitor) => void;
  onLeft?: (userId: number) => void;
  onMove?: (userId: number, x: number, y: number, facing: Visitor['facing']) => void;
  onChat?: (m: ChatMessage) => void;
  onOpen?: () => void;
  onClose?: () => void;
  onError?: (msg: string) => void;
};

function wsUrl(path: string): string {
  const base = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
  if (base) {
    return base.replace(/^http(s?):/, 'ws$1:') + path;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${path}`;
}

export class RoomSocket {
  private ws: WebSocket | null = null;
  private url: string;
  private handlers: RoomSocketHandlers;
  private closedByUser = false;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private appearance: CharacterAppearance;
  private readonly MAX_RECONNECT = 5;

  constructor(
    roomCode: number,
    userId: number,
    appearance: CharacterAppearance,
    handlers: RoomSocketHandlers,
  ) {
    this.url = wsUrl(`/ws/rooms/${roomCode}?user_id=${userId}`);
    this.appearance = appearance;
    this.handlers = handlers;
  }

  connect(): void {
    this.closedByUser = false;
    this._open();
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

  /** 내 위치를 알린다. 호출은 throttle (~10Hz 권장). */
  sendMove(x: number, y: number, facing: Visitor['facing']): void {
    this._send({ type: 'move', x, y, facing });
  }

  /** 채팅 메시지 보내기 — 200자 제한, 서버가 검증. */
  sendChat(message: string): void {
    const trimmed = message.trim();
    if (!trimmed) return;
    this._send({ type: 'chat', message: trimmed.slice(0, 200) });
  }

  private _send(payload: unknown): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private _open(): void {
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.onopen = () => {
      this.reconnectAttempts = 0;
      this.handlers.onOpen?.();
      // 외형 같이 보내기
      this._send({ type: 'hello', appearance: this.appearance });
    };
    ws.onmessage = (e) => {
      let msg: unknown;
      try {
        msg = JSON.parse(e.data);
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;
      const m = msg as Record<string, unknown>;
      const t = m.type;
      if (t === 'presence') {
        const visitors = (m.visitors as Visitor[] | undefined) ?? [];
        this.handlers.onPresence?.(visitors);
      } else if (t === 'joined') {
        const v = m.visitor as Visitor | undefined;
        if (v) this.handlers.onJoined?.(v);
      } else if (t === 'left') {
        this.handlers.onLeft?.(Number(m.user_id));
      } else if (t === 'move') {
        this.handlers.onMove?.(
          Number(m.user_id),
          Number(m.x),
          Number(m.y),
          (m.facing as Visitor['facing']) ?? 'down',
        );
      } else if (t === 'chat') {
        this.handlers.onChat?.({
          user_id: Number(m.user_id),
          name: String(m.name ?? ''),
          message: String(m.message ?? ''),
          at: Date.now(),
        });
      } else if (t === 'error') {
        this.handlers.onError?.(String(m.message ?? '오류'));
      }
    };
    ws.onerror = () => {
      // onclose 가 이어서 호출됨
    };
    ws.onclose = () => {
      this.ws = null;
      this.handlers.onClose?.();
      if (!this.closedByUser && this.reconnectAttempts < this.MAX_RECONNECT) {
        const delay = Math.min(1000 * 2 ** this.reconnectAttempts, 8000);
        this.reconnectAttempts += 1;
        this.reconnectTimer = window.setTimeout(() => this._open(), delay);
      }
    };
  }
}
