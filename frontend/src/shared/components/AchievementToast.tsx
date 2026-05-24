/**
 * 도전과제 해금 토스트 — 큐에 쌓인 도전과제를 한 번에 하나씩 노출.
 *
 * 동작:
 *  - 큐의 첫 항목을 화면 우상단(LevelUpToast 와 충돌 X)에 5초간 표시
 *  - 5초 후 자동 dismiss → 다음 항목 노출
 *  - 클릭하면 즉시 dismiss
 *  - 첫 등장 시 sparkle FX + levelUp SFX
 */
import { useEffect } from 'react';
import { useAuth } from '../auth/AuthContext';
import { triggerFx } from '../fx/effectsBus';
import { playSfx } from '../fx/sound';

const VISIBLE_MS = 5000;

export function AchievementToast() {
  const { unlockQueue, dismissUnlock } = useAuth();
  const current = unlockQueue[0] ?? null;

  useEffect(() => {
    if (!current) return;
    playSfx('levelUp');
    // 화면 우상단 근처에서 sparkle (대략 좌표 — 정확한 픽셀 매칭은 과함)
    if (typeof window !== 'undefined') {
      triggerFx('sparkle', {
        x: window.innerWidth - 120,
        y: 80,
        color: '#fde047',
        count: 10,
      });
    }
    const id = window.setTimeout(() => dismissUnlock(current.code), VISIBLE_MS);
    return () => window.clearTimeout(id);
  }, [current, dismissUnlock]);

  if (!current) return null;

  const remaining = unlockQueue.length - 1;

  return (
    <button
      type="button"
      onClick={() => dismissUnlock(current.code)}
      className="ds-achievement-toast"
      role="status"
      aria-live="polite"
      title="클릭해서 닫기"
    >
      <div className="ds-achievement-toast__icon" aria-hidden>
        ⭐
      </div>
      <div className="ds-achievement-toast__body">
        <div className="ds-achievement-toast__eyebrow">도전과제 해금</div>
        <div className="ds-achievement-toast__title">{current.name}</div>
        <div className="ds-achievement-toast__desc">{current.description}</div>
        {remaining > 0 && (
          <div className="ds-achievement-toast__queue">+ {remaining}개 더</div>
        )}
      </div>
    </button>
  );
}
