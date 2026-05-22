/**
 * FreeCell 게임 상태.
 *
 * 보드 구성:
 *  - free cells: 4칸, 각각 카드 1장만 보관
 *  - foundations: 4칸, suit 별로 A→K 쌓기
 *  - tableau: 8열, 같은 색 아닌 한 단계 낮은 카드를 위로 — 솔리테어와 동일
 *
 * 모든 카드는 처음부터 face-up. 스톡/웨이스트 없음.
 */
import type { Card } from '../../shared/cards/types';

export type FreeCellPileId =
  | { kind: 'free'; index: 0 | 1 | 2 | 3 }
  | { kind: 'foundation'; index: 0 | 1 | 2 | 3 }
  | { kind: 'tableau'; index: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 };

export type GameState = {
  free: [Card | null, Card | null, Card | null, Card | null];
  foundations: [Card[], Card[], Card[], Card[]];
  tableau: [Card[], Card[], Card[], Card[], Card[], Card[], Card[], Card[]];
  moves: number;
  startedAt: number;
};
