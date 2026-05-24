import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchDailyChallenge } from '../../../shared/api/daily';
import { ApiError } from '../../../shared/api/client';
import {
  DEFAULT_DIFFICULTY,
  DIFFICULTIES,
  type Difficulty,
  getDifficulty,
} from '../difficulty';
import { Button } from '../../../shared/components/Button';
import { Eyebrow } from '../../../shared/components/Badge';
import { PageHeader } from '../../../shared/components/PageHeader';

type DrawCount = 1 | 3;

const LS_DRAW_COUNT = 'solitaire-draw-count';

function loadDrawCount(): DrawCount {
  const v = localStorage.getItem(LS_DRAW_COUNT);
  return v === '1' ? 1 : 3;
}

type Props = {
  onStartGame: (opts: {
    difficulty: Difficulty;
    isDaily?: boolean;
    seed?: number;
    dailyDate?: string;
    drawCount?: DrawCount;
  }) => void;
  onBackToHub?: () => void;
};

export function SolitaireLobby({ onStartGame, onBackToHub }: Props) {
  const [difficulty, setDifficulty] = useState<Difficulty>(DEFAULT_DIFFICULTY);
  const [drawCount, setDrawCount] = useState<DrawCount>(loadDrawCount);

  useEffect(() => {
    localStorage.setItem(LS_DRAW_COUNT, String(drawCount));
  }, [drawCount]);

  const { data: daily, error: dailyErrorRaw } = useQuery({
    queryKey: ['daily'],
    queryFn: fetchDailyChallenge,
  });
  const dailyError = dailyErrorRaw
    ? dailyErrorRaw instanceof ApiError
      ? dailyErrorRaw.message
      : '일일 챌린지를 불러오지 못했습니다.'
    : null;

  function handleStartNormal() {
    onStartGame({ difficulty, drawCount });
  }

  function handleStartDaily() {
    if (!daily) return;
    onStartGame({
      difficulty: daily.difficulty,
      isDaily: true,
      seed: daily.seed,
      dailyDate: daily.date,
      // 데일리는 모든 플레이어가 같은 조건으로 — 항상 draw 1 로 고정.
      drawCount: 1,
    });
  }

  const diff = getDifficulty(difficulty);

  return (
    <div className="ds-page">
      <div className="ds-page__inner" style={{ maxWidth: 840 }}>
        <PageHeader
          eyebrow="클론다이크 솔리테어"
          title="새 게임"
          actions={
            onBackToHub ? (
              <Button variant="secondary" onClick={onBackToHub}>
                ← 허브
              </Button>
            ) : undefined
          }
        />

        {/* 일일 챌린지 — 컴팩트 한 줄 */}
        <DailyStrip
          daily={daily ?? null}
          error={dailyError}
          onStart={handleStartDaily}
        />

        {/* 난이도 — 세그먼티드 선택 */}
        <div className="mt-8">
          <Eyebrow>난이도</Eyebrow>
          <div className="ds-segmented mt-3" role="tablist">
            {DIFFICULTIES.map((d) => (
              <button
                key={d.id}
                type="button"
                role="tab"
                aria-selected={difficulty === d.id}
                onClick={() => setDifficulty(d.id)}
                className={`ds-segmented__btn ${
                  difficulty === d.id ? 'ds-segmented__btn--active' : ''
                }`}
              >
                {/* 별 아이콘으로 난이도 시각화 — 매우 어려움 = 별 4개 */}
                <span className="ds-difficulty-stars" aria-hidden>
                  {'★'.repeat(DIFFICULTIES.findIndex((x) => x.id === d.id) + 1)}
                  {'☆'.repeat(4 - (DIFFICULTIES.findIndex((x) => x.id === d.id) + 1))}
                </span>
                <span className="ds-segmented__label">{d.name}</span>
              </button>
            ))}
          </div>

          {/* 현재 선택 — 시각적 메타데이터 카드 */}
          <DifficultyDetail diff={diff} />
        </div>

        {/* Draw count — 난이도와 별개로 자유 선택 */}
        <div className="mt-8">
          <Eyebrow>한 번에 뽑는 카드 수 (난이도와 무관)</Eyebrow>
          <p className="ds-caption" style={{ marginTop: 4, marginBottom: 12, opacity: 0.7 }}>
            1장이 더 쉽고, 3장이 정통 룰입니다. 어떤 난이도에서든 둘 다 가능해요.
          </p>
          <div className="mt-3 flex gap-3">
            <DrawPill
              count={1}
              selected={drawCount === 1}
              onSelect={() => setDrawCount(1)}
            />
            <DrawPill
              count={3}
              selected={drawCount === 3}
              onSelect={() => setDrawCount(3)}
            />
          </div>
        </div>

        {/* 시작 버튼 — primary, 우측 정렬 */}
        <div className="mt-10 flex justify-end">
          <Button variant="primary" onClick={handleStartNormal}>
            ▶ 새 게임 시작
          </Button>
        </div>
      </div>
    </div>
  );
}

