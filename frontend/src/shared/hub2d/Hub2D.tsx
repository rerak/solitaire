/**
 * 2D 탑다운 게임 허브 — 중앙 허브 + 5 방향 문어발 길 + 끝의 게임 포털.
 *
 * 인터랙션:
 *   - WASD / 화살표: 캐릭터 이동 (자유 이동, 맵 경계 클램프)
 *   - 포털 타일 클릭: 즉시 해당 게임 시작
 *   - 포털 근처(50px 이내) + E 키: 캐릭터 위치에서 진입
 *
 * 캐릭터는 사용자가 설정한 외형 색을 사용한 작은 SVG 아바타 (top-down).
 * 3D Hub 보다 훨씬 가볍고 직관적이며, 어디서 어떤 게임으로 가는지 한눈에 보임.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useCharacter } from '../character/CharacterContext';
import { playSfx } from '../fx/sound';
import type { CharacterAppearance } from '../api/character';

const MAP_W = 1000;
const MAP_H = 600;
const CENTER_X = MAP_W / 2;
const CENTER_Y = MAP_H / 2;
const PORTAL_RADIUS = 240; // 중앙에서 포털까지 거리
const PORTAL_TILE_R = 56; // 포털 타일 원 반지름
const MOVE_SPEED = 240; // SVG 단위/초
const PROXIMITY = 60; // 포털 활성 거리

export type Hub2DProps = {
  onPlaySolitaire: () => void;
  /** 테트리스 — 솔로/멀티 선택 로비로 이동. */
  onPlayTetris: () => void;
  onPlayYutnori: () => void;
  onPlayBreakout: () => void;
  onPlayFreeCell: () => void;
  onPlay2048: () => void;
  onPlayMatch3: () => void;
  onPlayMinesweeper: () => void;
  onPlaySudoku: () => void;
  onPlayWordOfTheDay: () => void;
  onEnterMyRoom: () => void;
  yutnoriDisabled?: boolean;
};

type PortalId =
  | 'solitaire'
  | 'freecell'
  | 'tetris'
  | 'breakout'
  | 'yutnori'
  | 'g2048'
  | 'match3'
  | 'minesweeper'
  | 'sudoku'
  | 'wordoftheday'
  | 'myroom';

type Portal = {
  id: PortalId;
  label: string;
  color: string;
  /** 포털 위치 (SVG 좌표) */
  x: number;
  y: number;
  onEnter: () => void;
  disabled?: boolean;
};

