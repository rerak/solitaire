import { apiRequest } from './client';
import type { Difficulty } from '../../games/solitaire/difficulty';

export type DailyChallengePublic = {
  date: string; // YYYY-MM-DD
  seed: number;
  difficulty: Difficulty;
  attempted: boolean;
  won: boolean;
  duration_seconds: number | null;
  moves: number | null;
};

export function fetchDailyChallenge(): Promise<DailyChallengePublic> {
  return apiRequest<DailyChallengePublic>('/api/daily');
}

// ----- 멀티 게임 데일리 -----

export type DailyGameType = 'solitaire' | 'tetris' | 'g2048' | 'match3';

export type DailyChallengeEntry = {
  game_type: DailyGameType;
  date: string;
  seed: number;
  difficulty: string;
  attempted: boolean;
  won: boolean;
  duration_seconds: number | null;
  moves: number | null;
  score: number | null;
  lines: number | null;
};

export type DailyAllResponse = {
  date: string;
  entries: DailyChallengeEntry[];
};

export function fetchAllDailyChallenges(): Promise<DailyAllResponse> {
  return apiRequest<DailyAllResponse>('/api/daily/all');
}

export type DailyLeaderboardEntry = {
  rank: number;
  user_id: number;
  display_name: string;
  level: number;
  value: number;
  moves: number | null;
  won: boolean | null;
};

export type DailyLeaderboardResponse = {
  game_type: DailyGameType;
  date: string;
  scope: 'global' | 'friends';
  higher_is_better: boolean;
  metric_label: string;
  entries: DailyLeaderboardEntry[];
};

export function fetchDailyLeaderboard(
  gameType: DailyGameType,
  scope: 'global' | 'friends',
): Promise<DailyLeaderboardResponse> {
  return apiRequest<DailyLeaderboardResponse>(
    `/api/daily/leaderboard/${gameType}?scope=${scope}`,
  );
}
