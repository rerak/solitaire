/**
 * 데스크탑 펫 "냥봇" — 화면 하단을 천천히 걸어다니는 마스코트.
 *
 * 행동:
 *  - 기본: 좌→우, 우→좌로 천천히 걷다가 가끔 멈춰서 두리번거림
 *  - 키보드: 봉고캣 모션 (앞발 두드림)
 *  - 마우스 이동: 동공이 커서 방향 추적
 *  - 클릭: 통통 튀어오름
 *  - 게임 이벤트(`window.dispatchEvent(new CustomEvent('pet:cheer'))` 등):
 *      cheer: 환호 (점프 + 흔들)
 *      sad: 시무룩 (slouch)
 *      dance: 가볍게 흔들흔들
 *      look: 위 올려다봄 (윷 던질 때 등)
 *
 * 레이어:
 *  - .ds-pet         (위치 — fixed bottom, left 가 JS 로 바뀜)
 *  - .ds-pet__face   (방향 — scaleX 로 좌우 뒤집기)
 *  - .ds-pet__body   (애니메이션 — mode 별 다른 CSS animation)
 *  - <svg>           (그림 + 동공/눈꺼풀/모자 ref 조작)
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
const MARGIN = 80; // 화면 좌우 끝에서 최소 떨어질 거리
const BLINK_MIN_MS = 3500;
const BLINK_MAX_MS = 8000;
const EYE_RANGE_PX = 2.5;

export function Pet() {
  const { user } = useAuth();
  const containerRef = useRef<HTMLDivElement>(null);
  const pupilLRef = useRef<SVGEllipseElement>(null);
  const pupilRRef = useRef<SVGEllipseElement>(null);

  const [mode, setMode] = useState<PetMode>('walk');
  const [tapping, setTapping] = useState(false);
  const [blinking, setBlinking] = useState(false);
  const [facing, setFacing] = useState<1 | -1>(1);
  // x 는 setState 로 너무 자주 호출하지 않게 ref + useState pair.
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
      // 새 목표는 현재 위치에서 충분히 떨어진 곳
      let candidate = min + Math.random() * (max - min);
      if (Math.abs(candidate - xRef.current) < 120) {
        candidate = candidate < vw / 2 ? max - 80 : min + 80;
      }
      targetX = candidate;
      setFacing(targetX > xRef.current ? 1 : -1);
    }

    pickNewTarget();

    function tick(t: number) {
      const dt = Math.min(0.05, (t - lastT) / 1000);
      lastT = t;

      // 리액션 중에는 멈춤. 'walk'/'pause' 에서만 이동.
      const reacting =
        mode === 'cheer' || mode === 'sad' || mode === 'dance' || mode === 'look';

      if (mode === 'walk' && !reacting) {
        const dir = Math.sign(targetX - xRef.current);
        const step = WALK_SPEED * dt * dir;
        xRef.current += step;
        if (Math.abs(xRef.current - targetX) < 4 || dir === 0) {
          // 도착 → 잠깐 쉼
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
      // 화면 크기 변경 대응 — 위치가 viewport 밖이면 안쪽으로 끌어옴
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

  // ===== 동공 마우스 추적 =====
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
      if (el) {
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const dx = mx - cx;
        const dy = my - cy;
        const d = Math.hypot(dx, dy) || 1;
        const tx = (dx / d) * Math.min(EYE_RANGE_PX, d * 0.012);
        const ty = (dy / d) * Math.min(EYE_RANGE_PX, d * 0.012);
        if (pupilLRef.current) pupilLRef.current.setAttribute('transform', `translate(${tx} ${ty})`);
        if (pupilRRef.current) pupilRRef.current.setAttribute('transform', `translate(${tx} ${ty})`);
      }
      raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);
    window.addEventListener('mousemove', onMove);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('mousemove', onMove);
    };
  }, []);

  // ===== 키보드 두드림 =====
  useEffect(() => {
    let timer = 0;
    function onKey(e: KeyboardEvent) {
      if (e.repeat) return;
      setTapping(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setTapping(false), 220);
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
          <svg viewBox="0 0 80 100" width="80" height="100" className="ds-pet__svg">
            {/* Body */}
            <ellipse
              cx="40"
              cy="68"
              rx="20"
              ry="16"
              fill="#fef3c7"
              stroke="#7c2d12"
              strokeWidth="1.5"
            />
            {/* Tail — 살랑살랑 */}
            <path
              className="ds-pet__tail"
              d="M58 70 Q72 64 70 50 Q68 44 74 42"
              stroke="#7c2d12"
              strokeWidth="3"
              fill="none"
              strokeLinecap="round"
            />
            {/* Paws */}
            <g className="ds-pet__paws">
              <ellipse
                className="ds-pet__paw ds-pet__paw--l"
                cx="26"
                cy="76"
                rx="6"
                ry="3.5"
                fill="#fef3c7"
                stroke="#7c2d12"
                strokeWidth="1.5"
              />
              <ellipse
                className="ds-pet__paw ds-pet__paw--r"
                cx="54"
                cy="76"
                rx="6"
                ry="3.5"
                fill="#fef3c7"
                stroke="#7c2d12"
                strokeWidth="1.5"
              />
            </g>
            {/* Head — look 모드에서 살짝 위로 */}
            <g className="ds-pet__head">
              <circle cx="40" cy="32" r="22" fill="#fef3c7" stroke="#7c2d12" strokeWidth="1.5" />
              <path d="M22 20 L18 6 L34 14 Z" fill="#fef3c7" stroke="#7c2d12" strokeWidth="1.5" />
              <path d="M58 20 L62 6 L46 14 Z" fill="#fef3c7" stroke="#7c2d12" strokeWidth="1.5" />
              <path d="M24 17 L23 11 L30 15 Z" fill="#f9a8d4" />
              <path d="M56 17 L57 11 L50 15 Z" fill="#f9a8d4" />
              <line x1="14" y1="34" x2="24" y2="34" stroke="#7c2d12" strokeWidth="0.8" strokeLinecap="round" />
              <line x1="14" y1="38" x2="24" y2="38" stroke="#7c2d12" strokeWidth="0.8" strokeLinecap="round" />
              <line x1="56" y1="34" x2="66" y2="34" stroke="#7c2d12" strokeWidth="0.8" strokeLinecap="round" />
              <line x1="56" y1="38" x2="66" y2="38" stroke="#7c2d12" strokeWidth="0.8" strokeLinecap="round" />
              <ellipse cx="32" cy="32" rx="3" ry="4" fill="#ffffff" stroke="#7c2d12" strokeWidth="1" />
              <ellipse cx="48" cy="32" rx="3" ry="4" fill="#ffffff" stroke="#7c2d12" strokeWidth="1" />
              <ellipse ref={pupilLRef} cx="32" cy="32" rx="1.5" ry="2.5" fill="#0c0a1a" />
              <ellipse ref={pupilRRef} cx="48" cy="32" rx="1.5" ry="2.5" fill="#0c0a1a" />
              {/* Blink lids */}
              <g className="ds-pet__lids">
                <rect x="28" y="28" width="8" height="8" fill="#fef3c7" />
                <rect x="44" y="28" width="8" height="8" fill="#fef3c7" />
                <line
                  x1="29"
                  y1="32"
                  x2="35"
                  y2="32"
                  stroke="#7c2d12"
                  strokeWidth="1"
                  strokeLinecap="round"
                />
                <line
                  x1="45"
                  y1="32"
                  x2="51"
                  y2="32"
                  stroke="#7c2d12"
                  strokeWidth="1"
                  strokeLinecap="round"
                />
              </g>
              <path d="M40 40 L37 43 L43 43 Z" fill="#f472b6" stroke="#7c2d12" strokeWidth="0.8" />
              {/* Mouth — sad 모드에서 ︶ → ︵ 로 뒤집힘 (CSS 로 rotate) */}
              <path
                className="ds-pet__mouth"
                d="M36 46 Q40 49 44 46"
                stroke="#7c2d12"
                fill="none"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
              {/* Accessory */}
              {accessory === 'wizard' && (
                <g className="ds-pet__hat">
                  <path
                    d="M22 12 L40 -10 L58 12 Z"
                    fill="#a855f7"
                    stroke="#5b21b6"
                    strokeWidth="1.5"
                  />
                  <circle cx="32" cy="2" r="1.5" fill="#fde047" />
                  <circle cx="46" cy="-2" r="1.2" fill="#22d3ee" />
                  <circle cx="40" cy="-6" r="1" fill="#f472b6" />
                  <ellipse
                    cx="40"
                    cy="13"
                    rx="22"
                    ry="3"
                    fill="#a855f7"
                    stroke="#5b21b6"
                    strokeWidth="1.5"
                  />
                </g>
              )}
              {accessory === 'crown' && (
                <g className="ds-pet__hat">
                  <path
                    d="M20 8 L24 -2 L30 6 L34 -6 L40 4 L46 -6 L50 6 L56 -2 L60 8 Z"
                    fill="#fbbf24"
                    stroke="#92400e"
                    strokeWidth="1.5"
                  />
                  <rect
                    x="20"
                    y="8"
                    width="40"
                    height="5"
                    fill="#fbbf24"
                    stroke="#92400e"
                    strokeWidth="1.5"
                  />
                  <circle cx="40" cy="10" r="1.5" fill="#dc2626" />
                  <circle cx="28" cy="10" r="1" fill="#22d3ee" />
                  <circle cx="52" cy="10" r="1" fill="#22d3ee" />
                </g>
              )}
            </g>
            {/* Cheer 모드 — 머리 위 ✨ 텍스트 */}
            <text className="ds-pet__emote ds-pet__emote--cheer" x="40" y="-4" textAnchor="middle" fontSize="14">
              ✨
            </text>
            {/* Sad 모드 — 머리 위 ... */}
            <text className="ds-pet__emote ds-pet__emote--sad" x="56" y="14" textAnchor="middle" fontSize="14">
              💧
            </text>
            {/* Look — 위쪽 ? */}
            <text className="ds-pet__emote ds-pet__emote--look" x="56" y="14" textAnchor="middle" fontSize="14">
              ?
            </text>
          </svg>
        </div>
      </div>
    </div>
  );
}
