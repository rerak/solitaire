import { useEffect, useState } from 'react';
import { fetchAchievements, type AchievementsResponse } from '../api/achievements';
import { ApiError } from '../api/client';
import { Eyebrow } from './Badge';
import { PageHeader } from './PageHeader';

const GROUP_LABEL: Record<string, string> = {
  wins: '솔리테어 — 누적 승수',
  streaks: '솔리테어 — 연승',
  speed: '솔리테어 — 스피드',
  difficulty: '솔리테어 — 난이도',
  daily: '솔리테어 — 일일 챌린지',
  tetris: '테트리스',
  general: '기타',
};

export function AchievementsPage() {
  const [data, setData] = useState<AchievementsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchAchievements()
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : '불러오기 실패'));
  }, []);

  // 그룹별로 묶기 (서버가 이미 정렬해줌)
  const grouped = data
    ? data.achievements.reduce<Record<string, typeof data.achievements>>((acc, a) => {
        (acc[a.group] ||= []).push(a);
        return acc;
      }, {})
    : null;

  return (
    <div className="ds-page">
      <div className="ds-page__inner">
        <PageHeader
          eyebrow={data ? `${data.unlocked_count} / ${data.total_count} 잠금 해제` : '도전과제'}
          title="도전과제"
        />

        {error && <div className="ds-field-error">{error}</div>}
        {!data && !error && <div className="ds-caption">불러오는 중…</div>}

        {grouped &&
          Object.entries(grouped).map(([group, items]) => (
            <section key={group} className="ds-section">
              <Eyebrow>{GROUP_LABEL[group] ?? group}</Eyebrow>
              <h2 className="ds-display-sm mt-2 mb-4">{GROUP_LABEL[group] ?? group}</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((a) => (
                  <div
                    key={a.code}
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
                ))}
              </div>
            </section>
          ))}
      </div>
    </div>
  );
}
