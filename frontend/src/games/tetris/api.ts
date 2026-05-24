import { apiRequest } from '../../shared/api/client';
import type { GameCompleteResponse } from '../../shared/api/games';

export type CompleteTetrisBody = {
  game_type: 'tetris';
  score: number;
  lines: number;
  level: number;
  duration_seconds: number;
  is_daily?: boolean;
  daily_date?: string; // YYYY-MM-DD
};

export function completeTetrisGame(
  body: Omit<CompleteTetrisBody, 'game_type'>,
): Promise<GameCompleteResponse> {
  return apiRequest<GameCompleteResponse>('/api/games/complete', {
    method: 'POST',
    body: { game_type: 'tetris', ...body },
    queueIfOffline: true,
  });
}
