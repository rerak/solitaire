/**
 * 첫 로그인/가입 후 한 번만 노출되는 5단계 환영 가이드.
 *
 * - localStorage `rerak-onboarding-v1-seen` 키로 1회만 자동 노출
 * - Settings 페이지에서 '온보딩 다시 보기' 로 강제 재표시 가능 (in-memory)
 * - 각 단계 카드: 이모지 + 제목 + 짧은 설명. '다음' / '건너뛰기' / 마지막엔 '시작하기'
 *
 * 버전 키(v1) 를 올리면 모든 사용자에게 새 온보딩을 다시 노출할 수 있다.
 */
import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';

const LS_KEY = 'rerak-onboarding-v1-seen';

type Step = {
  emoji: string;
  accent: string;
  title: string;
  body: string;
};

const STEPS: Step[] = [
  {
    emoji: '🎮',
    accent: '#22d3ee',
    title: 'Rerak Game Land 에 오신 걸 환영해요',
    body:
      '솔리테어 · 테트리스 · 2048 · 지뢰찾기 · 스도쿠 등 10가지 게임을 한 곳에서. 짧게 한 판도, 깊이 빠지는 판도 마음대로 골라보세요.',
  },
  {
    emoji: '🗺️',
    accent: '#fde047',
    title: '그림을 누르면 바로 시작',
    body:
      '첫 화면에서 게임 10개를 한눈에 보고 골라요. 규칙이 궁금하면 게임 화면 오른쪽 위 물음표를 누르세요. "광장"으로 바꾸면 캐릭터를 움직여 들어갈 수도 있어요.',
  },
  {
    emoji: '🎯',
    accent: '#f97316',
    title: '일일 미션 + 도전과제',
    body:
      '매일 자정에 리셋되는 게임별 미션을 깨고 XP/코인을 모으세요. 누적 80개 가까운 도전과제도 자동으로 추적됩니다 — 해금되면 우상단에 토스트가 떠요.',
  },
  {
    emoji: '👥',
    accent: '#ec4899',
    title: '친구와 함께 — 대전 · 관전 · 방문',
    body:
      '친구를 추가해 테트리스 1:1 대전에 초대하거나 윷놀이를 즐기세요. 친구 방을 방문해 방명록도 남기고, 진행 중인 대전은 코드로 관전할 수도 있어요.',
  },
  {
    emoji: '🏆',
    accent: '#a855f7',
    title: '리더보드 + 시즌',
    body:
      '게임별 글로벌·친구 리더보드와 주간/월간 시즌 랭킹이 있어요. 점수·승률·연승까지 — 한 판 끝낼 때마다 자동으로 반영됩니다. 준비됐나요?',
  },
];

export function OnboardingModal() {
  const { user, loading } = useAuth();
  const [step, setStep] = useState(0);
  /** 표시 여부 — 자동 노출 또는 강제 replay 시 true. */
  const [open, setOpen] = useState(false);
  /** 자동 노출 1회 체크. 같은 세션 내 user 변경에 다시 안 뜨도록. */
  const [autoChecked, setAutoChecked] = useState(false);

  // 자동 노출 — 로그인 완료 + 첫 노출 시.
  useEffect(() => {
    if (loading || !user || autoChecked) return;
    setAutoChecked(true);
    try {
      if (localStorage.getItem(LS_KEY) !== 'true') {
        setOpen(true);
        setStep(0);
      }
    } catch {
      // localStorage 접근 실패 — 그냥 안 보여줌.
    }
  }, [user, loading, autoChecked]);

  // 외부에서 강제 재표시 — `window.dispatchEvent(new Event('rerak:replay-onboarding'))`.
  // SettingsPage 가 이 이벤트를 발사한다.
  useEffect(() => {
    function onReplay() {
      setStep(0);
      setOpen(true);
    }
    window.addEventListener('rerak:replay-onboarding', onReplay);
    return () => window.removeEventListener('rerak:replay-onboarding', onReplay);
  }, []);

  if (!open) return null;

  const isLast = step === STEPS.length - 1;
  const cur = STEPS[step];

  function dismiss() {
    setOpen(false);
    try {
      localStorage.setItem(LS_KEY, 'true');
    } catch {
      // ignore
    }
  }

  return (
    <div
      className="ds-onboarding-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ds-onboarding-title"
      onClick={(e) => {
        // 백드롭 클릭은 dismiss 하지 않음 — 실수 방지. 명시 버튼만 닫게.
        e.stopPropagation();
      }}
    >
      <div className="ds-onboarding-card">
        <button
          type="button"
          className="ds-onboarding-card__skip"
          onClick={dismiss}
          aria-label="건너뛰기"
        >
          건너뛰기
        </button>

        <div
          className="ds-onboarding-card__emoji"
          style={{
            background: `radial-gradient(circle at center, ${cur.accent}33 0%, transparent 70%)`,
            color: cur.accent,
            textShadow: `0 0 24px ${cur.accent}`,
          }}
        >
          {cur.emoji}
        </div>

        <h2 id="ds-onboarding-title" className="ds-onboarding-card__title">
          {cur.title}
        </h2>
        <p className="ds-onboarding-card__body">{cur.body}</p>

        <div className="ds-onboarding-card__dots" aria-hidden>
          {STEPS.map((_, i) => (
            <span
              key={i}
              className={`ds-onboarding-card__dot${i === step ? ' ds-onboarding-card__dot--active' : ''}`}
              style={i === step ? { background: cur.accent } : undefined}
            />
          ))}
        </div>

        <div className="ds-onboarding-card__actions">
          {step > 0 && (
            <button
              type="button"
              className="ds-btn ds-btn--secondary"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              ← 이전
            </button>
          )}
          {!isLast ? (
            <button
              type="button"
              className="ds-btn ds-btn--primary"
              onClick={() => setStep((s) => s + 1)}
              style={{ background: cur.accent, borderColor: cur.accent }}
            >
              다음 →
            </button>
          ) : (
            <button
              type="button"
              className="ds-btn ds-btn--primary"
              onClick={dismiss}
              style={{ background: cur.accent, borderColor: cur.accent }}
            >
              🎮 시작하기
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Settings 페이지에서 호출해 온보딩을 다시 띄운다. */
export function replayOnboarding(): void {
  if (typeof window === 'undefined') return;
  // localStorage 키도 지워서 다음 로그인 시 다시 자동으로 뜨길 원하면…
  // 현재는 in-memory 만 재표시 — 키 유지.
  window.dispatchEvent(new Event('rerak:replay-onboarding'));
}
