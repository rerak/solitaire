/**
 * 난이도 정의 — 백엔드 (backend/app/data/difficulty.py) 와 같은 id를 쓴다.
 */
export type Difficulty = 'easy' | 'normal' | 'hard' | 'expert';

export type DifficultyInfo = {
  id: Difficulty;
  name: string;
  drawCount: 1 | 3;
  /** Infinity = 무제한 (서버 측 -1 과 매핑) */
  recycleLimit: number;
  description: string;
};

export const DIFFICULTIES: DifficultyInfo[] = [
  {
    id: 'easy',
    name: '쉬움',
    drawCount: 1,
    recycleLimit: Infinity,
    description: '스톡에서 1장씩 뽑고, 무제한 순환',
  },
  {
    id: 'normal',
    name: '보통',
    drawCount: 3,
    recycleLimit: Infinity,
    description: '스톡에서 3장씩 뽑고, 무제한 순환',
  },
  {
    id: 'hard',
    name: '어려움',
    drawCount: 3,
    recycleLimit: 3,
    description: '스톡에서 3장씩 뽑고, 3회까지 순환',
  },
  {
    id: 'expert',
    name: '매우 어려움',
    drawCount: 3,
    recycleLimit: 1,
    description: '스톡에서 3장씩 뽑고, 1회 순환만 허용',
  },
];

export const DEFAULT_DIFFICULTY: Difficulty = 'normal';

export function getDifficulty(id: string): DifficultyInfo {
  return DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[1];
}