export function Hub2D(props: Hub2DProps) {
  const { appearance } = useCharacter();
  const svgRef = useRef<SVGSVGElement>(null);

  const portals: Portal[] = useMemo(() => {
    // 10 포털을 36도 간격으로 배치, 첫 번째는 위쪽 (-90도).
    const angle = (i: number) => (i * 36 - 90) * (Math.PI / 180);
    const at = (i: number) => ({
      x: CENTER_X + Math.cos(angle(i)) * PORTAL_RADIUS,
      y: CENTER_Y + Math.sin(angle(i)) * PORTAL_RADIUS,
    });
    return [
      { id: 'myroom', label: 'MY ROOM', color: '#e879f9', x: CENTER_X, y: CENTER_Y, onEnter: props.onEnterMyRoom },
      { id: 'tetris', label: '테트리스', color: '#fde047', ...at(0), onEnter: props.onPlayTetris },
      { id: 'g2048', label: '2048', color: '#edc22e', ...at(1), onEnter: props.onPlay2048 },
      { id: 'match3', label: '로얄정원', color: '#fb7185', ...at(2), onEnter: props.onPlayMatch3 },
      { id: 'sudoku', label: '스도쿠', color: '#60a5fa', ...at(3), onEnter: props.onPlaySudoku },
      { id: 'wordoftheday', label: '오늘의 단어', color: '#facc15', ...at(4), onEnter: props.onPlayWordOfTheDay },
      { id: 'breakout', label: '벽돌깨기', color: '#f97316', ...at(5), onEnter: props.onPlayBreakout },
      { id: 'minesweeper', label: '지뢰찾기', color: '#94a3b8', ...at(6), onEnter: props.onPlayMinesweeper },
      { id: 'yutnori', label: '윷놀이', color: '#22c55e', ...at(7), onEnter: props.onPlayYutnori, disabled: props.yutnoriDisabled },
      { id: 'freecell', label: 'FreeCell', color: '#a855f7', ...at(8), onEnter: props.onPlayFreeCell },
      { id: 'solitaire', label: '솔리테어', color: '#22d3ee', ...at(9), onEnter: props.onPlaySolitaire },
    ];
  }, [
    props.onPlaySolitaire,
    props.onPlayFreeCell,
    props.onPlayTetris,
    props.onPlay2048,
    props.onPlayMatch3,
    props.onPlayMinesweeper,
    props.onPlaySudoku,
    props.onPlayWordOfTheDay,
    props.onPlayBreakout,
    props.onPlayYutnori,
    props.onEnterMyRoom,
    props.yutnoriDisabled,
  ]);

  const [pos, setPos] = useState({ x: CENTER_X, y: CENTER_Y });
  const posRef = useRef(pos);
  const [nearbyId, setNearbyId] = useState<PortalId | null>(null);
  const nearbyIdRef = useRef<PortalId | null>(null);
  const keysRef = useRef({ up: false, down: false, left: false, right: false });
  const [facing, setFacing] = useState<'down' | 'up' | 'left' | 'right'>('down');

  // 키 입력
  useEffect(() => {
    function down(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') keysRef.current.up = true;
      else if (k === 's' || k === 'arrowdown') keysRef.current.down = true;
      else if (k === 'a' || k === 'arrowleft') keysRef.current.left = true;
      else if (k === 'd' || k === 'arrowright') keysRef.current.right = true;
      else if (k === 'e') {
        const id = nearbyIdRef.current;
        if (!id) return;
        const p = portals.find((x) => x.id === id);
        if (p && !p.disabled) {
          playSfx('portalEnter');
          p.onEnter();
        }
      }
    }
    function up(e: KeyboardEvent) {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') keysRef.current.up = false;
      else if (k === 's' || k === 'arrowdown') keysRef.current.down = false;
      else if (k === 'a' || k === 'arrowleft') keysRef.current.left = false;
      else if (k === 'd' || k === 'arrowright') keysRef.current.right = false;
    }
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [portals]);

  // 이동 + 근접 체크 루프
  useEffect(() => {
    let raf = 0;
    let lastT = performance.now();
    function tick(t: number) {
      const dt = Math.min(0.05, (t - lastT) / 1000);
      lastT = t;

      let dx = 0;
      let dy = 0;
      if (keysRef.current.up) dy -= 1;
      if (keysRef.current.down) dy += 1;
      if (keysRef.current.left) dx -= 1;
      if (keysRef.current.right) dx += 1;
      if (dx !== 0 || dy !== 0) {
        const len = Math.hypot(dx, dy);
        posRef.current.x += (dx / len) * MOVE_SPEED * dt;
        posRef.current.y += (dy / len) * MOVE_SPEED * dt;
        // 맵 안에 가두기
        posRef.current.x = Math.max(40, Math.min(MAP_W - 40, posRef.current.x));
        posRef.current.y = Math.max(40, Math.min(MAP_H - 40, posRef.current.y));
        setPos({ ...posRef.current });
        // 방향 — 가장 강한 축 기준
        if (Math.abs(dx) > Math.abs(dy)) {
          setFacing(dx > 0 ? 'right' : 'left');
        } else {
          setFacing(dy > 0 ? 'down' : 'up');
        }
      }

      // 근접 포털
      let nearest: PortalId | null = null;
      let minDist = PROXIMITY + PORTAL_TILE_R;
      for (const p of portals) {
        const d = Math.hypot(p.x - posRef.current.x, p.y - posRef.current.y);
        if (d < minDist) {
          nearest = p.id;
          minDist = d;
        }
      }
      if (nearest !== nearbyIdRef.current) {
        nearbyIdRef.current = nearest;
        setNearbyId(nearest);
      }

      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [portals]);

  // SVG 클릭 — 빈 공간 클릭 시 그쪽으로 캐릭터를 텔레포트 (간단한 빠른 이동).
  // 포털 클릭은 g 의 onClick 으로 따로 처리.
  function handleMapClick(e: React.MouseEvent<SVGSVGElement>) {
    const svg = svgRef.current;
    if (!svg) return;
    const target = e.target as Element | null;
    // 포털을 클릭한 경우는 별도 핸들러가 처리하므로 여기선 무시.
    if (target && target.closest('[data-portal-id]')) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const loc = pt.matrixTransform(ctm.inverse());
    // 클릭한 위치로 매끄럽게 이동시키지는 않고 즉시 이동 (구현 단순화)
    posRef.current.x = Math.max(40, Math.min(MAP_W - 40, loc.x));
    posRef.current.y = Math.max(40, Math.min(MAP_H - 40, loc.y));
    setPos({ ...posRef.current });
  }

  function handlePortalClick(p: Portal) {
    if (p.disabled) return;
    playSfx('portalEnter');
    p.onEnter();
  }

  const nearbyPortal = nearbyId ? portals.find((p) => p.id === nearbyId) : null;

  return (
    <div className="ds-hub2d">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${MAP_W} ${MAP_H}`}
        preserveAspectRatio="xMidYMid meet"
        className="ds-hub2d__svg"
        onClick={handleMapClick}
        role="application"
        aria-label="게임 허브 맵"
      >
        <defs>
          {/* 배경 그리드 — 테마의 hub-grid 색을 사용해 sakura/midnight/ocean 등에서도
              자연스럽게 어울리도록. */}
          <pattern id="hub2d-grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path
              d="M 40 0 L 0 0 0 40"
              fill="none"
              stroke="var(--hub-grid-2, rgba(168, 85, 247, 0.1))"
              strokeWidth="1"
              strokeOpacity="0.35"
            />
          </pattern>
          {/* 중앙 별빛 — 테마 primary 색 기반의 발광 */}
          <radialGradient id="hub2d-center" cx="50%" cy="50%" r="50%">
            <stop
              offset="0%"
              stopColor="var(--color-primary, #a855f7)"
              stopOpacity="0.45"
            />
            <stop
              offset="100%"
              stopColor="var(--color-primary, #a855f7)"
              stopOpacity="0"
            />
          </radialGradient>
        </defs>

        {/* 배경 베이스 — 테마의 hub-sky-base-1 (가장 진한 색) 위에 살짝 어둡게.
            light 테마(벚꽃)에서는 옅은 배경이 그대로 보임. */}
        <rect
          width="100%"
          height="100%"
          fill="var(--hub-sky-base-1, rgba(8, 4, 16, 1))"
          opacity="0.65"
        />
        <rect width="100%" height="100%" fill="url(#hub2d-grid)" />

        {/* 중앙 빛무리 */}
        <circle cx={CENTER_X} cy={CENTER_Y} r={PORTAL_RADIUS + 40} fill="url(#hub2d-center)" />

        {/* 길 (중앙 → 포털) — 두꺼운 stroke. 클릭 가능 (해당 포털로 진입) */}
        {portals.map((p) => {
          if (p.id === 'myroom') return null; // 중앙 자체는 길 없음
          return (
            <line
              key={`path-${p.id}`}
              x1={CENTER_X}
              y1={CENTER_Y}
              x2={p.x}
              y2={p.y}
              stroke={p.color}
              strokeWidth="20"
              strokeOpacity={p.disabled ? 0.15 : 0.35}
              strokeLinecap="round"
            />
          );
        })}

        {/* 포털 타일 */}
        {portals.map((p) => {
          const isNearby = nearbyId === p.id;
          if (p.id === 'myroom') {
            return <SpaceshipCenter key={p.id} isNearby={isNearby} onClick={() => handlePortalClick(p)} />;
          }
          return (
            <g
              key={p.id}
              data-portal-id={p.id}
              transform={`translate(${p.x}, ${p.y})`}
              style={{
                cursor: p.disabled ? 'not-allowed' : 'pointer',
                opacity: p.disabled ? 0.4 : 1,
              }}
              onClick={() => handlePortalClick(p)}
            >
              {/* 보이지 않는 큰 hit 타겟 — 모바일에서 SVG 가 작게 스케일되어도
                  손가락으로 정확히 누르기 쉽도록. */}
              <circle
                r={PORTAL_TILE_R + 24}
                fill="rgba(0,0,0,0)"
                pointerEvents="all"
              />
              {/* 외곽 글로우 (근접 또는 호버 시 강조) — 호버는 CSS 클래스로 */}
              <circle
                r={PORTAL_TILE_R + 8}
                fill={p.color}
                opacity={isNearby ? 0.25 : 0.08}
                className="ds-hub2d__portal-glow"
                pointerEvents="none"
              />
              <circle
                r={PORTAL_TILE_R}
                fill="var(--hub-panel-fill, rgba(10, 5, 20, 0.88))"
                stroke={p.color}
                strokeWidth={isNearby ? 4 : 2.5}
                className="ds-hub2d__portal-ring"
              />
              <text
                y="6"
                textAnchor="middle"
                fill={p.disabled ? '#9ca3af' : 'var(--hub-panel-text, #fff)'}
                fontSize="15"
                fontWeight="700"
                fontFamily="var(--font-title, sans-serif)"
                letterSpacing="1"
                style={{ pointerEvents: 'none' }}
              >
                {p.label}
              </text>
              {p.disabled && (
                <text
                  y="24"
                  textAnchor="middle"
                  fill="#6b7280"
                  fontSize="10"
                  style={{ pointerEvents: 'none' }}
                >
                  게스트 불가
                </text>
              )}
            </g>
          );
        })}

        {/* 캐릭터 */}
        <CharacterAvatar appearance={appearance} x={pos.x} y={pos.y} facing={facing} />

        {/* 근접 포털 안내 — SVG 안에서 포털 위치 기준으로 그림.
            상단(y<200) 포털엔 아래에, 그 외엔 위에 표시 → 절대 화면 밖으로
            안 나가고, 다른 포털과 겹치지 않음. myroom(center) 은 우주선
            위쪽으로 충분히 띄움. */}
        {nearbyPortal && (() => {
          const isMyRoom = nearbyPortal.id === 'myroom';
          const isTopHalf = nearbyPortal.y < 200;
          // 안내 박스 박스 중심까지의 오프셋. myroom 은 우주선 SVG 가 크므로 더 위로.
          const offset = isMyRoom ? -110 : isTopHalf ? 100 : -85;
          const promptY = nearbyPortal.y + offset;
          const disabledMsg = '게스트는 이용 불가';
          return (
            <g
              transform={`translate(${nearbyPortal.x}, ${promptY})`}
              pointerEvents="none"
              opacity={nearbyPortal.disabled ? 0.75 : 1}
              className="ds-hub2d__prompt-svg"
            >
              <rect
                x={-100}
                y={-26}
                width={200}
                height={52}
                rx={10}
                fill="var(--hub-panel-fill, rgba(8, 4, 16, 0.92))"
                stroke={nearbyPortal.color}
                strokeWidth={1.8}
              />
              <text
                y={-2}
                textAnchor="middle"
                fill={nearbyPortal.color}
                fontSize={17}
                fontWeight={700}
                fontFamily="var(--font-title, sans-serif)"
                letterSpacing={2}
                style={{
                  textShadow: `0 0 8px ${nearbyPortal.color}`,
                }}
              >
                {nearbyPortal.label}
              </text>
              <text
                y={17}
                textAnchor="middle"
                fill="var(--hub-panel-text, rgba(229, 231, 235, 0.9))"
                fontSize={10}
                letterSpacing={1}
                opacity={0.9}
              >
                {nearbyPortal.disabled ? disabledMsg : 'E 또는 클릭'}
              </text>
            </g>
          );
        })()}
      </svg>

      {/* 키보드 힌트 — 데스크탑 */}
      <div className="ds-hub2d__hint">
        <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 이동</span>
        <span><kbd>E</kbd> 들어가기</span>
        <span>맵 클릭: 즉시 진입 / 위치 이동</span>
      </div>
    </div>
  );
}

/**
 * 중앙 우주선 — MyRoom 진입 포털. SVG 로 그린 비행접시 (saucer + dome).
 * 호버/근접 시 글로우, 회전하는 작은 안테나 + 깜빡이는 창문 라이트.
 */
function SpaceshipCenter({
  isNearby,
  onClick,
}: {
  isNearby: boolean;
  onClick: () => void;
}) {
  return (
    <g
      data-portal-id="myroom"
      transform={`translate(${CENTER_X}, ${CENTER_Y})`}
      style={{ cursor: 'pointer' }}
      onClick={onClick}
      className="ds-hub2d__spaceship"
    >
      {/* 글로우 헤일로 */}
      <circle
        r="100"
        fill="#e879f9"
        opacity={isNearby ? 0.18 : 0.07}
        className="ds-hub2d__portal-glow"
      />
      <circle
        r="78"
        fill="#e879f9"
        opacity={isNearby ? 0.22 : 0.09}
      />

      {/* 새서(아래 접시) */}
      <ellipse cx="0" cy="14" rx="68" ry="20" fill="#374151" stroke="#9ca3af" strokeWidth="2" />
      <ellipse cx="0" cy="10" rx="68" ry="16" fill="#4b5563" stroke="#9ca3af" strokeWidth="2" />
      {/* 창문/포트홀 라이트 3개 */}
      <circle cx="-30" cy="10" r="4" fill="#fde047" className="ds-hub2d__porthole" />
      <circle cx="0" cy="10" r="4" fill="#22d3ee" className="ds-hub2d__porthole ds-hub2d__porthole--2" />
      <circle cx="30" cy="10" r="4" fill="#f472b6" className="ds-hub2d__porthole ds-hub2d__porthole--3" />

      {/* 돔 (위쪽 유리) */}
      <path
        d="M -36 4 Q -36 -28 0 -28 Q 36 -28 36 4 Z"
        fill="rgba(34, 211, 238, 0.45)"
        stroke="#22d3ee"
        strokeWidth="2"
      />
      <path
        d="M -28 -4 Q -28 -22 0 -22 Q 28 -22 28 -4"
        fill="rgba(255, 255, 255, 0.18)"
        stroke="none"
      />

      {/* 안테나 */}
      <line x1="0" y1="-28" x2="0" y2="-40" stroke="#9ca3af" strokeWidth="2" />
      <circle cx="0" cy="-42" r="3.5" fill="#ef4444" className="ds-hub2d__antenna">
        <animate
          attributeName="opacity"
          values="0.4;1;0.4"
          dur="1.4s"
          repeatCount="indefinite"
        />
      </circle>

      {/* 하단 그라데이션 글로우 (착륙 빔) */}
      <ellipse cx="0" cy="40" rx="50" ry="6" fill="#e879f9" opacity="0.28" />

      {/* 라벨 */}
      <text
        y="64"
        textAnchor="middle"
        fill="#f9a8d4"
        fontSize="13"
        fontWeight="700"
        fontFamily="var(--font-title, sans-serif)"
        letterSpacing="3"
        style={{ pointerEvents: 'none', textShadow: '0 0 10px #e879f9' }}
      >
        MY ROOM
      </text>
    </g>
  );
}

/**
 * 캐릭터 탑다운 SVG — 어깨 + 머리. appearance 의 색을 사용.
 * facing 에 따라 머리/눈 위치 살짝 회전 — 어느 쪽 보고 있는지 표시.
 */
function CharacterAvatar({
  appearance,
  x,
  y,
  facing,
}: {
  appearance: CharacterAppearance;
  x: number;
  y: number;
  facing: 'down' | 'up' | 'left' | 'right';
}) {
  const eyeOffsetX = facing === 'left' ? -3 : facing === 'right' ? 3 : 0;
  const eyeOffsetY = facing === 'up' ? -3 : 0;
  const showEyes = facing !== 'up'; // 위 보면 뒤통수 — 눈 안 보임

  return (
    <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
      {/* 그림자 */}
      <ellipse cx="0" cy="14" rx="14" ry="4" fill="rgba(0, 0, 0, 0.4)" />
      {/* 어깨/몸 */}
      <rect
        x="-13"
        y="-2"
        width="26"
        height="18"
        rx="4"
        fill={appearance.top_color}
        stroke="rgba(0,0,0,0.4)"
        strokeWidth="1"
      />
      {/* 머리 */}
      <circle r="13" fill={appearance.skin_color} stroke="rgba(0,0,0,0.45)" strokeWidth="1" />
      {/* 머리카락 — 스타일별 */}
      {appearance.hair_style === 'short' && (
        <path d="M -13 -4 L -13 -8 Q 0 -16 13 -8 L 13 -4 Z" fill={appearance.hair_color} />
      )}
      {appearance.hair_style === 'long' && (
        <>
          <path d="M -13 -4 L -13 -8 Q 0 -16 13 -8 L 13 -4 Z" fill={appearance.hair_color} />
          <path
            d="M -13 -2 L -16 8 L -10 9 L -10 -2 Z M 13 -2 L 16 8 L 10 9 L 10 -2 Z"
            fill={appearance.hair_color}
          />
        </>
      )}
      {appearance.hair_style === 'cap' && (
        <path
          d="M -14 -2 L -14 -8 Q 0 -18 14 -8 L 14 -2 Z"
          fill={appearance.hair_color}
          stroke="rgba(0,0,0,0.3)"
          strokeWidth="1"
        />
      )}
      {/* 액세서리 */}
      {appearance.accessory === 'wizard' && (
        <polygon points="-7,-7 0,-22 7,-7" fill="#a855f7" stroke="#5b21b6" strokeWidth="1" />
      )}
      {appearance.accessory === 'crown' && (
        <g>
          <polygon
            points="-12,-6 -8,-12 -4,-7 0,-14 4,-7 8,-12 12,-6"
            fill="#fbbf24"
            stroke="#92400e"
            strokeWidth="1"
          />
          <rect x="-12" y="-6" width="24" height="4" fill="#fbbf24" stroke="#92400e" strokeWidth="1" />
        </g>
      )}
      {/* 눈 — 선글라스가 있으면 안경이 가림 */}
      {showEyes && appearance.accessory !== 'sunglasses' && (
        <>
          <circle cx={-4 + eyeOffsetX} cy={1 + eyeOffsetY} r="2" fill="#0c0a1a" />
          <circle cx={4 + eyeOffsetX} cy={1 + eyeOffsetY} r="2" fill="#0c0a1a" />
        </>
      )}
      {showEyes && appearance.accessory === 'sunglasses' && (
        <>
          <rect x="-8" y="-1" width="6" height="4" rx="1" fill="#0c0a1a" />
          <rect x="2" y="-1" width="6" height="4" rx="1" fill="#0c0a1a" />
          <rect x="-2" y="0.5" width="4" height="1" fill="#0c0a1a" />
        </>
      )}
    </g>
  );
}
