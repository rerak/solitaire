/**
 * 데스크탑 펫 — 정거장의 마스코트 고양이 "냥봇".
 *
 * 모든 인증 페이지에 항상 표시. 봉고캣 영감:
 *  - 키를 누르면 앞발이 아래로 내려와 두드리는 모션
 *  - 마우스 움직이면 동공이 커서 방향으로 살짝 따라감
 *  - 클릭하면 잠깐 동공이 커짐 (놀란 표정)
 *  - 가만히 있으면 천천히 숨 쉬는 듯 scale up/down
 *  - 가끔 깜빡임
 *
 * 사용자 레벨에 따라 액세서리:
 *  - Lv 1-4: 기본
 *  - Lv 5-9: 마법 모자
 *  - Lv 10+: 왕관
 */
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthContext';

const TAP_DURATION_MS = 220;
const ALERT_DURATION_MS = 420;
const BLINK_MIN_MS = 3000;
const BLINK_MAX_MS = 7000;
const EYE_RANGE_PX = 2.5;

export function Pet() {
  const { user } = useAuth();
  const containerRef = useRef<HTMLDivElement>(null);
  const pupilLRef = useRef<SVGEllipseElement>(null);
  const pupilRRef = useRef<SVGEllipseElement>(null);
  const [tapping, setTapping] = useState(false);
  const [alerted, setAlerted] = useState(false);
  const [blinking, setBlinking] = useState(false);

  // 마우스 위치에 따라 동공 살짝 이동 (rAF 로 throttle)
  useEffect(() => {
    let raf = 0;
    let mx = window.innerWidth / 2;
    let my = window.innerHeight / 2;

    function onMove(e: MouseEvent) {
      mx = e.clientX;
      my = e.clientY;
    }
    function tick() {
      const el = containerRef.current;
      if (el) {
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const dx = mx - cx;
        const dy = my - cy;
        const dist = Math.hypot(dx, dy) || 1;
        const tx = (dx / dist) * Math.min(EYE_RANGE_PX, dist * 0.012);
        const ty = (dy / dist) * Math.min(EYE_RANGE_PX, dist * 0.012);
        if (pupilLRef.current) pupilLRef.current.setAttribute('transform', `translate(${tx} ${ty})`);
        if (pupilRRef.current) pupilRRef.current.setAttribute('transform', `translate(${tx} ${ty})`);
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

  // 키 누르면 앞발 두드림
  useEffect(() => {
    let timer = 0;
    function onKey(e: KeyboardEvent) {
      // 입력 필드에서의 타이핑도 두드림 — 직관적이고 봉고캣 본질.
      if (e.repeat) return;
      setTapping(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setTapping(false), TAP_DURATION_MS);
    }
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(timer);
    };
  }, []);

  // 클릭 시 놀란 표정
  useEffect(() => {
    let timer = 0;
    function onClick() {
      setAlerted(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setAlerted(false), ALERT_DURATION_MS);
    }
    window.addEventListener('click', onClick);
    return () => {
      window.removeEventListener('click', onClick);
      window.clearTimeout(timer);
    };
  }, []);

  // 가끔 깜빡임 — 3~7초마다 랜덤
  useEffect(() => {
    let timer = 0;
    function schedule() {
      const delay = BLINK_MIN_MS + Math.random() * (BLINK_MAX_MS - BLINK_MIN_MS);
      timer = window.setTimeout(() => {
        setBlinking(true);
        window.setTimeout(() => {
          setBlinking(false);
          schedule();
        }, 150);
      }, delay);
    }
    schedule();
    return () => window.clearTimeout(timer);
  }, []);

  const level = user?.progression?.level ?? 1;
  const accessory: 'none' | 'wizard' | 'crown' = level >= 10 ? 'crown' : level >= 5 ? 'wizard' : 'none';

  return (
    <div
      ref={containerRef}
      className={[
        'ds-pet',
        tapping ? 'ds-pet--tap' : '',
        alerted ? 'ds-pet--alert' : '',
        blinking ? 'ds-pet--blink' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-hidden="true"
      title={`Lv ${level} 냥봇`}
    >
      <svg
        viewBox="0 0 80 100"
        width="80"
        height="100"
        className="ds-pet__svg"
      >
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
        {/* Paws — 'tap' 클래스가 위치 변경 */}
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
        {/* Head */}
        <circle cx="40" cy="32" r="22" fill="#fef3c7" stroke="#7c2d12" strokeWidth="1.5" />
        {/* Ears */}
        <path d="M22 20 L18 6 L34 14 Z" fill="#fef3c7" stroke="#7c2d12" strokeWidth="1.5" />
        <path d="M58 20 L62 6 L46 14 Z" fill="#fef3c7" stroke="#7c2d12" strokeWidth="1.5" />
        {/* Inner ear */}
        <path d="M24 17 L23 11 L30 15 Z" fill="#f9a8d4" />
        <path d="M56 17 L57 11 L50 15 Z" fill="#f9a8d4" />
        {/* Whiskers */}
        <line x1="14" y1="34" x2="24" y2="34" stroke="#7c2d12" strokeWidth="0.8" strokeLinecap="round" />
        <line x1="14" y1="38" x2="24" y2="38" stroke="#7c2d12" strokeWidth="0.8" strokeLinecap="round" />
        <line x1="56" y1="34" x2="66" y2="34" stroke="#7c2d12" strokeWidth="0.8" strokeLinecap="round" />
        <line x1="56" y1="38" x2="66" y2="38" stroke="#7c2d12" strokeWidth="0.8" strokeLinecap="round" />
        {/* Eyes (sclera) */}
        <ellipse cx="32" cy="32" rx="3" ry="4" fill="#ffffff" stroke="#7c2d12" strokeWidth="1" />
        <ellipse cx="48" cy="32" rx="3" ry="4" fill="#ffffff" stroke="#7c2d12" strokeWidth="1" />
        {/* Pupils — JS 로 이동 */}
        <ellipse ref={pupilLRef} cx="32" cy="32" rx="1.5" ry="2.5" fill="#0c0a1a" />
        <ellipse ref={pupilRRef} cx="48" cy="32" rx="1.5" ry="2.5" fill="#0c0a1a" />
        {/* Blink lid — 깜빡일 때 노출 */}
        <g className="ds-pet__lids">
          <rect x="28" y="28" width="8" height="8" fill="#fef3c7" />
          <rect x="44" y="28" width="8" height="8" fill="#fef3c7" />
          <line x1="29" y1="32" x2="35" y2="32" stroke="#7c2d12" strokeWidth="1" strokeLinecap="round" />
          <line x1="45" y1="32" x2="51" y2="32" stroke="#7c2d12" strokeWidth="1" strokeLinecap="round" />
        </g>
        {/* Nose */}
        <path d="M40 40 L37 43 L43 43 Z" fill="#f472b6" stroke="#7c2d12" strokeWidth="0.8" />
        {/* Mouth */}
        <path d="M36 46 Q40 49 44 46" stroke="#7c2d12" fill="none" strokeWidth="1.4" strokeLinecap="round" />
        {/* Accessory — 액세서리 */}
        {accessory === 'wizard' && (
          <g className="ds-pet__hat">
            <path d="M22 12 L40 -10 L58 12 Z" fill="#a855f7" stroke="#5b21b6" strokeWidth="1.5" />
            <circle cx="32" cy="2" r="1.5" fill="#fde047" />
            <circle cx="46" cy="-2" r="1.2" fill="#22d3ee" />
            <circle cx="40" cy="-6" r="1" fill="#f472b6" />
            <ellipse cx="40" cy="13" rx="22" ry="3" fill="#a855f7" stroke="#5b21b6" strokeWidth="1.5" />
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
            <rect x="20" y="8" width="40" height="5" fill="#fbbf24" stroke="#92400e" strokeWidth="1.5" />
            <circle cx="40" cy="10" r="1.5" fill="#dc2626" />
            <circle cx="28" cy="10" r="1" fill="#22d3ee" />
            <circle cx="52" cy="10" r="1" fill="#22d3ee" />
          </g>
        )}
      </svg>
    </div>
  );
}
