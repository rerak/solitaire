import { apiRequest } from './client';
import type { AchievementPublic } from './games';

// 호출 측 (AchievementsPage 등) 이 단일 import 경로에서 모두 받을 수 있게 re-export.
export type { AchievementPublic } from './games';

export type AchievementsResponse = {
  achievements: AchievementPublic[];
  unlocked_count: number;
  total_count: number;
};

export function fetchAchievements(): Promise<AchievementsResponse> {
  return apiRequest<AchievementsResponse>('/api/achievements');
}
