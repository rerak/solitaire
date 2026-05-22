/**
 * 데스크탑 펫 "냥봇" — 옆모습 길쭉이 고양이.
 *
 * 평소엔 화면 하단을 좌우로 걸어다님. 4개 다리가 트로트(대각선) 사이클로 움직이고
 * 꼬리는 살랑살랑. 키보드 입력 시 앞발이 살짝 더 들림, 클릭 시 통통, 게임 이벤트
 * (`window.dispatchEvent(new CustomEvent('pet:cheer'))` 등) 에 cheer/sad/dance/look.
 *
 * SVG 는 기본 오른쪽을 향해 그려진다 (얼굴이 우측). 좌측으로 걸을 때는
 * 컨테이너 `scaleX(-1)` 로 통째로 좌우 반전.
 *
 * 레이어 구조:
 *   .ds-pet       (위치: fixed bottom, left 가 JS 로 매 프레임 set)
 *   └ .ds-pet__face  (방향: scaleX)
 *      └ .ds-pet__body  (모드별 애니메이션: walk/cheer/sad/dance/look)
 *         └ <svg>       (그림)
 */
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthContext';

type PetMode = 'walk' | 'pause' | 'cheer' | 'sad' | 'dance' | 'look';

const WALK_SPEED = 55; // px/sec
const PAUSE_MIN_MS = 1200;
const PAUSE_MAX_MS = 3600;
const REACTION_DURATIONS: Record<PetMode, number> = {
  cheer: 2000,
  sad: 2200,
  dance: 1400,
  look: 1500,
  walk: 0,
  pause: 0,
};
const MARGIN = 80;
const BLINK_MIN_MS = 3500;
const BLINK_MAX_MS = 8000;
const EYE_RANGE_PX = 2;

