/**
 * 게임 결과/통계 — 모든 게임에서 공유하는 타입과 fetch 함수.
 *
 * 게임별 complete 요청은 각 게임 폴더 (games/<game>/api.ts) 로 분리.
 */
import { apiRequest } from './client';
import type { Difficulty } from '../../games/solitaire/difficulty';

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

export type BreakoutStatsPublic = {
  total_games: number;
  total_wins: number;
  best_score: number | null;
  average_score: number;
  total_bricks: number;
  best_bricks: number | null;
  highest_level: number | null;
  total_items: number;
};

export type FreeCellStatsPublic = {
  total_games: number;
  total_wins: number;
  win_rate: number;
  fastest_win_seconds: number | null;
  best_moves: number | null;
};

export type MinesweeperStatsPublic = {
  total_games: number;
  total_wins: number;
  win_rate: number;
  best_score: number | null;
  fastest_win_seconds: number | null;
  won_by_difficulty: string[];
};

export type SudokuStatsPublic = {
  total_games: number;
  total_wins: number;
  win_rate: number;
  best_score: number | null;
  fastest_win_seconds: number | null;
  perfect_wins: number;
  won_by_difficulty: string[];
};

export type TetrisMultiStatsPublic = {
  total_games: number;
  total_wins: number;
  win_rate: number;
  best_score: number | null;
  best_lines: number | null;
  current_streak: number;
  best_streak: number;
};

export type WordOfTheDayStatsPublic = {
  total_wins: number;
  best_guess_count: number | null;
  average_guess_count: number;
  current_streak: number;
  best_streak: number;
};

export type CombinedStatsPublic = {
  solitaire: SolitaireStatsPublic;
  tetris: TetrisStatsPublic;
  yutnori: YutnoriStatsPublic;
  breakout: BreakoutStatsPublic;
  freecell: FreeCellStatsPublic;
  minesweeper?: MinesweeperStatsPublic | null;
  sudoku?: SudokuStatsPublic | null;
  tetris_multi?: TetrisMultiStatsPublic | null;
  wordoftheday?: WordOfTheDayStatsPublic | null;
};

export type AchievementPublic = {
  code: string;
  name: string;
  description: string;
  group: string;
  unlocked: boolean;
  unlocked_at: string | null;
};

export type XpRewardPublic = {
  amount: number;
  source: string;
  leveled_up: boolean;
  new_level: number;
};

export type ProgressionPublic = {
  total_xp: number;
  level: number;
  xp_into_level: number;
  xp_needed: number;
};

export type GameCompleteResponse = {
  game: GamePublic;
  stats: CombinedStatsPublic;
  newly_unlocked: AchievementPublic[];
  xp_reward?: XpRewardPublic | null;
  progression?: ProgressionPublic | null;
};

export function fetchStats(): Promise<CombinedStatsPublic> {
  return apiRequest<CombinedStatsPublic>('/api/games/stats');
}
