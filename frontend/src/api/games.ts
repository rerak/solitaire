import { apiRequest } from './client';
import type { Difficulty } from '../game/difficulty';

export type GamePublic = {
  id: number;
  game_type: 'solitaire' | 'tetris';
  difficulty: string;
  won: boolean;
  moves: number;
  duration_seconds: number;
  is_daily: boolean;
  daily_date: string | null;
  score: number | null;
  lines: number | null;
  tetris_level: number | null;
  completed_at: string;
};

export type DifficultyStatsPublic = {
  difficulty: Difficulty;
  name: string;
  games: number;
  wins: number;
  win_rate: number;
  best_time_seconds: number | null;
  best_moves: number | null;
};

export type SolitaireStatsPublic = {
  total_games: number;
  total_wins: number;
  win_rate: number;
  current_streak: number;
  best_streak: number;
  fastest_win_seconds: number | null;
  by_difficulty: DifficultyStatsPublic[];
  daily_attempt_count: number;
  daily_won_count: number;
  daily_consecutive_days: number;
};

export type TetrisStatsPublic = {
  total_games: number;
  best_score: number | null;
  average_score: number;
  total_lines: number;
  best_lines: number | null;
  highest_level: number | null;
  longest_duration_seconds: number | null;
};

export type YutnoriStatsPublic = {
  total_games: number;
  total_wins: number;
  win_rate: number;
  best_player_count: number | null;
};

export type CombinedStatsPublic = {
  solitaire: SolitaireStatsPublic;
  tetris: TetrisStatsPublic;
  yutnori: YutnoriStatsPublic;
};

export type AchievementPublic = {
  code: string;
  name: string;
  description: string;
  group: string;
  unlocked: boolean;
  unlocked_at: string | null;
};

export type GameCompleteResponse = {
  game: GamePublic;
  stats: CombinedStatsPublic;
  newly_unlocked: AchievementPublic[];
};


export type CompleteSolitaireBody = {
  game_type: 'solitaire';
  difficulty: Difficulty;
  won: boolean;
  moves: number;
  duration_seconds: number;
  is_daily?: boolean;
  daily_date?: string; // YYYY-MM-DD
};

export type CompleteTetrisBody = {
  game_type: 'tetris';
  score: number;
  lines: number;
  level: number;
  duration_seconds: number;
};


export function completeSolitaireGame(body: Omit<CompleteSolitaireBody, 'game_type'>): Promise<GameCompleteResponse> {
  return apiRequest<GameCompleteResponse>('/api/games/complete', {
    method: 'POST',
    body: { game_type: 'solitaire', ...body },
  });
}

export function completeTetrisGame(body: Omit<CompleteTetrisBody, 'game_type'>): Promise<GameCompleteResponse> {
  return apiRequest<GameCompleteResponse>('/api/games/complete', {
    method: 'POST',
    body: { game_type: 'tetris', ...body },
  });
}

/** 하위 호환 — 솔리테어 완료 호출. */
export const completeGame = completeSolitaireGame;

export function fetchStats(): Promise<CombinedStatsPublic> {
  return apiRequest<CombinedStatsPublic>('/api/games/stats');
}

export function fetchRecentGames(): Promise<GamePublic[]> {
  return apiRequest<GamePublic[]>('/api/games/recent');
}
