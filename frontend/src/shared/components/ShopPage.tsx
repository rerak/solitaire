/**
 * XP 상점 — 코인으로 카드 디자인 / 캐릭터 액세서리 / 테마 잠금해제.
 *
 * 코인은 게임 완료 시 자동 적립 (자세한 적립 룰은 backend services/progression.py).
 * 사용자가 보유한 코인 = User.coins (총 적립 - 사용).
 * 잠금해제 후에는 SettingsPage 에서 즉시 선택 가능.
 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchShopCatalog, purchaseItem, type ShopItem } from '../api/shop';
import { useAuth } from '../auth/AuthContext';
import { Button } from './Button';
import { Eyebrow } from './Badge';
import { PageHeader } from './PageHeader';

const CATEGORY_LABEL: Record<string, string> = {
  card_design: '카드 디자인',
  accessory: '캐릭터 액세서리',
  theme: '테마',
};

export function ShopPage() {
  const queryClient = useQueryClient();
  const { user, refreshMe } = useAuth();
  const { data, isLoading, error } = useQuery({
    queryKey: ['shop-catalog'],
    queryFn: fetchShopCatalog,
    staleTime: 30_000,
  });
  const mutation = useMutation({
    mutationFn: (itemId: string) => purchaseItem(itemId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shop-catalog'] });
      // AuthContext 의 user.coins / unlocked_items 도 즉시 갱신 — Settings 가
      // 잠금해제 된 카드/테마를 바로 선택할 수 있도록.
      void refreshMe();
    },
  });

  // 서버 응답이 가장 정확하지만, 응답 전에는 user.coins 가 fallback.
  const coins = data?.coins ?? user?.coins ?? 0;

  const byCategory: Record<string, ShopItem[]> = {};
  if (data) {
    for (const item of data.items) {
      (byCategory[item.category] ??= []).push(item);
    }
  }

  return (
    <div className="ds-page">
      <div className="ds-page__inner">
        <PageHeader
          eyebrow="상점"
          title="잠금해제"
          actions={
            <span className="ds-shop-balance">
              <span className="ds-shop-balance__coin">●</span>
              <span>{coins.toLocaleString('en-US')} 코인</span>
            </span>
          }
        />
        <p className="ds-caption" style={{ marginTop: 4 }}>
          게임을 플레이해서 코인을 모으고, 새로운 카드 디자인과 의상을 잠금해제하세요.
          {user?.email ? '' : ' (로그인 후 이용 가능)'}
        </p>
        {error && <p className="ds-field-error">상점을 불러오지 못했습니다.</p>}
        {isLoading && <p className="ds-caption">불러오는 중…</p>}
        {data && Object.keys(byCategory).map((cat) => (
          <section key={cat} className="ds-shop-section">
            <Eyebrow>{CATEGORY_LABEL[cat] ?? cat}</Eyebrow>
            <div className="ds-shop-grid">
              {byCategory[cat].map((item) => (
                <ShopCard
                  key={item.id}
                  item={item}
                  coins={coins}
                  onBuy={() => mutation.mutate(item.id)}
                  busy={mutation.isPending && mutation.variables === item.id}
                />
              ))}
            </div>
          </section>
        ))}
        {mutation.isError && (
          <p className="ds-field-error" style={{ marginTop: 12 }}>
            {(mutation.error as Error)?.message ?? '구매에 실패했습니다.'}
          </p>
        )}
      </div>
    </div>
  );
}

function ShopCard({
  item,
  coins,
  onBuy,
  busy,
}: {
  item: ShopItem;
  coins: number;
  onBuy: () => void;
  busy: boolean;
}) {
  const canAfford = coins >= item.cost;
  const owned = item.owned;
  return (
    <div
      className={`ds-shop-card ${owned ? 'ds-shop-card--owned' : ''} ${
        !owned && !canAfford ? 'ds-shop-card--locked' : ''
      }`}
    >
      <div
        className="ds-shop-card__preview"
        style={item.preview_color ? { background: item.preview_color } : undefined}
      >
        {item.preview_icon ?? '🎁'}
      </div>
      <div className="ds-shop-card__name">{item.name}</div>
      <div className="ds-shop-card__cost">
        {owned ? (
          <span style={{ color: 'var(--color-primary)', fontWeight: 600 }}>✓ 보유</span>
        ) : (
          <>
            <span>
              <span className="ds-shop-card__coin">●</span>{' '}
              {item.cost.toLocaleString('en-US')}
            </span>
            <Button
              variant={canAfford ? 'primary' : 'secondary'}
              onClick={onBuy}
              disabled={!canAfford || busy}
              style={{ fontSize: 12, padding: '4px 10px' }}
            >
              {busy ? '…' : '구매'}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
