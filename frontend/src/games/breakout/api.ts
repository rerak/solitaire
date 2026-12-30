import { apiRequest } from '../../shared/api/client';
import type { GameCompleteResponse } from '../../shared/api/games';

export type CompleteBreakoutBody = {
  game_type: 'breakout';
  score: number;
  /** 깬 벽돌 총 개수 — 백엔드에서 lines 필드로 저장. */
  bricks_broken: number;
  /** 도달한 스테이지 (1..N). */
  level: number;
  /** 게임 끝까지 클리어했는지. */
  won: boolean;
  duration_seconds: number;
  items_collected: number;
};

export function completeBreakoutGame(
  body: Omit<CompleteBreakoutBody, 'game_type'>,
): Promise<GameCompleteResponse> {
  return apiRequest<GameCompleteResponse>('/api/games/complete', {
    method: 'POST',
    // 서버는 깬 벽돌 수를 lines 로 받는다. 빠지면 기록이 저장되지 않는다.
    body: { game_type: 'breakout', ...body, lines: body.bricks_broken },
    queueIfOffline: true,
  });
}
