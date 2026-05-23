/**
 * 난이도 정의 — 백엔드 (backend/app/data/difficulty.py) 와 같은 id를 쓴다.
 *
 * 난이도는 "덱 순환 횟수(recycle limit)" 만 결정한다.
 * 한 번에 뽑는 카드 수 (drawCount=1 or 3) 는 난이도와 무관한 별도 옵션 —
 * 로비에서 자유롭게 선택할 수 있다.
 *
 * drawCount 필드는 deprecated (UI 의 추천 기본값 정도로만 참조). 실제 게임에는
 * 사용자가 로비에서 고른 drawCount 가 전달된다.
 */
export type Difficulty = 'easy' | 'normal' | 'hard' | 'expert';

export type DifficultyInfo = {
  id: Difficulty;
  name: string;
  /** deprecated — UI 추천 기본값. 실제 게임은 lobby 의 drawCount 사용. */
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
    description: '덱을 무제한으로 순환할 수 있어요',
  },
  {
    id: 'normal',
    name: '보통',
    drawCount: 3,
    recycleLimit: Infinity,
    description: '덱을 무제한으로 순환 — 정통 룰',
  },
  {
    id: 'hard',
    name: '어려움',
    drawCount: 3,
    recycleLimit: 3,
    description: '덱을 3번까지만 순환',
  },
  {
    id: 'expert',
    name: '매우 어려움',
    drawCount: 3,
    recycleLimit: 1,
    description: '덱을 1번만 순환 — 한 패도 놓치지 마세요',
  },
];

export const DEFAULT_DIFFICULTY: Difficulty = 'normal';

export function getDifficulty(id: string): DifficultyInfo {
  return DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[1];
}
