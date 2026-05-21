import type { Card, GameState, PileId } from './types';
import { autoFoundationTarget, canMove } from './logic';

export type Hint =
  | { kind: 'move'; sourceCardId: string; target: PileId }
  | { kind: 'stock' }
  | { kind: 'none' };

/**
 * 다음 한 수 추천.
 *
 * 우선순위 (좋은 수순으로):
 *   1. 면다운 카드를 드러내는 tableau → foundation 이동
 *   2. 면다운 카드를 드러내는 tableau → tableau 이동
 *   3. waste → foundation
 *   4. waste → tableau
 *   5. 그 밖의 면업 카드 → foundation
 *   6. 스톡 뽑기 (또는 순환)
 */
export function findHint(state: GameState): Hint {
  // 1. tableau top → foundation, exposes a face-down
  for (let col = 0; col < 7; col++) {
    const tableau = state.tableau[col];
    if (tableau.length === 0) continue;
    const top = tableau[tableau.length - 1];
    if (!top.faceUp) continue;
    const target = autoFoundationTarget(state, top.id);
    if (!target) continue;
    const exposes = tableau.length >= 2 && !tableau[tableau.length - 2].faceUp;
    if (exposes) return { kind: 'move', sourceCardId: top.id, target };
  }

  // 2. tableau → tableau exposing a face-down
  for (let col = 0; col < 7; col++) {
    const tableau = state.tableau[col];
    if (tableau.length === 0) continue;
    let firstFaceUp = -1;
    for (let i = 0; i < tableau.length; i++) {
      if (tableau[i].faceUp) {
        firstFaceUp = i;
        break;
      }
    }
    if (firstFaceUp <= 0) continue; // 모두 면업이거나 빈 컬럼
    const movingCard: Card = tableau[firstFaceUp];
    for (let otherCol = 0; otherCol < 7; otherCol++) {
      if (otherCol === col) continue;
      const target: PileId = { kind: 'tableau', index: otherCol as 0 | 1 | 2 | 3 | 4 | 5 | 6 };
      if (canMove(state, movingCard.id, target)) {
        return { kind: 'move', sourceCardId: movingCard.id, target };
      }
    }
  }

  // 3. waste → foundation
  if (state.waste.length > 0) {
    const top = state.waste[state.waste.length - 1];
    const target = autoFoundationTarget(state, top.id);
    if (target) return { kind: 'move', sourceCardId: top.id, target };
  }

  // 4. waste → tableau
  if (state.waste.length > 0) {
    const top = state.waste[state.waste.length - 1];
    for (let col = 0; col < 7; col++) {
      const target: PileId = { kind: 'tableau', index: col as 0 | 1 | 2 | 3 | 4 | 5 | 6 };
      if (canMove(state, top.id, target)) {
        return { kind: 'move', sourceCardId: top.id, target };
      }
    }
  }

  // 5. 그 밖의 tableau top → foundation
  for (let col = 0; col < 7; col++) {
    const tableau = state.tableau[col];
    if (tableau.length === 0) continue;
    const top = tableau[tableau.length - 1];
    if (!top.faceUp) continue;
    const target = autoFoundationTarget(state, top.id);
    if (target) return { kind: 'move', sourceCardId: top.id, target };
  }

  // 6. 스톡 뽑기 가능?
  if (state.stock.length > 0) return { kind: 'stock' };
  if (state.waste.length > 0 && state.recyclesLeft > 0) return { kind: 'stock' };

  return { kind: 'none' };
}