export function Pet() {
  const { user } = useAuth();
  const containerRef = useRef<HTMLDivElement>(null);
  const pupilRef = useRef<SVGEllipseElement>(null);

  const [mode, setMode] = useState<PetMode>('walk');
  const [tapping, setTapping] = useState(false);
  const [blinking, setBlinking] = useState(false);
  // facing 1 = 그대로 (얼굴이 오른쪽), -1 = 좌우 반전 (얼굴이 왼쪽)
  const [facing, setFacing] = useState<1 | -1>(1);
  const xRef = useRef<number>(typeof window === 'undefined' ? 100 : window.innerWidth / 2);
  const [x, setX] = useState(xRef.current);

  // ===== 걷기 / 일시정지 상태머신 =====
  useEffect(() => {
    let raf = 0;
    let lastT = performance.now();
    let pauseUntil = 0;
    let targetX = xRef.current;

    function pickNewTarget() {
      const vw = window.innerWidth;
      const min = MARGIN;
      const max = vw - MARGIN;
      let candidate = min + Math.random() * (max - min);
      if (Math.abs(candidate - xRef.current) < 120) {
        candidate = candidate < vw / 2 ? max - 80 : min + 80;
      }
      targetX = candidate;
      // 오른쪽으로 가면 facing=1 (그대로 — SVG 가 우향), 왼쪽이면 -1 (반전)
      setFacing(targetX > xRef.current ? 1 : -1);
    }

    pickNewTarget();

    function tick(t: number) {
      const dt = Math.min(0.05, (t - lastT) / 1000);
      lastT = t;

      if (mode === 'walk') {
        const dir = Math.sign(targetX - xRef.current);
        xRef.current += WALK_SPEED * dt * dir;
        if (Math.abs(xRef.current - targetX) < 4 || dir === 0) {
          xRef.current = targetX;
          pauseUntil = t + PAUSE_MIN_MS + Math.random() * (PAUSE_MAX_MS - PAUSE_MIN_MS);
          setMode('pause');
        }
        setX(xRef.current);
      } else if (mode === 'pause') {
        if (t >= pauseUntil) {
          pickNewTarget();
          setMode('walk');
        }
      }

      const vw = window.innerWidth;
      if (xRef.current < MARGIN / 2) {
        xRef.current = MARGIN / 2;
        setX(xRef.current);
      } else if (xRef.current > vw - MARGIN / 2) {
        xRef.current = vw - MARGIN / 2;
        setX(xRef.current);
      }
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode]);

  // ===== 동공 마우스 추적 (단일 눈) =====
  useEffect(() => {
    let raf = 0;
    let mx = window.innerWidth / 2;
    let my = window.innerHeight / 2;
    function onMove(e: MouseEvent) {
      mx = e.clientX;
      my = e.clientY;
    }
    function loop() {
      const el = containerRef.current;
      if (el && pupilRef.current) {
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const dx = mx - cx;
        const dy = my - cy;
        const d = Math.hypot(dx, dy) || 1;
        // 좌우 반전 상태일 땐 x 도 반전 — SVG 가 거울된 상태이므로 동공 이동 방향도 보정
        const sx = facing;
        const tx = (dx / d) * Math.min(EYE_RANGE_PX, d * 0.012) * sx;
        const ty = (dy / d) * Math.min(EYE_RANGE_PX, d * 0.012);
        pupilRef.current.setAttribute('transform', `translate(${tx} ${ty})`);
      }
      raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);
    window.addEventListener('mousemove', onMove);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('mousemove', onMove);
    };
  }, [facing]);

  // ===== 키보드 두드림 =====
  useEffect(() => {
    let timer = 0;
    function onKey(e: KeyboardEvent) {
      if (e.repeat) return;
      setTapping(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setTapping(false), 240);
    }
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(timer);
    };
  }, []);

  // ===== 깜빡임 =====
  useEffect(() => {
    let timer = 0;
    function schedule() {
      const delay = BLINK_MIN_MS + Math.random() * (BLINK_MAX_MS - BLINK_MIN_MS);
      timer = window.setTimeout(() => {
        setBlinking(true);
        window.setTimeout(() => {
          setBlinking(false);
          schedule();
        }, 160);
      }, delay);
    }
    schedule();
    return () => window.clearTimeout(timer);
  }, []);

  // ===== 게임 이벤트 수신 =====
  useEffect(() => {
    let revertTimer = 0;
    function handle(reactionMode: PetMode) {
      setMode(reactionMode);
      window.clearTimeout(revertTimer);
      revertTimer = window.setTimeout(() => setMode('walk'), REACTION_DURATIONS[reactionMode]);
    }
    const handlers: Record<string, () => void> = {
      'pet:cheer': () => handle('cheer'),
      'pet:sad': () => handle('sad'),
      'pet:dance': () => handle('dance'),
      'pet:look': () => handle('look'),
    };
    Object.entries(handlers).forEach(([k, fn]) =>
      window.addEventListener(k, fn as EventListener),
    );
    return () => {
      Object.entries(handlers).forEach(([k, fn]) =>
        window.removeEventListener(k, fn as EventListener),
      );
      window.clearTimeout(revertTimer);
    };
  }, []);

  const level = user?.progression?.level ?? 1;
  const accessory: 'none' | 'wizard' | 'crown' = level >= 10 ? 'crown' : level >= 5 ? 'wizard' : 'none';

  return (
    <div
      ref={containerRef}
      className="ds-pet"
      style={{ left: x }}
      aria-hidden="true"
      title={`Lv ${level} 냥봇`}
    >
      <div className="ds-pet__face" style={{ transform: `scaleX(${facing})` }}>
        <div
          className={[
            'ds-pet__body',
            tapping ? 'ds-pet__body--tap' : '',
            blinking ? 'ds-pet__body--blink' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          data-mode={mode}
        >
          {/* viewBox 110x70 — 길쭉한 옆모습 고양이 (얼굴이 우측) */}
          <svg viewBox="0 0 110 70" width="110" height="70" className="ds-pet__svg">
            {/* === 뒷쪽 다리들 (몸 뒤에 있어 살짝 어두운 톤) === */}
            <g className="ds-pet__legs-back">
              {/* 뒷-원거리 다리 (뒷다리 - 안 보이는 쪽) */}
              <rect
                className="ds-pet__leg ds-pet__leg--rear-far"
                x="24"
                y="46"
                width="6"
                height="14"
                rx="3"
                fill="#fde68a"
                stroke="#7c2d12"
                strokeWidth="1.2"
              />
              {/* 앞-원거리 다리 (앞다리 - 안 보이는 쪽) */}
              <rect
                className="ds-pet__leg ds-pet__leg--front-far"
                x="68"
                y="46"
                width="6"
                height="14"
                rx="3"
                fill="#fde68a"
                stroke="#7c2d12"
                strokeWidth="1.2"
              />
            </g>

            {/* === 꼬리 — 몸 뒤쪽 (왼쪽) 에서 시작해 위로 살짝 들림 === */}
            <path
              className="ds-pet__tail"
              d="M18 38 Q4 30 8 14 Q9 6 16 4"
              stroke="#7c2d12"
              strokeWidth="4.5"
              strokeLinecap="round"
              fill="none"
            />

            {/* === 몸통 === */}
            <ellipse
              cx="48"
              cy="40"
              rx="32"
              ry="13"
              fill="#fef3c7"
              stroke="#7c2d12"
              strokeWidth="1.5"
            />
            {/* 배 (밝은 톤) */}
            <ellipse cx="48" cy="46" rx="26" ry="6" fill="#ffffff" opacity="0.45" />
            {/* 등 줄무늬 — 살짝 보이는 tabby 패턴 */}
            <path
              d="M28 30 Q32 28 36 30"
              stroke="#92400e"
              strokeWidth="1.2"
              fill="none"
              strokeLinecap="round"
              opacity="0.6"
            />
            <path
              d="M40 28 Q44 26 48 28"
              stroke="#92400e"
              strokeWidth="1.2"
              fill="none"
              strokeLinecap="round"
              opacity="0.6"
            />
            <path
              d="M54 28 Q58 26 62 28"
              stroke="#92400e"
              strokeWidth="1.2"
              fill="none"
              strokeLinecap="round"
              opacity="0.6"
            />

            {/* === 앞쪽 다리들 (몸 앞) === */}
            <g className="ds-pet__legs-front">
              {/* 뒷-근거리 다리 */}
              <rect
                className="ds-pet__leg ds-pet__leg--rear-near"
                x="30"
                y="48"
                width="6.5"
                height="14"
                rx="3"
                fill="#fef3c7"
                stroke="#7c2d12"
                strokeWidth="1.4"
              />
              {/* 앞-근거리 다리 */}
              <rect
                className="ds-pet__leg ds-pet__leg--front-near"
                x="74"
                y="48"
                width="6.5"
                height="14"
                rx="3"
                fill="#fef3c7"
                stroke="#7c2d12"
                strokeWidth="1.4"
              />
            </g>

            {/* === 머리 (오른쪽) === */}
            <g className="ds-pet__head">
              <circle cx="86" cy="32" r="13" fill="#fef3c7" stroke="#7c2d12" strokeWidth="1.5" />
              {/* 귀: 두 개 — 가까운 귀 + 먼 귀 */}
              <path
                d="M80 20 L78 8 L86 18 Z"
                fill="#fef3c7"
                stroke="#7c2d12"
                strokeWidth="1.5"
              />
              <path
                d="M91 18 L93 6 L98 20 Z"
                fill="#fef3c7"
                stroke="#7c2d12"
                strokeWidth="1.5"
              />
              {/* 귀 안쪽 분홍 */}
              <path d="M81 18 L80 12 L84 17 Z" fill="#f9a8d4" />
              <path d="M92 17 L94 11 L96 18 Z" fill="#f9a8d4" />
              {/* 눈 (한쪽만 보임 — 옆모습이므로) */}
              <ellipse
                cx="92"
                cy="30"
                rx="3.2"
                ry="3.8"
                fill="#ffffff"
                stroke="#7c2d12"
                strokeWidth="1"
              />
              {/* 동공 */}
              <ellipse ref={pupilRef} cx="93" cy="30" rx="1.6" ry="2.8" fill="#0c0a1a" />
              {/* 하이라이트 */}
              <ellipse cx="93.6" cy="29" rx="0.6" ry="0.9" fill="#ffffff" />
              {/* 눈꺼풀 (깜빡임) */}
              <g className="ds-pet__lid">
                <rect x="88.5" y="26" width="7" height="8" fill="#fef3c7" />
                <line
                  x1="89"
                  y1="30"
                  x2="95"
                  y2="30"
                  stroke="#7c2d12"
                  strokeWidth="1.1"
                  strokeLinecap="round"
                />
              </g>
              {/* 코 */}
              <path d="M99 34 L97 36 L101 36 Z" fill="#f472b6" stroke="#7c2d12" strokeWidth="0.6" />
              {/* 입 */}
              <path
                className="ds-pet__mouth"
                d="M99 37 Q100 39 102 37 M99 37 Q98 39 96 37"
                stroke="#7c2d12"
                fill="none"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
              {/* 수염 */}
              <line x1="100" y1="35" x2="108" y2="33" stroke="#7c2d12" strokeWidth="0.7" strokeLinecap="round" />
              <line x1="100" y1="36" x2="108" y2="37" stroke="#7c2d12" strokeWidth="0.7" strokeLinecap="round" />
              <line x1="100" y1="37" x2="108" y2="40" stroke="#7c2d12" strokeWidth="0.7" strokeLinecap="round" />

              {/* 액세서리 — 머리 위 */}
              {accessory === 'wizard' && (
                <g className="ds-pet__hat">
                  <path
                    d="M76 18 L86 -4 L98 18 Z"
                    fill="#a855f7"
                    stroke="#5b21b6"
                    strokeWidth="1.5"
                  />
                  <circle cx="82" cy="6" r="1.2" fill="#fde047" />
                  <circle cx="91" cy="2" r="1" fill="#22d3ee" />
                  <circle cx="86" cy="-1" r="0.9" fill="#f472b6" />
                  <ellipse cx="86" cy="19" rx="13" ry="2.5" fill="#a855f7" stroke="#5b21b6" strokeWidth="1.5" />
                </g>
              )}
              {accessory === 'crown' && (
                <g className="ds-pet__hat">
                  <path
                    d="M75 14 L78 4 L83 12 L86 0 L89 12 L94 4 L97 14 Z"
                    fill="#fbbf24"
                    stroke="#92400e"
                    strokeWidth="1.5"
                  />
                  <rect x="75" y="14" width="22" height="4" fill="#fbbf24" stroke="#92400e" strokeWidth="1.5" />
                  <circle cx="86" cy="16" r="1.1" fill="#dc2626" />
                  <circle cx="79" cy="16" r="0.9" fill="#22d3ee" />
                  <circle cx="93" cy="16" r="0.9" fill="#22d3ee" />
                </g>
              )}
            </g>

            {/* === 이모트 (모드별) === */}
            <text className="ds-pet__emote ds-pet__emote--cheer" x="86" y="-2" textAnchor="middle" fontSize="14">
              ✨
            </text>
            <text className="ds-pet__emote ds-pet__emote--sad" x="100" y="22" textAnchor="middle" fontSize="13">
              💧
            </text>
            <text className="ds-pet__emote ds-pet__emote--look" x="86" y="-2" textAnchor="middle" fontSize="14">
              ?
            </text>
            <text className="ds-pet__emote ds-pet__emote--dance" x="86" y="-2" textAnchor="middle" fontSize="14">
              ♪
            </text>
          </svg>
        </div>
      </div>
    </div>
  );
}
