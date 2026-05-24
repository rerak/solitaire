import { apiRequest } from '../../shared/api/client';
import type { GameCompleteResponse } from '../../shared/api/games';

export type CompleteMinesweeperBody = {
  /** 'easy' | 'normal' | 'hard' */
  difficulty: string;
  won: boolean;
  /** 열린 칸 수 — lines 컬럼 재활용. */
  cells_opened: number;
  /** 사용한 깃발 수 */
  flags_used: number;
  duration_seconds: number;
};

export function completeMinesweeperGame(
  body: CompleteMinesweeperBody,
): Promise<GameCompleteResponse> {
  // 점수: 승리 시 (남은 시간 보너스 + 칸 수). 패배 시 0.
  const score = body.won ? Math.max(0, 1000 - body.duration_seconds) + body.cells_opened : 0;
  return apiRequest<GameCompleteResponse>('/api/games/complete', {
    method: 'POST',
    body: {
      game_type: 'minesweeper',
      difficulty: body.difficulty,
      score,
      lines: body.cells_opened,
      level: body.flags_used + 1, // level 컬럼 재활용 (>=1 제약 충족)
      won: body.won,
      duration_seconds: body.duration_seconds,
      is_daily: false,
    },
    queueIfOffline: true,
  });
}
