import type { Card, GameState, PileId, Rank, Suit } from '../types';
import type { Difficulty } from '../difficulty';
import { getDifficulty } from '../difficulty';

const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];

export function isRed(suit: Suit): boolean {
  return suit === 'hearts' || suit === 'diamonds';
}

export function rankLabel(rank: Rank): string {
  if (rank === 1) return 'A';
  if (rank === 11) return 'J';
  if (rank === 12) return 'Q';
  if (rank === 13) return 'K';
  return String(rank);
}

export function suitSymbol(suit: Suit): string {
  switch (suit) {
    case 'spades':
      return '♠';
    case 'hearts':
      return '♥';
    case 'diamonds':
      return '♦';
    case 'clubs':
      return '♣';
  }
}

function makeDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (let r = 1; r <= 13; r++) {
      deck.push({
        id: `${suit}-${r}`,
        suit,
        rank: r as Rank,
        faceUp: false,
      });
    }
  }
  return deck;
}

/**
 * mulberry32 — 단순하고 충분히 균일한 시드 RNG.
 * 같은 seed 면 같은 시퀀스를 만든다. 일일 챌린지에 사용.
 */
function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return function () {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(arr: T[], rand: () => number = Math.random): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export type NewGameOpts = {
  difficulty: Difficulty;
  seed?: number;
  isDaily?: boolean;
  /** 난이도 기본 drawCount 를 덮어쓴다. 미지정 시 난이도 기본을 사용. */
  drawCount?: 1 | 3;
};

export function newGame(opts: NewGameOpts): GameState {
  const info = getDifficulty(opts.difficulty);
  const rand = opts.seed !== undefined ? mulberry32(opts.seed) : Math.random;
  const deck = shuffle(makeDeck(), rand);

  const tableau: Card[][] = [[], [], [], [], [], [], []];
  let idx = 0;
  for (let col = 0; col < 7; col++) {
    for (let row = 0; row <= col; row++) {
      const card = { ...deck[idx++], faceUp: row === col };
      tableau[col].push(card);
    }
  }
  const stock = deck.slice(idx).map((c) => ({ ...c, faceUp: false }));

  return {
    stock,
    waste: [],
    foundations: [[], [], [], []],
    tableau: tableau as GameState['tableau'],
    difficulty: opts.difficulty,
    drawCount: opts.drawCount ?? info.drawCount,
    recyclesLeft: info.recycleLimit,
    moves: 0,
    startedAt: Date.now(),
    isDaily: !!opts.isDaily,
  };
}

export function getPile(state: GameState, pile: PileId): Card[] {
  switch (pile.kind) {
    case 'stock':
      return state.stock;
    case 'waste':
      return state.waste;
    case 'foundation':
      return state.foundations[pile.index];
    case 'tableau':
      return state.tableau[pile.index];
  }
}

function setPile(state: GameState, pile: PileId, cards: Card[]): GameState {
  switch (pile.kind) {
    case 'stock':
      return { ...state, stock: cards };
    case 'waste':
      return { ...state, waste: cards };
    case 'foundation': {
      const f = state.foundations.slice() as GameState['foundations'];
      f[pile.index] = cards;
      return { ...state, foundations: f };
    }
    case 'tableau': {
      const t = state.tableau.slice() as GameState['tableau'];
      t[pile.index] = cards;
      return { ...state, tableau: t };
    }
  }
}

export function canStackOnTableau(moving: Card, target: Card | undefined): boolean {
  if (!target) return moving.rank === 13;
  if (!target.faceUp) return false;
  return isRed(moving.suit) !== isRed(target.suit) && moving.rank === target.rank - 1;
}

export function canStackOnFoundation(moving: Card, target: Card | undefined): boolean {
  if (!target) return moving.rank === 1;
  return moving.suit === target.suit && moving.rank === target.rank + 1;
}

export function findCard(
  state: GameState,
  cardId: string,
): { pile: PileId; index: number } | null {
  if (state.waste.length && state.waste[state.waste.length - 1].id === cardId) {
    return { pile: { kind: 'waste' }, index: state.waste.length - 1 };
  }
  for (let i = 0; i < 4; i++) {
    const f = state.foundations[i];
    if (f.length && f[f.length - 1].id === cardId) {
      return { pile: { kind: 'foundation', index: i as 0 | 1 | 2 | 3 }, index: f.length - 1 };
    }
  }
  for (let i = 0; i < 7; i++) {
    const col = state.tableau[i];
    const idx = col.findIndex((c) => c.id === cardId);
    if (idx !== -1) {
      return {
        pile: { kind: 'tableau', index: i as 0 | 1 | 2 | 3 | 4 | 5 | 6 },
        index: idx,
      };
    }
  }
  return null;
}

export function canMove(
  state: GameState,
  cardId: string,
  target: PileId,
): boolean {
  const found = findCard(state, cardId);
  if (!found) return false;
  const source = getPile(state, found.pile);
  const moving = source[found.index];
  if (!moving.faceUp) return false;
  const movingStack = source.slice(found.index);

  if (target.kind === 'foundation') {
    if (movingStack.length !== 1) return false;
    const top = state.foundations[target.index][state.foundations[target.index].length - 1];
    return canStackOnFoundation(moving, top);
  }
  if (target.kind === 'tableau') {
    const targetCol = state.tableau[target.index];
    const top = targetCol[targetCol.length - 1];
    if (found.pile.kind === 'tableau' && found.pile.index === target.index) return false;
    return canStackOnTableau(moving, top);
  }
  return false;
}

export function moveCard(state: GameState, cardId: string, target: PileId): GameState {
  if (!canMove(state, cardId, target)) return state;
  const found = findCard(state, cardId)!;
  const source = getPile(state, found.pile);
  const moving = source.slice(found.index);
  const remaining = source.slice(0, found.index);

  if (remaining.length && !remaining[remaining.length - 1].faceUp) {
    remaining[remaining.length - 1] = { ...remaining[remaining.length - 1], faceUp: true };
  }

  let next = setPile(state, found.pile, remaining);
  const targetCards = getPile(next, target).slice();
  next = setPile(next, target, targetCards.concat(moving));
  return { ...next, moves: state.moves + 1 };
}

/**
 * 스톡 클릭 동작.
 * - 스톡에 카드가 있으면 drawCount 만큼 (또는 남은 만큼) 웨이스트로 옮긴다.
 * - 스톡이 비고 웨이스트에 카드가 남았으면, recyclesLeft 가 양수일 때만 다시 채운다.
 *   recyclesLeft 가 0 이면 아무 변화 없음.
 */
export function drawFromStock(state: GameState): GameState {
  if (state.stock.length === 0) {
    if (state.waste.length === 0) return state;
    if (state.recyclesLeft <= 0) return state;
    const recycled = state.waste
      .slice()
      .reverse()
      .map((c) => ({ ...c, faceUp: false }));
    return {
      ...state,
      stock: recycled,
      waste: [],
      recyclesLeft:
        state.recyclesLeft === Infinity ? Infinity : state.recyclesLeft - 1,
      moves: state.moves + 1,
    };
  }
  const stock = state.stock.slice();
  const drawn: Card[] = [];
  const n = Math.min(state.drawCount, stock.length);
  for (let i = 0; i < n; i++) {
    const c = stock.pop()!;
    drawn.push({ ...c, faceUp: true });
  }
  return {
    ...state,
    stock,
    waste: state.waste.concat(drawn),
    moves: state.moves + 1,
  };
}

export function isWon(state: GameState): boolean {
  return state.foundations.every((f) => f.length === 13);
}

export function autoFoundationTarget(state: GameState, cardId: string): PileId | null {
  const found = findCard(state, cardId);
  if (!found) return null;
  const source = getPile(state, found.pile);
  if (found.index !== source.length - 1) return null;
  const card = source[found.index];
  for (let i = 0; i < 4; i++) {
    const top = state.foundations[i][state.foundations[i].length - 1];
    if (canStackOnFoundation(card, top)) {
      return { kind: 'foundation', index: i as 0 | 1 | 2 | 3 };
    }
  }
  return null;
}

export function elapsedSeconds(state: GameState, now: number = Date.now()): number {
  return Math.max(0, Math.floor((now - state.startedAt) / 1000));
}


/**
 * 모든 tableau 카드가 면업이면 true.
 * 이 시점부터는 "정렬만 남은" 상태 — 자동 완성 버튼이 의미가 있다.
 */
export function isAutoCompletable(state: GameState): boolean {
  if (isWon(state)) return false;
  for (const col of state.tableau) {
    for (const card of col) {
      if (!card.faceUp) return false;
    }
  }
  return true;
}


/**
 * 자동 완성 중 다음에 어떤 행동을 할지 결정.
 * - 'move': foundation 으로 보낼 수 있는 카드가 있으면 그 카드 (가능한 한 작은 rank 우선)
 * - 'draw': foundation 으로 못 보내지만 스톡에 남거나 순환 가능하면 스톡 뽑기
 * - null: 더는 진행 불가 (모두 처리됐거나 막힘)
 */
export type AutoStep =
  | { kind: 'move'; cardId: string; target: PileId }
  | { kind: 'draw' };

export function nextAutoStep(state: GameState): AutoStep | null {
  if (isWon(state)) return null;

  // 1. waste 맨 위
  if (state.waste.length > 0) {
    const top = state.waste[state.waste.length - 1];
    const target = autoFoundationTarget(state, top.id);
    if (target) return { kind: 'move', cardId: top.id, target };
  }

  // 2. tableau 맨 위 — 낮은 rank 부터 처리해야 막힘 없이 흐른다
  const candidates: { cardId: string; target: PileId; rank: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const col = state.tableau[i];
    if (col.length === 0) continue;
    const top = col[col.length - 1];
    if (!top.faceUp) continue;
    const target = autoFoundationTarget(state, top.id);
    if (target) candidates.push({ cardId: top.id, target, rank: top.rank });
  }
  if (candidates.length > 0) {
    candidates.sort((a, b) => a.rank - b.rank);
    const c = candidates[0];
    return { kind: 'move', cardId: c.cardId, target: c.target };
  }

  // 3. waste/tableau 에서 못 올리면 스톡에서 새 카드 시도
  if (state.stock.length > 0) return { kind: 'draw' };
  if (state.waste.length > 0 && state.recyclesLeft > 0) return { kind: 'draw' };

  return null;
}
