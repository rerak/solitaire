/**
 * 상점 아이템 가격 — 백엔드 `shared/data/shop_catalog.py` 와 동기화.
 *
 * 잠금된 카드/테마/액세서리 UI 에서 "🔒 NN 코인" 라벨을 보여주는 용도.
 * 실제 거래 검증은 서버에서 (cost 위변조 방지).
 */

export const ITEM_COSTS: Record<string, number> = {
  // === 카드 디자인 ===
  card_neon: 300,
  card_minimal_ink: 250,
  card_retro_arcade: 500,
  card_galaxy: 800,
  // === 캐릭터 액세서리 ===
  acc_crown: 500,
  acc_wizard: 350,
  acc_sunglasses: 200,
  // === 테마 ===
  theme_sakura: 400,
  theme_midnight: 400,
  theme_ocean: 350,
};

export function costFor(itemId: string | undefined): number | null {
  if (!itemId) return null;
  return ITEM_COSTS[itemId] ?? null;
}

export function lockLabel(itemId: string | undefined): string {
  const c = costFor(itemId);
  if (c === null) return '상점에서 잠금해제';
  return `🔒 ${c.toLocaleString('en-US')} 코인`;
}
