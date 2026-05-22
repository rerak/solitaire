/**
 * 공통 API 클라이언트.
 *
 * - 토큰이 있으면 Authorization 헤더에 자동으로 붙인다.
 * - 응답이 4xx/5xx면 ApiError 를 throw 한다 (FastAPI 의 `{detail: string}` 메시지를 포함).
 */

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

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  /** 기본 true — 토큰이 있으면 자동 부착 */
  auth?: boolean;
};

export async function apiRequest<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = true } = opts;

  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  if (auth) {
    const token = getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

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
