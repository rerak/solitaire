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
