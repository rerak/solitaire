/**
 * FreeCell 게임 로직.
 *
 * 핵심 규칙:
 *   - 한 번에 카드 한 장만 이동 가능 (단일 이동).
 *   - 단, free cells 빈 칸 수 F 와 빈 tableau 컬럼 수 E 만 있으면 supermove
 *     로 (F + 1) × 2^E 장까지 한 묶음으로 이동 (소스가 빈 컬럼이면 2^E 가
 *     2^(E-1) 로 조정).
 *   - tableau 빌딩: 다른 색 + 한 단계 낮은 rank.
 *   - foundation 빌딩: 같은 suit + A→K 순서.
 *   - free cell: 어떤 카드든 1장 임시 보관.
 *   - 승리: 모든 52장이 foundations 에 올라간 상태.
 */
import { freshDeck, isRed, seededRng, shuffle } from '../../shared/cards/helpers';
import type { Card } from '../../shared/cards/types';
import type { FreeCellPileId, GameState } from './types';

export function createGame(opts: { seed?: number } = {}): GameState {
  const rng = opts.seed != null ? seededRng(opts.seed) : Math.random;
  const deck = shuffle(freshDeck(true), rng);

  // 8 컬럼에 분배: 앞 4 컬럼은 7장, 뒤 4 컬럼은 6장.
  const tableau: Card[][] = [[], [], [], [], [], [], [], []];
  deck.forEach((card, i) => {
    tableau[i % 8].push(card);
  });

  return {
    free: [null, null, null, null],
    foundations: [[], [], [], []],
    tableau: tableau as GameState['tableau'],
    moves: 0,
    startedAt: Date.now(),
  };
}

export function isWon(state: GameState): boolean {
  return state.foundations.every((p) => p.length === 13);
}

export function elapsedSeconds(state: GameState): number {
  return Math.floor((Date.now() - state.startedAt) / 1000);
}

/** free cells 빈 칸 수 + 빈 tableau 컬럼 수 (이동 대상 컬럼이 빈 컬럼이면 -1 보정). */
export function supermoveLimit(state: GameState, destEmptyColumn: boolean): number {
  const freeCount = state.free.filter((c) => c === null).length;
  let emptyCols = state.tableau.filter((col) => col.length === 0).length;
  if (destEmptyColumn && emptyCols > 0) emptyCols -= 1;
  return (freeCount + 1) * 2 ** emptyCols;
}

/** 카드 c2 위에 c1 을 올릴 수 있는지 (tableau 규칙). */
export function canStack(top: Card, onto: Card): boolean {
  return isRed(top.suit) !== isRed(onto.suit) && top.rank === onto.rank - 1;
}

/** tableau 컬럼의 끝에서 시작해 연속해 이어지는 (alternating color, descending) 카드 묶음 길이.
 *  카드 한 장은 길이 1, 두 장 묶음은 2, ... */
function runLength(col: Card[]): number {
  let len = 1;
  for (let i = col.length - 1; i > 0; i--) {
    if (canStack(col[i], col[i - 1])) len++;
    else break;
  }
  return len;
}

/** 주어진 source pile 의 cardId 위치부터 끝까지 한 묶음으로 옮길 수 있는 카드 수. */
export function movableRunFrom(state: GameState, source: FreeCellPileId, cardId: string): number {
  if (source.kind !== 'tableau') return 1; // free/foundation 은 항상 1장
  const col = state.tableau[source.index];
  const idx = col.findIndex((c) => c.id === cardId);
  if (idx < 0) return 0;
  const run = col.length - idx;
  // 끝쪽 run 길이가 run 이상이어야 한 묶음 이동 가능
  const validRun = runLength(col);
  return Math.min(run, validRun);
}

/** source 의 cardId 부터 dest 로 묶음 이동을 시도. 성공이면 새 state 반환. 불가면 null. */
export function moveCard(
  state: GameState,
  source: FreeCellPileId,
  cardId: string,
  dest: FreeCellPileId,
): GameState | null {
  const next = clone(state);
  const sourceCards = pickRunFromSource(next, source, cardId);
  if (sourceCards === null) return null;

  // 목적지 검증
  if (!canDrop(next, dest, sourceCards)) return null;

  // 실제 이동
  removeFromSource(next, source, sourceCards.length);
  appendToDest(next, dest, sourceCards);

  next.moves += 1;
  return next;
}

