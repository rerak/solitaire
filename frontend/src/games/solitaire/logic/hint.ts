import type { Card, GameState, PileId } from '../types';
import {
  autoFoundationTarget,
  canMove,
  findCard,
  getPile,
  rankLabel,
  suitSymbol,
} from './logic';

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


function cardLabel(card: Card): string {
  return `${rankLabel(card.rank)}${suitSymbol(card.suit)}`;
}


/** 힌트를 사람이 읽기 좋은 한 줄 한국어로 풀어 쓴다. */
export function describeHint(state: GameState, hint: Hint): string {
  if (hint.kind === 'none') {
    return '지금은 둘 수 있는 수가 없습니다. 새 게임을 시작하거나 되돌리기를 사용해 보세요.';
  }
  if (hint.kind === 'stock') {
    if (state.stock.length === 0) {
      return `스톡이 비었어요. 다시 채워서(순환) 새 카드를 보세요 — 남은 횟수 ${state.recyclesLeft === Infinity ? '무제한' : state.recyclesLeft}.`;
    }
    return '스톡에서 카드를 뽑아 새 패를 확인해 보세요.';
  }

  // 이동 힌트
  const found = findCard(state, hint.sourceCardId);
  if (!found) return '강조된 카드를 강조된 자리로 옮겨 보세요.';
  const source = getPile(state, found.pile);
  const movingCard = source[found.index];
  const sourceLabel = cardLabel(movingCard);
  const stackCount = source.length - found.index;
  const stackSuffix = stackCount > 1 ? ` (그 아래 ${stackCount - 1}장 같이)` : '';

  let targetLabel: string;
  if (hint.target.kind === 'foundation') {
    const fpile = state.foundations[hint.target.index];
    const ftop = fpile[fpile.length - 1];
    targetLabel = ftop
      ? `파운데이션 ${suitSymbol(ftop.suit)} (${cardLabel(ftop)} 위)`
      : '빈 파운데이션';
  } else if (hint.target.kind === 'tableau') {
    const tcol = state.tableau[hint.target.index];
    const ttop = tcol[tcol.length - 1];
    targetLabel = ttop ? `${cardLabel(ttop)} 위` : `빈 ${hint.target.index + 1}번 컬럼`;
  } else {
    // findHint 는 stock/waste 를 target 으로 만들지 않지만 타입 narrowing 을 위해 fallback.
    targetLabel = '강조된 자리';
  }

  return `${sourceLabel}${stackSuffix} 를 ${targetLabel} 로 옮겨 보세요.`;
}
