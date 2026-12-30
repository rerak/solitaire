/**
 * Card designs. Each defines the back pattern (CSS background string)
 * and selects a face render variant.
 */

export type FaceVariant = 'classic' | 'racing' | 'minimal' | 'starship';

export type CardDesign = {
  id: string;
  name: string;
  tagline: string;
  /** CSS `background` value for face-down cards. */
  back: string;
  /** Face render variant. */
  face: FaceVariant;
  /** Accent used in previews and the "Selected" badge. */
  accent: string;
  /** Optional 1px border on the face. */
  faceBorder?: string;
  /** 잠금해제 필요 시 상점 아이템 ID. 없으면 free / 기본 제공. */
  unlock_id?: string;
};

export const CARD_DESIGNS: CardDesign[] = [
  {
    id: 'theme-lattice',
    name: 'Theme Lattice',
    tagline: '테마 색을 따라 바뀌는 격자 뒷면, 클래식 앞면',
    // 테마 변수를 써서 어떤 테마에서도 배경과 구분되고 색이 어울린다.
    back: `repeating-linear-gradient(45deg, rgba(255,255,255,0.2) 0 1px, transparent 1px 9px),
           repeating-linear-gradient(-45deg, rgba(255,255,255,0.2) 0 1px, transparent 1px 9px),
           linear-gradient(145deg, color-mix(in srgb, var(--color-primary) 85%, #14102a), color-mix(in srgb, var(--color-primary) 55%, #14102a))`,
    face: 'classic',
    accent: '#a855f7',
  },
  {
    id: 'rosso-classic',
    name: 'Rosso Classic',
    tagline: '페라리 대각선 리버리, 전통적인 핍 배치',
    back: 'repeating-linear-gradient(45deg, rgba(218,41,28,0.18) 0 1px, transparent 1px 12px), #1f1f21',
    face: 'classic',
    accent: '#da291c',
  },
  {
    id: 'cupertino-minimal',
    name: 'Cupertino Minimal',
    tagline: '흰색 그리드 뒷면, 코너만 표시하는 앞면',
    back: `linear-gradient(rgba(0,102,204,0.08) 1px, transparent 1px) 0 0 / 14px 14px,
           linear-gradient(90deg, rgba(0,102,204,0.08) 1px, transparent 1px) 0 0 / 14px 14px,
           #f5f5f7`,
    face: 'minimal',
    accent: '#0066cc',
    faceBorder: 'rgba(0,0,0,0.06)',
  },
  {
    id: 'racing-bold',
    name: 'Racing Bold',
    tagline: '카본 파이버 뒷면과 큼지막한 랭크 글자',
    back: `repeating-linear-gradient(45deg, rgba(255,255,255,0.05) 0 2px, transparent 2px 4px),
           repeating-linear-gradient(-45deg, rgba(255,255,255,0.05) 0 2px, transparent 2px 4px),
           #0f0f10`,
    face: 'racing',
    accent: '#ffffff',
  },
  {
    id: 'midnight-pinstripe',
    name: 'Midnight Pinstripe',
    tagline: '흰색 핀스트라이프 뒷면, 클래식 앞면',
    back: 'repeating-linear-gradient(90deg, rgba(255,255,255,0.06) 0 1px, transparent 1px 18px), #0c0c0e',
    face: 'classic',
    accent: '#ffffff',
  },
  {
    id: 'tifosi-flat',
    name: 'Tifosi Flat',
    tagline: '로쏘 코르사 단색 뒷면과 레이싱 앞면',
    back: '#da291c',
    face: 'racing',
    accent: '#da291c',
    faceBorder: 'rgba(218,41,28,0.3)',
  },
  {
    id: 'cavallino-mesh',
    name: 'Cavallino Mesh',
    tagline: '도트 그리드 뒷면과 미니멀 앞면',
    back: `radial-gradient(rgba(255,255,255,0.12) 1px, transparent 1.5px) 0 0 / 8px 8px,
           radial-gradient(rgba(218,41,28,0.18) 1px, transparent 1.5px) 4px 4px / 8px 8px,
           #1a1a1c`,
    face: 'minimal',
    accent: '#da291c',
  },
  {
    id: 'starship-fleet',
    name: 'Starship Fleet',
    tagline: '카드 무늬 대신 우주선·UFO·위성이 그려진 우주 데크',
    back: `radial-gradient(rgba(34, 211, 238, 0.18) 1px, transparent 1.5px) 0 0 / 12px 12px,
           radial-gradient(rgba(168, 85, 247, 0.22) 1px, transparent 2px) 6px 6px / 12px 12px,
           linear-gradient(135deg, #0c0a1a 0%, #1a0a2e 100%)`,
    face: 'starship',
    accent: '#22d3ee',
    faceBorder: 'rgba(34, 211, 238, 0.25)',
  },
  // === 추가 디자인 ===
  {
    id: 'sunset-gradient',
    name: 'Sunset Gradient',
    tagline: '주황빛 그라데이션 뒷면과 클래식 앞면',
    back: 'linear-gradient(135deg, #f97316 0%, #db2777 50%, #7c3aed 100%)',
    face: 'classic',
    accent: '#f97316',
  },
  {
    id: 'aurora-flow',
    name: 'Aurora Flow',
    tagline: '오로라 빛이 흐르는 미니멀 데크',
    back: `linear-gradient(135deg, rgba(34, 211, 238, 0.3) 0%, transparent 50%, rgba(168, 85, 247, 0.3) 100%),
           linear-gradient(45deg, #0c0a1a 0%, #1f1633 100%)`,
    face: 'minimal',
    accent: '#22d3ee',
    faceBorder: 'rgba(34, 211, 238, 0.3)',
  },
  {
    id: 'jade-grid',
    name: 'Jade Grid',
    tagline: '비취 격자 뒷면과 미니멀 앞면',
    back: `linear-gradient(rgba(34, 197, 94, 0.18) 1px, transparent 1px) 0 0 / 10px 10px,
           linear-gradient(90deg, rgba(34, 197, 94, 0.18) 1px, transparent 1px) 0 0 / 10px 10px,
           #0a1f15`,
    face: 'minimal',
    accent: '#22c55e',
  },
  {
    id: 'crimson-velvet',
    name: 'Crimson Velvet',
    tagline: '벨벳 같은 빨간 단색 + 미니멀 앞면',
    back: 'radial-gradient(ellipse at center, #991b1b 0%, #450a0a 100%)',
    face: 'minimal',
    accent: '#dc2626',
    faceBorder: 'rgba(220, 38, 38, 0.4)',
  },
  {
    id: 'royal-fleur',
    name: 'Royal Fleur',
    tagline: '왕실 보라 + 황금 액센트',
    back: `radial-gradient(rgba(253, 224, 71, 0.18) 1px, transparent 1.5px) 0 0 / 16px 16px,
           radial-gradient(rgba(253, 224, 71, 0.10) 1px, transparent 1.5px) 8px 8px / 16px 16px,
           #4c1d95`,
    face: 'classic',
    accent: '#fde047',
  },
  {
    id: 'snowflake',
    name: 'Snowflake',
    tagline: '흰 눈송이 패턴 + 미니멀 앞면',
    back: `radial-gradient(rgba(255, 255, 255, 0.7) 1.5px, transparent 2px) 0 0 / 24px 24px,
           radial-gradient(rgba(255, 255, 255, 0.5) 1px, transparent 1.5px) 12px 12px / 24px 24px,
           linear-gradient(180deg, #1e3a8a 0%, #0c1e3f 100%)`,
    face: 'minimal',
    accent: '#60a5fa',
  },
  {
    id: 'mint-stripes',
    name: 'Mint Stripes',
    tagline: '민트 세로 줄무늬와 클래식 앞면',
    back: 'repeating-linear-gradient(90deg, rgba(34, 197, 94, 0.18) 0 2px, transparent 2px 14px), #0a1410',
    face: 'classic',
    accent: '#22c55e',
  },
  {
    id: 'neon-grid',
    name: 'Neon Grid',
    tagline: '네온 그리드 위 starship 앞면',
    back: `linear-gradient(rgba(244, 114, 182, 0.22) 1px, transparent 1px) 0 0 / 12px 12px,
           linear-gradient(90deg, rgba(244, 114, 182, 0.22) 1px, transparent 1px) 0 0 / 12px 12px,
           #1a0a1f`,
    face: 'starship',
    accent: '#f472b6',
    faceBorder: 'rgba(244, 114, 182, 0.3)',
  },
  {
    id: 'gold-foil',
    name: 'Gold Foil',
    tagline: '황금 호일 패턴 + 레이싱 앞면',
    back: `repeating-linear-gradient(45deg, rgba(253, 224, 71, 0.15) 0 1px, transparent 1px 8px),
           repeating-linear-gradient(-45deg, rgba(253, 224, 71, 0.15) 0 1px, transparent 1px 8px),
           linear-gradient(135deg, #422006 0%, #78350f 100%)`,
    face: 'racing',
    accent: '#fde047',
  },
  {
    id: 'monochrome-noir',
    name: 'Monochrome Noir',
    tagline: '깔끔한 검정 + 미니멀',
    back: 'linear-gradient(135deg, #1a1a1a 0%, #000000 100%)',
    face: 'minimal',
    accent: '#ffffff',
    faceBorder: 'rgba(255, 255, 255, 0.15)',
  },
  // === 상점 잠금해제 디자인 ===
  {
    id: 'card_neon',
    name: '네온 글로우',
    tagline: '사이언+퍼플 네온, 어두운 클럽 분위기 (상점 잠금해제)',
    back: `radial-gradient(circle at 30% 20%, rgba(34, 211, 238, 0.5) 0%, transparent 50%),
           radial-gradient(circle at 70% 80%, rgba(168, 85, 247, 0.5) 0%, transparent 50%),
           linear-gradient(135deg, #0a0a14 0%, #1a0a2e 100%)`,
    face: 'minimal',
    accent: '#22d3ee',
    faceBorder: 'rgba(34, 211, 238, 0.45)',
    unlock_id: 'card_neon',
  },
  {
    id: 'card_minimal_ink',
    name: '미니멀 잉크',
    tagline: '잉크 번짐 같은 미니멀 텍스처 (상점 잠금해제)',
    back: `radial-gradient(circle at 20% 30%, rgba(0, 0, 0, 0.08) 0%, transparent 60%),
           radial-gradient(circle at 80% 70%, rgba(0, 0, 0, 0.06) 0%, transparent 50%),
           #f4f1ea`,
    face: 'minimal',
    accent: '#1f2937',
    faceBorder: 'rgba(0, 0, 0, 0.12)',
    unlock_id: 'card_minimal_ink',
  },
  {
    id: 'card_retro_arcade',
    name: '레트로 아케이드',
    tagline: '8비트 픽셀 + 네온 오렌지/마젠타 (상점 잠금해제)',
    back: `repeating-conic-gradient(from 0deg at 50% 50%, rgba(251, 146, 60, 0.6) 0deg 30deg, rgba(244, 63, 94, 0.6) 30deg 60deg) 0 0 / 16px 16px,
           linear-gradient(135deg, #4c0519 0%, #7c2d12 100%)`,
    face: 'racing',
    accent: '#fb923c',
    unlock_id: 'card_retro_arcade',
  },
  {
    id: 'card_galaxy',
    name: '갤럭시',
    tagline: '깊은 보라 + 황금 별 (상점 잠금해제)',
    back: `radial-gradient(rgba(253, 224, 71, 0.7) 1px, transparent 1.5px) 0 0 / 24px 24px,
           radial-gradient(rgba(255, 255, 255, 0.6) 1px, transparent 1.5px) 12px 12px / 24px 24px,
           radial-gradient(rgba(168, 85, 247, 0.4) 1px, transparent 2px) 6px 18px / 32px 32px,
           linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #4338ca 100%)`,
    face: 'starship',
    accent: '#fde047',
    faceBorder: 'rgba(253, 224, 71, 0.35)',
    unlock_id: 'card_galaxy',
  },
];

