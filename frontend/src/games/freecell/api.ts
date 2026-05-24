import { apiRequest } from '../../shared/api/client';
import type { GameCompleteResponse } from '../../shared/api/games';

export type CompleteFreeCellBody = {
  game_type: 'freecell';
  won: boolean;
  moves: number;
  duration_seconds: number;
};

export function completeFreeCellGame(
  body: Omit<CompleteFreeCellBody, 'game_type'>,
): Promise<GameCompleteResponse> {
  return apiRequest<GameCompleteResponse>('/api/games/complete', {
    method: 'POST',
    body: { game_type: 'freecell', ...body },
    queueIfOffline: true,
  });
}
