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
];

export const DEFAULT_THEME_ID = 'space-nebula';

export function getTheme(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export function isValidThemeId(id: string): boolean {
  return THEMES.some((t) => t.id === id);
}
