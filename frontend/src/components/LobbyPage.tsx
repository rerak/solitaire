import { useEffect, useState } from 'react';
import { fetchDailyChallenge, type DailyChallengePublic } from '../api/daily';
import { ApiError } from '../api/client';
import { DEFAULT_DIFFICULTY, type Difficulty, getDifficulty } from '../game/difficulty';
import { Button } from './Button';
import { DifficultyPicker } from './DifficultyPicker';
import { Eyebrow } from './Badge';
import { PageHeader } from './PageHeader';

type Props = {
  onStartGame: (opts: { difficulty: Difficulty; isDaily?: boolean; seed?: number; dailyDate?: string }) => void;
  onBackToHub?: () => void;
};

export function LobbyPage({ onStartGame, onBackToHub }: Props) {
  const [difficulty, setDifficulty] = useState<Difficulty>(DEFAULT_DIFFICULTY);
  const [daily, setDaily] = useState<DailyChallengePublic | null>(null);
  const [dailyError, setDailyError] = useState<string | null>(null);

  useEffect(() => {
    fetchDailyChallenge()
      .then(setDaily)
      .catch((e) => setDailyError(e instanceof ApiError ? e.message : '일일 챌린지를 불러오지 못했습니다.'));
  }, []);

  function handleStartNormal() {
    onStartGame({ difficulty });
  }

  function handleStartDaily() {
    if (!daily) return;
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
            현재 선택: <strong>{getDifficulty(difficulty).name}</strong>
          </p>

          <DifficultyPicker value={difficulty} onChange={setDifficulty} />

          <div className="mt-6 flex justify-end">
            <Button variant="primary" onClick={handleStartNormal}>
              새 게임 시작
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
