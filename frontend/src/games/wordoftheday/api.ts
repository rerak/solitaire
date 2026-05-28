/**
 * "오늘의 단어" — 백엔드 REST 클라이언트.
 *
 * 게스트도 사용 가능 (인증 불필요).
 */
import { apiRequest } from '../../shared/api/client';

export type TodayInfo = {
  date: string;
  total_targets: number;
  vocab_size: number;
};

export type GuessResult = {
  word: string;
  similarity: number; // -1.0 ~ 1.0
  rank: number | null; // 1..1000 또는 null
  is_correct: boolean;
};

export type Hint = { rank: number; similarity: number };

export type NearestWord = { rank: number; word: string; similarity: number };

// auth:false 로 게스트도 그대로 서버에 도달 (인증 불필요 엔드포인트).
const NO_AUTH = { auth: false } as const;

export function fetchToday(): Promise<TodayInfo> {
  return apiRequest<TodayInfo>('/api/word-of-day/today', NO_AUTH);
}

export function postGuess(word: string, date?: string): Promise<GuessResult> {
  return apiRequest<GuessResult>('/api/word-of-day/guess', {
    method: 'POST',
    body: { word, date },
    auth: false,
  });
}

export function fetchGiveUp(date?: string): Promise<{ date: string; word: string }> {
  const q = date ? `?date=${encodeURIComponent(date)}` : '';
  return apiRequest(`/api/word-of-day/give-up${q}`, NO_AUTH);
}

export function fetchHints(date?: string): Promise<{ date: string; hints: Hint[] }> {
  const q = date ? `?date=${encodeURIComponent(date)}` : '';
  return apiRequest(`/api/word-of-day/hint${q}`, NO_AUTH);
}

/** 정답에 가장 가까운 10개 단어. 게임 종료(정답/포기) 후에만 호출. */
export function fetchNearest(date?: string): Promise<{ date: string; words: NearestWord[] }> {
  const q = date ? `?date=${encodeURIComponent(date)}` : '';
  return apiRequest(`/api/word-of-day/nearest${q}`, NO_AUTH);
}
