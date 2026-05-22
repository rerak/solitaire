/**
 * 모든 카드 게임이 공유하는 순수 헬퍼.
 */
import { RANKS, SUITS, type Card, type Rank, type Suit } from './types';

export function isRed(suit: Suit): boolean {
  return suit === 'hearts' || suit === 'diamonds';
}

export function rankLabel(r: Rank): string {
  switch (r) {
    case 1:
      return 'A';
    case 11:
      return 'J';
    case 12:
      return 'Q';
    case 13:
      return 'K';
    default:
      return String(r);
  }
}

export function suitSymbol(s: Suit): string {
  switch (s) {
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

/** 새로운 52장 덱 — 모두 face-up. 게임이 필요하면 isFaceUp 을 따로 토글. */
export function freshDeck(faceUp = true): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ id: `${suit}-${rank}`, suit, rank, faceUp });
    }
  }
  return deck;
}

/** Fisher-Yates 셔플 (in-place 아닌 새 배열 반환). */
export function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** 결정론적 seed 기반 PRNG (mulberry32). 일일 챌린지/공유 게임에서 사용. */
export function seededRng(seed: number): () => number {
  let t = seed >>> 0;
  return function () {
    t |= 0;
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
