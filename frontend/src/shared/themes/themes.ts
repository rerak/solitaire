/**
 * Page-level themes. 모두 동적 우주 배경을 가진 "space" 카테고리.
 * `[data-theme="..."]` CSS 변수 오버라이드를 통해 사이트 전체 색상이 바뀜.
 */
export type Theme = {
  id: string;
  name: string;
  tagline: string;
  /** Preview colors used by the SettingsPage swatches. */
  preview: {
    canvas: string;
    elevated: string;
    primary: string;
    ink: string;
  };
  /** 동적 허브 배경의 orb 색 3개 (행성 / 네뷸라). */
  hubOrbs: [string, string, string];
  /** light = true 면 밝은 캔버스 + 어두운 별. false 면 다크 캔버스 + 흰 별. */
  light?: boolean;
  /** 잠금해제 필요 시 상점 아이템 ID. 없으면 free / 기본 제공. */
  unlock_id?: string;
};

export const THEMES: Theme[] = [
  {
    id: 'space-nebula',
    name: 'Nebula 보라',
    tagline: '보라 성운과 시안 네뷸라가 천천히 일렁이는 정거장',
    preview: { canvas: '#0a0a14', elevated: '#13131e', primary: '#a855f7', ink: '#f5f5ff' },
    hubOrbs: ['#a855f7', '#06b6d4', '#ec4899'],
  },
  {
    id: 'space-sunset',
    name: 'Cosmic Sunset',
    tagline: '주황빛 가스 구름과 진홍 별자리가 흐르는 우주의 일몰',
    preview: { canvas: '#150708', elevated: '#1f0e10', primary: '#fb923c', ink: '#fef3c7' },
    hubOrbs: ['#fb923c', '#dc2626', '#facc15'],
  },
  {
    id: 'space-aurora',
    name: 'Aurora 오로라',
    tagline: '에메랄드 오로라와 사이언 빛 띠가 정거장 창밖을 채우는 풍경',
    preview: { canvas: '#04140e', elevated: '#0a1f17', primary: '#10b981', ink: '#ecfdf5' },
    hubOrbs: ['#10b981', '#06b6d4', '#a855f7'],
  },
  {
    id: 'space-plasma',
    name: 'Plasma 핑크',
    tagline: '핑크·마젠타·바이올렛이 박동하는 네온 플라즈마 룸',
    preview: { canvas: '#0e0612', elevated: '#180a1c', primary: '#ec4899', ink: '#fdf4ff' },
    hubOrbs: ['#ec4899', '#a855f7', '#22d3ee'],
  },
  {
    id: 'space-dawn',
    name: 'Pearl 새벽',
    tagline: '진주빛 새벽 하늘과 파스텔 행성이 떠 있는 밝은 정거장',
    preview: { canvas: '#f5f5f7', elevated: '#ffffff', primary: '#0066cc', ink: '#1d1d1f' },
    hubOrbs: ['#60a5fa', '#f472b6', '#fbbf24'],
    light: true,
  },
  // === 상점 잠금해제 테마 ===
  {
    id: 'theme_sakura',
    name: '벚꽃 Sakura',
    tagline: '연분홍 꽃잎이 흩날리는 봄날의 정거장 (상점 잠금해제)',
    preview: { canvas: '#fce7f3', elevated: '#fdf2f8', primary: '#ec4899', ink: '#831843' },
    hubOrbs: ['#f9a8d4', '#fbcfe8', '#a78bfa'],
    light: true,
    unlock_id: 'theme_sakura',
  },
  {
    id: 'theme_midnight',
    name: '미드나잇',
    tagline: '깊은 인디고 + 차가운 흰 달 (상점 잠금해제)',
    preview: { canvas: '#0f172a', elevated: '#1e293b', primary: '#e2e8f0', ink: '#f8fafc' },
    hubOrbs: ['#94a3b8', '#475569', '#1e293b'],
    unlock_id: 'theme_midnight',
  },
  {
    id: 'theme_ocean',
    name: '오션',
    tagline: '심해의 시안과 코발트가 흐르는 정거장 (상점 잠금해제)',
    preview: { canvas: '#082f49', elevated: '#0c4a6e', primary: '#0891b2', ink: '#e0f2fe' },
    hubOrbs: ['#0891b2', '#1e3a8a', '#06b6d4'],
    unlock_id: 'theme_ocean',
  },
];

export const DEFAULT_THEME_ID = 'space-nebula';

export function getTheme(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export function isValidThemeId(id: string): boolean {
  return THEMES.some((t) => t.id === id);
}