export const DEFAULT_CARD_DESIGN_ID = 'theme-lattice';

function getCardDesign(id: string): CardDesign {
  return CARD_DESIGNS.find((d) => d.id === id) ?? CARD_DESIGNS[0];
}


// ===================================================================
// 사용자 커스텀 카드 뒷면
// ===================================================================

export const CUSTOM_DESIGN_ID = 'custom';

export type CustomBackPattern =
  | 'stripes'
  | 'h-stripes'
  | 'stripes-accent'
  | 'diagonal'
  | 'crosshatch'
  | 'dots'
  | 'dots-large'
  | 'grid'
  | 'check'
  | 'chevron'
  | 'triangles'
  | 'plus'
  | 'hexagon'
  | 'flower'
  | 'solid';

export const CUSTOM_PATTERNS: { id: CustomBackPattern; name: string }[] = [
  { id: 'stripes', name: '세로 줄' },
  { id: 'h-stripes', name: '가로 줄' },
  { id: 'stripes-accent', name: '줄무늬+액센트' },
  { id: 'diagonal', name: '대각선' },
  { id: 'crosshatch', name: '교차 빗금' },
  { id: 'dots', name: '도트' },
  { id: 'dots-large', name: '큰 도트' },
  { id: 'grid', name: '그리드' },
  { id: 'check', name: '체크' },
  { id: 'chevron', name: '셰브론' },
  { id: 'triangles', name: '삼각' },
  { id: 'plus', name: '플러스' },
  { id: 'hexagon', name: '벌집' },
  { id: 'flower', name: '꽃' },
  { id: 'solid', name: '단색' },
];

