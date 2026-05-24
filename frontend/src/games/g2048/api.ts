import { apiRequest } from '../../shared/api/client';
import type { GameCompleteResponse } from '../../shared/api/games';

export type Complete2048Body = {
  game_type: 'g2048';
  score: number;
  /** 가장 큰 타일 값 (예: 1024, 2048) — lines 컬럼에 저장 */
  highest_tile: number;
  duration_seconds: number;
  /** 2048 달성 여부 — won 으로 매핑 */
  reached_2048: boolean;
  is_daily?: boolean;
  daily_date?: string;
};

export function complete2048Game(
  body: Omit<Complete2048Body, 'game_type'>,
): Promise<GameCompleteResponse> {
  return apiRequest<GameCompleteResponse>('/api/games/complete', {
    method: 'POST',
    body: {
      game_type: 'g2048',
      score: body.score,
      lines: body.highest_tile, // backend reuses lines column for highest tile
      level: 1,
      won: body.reached_2048,
      duration_seconds: body.duration_seconds,
      is_daily: body.is_daily ?? false,
      daily_date: body.daily_date,
    },
    queueIfOffline: true,
  });
}
