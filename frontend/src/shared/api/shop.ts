import { apiRequest } from './client';

export type ShopItem = {
  id: string;
  category: 'card_design' | 'accessory' | 'theme';
  name: string;
  cost: number;
  owned: boolean;
  preview_icon: string | null;
  preview_color: string | null;
};

export type ShopCatalog = {
  coins: number;
  items: ShopItem[];
};

export function fetchShopCatalog(): Promise<ShopCatalog> {
  return apiRequest<ShopCatalog>('/api/shop');
}

export function purchaseItem(itemId: string): Promise<ShopCatalog> {
  return apiRequest<ShopCatalog>('/api/shop/purchase', {
    method: 'POST',
    body: { item_id: itemId },
  });
}