function clone(s: GameState): GameState {
  return {
    free: [...s.free] as GameState['free'],
    foundations: s.foundations.map((p) => p.slice()) as GameState['foundations'],
    tableau: s.tableau.map((p) => p.slice()) as GameState['tableau'],
    moves: s.moves,
    startedAt: s.startedAt,
  };
}

function pickRunFromSource(
  state: GameState,
  source: FreeCellPileId,
  cardId: string,
): Card[] | null {
  if (source.kind === 'free') {
    const c = state.free[source.index];
    return c && c.id === cardId ? [c] : null;
  }
  if (source.kind === 'foundation') {
    const pile = state.foundations[source.index];
    const top = pile[pile.length - 1];
    return top && top.id === cardId ? [top] : null;
  }
  const col = state.tableau[source.index];
  const idx = col.findIndex((c) => c.id === cardId);
  if (idx < 0) return null;
  const run = col.slice(idx);
  // 묶음 내부가 모두 valid 한 alt-color descending 인지 확인
  for (let i = 1; i < run.length; i++) {
    if (!canStack(run[i], run[i - 1])) return null;
  }
  return run;
}

function canDrop(state: GameState, dest: FreeCellPileId, cards: Card[]): boolean {
  if (cards.length === 0) return false;

  if (dest.kind === 'free') {
    return cards.length === 1 && state.free[dest.index] === null;
  }

  if (dest.kind === 'foundation') {
    if (cards.length !== 1) return false;
    const card = cards[0];
    const pile = state.foundations[dest.index];
    if (pile.length === 0) return card.rank === 1;
    const top = pile[pile.length - 1];
    return top.suit === card.suit && card.rank === top.rank + 1;
  }

  // tableau
  const col = state.tableau[dest.index];
  // supermove 한도 확인
  const limit = supermoveLimit(state, col.length === 0);
  if (cards.length > limit) return false;

  if (col.length === 0) return true; // 빈 컬럼은 어떤 카드든
  const top = col[col.length - 1];
  return canStack(cards[0], top);
}

function removeFromSource(state: GameState, source: FreeCellPileId, count: number): void {
  if (source.kind === 'free') {
    state.free[source.index] = null;
  } else if (source.kind === 'foundation') {
    state.foundations[source.index].pop();
  } else {
    state.tableau[source.index].splice(state.tableau[source.index].length - count, count);
  }
}

function appendToDest(state: GameState, dest: FreeCellPileId, cards: Card[]): void {
  if (dest.kind === 'free') {
    state.free[dest.index] = cards[0];
  } else if (dest.kind === 'foundation') {
    state.foundations[dest.index].push(cards[0]);
  } else {
    state.tableau[dest.index].push(...cards);
  }
}

/** 자동 파운데이션 보낼 위치 — 더블클릭으로 한 장 보내기. */
export type Hint =
  | { kind: 'move'; source: FreeCellPileId; cardId: string; target: FreeCellPileId; reason: string }
  | { kind: 'none'; reason: string };

/**
 * 다음 한 수 추천 — 단순 휴리스틱:
 *   1) foundation 으로 갈 수 있는 카드가 있으면 그것 (최우선)
 *   2) 자기 위 카드를 까지 위해 stack 이동 (다른 tableau / free 로)
 *   3) 빈 column 활용 — 큰 카드 옮겨놓기
 * 없으면 'none'.
 */
