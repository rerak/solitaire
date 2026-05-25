/**
 * 솔리테어 힌트 — 점수 기반 탐색 + 전략적 휴리스틱.
 *
 * 알고리즘:
 *   1) 모든 합법적 수 enumerate (tableau substack, foundation, waste 활용)
 *   2) 각 수에 휴리스틱 점수 부여 — 진행 가치 (reveal/empty) 가산, shuffle 페널티
 *   3) 한 수 lookahead — 이 수 후 즉시 foundation 으로 갈 수 있는 카드 수에 보너스
 *   4) 최고 점수 수 반환 + 사람이 읽을 reason. excludeKeys 옵션으로 반복 시 다음 후보.
 *
 * 점수 가중치 (대략적):
 *   +400  면다운 카드 드러내기 (가장 가치 높음 — 정보 + 진행)
 *   +220  빈 컬럼 새로 만들기
 *   +160  안전한 foundation 이동 (rank ≤ 2, 또는 양쪽 색 (R-2) 가 이미 foundation)
 *   +80   waste 의 카드를 tableau 로 활용
 *   +60   빈 컬럼에 K 또는 K-stack 들이기
 *   +40   위험한 foundation 이동 (rank ≥ 3 인데 안전 조건 미달)
 *   +25   misplaced substack 을 valid 자리로 정렬
 *   +15   lookahead 보너스 — 이 수 직후 가능해지는 foundation 진행마다
 *   +5    스톡 뽑기 (다른 좋은 수가 없을 때만 선택됨)
 *   -150  의미 없는 재배치 (빈 컬럼 → 빈 컬럼)
 *   -200  shuffle — source 가 이미 valid 자리에 있는데 다른 valid 자리로 옮김 (게임 진행 무의미)
 *
 * 안전한 foundation 판정 (isSafeFoundation): rank ≥ 3 카드는 반대색 (rank-2) 두 장이
 * 모두 foundation 에 도달했을 때만 안전. 이전에 보내면 tableau 빌드에서 필요해질 수 있음.
 */
import type { Card, GameState, PileId, Suit } from '../types';
import { autoFoundationTarget, canMove, canStackOnTableau, findCard, getPile, isRed, moveCard, rankLabel, suitSymbol } from './logic';

export type Hint =
  | { kind: 'move'; sourceCardId: string; target: PileId }
  | { kind: 'stock' }
  | { kind: 'none' };

type ScoredCandidate = {
  hint: Hint;
  score: number;
  reason: string;
};

// ============================================================
// Safety: foundation 으로 보내도 안전한가?
//   - rank 1, 2: 항상 OK
//   - rank ≥ 3: 양쪽 반대-색 슈트의 (rank-2) 가 모두 foundation 에 있어야 안전.
//     예: 6♥ → 4♠ 와 4♣ 가 foundation 에 있을 때만 안전 (그래야 5 가 6 의
//          도움을 안 받아도 됨).
// ============================================================

function foundationTopBySuit(state: GameState): Map<Suit, number> {
  const m = new Map<Suit, number>();
  for (const f of state.foundations) {
    if (f.length > 0) m.set(f[0].suit, f[f.length - 1].rank);
  }
  return m;
}

function isSafeFoundation(state: GameState, card: Card): boolean {
  if (card.rank <= 2) return true;
  const tops = foundationTopBySuit(state);
  const oppositeSuits: Suit[] = isRed(card.suit)
    ? ['spades', 'clubs']
    : ['hearts', 'diamonds'];
  for (const s of oppositeSuits) {
    if ((tops.get(s) ?? 0) < card.rank - 2) return false;
  }
  return true;
}

// ============================================================
// 모든 합법적 이동 enumerate
// ============================================================

