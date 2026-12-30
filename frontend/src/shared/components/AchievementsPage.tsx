import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchAchievements, type AchievementPublic } from '../api/achievements';
import { ApiError } from '../api/client';
import { Eyebrow } from './Badge';
import { PageHeader } from './PageHeader';
import { Skeleton } from './Skeleton';

/**
 * 도전과제 카탈로그를 게임 단위로 묶어 보여준다.
 *
 * 백엔드의 `group` 필드는 더 세분화돼 있어 (wins / streaks / speed / ...)
 * 여기서는 그것들을 다시 상위 게임 카테고리로 매핑한 뒤,
 * 게임 안에서 group 별 sub-heading 으로 정리해 보여준다.
 */

type GameKey = 'solitaire' | 'freecell' | 'tetris' | 'breakout' | 'yutnori' | 'other';

const GROUP_TO_GAME: Record<string, GameKey> = {
  wins: 'solitaire',
  streaks: 'solitaire',
  speed: 'solitaire',
  difficulty: 'solitaire',
  daily: 'solitaire',
  freecell: 'freecell',
  tetris: 'tetris',
  breakout: 'breakout',
  yutnori: 'yutnori',
  general: 'other',
};

const GAME_LABEL: Record<GameKey, string> = {
  solitaire: '솔리테어',
  freecell: 'FreeCell',
  tetris: '테트리스',
  breakout: '벽돌깨기',
  yutnori: '윷놀이',
  other: '기타',
};

const GAME_ORDER: GameKey[] = [
  'solitaire',
  'freecell',
  'tetris',
  'breakout',
  'yutnori',
  'other',
];

const SUBGROUP_LABEL: Record<string, string> = {
  wins: '누적 승수',
  streaks: '연승',
  speed: '스피드',
  difficulty: '난이도',
  daily: '오늘의 챌린지',
  freecell: '클리어 기록',
  tetris: '점수와 라인',
  breakout: '점수와 아이템',
  yutnori: '대전 기록',
  general: '기타',
};

const SUBGROUP_ORDER: Record<string, number> = {
  wins: 0,
  streaks: 1,
  speed: 2,
  difficulty: 3,
  daily: 4,
  freecell: 0,
  tetris: 0,
  breakout: 0,
  yutnori: 0,
  general: 99,
};

type GameBucket = {
  key: GameKey;
  items: AchievementPublic[];
  unlocked: number;
  total: number;
};

function groupByGame(items: AchievementPublic[]): GameBucket[] {
  const buckets = new Map<GameKey, AchievementPublic[]>();
  for (const a of items) {
    const game = GROUP_TO_GAME[a.group] ?? 'other';
    const arr = buckets.get(game) ?? [];
    arr.push(a);
    buckets.set(game, arr);
  }
  return GAME_ORDER.filter((k) => buckets.has(k)).map((key) => {
    const list = buckets.get(key)!;
    return {
      key,
      items: list,
      unlocked: list.filter((a) => a.unlocked).length,
      total: list.length,
    };
  });
}

function groupBySubgroup(items: AchievementPublic[]): [string, AchievementPublic[]][] {
  const map = new Map<string, AchievementPublic[]>();
  for (const a of items) {
    const arr = map.get(a.group) ?? [];
    arr.push(a);
    map.set(a.group, arr);
  }
  return [...map.entries()].sort(
    ([a], [b]) => (SUBGROUP_ORDER[a] ?? 50) - (SUBGROUP_ORDER[b] ?? 50),
  );
}

type FilterKey = 'all' | GameKey;

