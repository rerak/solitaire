/**
 * XP 상점 — 코인으로 카드 디자인 / 캐릭터 액세서리 / 테마 잠금해제.
 *
 * 카테고리 탭 + "다음 마일스톤" 진행바 + 카드별 가격/구매.
 */
import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchShopCatalog, purchaseItem, type ShopItem } from '../api/shop';
import { useAuth } from '../auth/AuthContext';
import { Button } from './Button';
import { Eyebrow } from './Badge';
import { PageHeader } from './PageHeader';
import { Skeleton } from './Skeleton';

const CATEGORY_LABEL: Record<string, string> = {
  card_design: '카드 디자인',
  accessory: '캐릭터 액세서리',
  theme: '테마',
};

const CATEGORY_ORDER: ShopItem['category'][] = ['card_design', 'theme', 'accessory'];

type Tab = 'all' | ShopItem['category'];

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
      void refreshMe();
    },
  });

  const [tab, setTab] = useState<Tab>('all');

  const coins = data?.coins ?? user?.coins ?? 0;

  // 카테고리별 그룹
  const byCategory = useMemo(() => {
    const map: Record<string, ShopItem[]> = {};
    if (!data) return map;
    for (const item of data.items) {
      (map[item.category] ??= []).push(item);
    }
    return map;
  }, [data]);

  // 다음 살 수 있는 아이템 (가장 저렴한 unowned 아이템)
  const nextMilestone = useMemo(() => {
    if (!data) return null;
    const unowned = data.items.filter((i) => !i.owned);
    if (unowned.length === 0) return null;
    return unowned.reduce((a, b) => (a.cost < b.cost ? a : b));
  }, [data]);

  const visibleItems = useMemo(() => {
    if (!data) return [];
    if (tab === 'all') {
      return CATEGORY_ORDER.flatMap((cat) => byCategory[cat] ?? []);
    }
    return byCategory[tab] ?? [];
  }, [data, tab, byCategory]);

  const totalOwned = data?.items.filter((i) => i.owned).length ?? 0;
  const totalItems = data?.items.length ?? 0;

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
          게임을 플레이해서 코인을 모으고, 새 카드 디자인과 의상을 잠금해제하세요. 보유:{' '}
          {totalOwned}/{totalItems}
        </p>

        {/* 다음 마일스톤 */}
        {nextMilestone && (
          <NextMilestone item={nextMilestone} coins={coins} />
        )}

        {/* 카테고리 탭 */}
        {data && (
          <div
            style={{
              display: 'flex',
              gap: 6,
              flexWrap: 'wrap',
              marginTop: 16,
              marginBottom: 16,
            }}
          >
            <TabPill
              label={`전체 (${totalItems})`}
              active={tab === 'all'}
              onClick={() => setTab('all')}
            />
            {CATEGORY_ORDER.map((cat) => {
              const items = byCategory[cat] ?? [];
              const owned = items.filter((i) => i.owned).length;
              return (
                <TabPill
                  key={cat}
                  label={`${CATEGORY_LABEL[cat]} (${owned}/${items.length})`}
                  active={tab === cat}
                  onClick={() => setTab(cat)}
                />
              );
            })}
          </div>
        )}

        {error && <p className="ds-field-error">상점을 불러오지 못했습니다.</p>}
        {isLoading && (
          <div className="ds-shop-grid">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} height={200} radius={12} />
            ))}
          </div>
        )}

        {data && tab === 'all' &&
          CATEGORY_ORDER.map((cat) => {
            const items = byCategory[cat] ?? [];
            if (items.length === 0) return null;
            return (
              <section key={cat} className="ds-shop-section">
                <Eyebrow>{CATEGORY_LABEL[cat]}</Eyebrow>
                <div className="ds-shop-grid">
                  {items.map((item) => (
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
            );
          })}

        {data && tab !== 'all' && (
          <div className="ds-shop-grid">
            {visibleItems.map((item) => (
              <ShopCard
                key={item.id}
                item={item}
                coins={coins}
                onBuy={() => mutation.mutate(item.id)}
                busy={mutation.isPending && mutation.variables === item.id}
              />
            ))}
          </div>
        )}

        {mutation.isError && (
          <p className="ds-field-error" style={{ marginTop: 12 }}>
            {(mutation.error as Error)?.message ?? '구매에 실패했습니다.'}
          </p>
        )}
      </div>
    </div>
  );
}

function NextMilestone({ item, coins }: { item: ShopItem; coins: number }) {
  const remaining = Math.max(0, item.cost - coins);
  const pct = Math.min(100, Math.round((coins / item.cost) * 100));
  const reached = remaining === 0;
  return (
    <div
      style={{
        marginTop: 16,
        padding: '12px 14px',
        background: 'var(--color-surface)',
        border: '1px solid var(--color-hairline)',
        borderRadius: 10,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <span className="ds-eyebrow">
          {reached ? '✓ 살 수 있어요' : '다음 잠금해제'}
        </span>
        <span style={{ fontSize: 12, color: 'var(--color-body-muted)' }}>
          {reached
            ? `${item.cost.toLocaleString('en-US')} 코인`
            : `${remaining.toLocaleString('en-US')} 코인 부족`}
        </span>
      </div>
      <div
        style={{
          marginTop: 6,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
        }}
      >
        <span style={{ fontWeight: 600, fontSize: 15 }}>
          {item.preview_icon ?? '🎁'} {item.name}
        </span>
        <span style={{ fontSize: 12, color: 'var(--color-body-muted)' }}>
          {CATEGORY_LABEL[item.category]}
        </span>
      </div>
      <div
        style={{
          marginTop: 8,
          height: 6,
          background: 'var(--color-hairline)',
          borderRadius: 3,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: '100%',
            background: reached
              ? 'linear-gradient(90deg, #22c55e, #16a34a)'
              : 'var(--color-primary)',
            transition: 'width 240ms',
          }}
        />
      </div>
    </div>
  );
}

function TabPill({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        padding: '6px 12px',
        background: active ? 'var(--color-primary)' : 'var(--color-canvas-elevated)',
        color: active ? '#fff' : 'var(--color-body)',
        border: `1px solid ${active ? 'var(--color-primary)' : 'var(--color-hairline)'}`,
        borderRadius: 999,
        cursor: 'pointer',
        fontSize: 12,
        fontWeight: 600,
        whiteSpace: 'nowrap',
      }}
    >
      {label}
    </button>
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