function enumerateMoves(state: GameState): { cardId: string; target: PileId }[] {
  const moves: { cardId: string; target: PileId }[] = [];

  // Tableau substacks → tableau
  for (let col = 0; col < 7; col++) {
    const cards = state.tableau[col];
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      if (!c.faceUp) continue;
      for (let other = 0; other < 7; other++) {
        if (other === col) continue;
        const target: PileId = { kind: 'tableau', index: other as 0 | 1 | 2 | 3 | 4 | 5 | 6 };
        if (canMove(state, c.id, target)) {
          moves.push({ cardId: c.id, target });
        }
      }
    }
    // Tableau top → foundation (substack 의 마지막 한 장만 가능)
    if (cards.length > 0) {
      const top = cards[cards.length - 1];
      if (top.faceUp) {
        const ft = autoFoundationTarget(state, top.id);
        if (ft) moves.push({ cardId: top.id, target: ft });
      }
    }
  }

  // Waste top → foundation / tableau
  if (state.waste.length > 0) {
    const top = state.waste[state.waste.length - 1];
    const ft = autoFoundationTarget(state, top.id);
    if (ft) moves.push({ cardId: top.id, target: ft });
    for (let col = 0; col < 7; col++) {
      const target: PileId = { kind: 'tableau', index: col as 0 | 1 | 2 | 3 | 4 | 5 | 6 };
      if (canMove(state, top.id, target)) {
        moves.push({ cardId: top.id, target });
      }
    }
  }

  return moves;
}

// ============================================================
// 한 수 lookahead — 이 수 직후 즉시 가능한 foundation 진행 카운트
// ============================================================

function countImmediateFoundationProgress(state: GameState): number {
  let n = 0;
  for (let col = 0; col < 7; col++) {
    const c = state.tableau[col];
    if (c.length === 0) continue;
    const top = c[c.length - 1];
    if (top.faceUp && autoFoundationTarget(state, top.id)) n++;
  }
  if (state.waste.length > 0) {
    const top = state.waste[state.waste.length - 1];
    if (autoFoundationTarget(state, top.id)) n++;
  }
  return n;
}

// ============================================================
// 한 수의 점수 + reason 계산
// ============================================================

function cardLabel(card: Card): string {
  return `${rankLabel(card.rank)}${suitSymbol(card.suit)}`;
}

