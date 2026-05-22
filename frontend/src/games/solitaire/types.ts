import type { Difficulty } from './difficulty';
import type { Card } from '../../shared/cards/types';

// 카드 도메인은 공통 모듈로 통합됨. 솔리테어 내부 코드는 여전히 이 경로에서
// 가져오도록 re-export — 외부에서 가져갈 땐 shared/cards/types 를 직접 사용.
export type { Card, Suit, Rank } from '../../shared/cards/types';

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