export function findHint(state: GameState): Hint {
  // 1) foundation 이동
  for (let i = 0; i < 8; i++) {
    const col = state.tableau[i];
    const top = col[col.length - 1];
    if (!top) continue;
    for (let f = 0; f < 4; f++) {
      const dest: FreeCellPileId = { kind: 'foundation', index: f as 0 | 1 | 2 | 3 };
      if (canDrop(state, dest, [top])) {
        return {
          kind: 'move',
          source: { kind: 'tableau', index: i as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 },
          cardId: top.id,
          target: dest,
          reason: '파운데이션으로 올릴 수 있습니다',
        };
      }
    }
  }
  for (let fi = 0; fi < 4; fi++) {
    const c = state.free[fi];
    if (!c) continue;
    for (let f = 0; f < 4; f++) {
      const dest: FreeCellPileId = { kind: 'foundation', index: f as 0 | 1 | 2 | 3 };
      if (canDrop(state, dest, [c])) {
        return {
          kind: 'move',
          source: { kind: 'free', index: fi as 0 | 1 | 2 | 3 },
          cardId: c.id,
          target: dest,
          reason: '자유 칸 카드를 파운데이션으로',
        };
      }
    }
  }

  // 2) tableau 끼리 — 카드 위 카드가 있어서 옮기면 까지는 경우 우선
  for (let i = 0; i < 8; i++) {
    const col = state.tableau[i];
    const top = col[col.length - 1];
    if (!top) continue;
    // 이 카드가 다른 column 에 stack 가능한지
    for (let j = 0; j < 8; j++) {
      if (i === j) continue;
      const dest: FreeCellPileId = { kind: 'tableau', index: j as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 };
      if (canDrop(state, dest, [top])) {
        // 빈 column 으로 보내는 건 마지막에 — 일단 카드 있는 column 우선
        const destCol = state.tableau[j];
        if (destCol.length > 0) {
          return {
            kind: 'move',
            source: { kind: 'tableau', index: i as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 },
            cardId: top.id,
            target: dest,
            reason: '카드 위에 쌓을 수 있습니다',
          };
        }
      }
    }
  }

  // 3) free 의 카드를 tableau 로 (있는 column 우선)
  for (let fi = 0; fi < 4; fi++) {
    const c = state.free[fi];
    if (!c) continue;
    for (let j = 0; j < 8; j++) {
      const dest: FreeCellPileId = { kind: 'tableau', index: j as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 };
      const destCol = state.tableau[j];
      if (destCol.length > 0 && canDrop(state, dest, [c])) {
        return {
          kind: 'move',
          source: { kind: 'free', index: fi as 0 | 1 | 2 | 3 },
          cardId: c.id,
          target: dest,
          reason: '자유 칸을 비울 수 있습니다',
        };
      }
    }
  }

  // 4) 빈 column 활용 — 다른 column 의 top 을 빈 곳으로
  for (let i = 0; i < 8; i++) {
    const col = state.tableau[i];
    const top = col[col.length - 1];
    if (!top) continue;
    if (col.length === 1) continue; // 이미 빈 (한 장만)
    for (let j = 0; j < 8; j++) {
      if (i === j) continue;
      if (state.tableau[j].length === 0) {
        return {
          kind: 'move',
          source: { kind: 'tableau', index: i as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 },
          cardId: top.id,
          target: { kind: 'tableau', index: j as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 },
          reason: '빈 칸을 활용해 봅시다',
        };
      }
    }
  }

  return { kind: 'none', reason: '추천할 수 있는 수가 없습니다' };
}

export function autoFoundationTarget(state: GameState, cardId: string): FreeCellPileId | null {
  // 카드가 있는 위치 찾기
  let source: FreeCellPileId | null = null;
  let card: Card | null = null;
  for (let i = 0; i < 4; i++) {
    const c = state.free[i];
    if (c && c.id === cardId) {
      source = { kind: 'free', index: i as 0 | 1 | 2 | 3 };
      card = c;
      break;
    }
  }
  if (!card) {
    for (let i = 0; i < 8; i++) {
      const col = state.tableau[i];
      const top = col[col.length - 1];
      if (top && top.id === cardId) {
        source = { kind: 'tableau', index: i as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 };
        card = top;
        break;
      }
    }
  }
  if (!card || !source) return null;

  for (let i = 0; i < 4; i++) {
    const dest: FreeCellPileId = { kind: 'foundation', index: i as 0 | 1 | 2 | 3 };
    if (canDrop(state, dest, [card])) return dest;
  }
  return null;
}