function scoreMove(state: GameState, cardId: string, target: PileId): { score: number; reason: string } {
  const found = findCard(state, cardId);
  if (!found) return { score: -10000, reason: '' };
  const sourcePile = getPile(state, found.pile);
  const movingCard = sourcePile[found.index];
  const movingStackLen = sourcePile.length - found.index;

  let score = 0;
  const reasons: string[] = [];

  // === 면다운 드러내기 ===
  // tableau 의 face-up substack 을 옮겨서 그 아래 face-down 이 드러나는 경우.
  if (
    found.pile.kind === 'tableau' &&
    found.index > 0 &&
    !sourcePile[found.index - 1].faceUp
  ) {
    score += 400;
    reasons.push('아래의 면다운 카드를 드러냄');
  }

  // === 빈 컬럼 새로 만들기 ===
  // tableau 컬럼 전체 (face-up 시작이 0번째) 를 다른 컬럼으로 옮김.
  if (
    found.pile.kind === 'tableau' &&
    found.index === 0 &&
    target.kind === 'tableau'
  ) {
    const sourceCol = state.tableau[found.pile.index];
    const targetCol = state.tableau[target.index];
    if (sourceCol.length > 0 && targetCol.length > 0) {
      score += 220;
      reasons.push('빈 컬럼을 새로 확보');
    }
  }

  // === Foundation 이동 ===
  if (target.kind === 'foundation') {
    if (isSafeFoundation(state, movingCard)) {
      score += 160;
      reasons.push(`${cardLabel(movingCard)} 를 안전하게 파운데이션으로`);
    } else {
      score += 40;
      reasons.push(`${cardLabel(movingCard)} 파운데이션 이동 (조심)`);
    }
  }

  // === Waste 활용 ===
  if (found.pile.kind === 'waste' && target.kind === 'tableau') {
    score += 80;
    if (reasons.length === 0) reasons.push('웨이스트의 카드를 활용');
  }

  // === K 를 빈 컬럼에 ===
  if (
    movingCard.rank === 13 &&
    target.kind === 'tableau' &&
    state.tableau[target.index].length === 0
  ) {
    // K-stack 을 빈 컬럼으로 — 보너스. 단 source 가 face-down 위에 있어야 의미 있음.
    if (found.pile.kind === 'tableau' && found.index > 0) {
      // 위에서 이미 reveal 또는 빈컬럼 확보 점수가 반영됨 — 약한 보너스만 추가
      score += 30;
    } else {
      score += 60;
      reasons.push('K 를 빈 자리에');
    }
  }

  // === Tableau merge — 같은 stack 두 개를 합쳐서 정렬 ===
  // 위에서 reveal / 빈 컬럼 점수가 0 이고 target.kind == tableau 이면 단순 정렬.
  if (
    target.kind === 'tableau' &&
    found.pile.kind === 'tableau' &&
    found.index > 0 &&
    sourcePile[found.index - 1].faceUp && // 면다운 X
    !reasons.some((r) => r.includes('면다운') || r.includes('빈 컬럼'))
  ) {
    // Source 의 부모 카드 (현재 받쳐주는 카드) 가 movingCard 를 valid 하게 받고 있으면
    // 이 이동은 "다른 valid 자리로 옮기는 shuffle" — 게임 진행에 무의미. 페널티.
    // (예: J♥ 가 Q♠ 위에 있는데 Q♣ 로 옮기는 것 — 양쪽 다 valid 라 시각만 바뀜)
    const parent = sourcePile[found.index - 1];
    const sourceAlreadyValid = canStackOnTableau(movingCard, parent);
    if (sourceAlreadyValid) {
      score -= 200;
      // reason 안 넣음 — 어차피 후보에서 떨어짐
    } else {
      // 진짜 정렬: source 가 misplaced (한 장씩만 옮길 수 있는 face-up 카드들) → 의미 있음
      score += 25;
      if (reasons.length === 0) reasons.push('카드 정렬');
    }
  }

  // === 의미 없는 재배치 페널티 ===
  // 빈 컬럼의 K → 다른 빈 컬럼: 의미 없음
  if (
    movingCard.rank === 13 &&
    found.pile.kind === 'tableau' &&
    found.index === 0 &&
    target.kind === 'tableau' &&
    state.tableau[target.index].length === 0
  ) {
    score -= 150;
  }

  // 같은 카드를 같은 컬럼 안에서 이동 시도 — canMove 가 막지만 안전 가드
  if (
    found.pile.kind === 'tableau' &&
    target.kind === 'tableau' &&
    found.pile.index === target.index
  ) {
    score -= 1000;
  }

  // === 한 수 lookahead — 이 수 둔 직후 foundation 진행 카운트 ===
  const after = moveCard(state, cardId, target);
  if (after !== state) {
    const progress = countImmediateFoundationProgress(after);
    score += progress * 15;
  }

  // 큰 substack 을 옮기면 약간 가산 (정보 가치)
  if (movingStackLen >= 3) score += 5;

  // === Reason 합성 ===
  let reason: string;
  if (reasons.length === 0) {
    reason = `${cardLabel(movingCard)} 이동`;
  } else if (reasons.length === 1) {
    reason = reasons[0];
  } else {
    reason = reasons.join(' · ');
  }

  return { score, reason };
}

// ============================================================
// Stock 후보 점수 — 다른 좋은 수가 없을 때만 쓰임.
// ============================================================
function scoreStock(state: GameState): { score: number; reason: string } {
  if (state.stock.length === 0) {
    if (state.waste.length === 0) return { score: -10000, reason: '' };
    if (state.recyclesLeft <= 0) {
      return {
        score: -10000,
        reason: '더 이상 순환할 수 없습니다.',
      };
    }
    // 순환 — 비용이 약간 있으니 점수 낮게
    return {
      score: 3,
      reason: '스톡을 다시 채워(순환) 새 카드를 보세요',
    };
  }
  return {
    score: 5,
    reason: '둘 만한 수가 없을 때 스톡에서 새 카드',
  };
}

