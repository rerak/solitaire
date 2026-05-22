import { apiRequest } from './client';
import type { AchievementPublic } from './games';

export type AchievementsResponse = {
  achievements: AchievementPublic[];
  unlocked_count: number;
  total_count: number;
};

export function fetchAchievements(): Promise<AchievementsResponse> {
  return apiRequest<AchievementsResponse>('/api/achievements');
}
