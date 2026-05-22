/**
 * Card designs. Each defines the back pattern (CSS background string)
 * and selects a face render variant.
 */

export type FaceVariant = 'classic' | 'racing' | 'minimal';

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
};

export const CARD_DESIGNS: CardDesign[] = [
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
];

export const DEFAULT_CARD_DESIGN_ID = 'rosso-classic';

export function getCardDesign(id: string): CardDesign {
  return CARD_DESIGNS.find((d) => d.id === id) ?? CARD_DESIGNS[0];
}


// ===================================================================
// 사용자 커스텀 카드 뒷면
// ===================================================================

export const CUSTOM_DESIGN_ID = 'custom';

export type CustomBackPattern = 'stripes' | 'diagonal' | 'dots' | 'grid' | 'check';

export const CUSTOM_PATTERNS: { id: CustomBackPattern; name: string }[] = [
  { id: 'stripes', name: '세로 줄무늬' },
  { id: 'diagonal', name: '대각선' },
  { id: 'dots', name: '도트' },
  { id: 'grid', name: '그리드' },
  { id: 'check', name: '체크' },
];

export type CustomCardBack = {
  /** 기본 배경색 */
  color1: string;
  /** 패턴(무늬) 색 */
  color2: string;
  pattern: CustomBackPattern;
  /** 앞면 변형 — 기존 6개 디자인과 동일한 옵션 중 하나 */
  face: FaceVariant;
};

export const DEFAULT_CUSTOM_BACK: CustomCardBack = {
  color1: '#1f1f21',
  color2: '#da291c',
  pattern: 'diagonal',
  face: 'classic',
};

/**
 * 두 색 + 패턴으로부터 CSS background 문자열 생성.
 * 두 번째 색은 알파 33~55 로 깔아 너무 진하지 않게.
 */
export function buildCustomBack({ color1, color2, pattern }: CustomCardBack): string {
  const a = (hex: string, alpha: string) => `${hex}${alpha}`;
  switch (pattern) {
    case 'stripes':
      return `repeating-linear-gradient(90deg, ${a(color2, '33')} 0 2px, transparent 2px 14px), ${color1}`;
    case 'diagonal':
      return `repeating-linear-gradient(45deg, ${a(color2, '33')} 0 1px, transparent 1px 12px), ${color1}`;
    case 'dots':
      return `radial-gradient(${a(color2, '55')} 1.5px, transparent 2px) 0 0 / 10px 10px, ${color1}`;
    case 'grid':
      return `linear-gradient(${a(color2, '33')} 1px, transparent 1px) 0 0 / 14px 14px,
              linear-gradient(90deg, ${a(color2, '33')} 1px, transparent 1px) 0 0 / 14px 14px,
              ${color1}`;
    case 'check':
      return `linear-gradient(45deg, ${a(color2, '40')} 25%, transparent 25%, transparent 75%, ${a(color2, '40')} 75%) 0 0 / 16px 16px,
              linear-gradient(45deg, ${a(color2, '40')} 25%, transparent 25%, transparent 75%, ${a(color2, '40')} 75%) 8px 8px / 16px 16px,
              ${color1}`;
  }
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
