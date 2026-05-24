/**
 * 공통 API 클라이언트.
 *
 * - 토큰이 있으면 Authorization 헤더에 자동으로 붙인다.
 * - 응답이 4xx/5xx면 ApiError 를 throw 한다 (FastAPI 의 `{detail: string}` 메시지를 포함).
 * - 게스트 토큰(GUEST_TOKEN) 이면 서버를 호출하지 않고 mock 응답을 즉시 돌려준다.
 */

import { GUEST_TOKEN, guestMockResponse, isGuestToken } from './guest';
import { enqueueOfflineRequest, readQueue, removeFromQueue } from './offlineQueue';

const TOKEN_KEY = 'solitaire-auth-token';

/**
 * API 기본 URL.
 * - 운영 (Vercel): 빌드 시 VITE_API_URL 환경변수가 세팅됨 → 그 값으로 호출
 * - 개발 (Vite dev): 환경변수 없음 → '' → 상대 경로 /api/... → vite.config 의 proxy 가 localhost:8000 으로 전달
 * 끝의 슬래시는 제거해서 path 와 합칠 때 // 가 생기지 않도록.
 */
const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
    this.name = 'ApiError';
  }
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function isGuestMode(): boolean {
  return isGuestToken(getToken());
}

export { GUEST_TOKEN };

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** 기본 true — 토큰이 있으면 자동 부착 */
  auth?: boolean;
  /** 오프라인이거나 네트워크 실패 시 IndexedDB 큐에 저장 후 'queued' 응답 fake.
   *  주로 게임 완료 보고 같은 'best-effort' mutation 에 사용. GET 은 큐잉 의미 없음. */
  queueIfOffline?: boolean;
};

/** 오프라인 큐로 들어간 응답 — 실제 백엔드 응답이 아닌 stub.
 *  호출자는 stats/xp_reward/newly_unlocked 가 없을 수 있음을 알아야 함. */
export type OfflineQueuedResponse = {
  __queued: true;
};

function isOfflineEnv(): boolean {
  if (typeof navigator === 'undefined') return false;
  return navigator.onLine === false;
}

export async function apiRequest<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = true, queueIfOffline = false } = opts;

  // 게스트 모드 — 서버 호출 대신 mock 응답.
  // PUT/POST 도 body 를 그대로 echo 하거나 정해진 mock 으로 응답.
  if (auth) {
    const tok = getToken();
    if (isGuestToken(tok)) {
      const mock = guestMockResponse(path, method);
      if (mock !== null) return mock as T;
      // 게스트가 처리할 수 없는 엔드포인트 — 명확히 차단.
      throw new ApiError('게스트 모드에서는 사용할 수 없는 기능입니다.', 401);
    }
  }

  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const token = auth ? getToken() : null;
  if (token) headers['Authorization'] = `Bearer ${token}`;

  // 오프라인이면 큐로 직행 (네트워크 실패 기다리지 않음).
  if (queueIfOffline && isOfflineEnv() && method !== 'GET') {
    await enqueueOfflineRequest({ path, method, body, token });
    return { __queued: true } as unknown as T;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    // 네트워크 실패 — 큐 옵션이 켜져 있고 mutation 이면 큐로.
    if (queueIfOffline && method !== 'GET') {
      await enqueueOfflineRequest({ path, method, body, token });
      return { __queued: true } as unknown as T;
    }
    throw err;
  }

  if (!res.ok) {
    let detail = `요청에 실패했습니다 (HTTP ${res.status}).`;
    try {
      const data = await res.json();
      if (typeof data?.detail === 'string') detail = data.detail;
      else if (Array.isArray(data?.detail) && data.detail[0]?.msg) {
        // Pydantic validation error 배열 → 첫 항목 메시지 사용
        detail = data.detail[0].msg;
      }
    } catch {
      // 무시 — 본문이 JSON 이 아니면 기본 메시지를 사용
    }
    throw new ApiError(detail, res.status);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** 큐에 쌓인 mutation 들을 순차 재시도. 성공한 것만 제거.
 *  호출 시점: 'online' 이벤트, 페이지 로드 시 onLine 인 경우. */
let drainInProgress = false;
export async function drainOfflineQueue(): Promise<{ ok: number; failed: number }> {
  if (drainInProgress) return { ok: 0, failed: 0 };
  drainInProgress = true;
  let ok = 0;
  let failed = 0;
  try {
    const items = await readQueue();
    for (const item of items) {
      if (item.id == null) continue;
      try {
        const headers: Record<string, string> = {};
        if (item.body !== undefined) headers['Content-Type'] = 'application/json';
        if (item.token) headers['Authorization'] = `Bearer ${item.token}`;
        const r = await fetch(`${API_BASE}${item.path}`, {
          method: item.method,
          headers,
          body: item.body !== undefined ? JSON.stringify(item.body) : undefined,
        });
        if (r.ok || r.status === 409) {
          // 409 (이미 처리됨 — 일일챌린지 중복 등) 도 큐에서 제거.
          await removeFromQueue(item.id);
          ok += 1;
        } else if (r.status >= 400 && r.status < 500) {
          // 4xx — 재시도해도 영영 실패. 제거.
          await removeFromQueue(item.id);
          failed += 1;
        } else {
          // 5xx — 다음 기회에 다시 시도.
          failed += 1;
        }
      } catch {
        // 네트워크 끊김 — 큐에 유지.
        failed += 1;
        break;
      }
    }
  } finally {
    drainInProgress = false;
  }
  return { ok, failed };
}

// 페이지 로드 시 + online 이벤트 시 큐 자동 drain.
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    void drainOfflineQueue();
  });
  // 페이지 로드 시 1회 — 이전 세션의 큐를 처리.
  if (navigator.onLine) {
    setTimeout(() => void drainOfflineQueue(), 1500);
  }
}
