import { apiRequest } from './client';

export type DailyMission = {
  game_type: 'solitaire' | 'freecell' | 'tetris' | 'breakout' | 'yutnori';
  label: string;
  threshold: number;
  current: number;
  completed: boolean;
};

export function fetchDailyMissions(): Promise<DailyMission[]> {
  return apiRequest<DailyMission[]>('/api/daily-missions');
}
