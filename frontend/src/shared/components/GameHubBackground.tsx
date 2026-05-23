/**
 * 동적 우주 배경 — 활성 테마별 고유 레이아웃 + 마우스 패럴랙스.
 *
 * 다섯 가지 변형:
 *  - nebula: 보라/시안 성운 + 떠다니는 소행성 (기본 다층 우주)
 *  - sunset: 거대한 태양 + 지평선 글로우 + 가끔 떨어지는 별똥별
 *  - aurora: 위에서 흐르는 오로라 커튼 + 차분한 그리드
 *  - plasma: 다수의 행성 + 전기 아크 + 스캐닝 빔 (강렬)
 *  - dawn (라이트): 떠 있는 구름 + 부드러운 태양 (별/그리드 거의 없음)
 *
 * 공통:
 *  - 마우스 패럴랙스 (요소마다 다른 깊이값)
 *  - 정거장 창틀 모서리 브래킷
 */
import { useEffect, useMemo, useRef, useState } from 'react';

type Variant = 'nebula' | 'sunset' | 'aurora' | 'plasma' | 'dawn';

const VARIANT_FROM_THEME: Record<string, Variant> = {
  'space-nebula': 'nebula',
  'space-sunset': 'sunset',
  'space-aurora': 'aurora',
  'space-plasma': 'plasma',
  'space-dawn': 'dawn',
  // 상점 잠금해제 테마 — 배경 분위기 매핑
  theme_sakura: 'dawn', // 밝은 파스텔 → 부드러운 태양 + 구름
  theme_midnight: 'nebula', // 깊고 어두운 톤 → 차분한 우주
  theme_ocean: 'aurora', // 흐르는 빛 띠 (오로라) 가 심해 흐름과 어울림
};

function useThemeId(): string {
  const [id, setId] = useState(
    () => document.documentElement.dataset.theme ?? 'space-nebula',
  );
  useEffect(() => {
    const observer = new MutationObserver(() => {
      setId(document.documentElement.dataset.theme ?? 'space-nebula');
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);
  return id;
}

const STAR_COUNT = 90;
const SPARKLE_COLORS = ['#22d3ee', '#a855f7', '#fb923c', '#f472b6', '#facc15'];

function randomStars(count: number) {
  return Array.from({ length: count }, () => ({
    left: Math.random() * 100,
    top: Math.random() * 100,
    size: Math.random() * 1.8 + 0.7,
    delay: Math.random() * 4,
    duration: 2.2 + Math.random() * 3.8,
    /** 패럴랙스 깊이 (0~1, 1=가까이=많이 움직임) */
    depth: 0.2 + Math.random() * 0.6,
  }));
}

function randomSparkles(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    left: Math.random() * 100,
    color: SPARKLE_COLORS[i % SPARKLE_COLORS.length],
    delay: Math.random() * 14,
    duration: 14 + Math.random() * 12,
    size: 10 + Math.random() * 10,
  }));
}

function randomAsteroids(count: number) {
  return Array.from({ length: count }, () => ({
    top: Math.random() * 90,
    size: 30 + Math.random() * 50,
    duration: 60 + Math.random() * 60, // 매우 느린 가로 드리프트
    delay: Math.random() * 60,
    direction: Math.random() < 0.5 ? 'ltr' : 'rtl',
  }));
}

function randomShootingStars(count: number) {
  return Array.from({ length: count }, () => ({
    top: Math.random() * 70,
    delay: Math.random() * 12,
    duration: 1.2 + Math.random() * 0.8,
    cycle: 8 + Math.random() * 10, // 다음 발사까지 대기 시간
  }));
}

function randomClouds(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    top: 10 + ((i * 17) % 60),
    duration: 80 + Math.random() * 80,
    delay: Math.random() * 80,
    scale: 0.6 + Math.random() * 0.8,
  }));
}