export function AchievementsPage() {
  const { data, error } = useQuery({
    queryKey: ['achievements'],
    queryFn: fetchAchievements,
  });

  const errorMessage = error ? (error instanceof ApiError ? error.message : '불러오기 실패') : null;
  const allBuckets = useMemo(
    () => (data ? groupByGame(data.achievements) : null),
    [data],
  );

  const [filter, setFilter] = useState<FilterKey>('all');
  const [hideUnlocked, setHideUnlocked] = useState(false);

  const visibleBuckets = useMemo(() => {
    if (!allBuckets) return null;
    let list = filter === 'all' ? allBuckets : allBuckets.filter((b) => b.key === filter);
    if (hideUnlocked) {
      list = list
        .map((b) => ({
          ...b,
          items: b.items.filter((a) => !a.unlocked),
        }))
        .filter((b) => b.items.length > 0);
    }
    return list;
  }, [allBuckets, filter, hideUnlocked]);

  const overallPct = data
    ? Math.round((data.unlocked_count / Math.max(1, data.total_count)) * 100)
    : 0;

  return (
    <div className="ds-page">
      <div className="ds-page__inner">
        <PageHeader
          eyebrow={data ? `${data.unlocked_count} / ${data.total_count} · ${overallPct}%` : '도전과제'}
          title="도전과제"
        />

        {/* 전체 진행바 */}
        {data && (
          <div
            style={{
              height: 6,
              background: 'var(--color-hairline)',
              borderRadius: 3,
              overflow: 'hidden',
              marginTop: 8,
              marginBottom: 16,
            }}
          >
            <div
              style={{
                width: `${overallPct}%`,
                height: '100%',
                background: 'var(--color-primary)',
                transition: 'width 240ms',
              }}
            />
          </div>
        )}

        {/* 필터 탭 */}
        {allBuckets && (
          <div
            style={{
              display: 'flex',
              gap: 6,
              flexWrap: 'wrap',
              alignItems: 'center',
              marginBottom: 12,
            }}
          >
            <FilterPill
              label={`전체 (${data?.unlocked_count}/${data?.total_count})`}
              active={filter === 'all'}
              onClick={() => setFilter('all')}
            />
            {allBuckets.map((b) => (
              <FilterPill
                key={b.key}
                label={`${GAME_LABEL[b.key]} (${b.unlocked}/${b.total})`}
                active={filter === b.key}
                onClick={() => setFilter(b.key)}
              />
            ))}
            <label
              style={{
                marginLeft: 'auto',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                color: 'var(--color-body-muted)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={hideUnlocked}
                onChange={(e) => setHideUnlocked(e.target.checked)}
              />
              잠금된 것만
            </label>
          </div>
        )}

        {errorMessage && <div className="ds-field-error">{errorMessage}</div>}
        {!data && !errorMessage && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} height={100} radius={8} />
            ))}
          </div>
        )}

        {visibleBuckets && visibleBuckets.length === 0 && (
          <p className="ds-caption" style={{ opacity: 0.6 }}>
            해당 조건에 표시할 도전과제가 없습니다.
          </p>
        )}

        {visibleBuckets &&
          visibleBuckets.map((bucket) => {
            const pct = Math.round((bucket.unlocked / Math.max(1, bucket.total)) * 100);
            return (
              <section key={bucket.key} className="ds-section">
                <div className="flex items-baseline gap-3 mb-2">
                  <h2 className="ds-display-sm">{GAME_LABEL[bucket.key]}</h2>
                  <span className="ds-caption">
                    {bucket.unlocked} / {bucket.total} · {pct}%
                  </span>
                </div>
                <div
                  style={{
                    height: 4,
                    background: 'var(--color-hairline)',
                    borderRadius: 2,
                    overflow: 'hidden',
                    marginBottom: 16,
                  }}
                >
                  <div
                    style={{
                      width: `${pct}%`,
                      height: '100%',
                      background: 'var(--color-primary)',
                      transition: 'width 240ms',
                    }}
                  />
                </div>

                {groupBySubgroup(bucket.items).map(([subgroup, items]) => (
                  <div key={subgroup} className="mb-6">
                    {/* 한 게임 안에 sub-heading 이 하나뿐이면 헤더 생략 */}
                    {bucket.items.length > items.length && (
                      <Eyebrow>{SUBGROUP_LABEL[subgroup] ?? subgroup}</Eyebrow>
                    )}
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 mt-2">
                      {items.map((a) => (
                        <AchievementCard key={a.code} achievement={a} />
                      ))}
                    </div>
                  </div>
                ))}
              </section>
            );
          })}
      </div>
    </div>
  );
}

function FilterPill({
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

function AchievementCard({ achievement }: { achievement: AchievementPublic }) {
  const a = achievement;
  return (
    <div
      style={{
        background: 'var(--color-canvas-elevated)',
        border: a.unlocked
          ? '2px solid var(--color-primary)'
          : '1px solid var(--color-hairline)',
        padding: a.unlocked ? 19 : 20,
        position: 'relative',
        opacity: a.unlocked ? 1 : 0.55,
      }}
    >
      {a.unlocked && (
        <span
          style={{
            position: 'absolute',
            top: 12,
            right: 12,
            background: 'var(--color-primary)',
            color: '#fff',
            padding: '4px 8px',
            fontSize: 10,
            fontWeight: 600,
            letterSpacing: 1.1,
            textTransform: 'uppercase',
          }}
        >
          잠금 해제
        </span>
      )}
      <div
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: 18,
          fontWeight: 600,
          letterSpacing: -0.3,
          marginBottom: 6,
        }}
      >
        {a.unlocked ? a.name : '🔒 ' + a.name}
      </div>
      <div className="ds-caption">{a.description}</div>
    </div>
  );
}
