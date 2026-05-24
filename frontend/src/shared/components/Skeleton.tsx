/**
 * 재사용 가능한 로딩 스켈레톤 — 페이지가 로드되는 동안 콘텐츠 자리를 잡아줌.
 *
 * 사용처: Suspense fallback, useQuery isLoading 분기 등.
 *
 * Shimmer 애니메이션은 index.css 의 @keyframes ds-skeleton-shimmer.
 */
import type { CSSProperties } from 'react';

type SkeletonProps = {
  width?: number | string;
  height?: number | string;
  radius?: number;
  style?: CSSProperties;
};

export function Skeleton({ width = '100%', height = 16, radius = 4, style }: SkeletonProps) {
  return (
    <div
      className="ds-skeleton"
      style={{
        width,
        height,
        borderRadius: radius,
        ...style,
      }}
    />
  );
}

/** 페이지 헤더 + 카드 그리드 모양의 일반 페이지 스켈레톤. */
export function PageSkeleton({ cards = 6 }: { cards?: number }) {
  return (
    <div className="ds-page">
      <div className="ds-page__inner">
        <Skeleton width={120} height={12} style={{ marginBottom: 8 }} />
        <Skeleton width="60%" height={36} style={{ marginBottom: 24 }} />
        <div
          style={{
            display: 'grid',
            gap: 14,
            gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
          }}
        >
          {Array.from({ length: cards }).map((_, i) => (
            <div
              key={i}
              style={{
                background: 'var(--color-surface)',
                border: '1px solid var(--color-hairline)',
                borderRadius: 12,
                padding: 14,
              }}
            >
              <Skeleton height={100} radius={8} style={{ marginBottom: 12 }} />
              <Skeleton width="60%" height={14} style={{ marginBottom: 8 }} />
              <Skeleton width="40%" height={12} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