export function GameHubBackground() {
  const themeId = useThemeId();
  const variant: Variant = VARIANT_FROM_THEME[themeId] ?? 'nebula';
  const containerRef = useRef<HTMLDivElement>(null);

  // 마우스 패럴랙스 — CSS 변수 --px, --py 에 -1..1 값 설정.
  // requestAnimationFrame 으로 throttling 해 layout/paint 부담 최소화.
  useEffect(() => {
    let raf = 0;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;

    function onMove(e: MouseEvent) {
      targetX = (e.clientX / window.innerWidth) * 2 - 1;
      targetY = (e.clientY / window.innerHeight) * 2 - 1;
    }
    function tick() {
      // 부드러운 추적 (ease)
      currentX += (targetX - currentX) * 0.06;
      currentY += (targetY - currentY) * 0.06;
      const el = containerRef.current;
      if (el) {
        el.style.setProperty('--px', currentX.toFixed(4));
        el.style.setProperty('--py', currentY.toFixed(4));
      }
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    window.addEventListener('mousemove', onMove);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('mousemove', onMove);
    };
  }, []);

  // 변형별로 다른 별/스파클 수 — 메모이즈해 매 렌더마다 위치 재추첨 안 함
  const stars = useMemo(() => {
    const count = variant === 'dawn' ? 30 : variant === 'plasma' ? 110 : STAR_COUNT;
    return randomStars(count);
  }, [variant]);

  const sparkles = useMemo(
    () => randomSparkles(variant === 'plasma' ? 22 : variant === 'dawn' ? 6 : 14),
    [variant],
  );

  const asteroids = useMemo(
    () => (variant === 'nebula' ? randomAsteroids(5) : []),
    [variant],
  );

  const shootingStars = useMemo(
    () => (variant === 'sunset' ? randomShootingStars(3) : []),
    [variant],
  );

  const clouds = useMemo(
    () => (variant === 'dawn' ? randomClouds(5) : []),
    [variant],
  );

  return (
    <div
      ref={containerRef}
      className={`ds-hub-bg ds-hub-bg--${variant}`}
      aria-hidden="true"
    >
      <div className="ds-hub-bg__sky" />

      {/* === Variant-specific 메인 시각 요소 === */}
      {variant === 'nebula' && (
        <>
          <div className="ds-hub-bg__orb ds-hub-bg__orb--tr" data-depth="0.4" />
          <div className="ds-hub-bg__orb ds-hub-bg__orb--bl" data-depth="0.6" />
          <div className="ds-hub-bg__orb ds-hub-bg__orb--mid" data-depth="0.5" />
        </>
      )}

      {variant === 'sunset' && (
        <>
          {/* 거대한 태양 — 우측 중앙 */}
          <div className="ds-hub-bg__sun" data-depth="0.3" />
          {/* 지평선 글로우 */}
          <div className="ds-hub-bg__horizon" />
          {/* 보조 행성 */}
          <div className="ds-hub-bg__orb ds-hub-bg__orb--bl" data-depth="0.7" />
        </>
      )}

      {variant === 'aurora' && (
        <>
          {/* 오로라 커튼 — 위에서 흐르는 빛 띠 */}
          <div className="ds-hub-bg__aurora ds-hub-bg__aurora--1" />
          <div className="ds-hub-bg__aurora ds-hub-bg__aurora--2" />
          <div className="ds-hub-bg__orb ds-hub-bg__orb--bl" data-depth="0.6" />
        </>
      )}

      {variant === 'plasma' && (
        <>
          {/* 다수의 작은 행성 + 강렬한 글로우 */}
          <div className="ds-hub-bg__orb ds-hub-bg__orb--tr" data-depth="0.4" />
          <div className="ds-hub-bg__orb ds-hub-bg__orb--bl" data-depth="0.6" />
          <div className="ds-hub-bg__orb ds-hub-bg__orb--mid" data-depth="0.5" />
          <div className="ds-hub-bg__orb ds-hub-bg__orb--tl" data-depth="0.35" />
          <div className="ds-hub-bg__orb ds-hub-bg__orb--br" data-depth="0.55" />
          {/* 가로 스캐닝 빔 */}
          <div className="ds-hub-bg__scan-beam" />
        </>
      )}

      {variant === 'dawn' && (
        <>
          {/* 부드러운 태양 — 좌상 */}
          <div className="ds-hub-bg__soft-sun" data-depth="0.2" />
          {/* 떠 있는 구름들 */}
          {clouds.map((c, i) => (
            <span
              key={`cloud-${i}`}
              className="ds-hub-bg__cloud"
              data-depth="0.5"
              style={{
                top: `${c.top}%`,
                animationDuration: `${c.duration}s`,
                animationDelay: `-${c.delay}s`,
                transform: `scale(${c.scale})`,
              }}
            />
          ))}
        </>
      )}

      {/* === 별 (별빛 트윙클) === */}
      {stars.map((s, i) => (
        <span
          key={`star-${i}`}
          className="ds-hub-bg__star"
          data-depth={s.depth}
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

      {/* === Sparkles === */}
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

      {/* === 소행성 (Nebula 전용) === */}
      {asteroids.map((a, i) => (
        <span
          key={`ast-${i}`}
          className={`ds-hub-bg__asteroid ds-hub-bg__asteroid--${a.direction}`}
          data-depth="0.4"
          style={{
            top: `${a.top}%`,
            width: `${a.size}px`,
            height: `${a.size}px`,
            animationDuration: `${a.duration}s`,
            animationDelay: `-${a.delay}s`,
          }}
        />
      ))}

      {/* === 별똥별 (Sunset 전용) === */}
      {shootingStars.map((sh, i) => (
        <span
          key={`shoot-${i}`}
          className="ds-hub-bg__shooting"
          style={{
            top: `${sh.top}%`,
            animationDuration: `${sh.cycle}s`,
            animationDelay: `${sh.delay}s`,
          }}
        />
      ))}

      {/* === 그리드 (dawn 은 없음) === */}
      {variant !== 'dawn' && <div className="ds-hub-bg__grid" />}

      {/* === 스캔라인 + 정거장 창틀 (모든 테마 공통) === */}
      <div className="ds-hub-bg__scanlines" />
      <div className="ds-hub-bg__frame" />
    </div>
  );
}
