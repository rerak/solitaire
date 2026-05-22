import { useEffect, useState } from 'react';
import { fetchDailyChallenge, type DailyChallengePublic } from '../../../shared/api/daily';
import { ApiError } from '../../../shared/api/client';
import { DEFAULT_DIFFICULTY, type Difficulty, getDifficulty } from '../difficulty';
import { Button } from '../../../shared/components/Button';
import { Eyebrow } from '../../../shared/components/Badge';
import { PageHeader } from '../../../shared/components/PageHeader';
import { DifficultyPicker } from './DifficultyPicker';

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
  const [daily, setDaily] = useState<DailyChallengePublic | null>(null);
  const [dailyError, setDailyError] = useState<string | null>(null);

  useEffect(() => {
    localStorage.setItem(LS_DRAW_COUNT, String(drawCount));
  }, [drawCount]);

  useEffect(() => {
    fetchDailyChallenge()
      .then(setDaily)
      .catch((e) => setDailyError(e instanceof ApiError ? e.message : '일일 챌린지를 불러오지 못했습니다.'));
  }, []);

  function handleStartNormal() {
    onStartGame({ difficulty, drawCount });
  }

  function handleStartDaily() {
    if (!daily) return;
    // 일일 챌린지는 매일 동일한 조건이어야 모두가 같은 게임을 풀게 됨 → drawCount 도 표준(3) 으로 고정.
    onStartGame({
      difficulty: daily.difficulty,
      isDaily: true,
      seed: daily.seed,
      dailyDate: daily.date,
    });
  }

  return (
    <div className="ds-page">
      <div className="ds-page__inner">
        <PageHeader
          eyebrow="클론다이크 솔리테어"
          title="새 게임을 시작하세요"
          actions={
            onBackToHub ? (
              <Button variant="secondary" onClick={onBackToHub}>
                ← 게임 허브로
              </Button>
            ) : undefined
          }
        />

        {/* 일일 챌린지 배너 */}
        <section
          className="mb-12 p-6"
          style={{
            background: 'var(--color-canvas-elevated)',
            border: '1px solid var(--color-hairline)',
          }}
        >
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex-1 min-w-0">
              <Eyebrow>일일 챌린지</Eyebrow>
              <h2 className="ds-display-sm mt-2 mb-2">
                {daily ? `${daily.date} 의 덱` : '오늘의 덱'}
              </h2>
              <p className="ds-caption">
                {daily?.attempted
                  ? daily.won
                    ? `오늘은 이미 우승하셨습니다. ${daily.duration_seconds ?? 0}초 / ${daily.moves ?? 0}수.`
                    : '오늘은 이미 도전하셨습니다. 내일 다시 도전해 주세요.'
                  : '모든 플레이어가 동일한 덱을 받습니다. 하루 한 번만 도전할 수 있습니다.'}
              </p>
              {dailyError && (
                <div className="ds-field-error mt-2">{dailyError}</div>
              )}
            </div>
            <Button
              variant="primary"
              onClick={handleStartDaily}
              disabled={!daily || daily.attempted}
            >
              {daily?.attempted ? '도전 완료' : '일일 챌린지 시작'}
            </Button>
          </div>
        </section>

        {/* 일반 게임 */}
        <section>
          <Eyebrow>일반 게임</Eyebrow>
          <h2 className="ds-display-sm mt-2 mb-2">난이도 선택</h2>
          <p className="ds-caption mb-6">
            현재 선택: <strong>{getDifficulty(difficulty).name}</strong> · Draw{' '}
            <strong>{drawCount}</strong> 장씩
          </p>

          <DifficultyPicker value={difficulty} onChange={setDifficulty} />

          {/* Draw count 선택 — 난이도와 독립 */}
          <div className="mt-8">
            <Eyebrow>한 번에 뽑는 카드 수</Eyebrow>
            <h3 className="ds-display-sm mt-2 mb-3" style={{ fontSize: 18 }}>
              Draw 1 vs Draw 3
            </h3>
            <p className="ds-caption mb-4">
              난이도와 별개로 선택할 수 있습니다. 선택은 다음 게임에도 기억됩니다.
            </p>
            <div className="flex gap-3 flex-wrap">
              <DrawOption
                value={1}
                selected={drawCount === 1}
                onSelect={() => setDrawCount(1)}
                title="Draw 1 · 1장씩"
                tagline="한 번에 한 장씩 뽑기. 모든 카드를 차례대로 볼 수 있어 가장 쉽습니다."
              />
              <DrawOption
                value={3}
                selected={drawCount === 3}
                onSelect={() => setDrawCount(3)}
                title="Draw 3 · 3장씩"
                tagline="한 번에 세 장 뽑고 맨 위 카드만 사용 가능. 전통 클론다이크 방식."
              />
            </div>
          </div>

          <div className="mt-8 flex justify-end">
            <Button variant="primary" onClick={handleStartNormal}>
              새 게임 시작
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}


function DrawOption({
  selected,
  onSelect,
  title,
  tagline,
}: {
  value: 1 | 3;
  selected: boolean;
  onSelect: () => void;
  title: string;
  tagline: string;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`ds-choice-card ${selected ? 'ds-choice-card--selected' : ''}`}
      style={{ flex: '1 1 240px', maxWidth: 360 }}
    >
      {selected && <span className="ds-choice-card__badge">선택됨</span>}
      <div className="ds-choice-card__title">{title}</div>
      <div className="ds-caption">{tagline}</div>
    </button>
  );
}
