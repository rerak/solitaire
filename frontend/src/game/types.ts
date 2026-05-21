import type { Difficulty } from './difficulty';

export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;

export type Card = {
  id: string;
  suit: Suit;
  rank: Rank;
  faceUp: boolean;
};

export type PileKind = 'stock' | 'waste' | 'foundation' | 'tableau';

export type PileId =
  | { kind: 'stock' }
  | { kind: 'waste' }
  | { kind: 'foundation'; index: 0 | 1 | 2 | 3 }
  | { kind: 'tableau'; index: 0 | 1 | 2 | 3 | 4 | 5 | 6 };

export type GameState = {
  stock: Card[];
  waste: Card[];
  foundations: [Card[], Card[], Card[], Card[]];
  tableau: [Card[], Card[], Card[], Card[], Card[], Card[], Card[]];

  // --- 난이도 / 진행 추적 ---
  difficulty: Difficulty;
  drawCount: 1 | 3;
  /** 스톡을 한 번 비웠다가 다시 채워 넣을 수 있는 횟수. Infinity = 무제한. */
  recyclesLeft: number;
  moves: number;
  /** Date.now() 기록. 일시정지 미지원이라 단순 차이로 시간 계산. */
  startedAt: number;
  /** 일일 챌린지 모드 여부. */
  isDaily: boolean;
};

export type DragSource = {
  pile: PileId;
  cardId: string;
};