/** rotation 슬라이더가 의미 있는 패턴 (선형 그라데이션 기반). */
const PATTERNS_WITH_ROTATION: Set<CustomBackPattern> = new Set([
  'stripes',
  'h-stripes',
  'stripes-accent',
  'diagonal',
  'crosshatch',
  'grid',
  'check',
  'chevron',
  'triangles',
  'plus',
]);

/** color3 (액센트 색) 를 쓰는 패턴. */
const PATTERNS_WITH_ACCENT: Set<CustomBackPattern> = new Set(['stripes-accent']);

export function patternUsesRotation(p: CustomBackPattern): boolean {
  return PATTERNS_WITH_ROTATION.has(p);
}

export function patternUsesAccent(p: CustomBackPattern): boolean {
  return PATTERNS_WITH_ACCENT.has(p);
}

export type CustomCardBack = {
  /** 기본 배경색 */
  color1: string;
  /** 패턴(무늬) 색 */
  color2: string;
  /** 액센트 색 — `stripes-accent` 같은 일부 패턴에만 의미 */
  color3: string;
  pattern: CustomBackPattern;
  /** 패턴 회전 각도 (deg). 회전 가능한 패턴에만 영향. */
  rotation: number;
  /** 패턴 타일 크기 배율 (0.5 ~ 2.0). */
  scale: number;
  /** 앞면 변형 — 기존 6개 디자인과 동일한 옵션 중 하나 */
  face: FaceVariant;
};

