import { apiRequest } from '../../shared/api/client';
import type { GameCompleteResponse } from '../../shared/api/games';
import type { Difficulty } from './difficulty';

export type CompleteSolitaireBody = {
  game_type: 'solitaire';
  difficulty: Difficulty;
  won: boolean;
  moves: number;
  duration_seconds: number;
  is_daily?: boolean;
  daily_date?: string; // YYYY-MM-DD
};

export function completeSolitaireGame(
  body: Omit<CompleteSolitaireBody, 'game_type'>,
): Promise<GameCompleteResponse> {
  return apiRequest<GameCompleteResponse>('/api/games/complete', {
    method: 'POST',
    body: { game_type: 'solitaire', ...body },
    queueIfOffline: true,
  });
}