// ============================================================
// 외부 API
// ============================================================

/** Hint 의 고유 key — 같은 수 여부 비교용. */
export function hintKey(h: Hint): string {
  if (h.kind === 'none') return 'none';
  if (h.kind === 'stock') return 'stock';
  const t = h.target;
  const tKey =
    t.kind === 'foundation'
      ? `F${t.index}`
      : t.kind === 'tableau'
      ? `T${t.index}`
      : t.kind;
  return `M:${h.sourceCardId}->${tKey}`;
}

/**
 * 다음 한 수 추천 — 점수 기반.
 *
 * @param state  현재 게임 상태
 * @param excludeKeys  최근에 보여준 hint key 들 (반복 회피용). 같은 게임 상태에서
 *   사용자가 힌트를 여러 번 눌렀을 때 매번 다른 후보를 보여주기 위함.
 *   exclude 한 결과 후보가 없으면 그 제약 무시 — 항상 무언가 반환.
 */
export function findHint(state: GameState, excludeKeys?: Set<string>): Hint {
  const candidates: ScoredCandidate[] = [];

  for (const m of enumerateMoves(state)) {
    const s = scoreMove(state, m.cardId, m.target);
    candidates.push({
      hint: { kind: 'move', sourceCardId: m.cardId, target: m.target },
      score: s.score,
      reason: s.reason,
    });
  }

  const stockScore = scoreStock(state);
  if (stockScore.score > -1000) {
    candidates.push({
      hint: { kind: 'stock' },
      score: stockScore.score,
      reason: stockScore.reason,
    });
  }

  if (candidates.length === 0) return { kind: 'none' };

  candidates.sort((a, b) => b.score - a.score);

  // 반복 회피 — exclude 안에 없는 첫 후보를 선호. 모두 exclude 면 그냥 top.
  if (excludeKeys && excludeKeys.size > 0) {
    const fresh = candidates.find((c) => !excludeKeys.has(hintKey(c.hint)));
    if (fresh) return fresh.hint;
  }
  return candidates[0].hint;
}

/**
 * 힌트의 reason 을 사람이 읽을 한 줄 한국어로. UI 의 힌트 배너에 표시.
 * findHint 와 같은 점수 계산을 다시 돌려 reason 을 얻는다.
 */
export function describeHint(state: GameState, hint: Hint): string {
  if (hint.kind === 'none') {
    return '지금은 둘 수 있는 수가 없습니다. 새 게임을 시작하거나 되돌리기를 사용해 보세요.';
  }
  if (hint.kind === 'stock') {
    const { reason } = scoreStock(state);
    return reason || '스톡에서 새 카드를 뽑아 보세요.';
  }

  // 이동 힌트 — 어떤 카드를 어디로 + 왜 좋은지
  const found = findCard(state, hint.sourceCardId);
  if (!found) return '강조된 카드를 강조된 자리로 옮겨 보세요.';
  const sourcePile = getPile(state, found.pile);
  const movingCard = sourcePile[found.index];
  const stackCount = sourcePile.length - found.index;
  const sourceLabel = cardLabel(movingCard);
  const stackSuffix = stackCount > 1 ? ` (그 아래 ${stackCount - 1}장 같이)` : '';

  let targetLabel: string;
  if (hint.target.kind === 'foundation') {
    const fpile = state.foundations[hint.target.index];
    const ftop = fpile[fpile.length - 1];
    targetLabel = ftop
      ? `파운데이션 ${suitSymbol(ftop.suit)}`
      : '빈 파운데이션';
  } else if (hint.target.kind === 'tableau') {
    const tcol = state.tableau[hint.target.index];
    const ttop = tcol[tcol.length - 1];
    targetLabel = ttop ? `${cardLabel(ttop)} 위` : `빈 ${hint.target.index + 1}번 컬럼`;
  } else {
    targetLabel = '강조된 자리';
  }

  const { reason } = scoreMove(state, hint.sourceCardId, hint.target);
  return `${sourceLabel}${stackSuffix} → ${targetLabel} — ${reason}`;
}