export const DEFAULT_CUSTOM_BACK: CustomCardBack = {
  color1: '#1f1f21',
  color2: '#da291c',
  color3: '#facc15',
  pattern: 'diagonal',
  rotation: 0,
  scale: 1,
  face: 'classic',
};

/**
 * 두 색 + 패턴 + (선택) 회전/밀도 로부터 CSS background 문자열 생성.
 * color2 는 알파를 적용해 너무 진하지 않게 (`#RRGGBB` + 2자리 alpha).
 */
export function buildCustomBack(p: CustomCardBack): string {
  const { color1, color2, color3, pattern, rotation, scale } = p;
  const a = (hex: string, alpha: string) => `${hex}${alpha}`;
  const soft = a(color2, '33');
  const med = a(color2, '55');
  const strong = a(color2, '80');
  const accent = a(color3, '99');

  // 타일 크기에 일관되게 곱해줄 helper. 정수 px 로 반올림.
  const z = (n: number) => `${Math.max(1, Math.round(n * scale))}px`;

  // 회전 가능한 패턴은 base angle 에 rotation 을 더한다. 360 wrap.
  const rot = ((rotation % 360) + 360) % 360;
  const ang = (base: number) => `${(base + rot) % 360}deg`;

  switch (pattern) {
    case 'stripes':
      return `repeating-linear-gradient(${ang(90)}, ${soft} 0 ${z(2)}, transparent ${z(2)} ${z(14)}), ${color1}`;
    case 'h-stripes':
      return `repeating-linear-gradient(${ang(0)}, ${soft} 0 ${z(2)}, transparent ${z(2)} ${z(14)}), ${color1}`;
    case 'stripes-accent':
      // 가는 줄무늬 위에 굵은 액센트 라인이 일정 간격으로 등장.
      return `repeating-linear-gradient(${ang(0)}, ${accent} 0 ${z(3)}, transparent ${z(3)} ${z(36)}),
              repeating-linear-gradient(${ang(0)}, ${soft} 0 ${z(1)}, transparent ${z(1)} ${z(8)}),
              ${color1}`;
    case 'diagonal':
      return `repeating-linear-gradient(${ang(45)}, ${soft} 0 ${z(1)}, transparent ${z(1)} ${z(12)}), ${color1}`;
    case 'crosshatch':
      return `repeating-linear-gradient(${ang(45)}, ${soft} 0 ${z(1)}, transparent ${z(1)} ${z(8)}),
              repeating-linear-gradient(${ang(-45)}, ${soft} 0 ${z(1)}, transparent ${z(1)} ${z(8)}),
              ${color1}`;
    case 'dots':
      return `radial-gradient(${med} ${z(1.5)}, transparent ${z(2)}) 0 0 / ${z(10)} ${z(10)}, ${color1}`;
    case 'dots-large':
      return `radial-gradient(${med} ${z(3)}, transparent ${z(4)}) 0 0 / ${z(18)} ${z(18)}, ${color1}`;
    case 'grid':
      return `linear-gradient(${ang(0)}, ${soft} ${z(1)}, transparent ${z(1)}) 0 0 / ${z(14)} ${z(14)},
              linear-gradient(${ang(90)}, ${soft} ${z(1)}, transparent ${z(1)}) 0 0 / ${z(14)} ${z(14)},
              ${color1}`;
    case 'check':
      return `linear-gradient(${ang(45)}, ${a(color2, '40')} 25%, transparent 25%, transparent 75%, ${a(color2, '40')} 75%) 0 0 / ${z(16)} ${z(16)},
              linear-gradient(${ang(45)}, ${a(color2, '40')} 25%, transparent 25%, transparent 75%, ${a(color2, '40')} 75%) ${z(8)} ${z(8)} / ${z(16)} ${z(16)},
              ${color1}`;
    case 'chevron':
      return `linear-gradient(${ang(135)}, ${soft} 25%, transparent 25%) 0 0 / ${z(14)} ${z(14)},
              linear-gradient(${ang(225)}, ${soft} 25%, transparent 25%) 0 0 / ${z(14)} ${z(14)},
              linear-gradient(${ang(135)}, ${soft} 25%, transparent 25%) ${z(7)} ${z(7)} / ${z(14)} ${z(14)},
              linear-gradient(${ang(225)}, ${soft} 25%, transparent 25%) ${z(7)} ${z(7)} / ${z(14)} ${z(14)},
              ${color1}`;
    case 'triangles':
      return `linear-gradient(${ang(60)}, ${soft} 25%, transparent 25.5%, transparent 75%, ${soft} 75.5%) 0 0 / ${z(12)} ${z(21)},
              linear-gradient(${ang(-60)}, ${soft} 25%, transparent 25.5%, transparent 75%, ${soft} 75.5%) ${z(6)} ${z(10.5)} / ${z(12)} ${z(21)},
              ${color1}`;
    case 'plus':
      return `linear-gradient(${ang(0)}, ${strong} ${z(1)}, transparent ${z(1)}) ${z(4)} 0 / ${z(12)} ${z(12)},
              linear-gradient(${ang(90)}, ${strong} ${z(1)}, transparent ${z(1)}) 0 ${z(4)} / ${z(12)} ${z(12)},
              ${color1}`;
    case 'hexagon': {
      const tileW = Math.round(28 * scale);
      const tileH = Math.round(32 * scale);
      const svg = _svgHexagon(med);
      return `${_svgUrl(svg)} 0 0 / ${tileW}px ${tileH}px, ${color1}`;
    }
    case 'flower': {
      const tile = Math.round(28 * scale);
      const svg = _svgFlower(soft, strong);
      return `${_svgUrl(svg)} 0 0 / ${tile}px ${tile}px, ${color1}`;
    }
    case 'solid':
      return color1;
  }
}


