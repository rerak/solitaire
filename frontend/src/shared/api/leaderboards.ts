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
  my_rank: number | null;
  my_value: number | null;
  total_players: number;
};

export type LeaderboardsResponse = {
  categories: LeaderboardCategory[];
};

export type LeaderboardSeason = 'all' | 'month' | 'week';

export function fetchLeaderboards(
  scope: 'global' | 'friends' = 'global',
  season: LeaderboardSeason = 'all',
): Promise<LeaderboardsResponse> {
  return apiRequest<LeaderboardsResponse>(
    `/api/leaderboards?scope=${scope}&season=${season}`,
  );
}