type DailyChallengePublicLike = {
  date: string;
  difficulty: Difficulty;
  attempted: boolean;
  won: boolean;
  duration_seconds: number | null;
  moves: number | null;
};

function DailyStrip({
  daily,
  error,
  onStart,
}: {
  daily: DailyChallengePublicLike | null;
  error: string | null;
  onStart: () => void;
}) {
  const today = daily?.date ?? '오늘';
  const isDone = !!daily?.attempted;
  return (
    <button
      type="button"
      onClick={onStart}
      disabled={!daily || isDone}
      className="ds-daily-strip"
    >
      <span className="ds-daily-strip__icon" aria-hidden>
        ⭐
      </span>
      <span className="ds-daily-strip__text">
        <span className="ds-eyebrow">일일 챌린지 — {today}</span>
        <span className="ds-daily-strip__line">
          {isDone
            ? daily?.won
              ? `오늘 우승 · ${daily.duration_seconds ?? 0}초 · ${daily.moves ?? 0}수`
              : '오늘 도전 완료 — 내일 다시'
            : '모두 같은 덱 · 한 장씩 뽑기 · 하루 한 번'}
        </span>
        {error && <span className="ds-field-error">{error}</span>}
      </span>
      <span className="ds-daily-strip__arrow" aria-hidden>
        {isDone ? '✓' : '→'}
      </span>
    </button>
  );
}

function DifficultyDetail({ diff }: { diff: ReturnType<typeof getDifficulty> }) {
  const recycleLabel = diff.recycleLimit === Infinity ? '무제한' : `${diff.recycleLimit}회`;
  return (
    <div className="ds-difficulty-detail mt-3">
      <div className="ds-difficulty-detail__chip">
        <span className="ds-difficulty-detail__chip-eyebrow">덱 순환</span>
        <span className="ds-difficulty-detail__chip-value">{recycleLabel}</span>
      </div>
      <div className="ds-difficulty-detail__chip ds-difficulty-detail__chip--wide">
        <span className="ds-difficulty-detail__chip-eyebrow">설명</span>
        <span className="ds-difficulty-detail__chip-value" style={{ fontSize: 13, fontWeight: 500 }}>
          {diff.description}
        </span>
      </div>
    </div>
  );
}

function DrawPill({
  count,
  selected,
  onSelect,
}: {
  count: 1 | 3;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`ds-draw-pill ${selected ? 'ds-draw-pill--selected' : ''}`}
    >
      <span className="ds-draw-pill__visual" aria-hidden>
        {Array.from({ length: count }).map((_, i) => (
          <span key={i} className="ds-draw-pill__card" style={{ left: i * 6 }} />
        ))}
      </span>
      <span className="ds-draw-pill__label">
        <span className="ds-draw-pill__title">Draw {count}</span>
        <span className="ds-draw-pill__sub">{count === 1 ? '한 장씩 — 쉬움' : '세 장씩 — 정통'}</span>
      </span>
      {selected && (
        <span className="ds-draw-pill__check" aria-hidden>
          ✓
        </span>
      )}
    </button>
  );
}
