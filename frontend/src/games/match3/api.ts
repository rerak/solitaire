import { apiRequest } from '../../shared/api/client';
import type { GameCompleteResponse } from '../../shared/api/games';

export type CompleteMatch3Body = {
  score: number;
  duration_seconds: number;
  is_daily?: boolean;
  daily_date?: string;
};

export function completeMatch3Game(body: CompleteMatch3Body): Promise<GameCompleteResponse> {
  return apiRequest<GameCompleteResponse>('/api/games/complete', {
    method: 'POST',
    body: {
      game_type: 'match3',
      score: body.score,
      lines: 0,
      level: 1,
      won: body.score >= 1000, // 1000점 이상이면 '승리'로 표시
      duration_seconds: body.duration_seconds,
      is_daily: body.is_daily ?? false,
      daily_date: body.daily_date,
    },
    queueIfOffline: true,
  });
}
