import { apiRequest } from './client';

export type LeaderboardEntry = {
  rank: number;
  user_id: number;
  display_name: string;
  level: number;
  value: number;
};

export type LeaderboardCategory = {
  game_type: string;
  metric: string;
  label: string;
  higher_is_better: boolean;
  entries: LeaderboardEntry[];
};

export type LeaderboardsResponse = {
  categories: LeaderboardCategory[];
};

export function fetchLeaderboards(): Promise<LeaderboardsResponse> {
  return apiRequest<LeaderboardsResponse>('/api/leaderboards');
}
