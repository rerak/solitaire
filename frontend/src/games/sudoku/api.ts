import { apiRequest } from '../../shared/api/client';
import type { GameCompleteResponse } from '../../shared/api/games';

export type CompleteSudokuBody = {
  difficulty: string;
  won: boolean;
  mistakes: number;
  duration_seconds: number;
};

export function completeSudokuGame(body: CompleteSudokuBody): Promise<GameCompleteResponse> {
  // 점수: 승리 시 (3600 - 시간 + 난이도 보너스 - 실수 패널티) max 0.
  const diffBonus = body.difficulty === 'hard' ? 1500 : body.difficulty === 'normal' ? 750 : 300;
  const score = body.won
    ? Math.max(0, diffBonus + Math.max(0, 3600 - body.duration_seconds) - body.mistakes * 50)
    : 0;
  return apiRequest<GameCompleteResponse>('/api/games/complete', {
    method: 'POST',
    body: {
      game_type: 'sudoku',
      difficulty: body.difficulty,
      score,
      lines: body.mistakes,
      level: 1,
      won: body.won,
      duration_seconds: body.duration_seconds,
      is_daily: false,
    },
    queueIfOffline: true,
  });
}
