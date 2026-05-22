/**
 * 게임 허브 전용 동적 배경.
 *
 * 우주 정거장 / 아케이드 룸 분위기:
 *  - 어두운 보라/검정 그라데이션 하늘
 *  - 위/아래 모서리에서 발광하는 네온 오브
 *  - 무수한 별이 깜빡임 (랜덤 위치/딜레이)
 *  - 컬러 sparkle 들이 위→아래로 천천히 흘러내림
 *  - 아래쪽엔 원근감 있는 네온 그리드 바닥 (게임룸의 플로어)
 *
 * 모든 애니메이션은 CSS keyframes 라 메인 스레드 부담 최소.
 * `prefers-reduced-motion` 시 자동으로 정적 그라데이션만 남김 (index.css 참고).
 */
import { useMemo } from 'react';

const STAR_COUNT = 90;
const SPARKLE_COUNT = 14;
const SPARKLE_COLORS = ['#22d3ee', '#a855f7', '#fb923c', '#f472b6', '#facc15'];

type Star = {
  left: number;
  top: number;
  size: number;
  delay: number;
  duration: number;
};

type Sparkle = {
  left: number;
  color: string;
  delay: number;
  duration: number;
  size: number;
};

function randomStars(): Star[] {
  return Array.from({ length: STAR_COUNT }, () => ({
    left: Math.random() * 100,
    top: Math.random() * 100,
    size: Math.random() * 1.8 + 0.7,
    delay: Math.random() * 4,
    duration: 2.2 + Math.random() * 3.8,
  }));
}

function randomSparkles(): Sparkle[] {
  return Array.from({ length: SPARKLE_COUNT }, (_, i) => ({
    left: Math.random() * 100,
    color: SPARKLE_COLORS[i % SPARKLE_COLORS.length],
    delay: Math.random() * 14,
    duration: 14 + Math.random() * 12,
    size: 10 + Math.random() * 10,
  }));
}

export function GameHubBackground() {
  // useMemo 로 한 번만 랜덤 생성 — 매 리렌더마다 별 위치 흔들리지 않게.
  const stars = useMemo(randomStars, []);
  const sparkles = useMemo(randomSparkles, []);

  return (
    <div className="ds-hub-bg" aria-hidden="true">
      <div className="ds-hub-bg__sky" />
      <div className="ds-hub-bg__orb ds-hub-bg__orb--tr" />
      <div className="ds-hub-bg__orb ds-hub-bg__orb--bl" />
      <div className="ds-hub-bg__orb ds-hub-bg__orb--mid" />

      {stars.map((s, i) => (
        <span
          key={i}
          className="ds-hub-bg__star"
          style={{
            left: `${s.left}%`,
            top: `${s.top}%`,
            width: `${s.size}px`,
            height: `${s.size}px`,
            animationDuration: `${s.duration}s`,
            animationDelay: `${s.delay}s`,
          }}
        />
      ))}

      {sparkles.map((s, i) => (
        <span
          key={`sp-${i}`}
          className="ds-hub-bg__sparkle"
          style={{
            left: `${s.left}%`,
            color: s.color,
            fontSize: `${s.size}px`,
            animationDuration: `${s.duration}s`,
            animationDelay: `${s.delay}s`,
          }}
        >
          ✦
        </span>
      ))}

      <div className="ds-hub-bg__grid" />
      <div className="ds-hub-bg__scanlines" />
    </div>
  );
}
