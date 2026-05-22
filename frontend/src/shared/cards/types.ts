/**
 * 카드 게임 공통 도메인 — 솔리테어 / FreeCell / 향후 다른 카드 게임이
 * 모두 이 데이터 타입을 사용한다.
 */

export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;

export type Card = {
  /** 셔플 후 안정적인 고유 id — '{suit}-{rank}' 형식으로 충분 (한 덱에 1장). */
  id: string;
  suit: Suit;
  rank: Rank;
  /** 솔리테어에서는 face-down 상태가 있고, FreeCell 은 모두 face-up. */
  faceUp: boolean;
};

export const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
export const RANKS: Rank[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