// ----- SVG 패턴 헬퍼 -----

function _svgUrl(svg: string): string {
  // utf8 인코딩 후 data URL 로 — '#' 같은 특수문자 안전하게 처리.
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
}

function _svgHexagon(stroke: string): string {
  // 28x32 정육각형. 외곽선만 그려 가벼움 유지.
  return (
    `<svg xmlns='http://www.w3.org/2000/svg' width='28' height='32' viewBox='0 0 28 32'>` +
    `<path d='M14 1 L27 8.5 L27 23.5 L14 31 L1 23.5 L1 8.5 Z' ` +
    `fill='none' stroke='${stroke}' stroke-width='1.2'/></svg>`
  );
}

function _svgFlower(petal: string, center: string): string {
  // 28x28 5장 꽃잎 + 중앙 디스크. SVG 데이터로 깔끔하게 반복.
  return (
    `<svg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'>` +
    `<g>` +
    `<circle cx='14' cy='5' r='3.6' fill='${petal}'/>` +
    `<circle cx='22.5' cy='10.5' r='3.6' fill='${petal}'/>` +
    `<circle cx='19' cy='20.5' r='3.6' fill='${petal}'/>` +
    `<circle cx='9' cy='20.5' r='3.6' fill='${petal}'/>` +
    `<circle cx='5.5' cy='10.5' r='3.6' fill='${petal}'/>` +
    `<circle cx='14' cy='14' r='2.4' fill='${center}'/>` +
    `</g></svg>`
  );
}

export function buildCustomDesign(params: CustomCardBack): CardDesign {
  return {
    id: CUSTOM_DESIGN_ID,
    name: '내 디자인',
    tagline: '색과 패턴을 직접 골라 만든 뒷면',
    back: buildCustomBack(params),
    face: params.face,
    accent: params.color2,
  };
}

/**
 * id 가 'custom' 이면 사용자 파라미터로 동적 생성, 아니면 카탈로그 조회.
 */
export function resolveCardDesign(id: string, custom: CustomCardBack): CardDesign {
  if (id === CUSTOM_DESIGN_ID) return buildCustomDesign(custom);
  return getCardDesign(id);
}
