/**
 * Page-level themes. Each theme is realized via the
 * `[data-theme="..."]` CSS variable overrides in src/index.css.
 *
 * Adding a theme:
 *  1. Add an entry here with a unique id.
 *  2. Add a matching `[data-theme="<id>"] { ... }` block in index.css.
 */
export type Theme = {
  id: string;
  name: string;
  tagline: string;
  /** "space" 카테고리는 게임 허브에서 동적 우주 배경을 보여줌. */
  category: 'classic' | 'space';
  /** Preview colors used by the SettingsPage swatches. */
  preview: {
    canvas: string;
    elevated: string;
    primary: string;
    ink: string;
  };
  /** space 카테고리에서 미리보기 카드에 표시될 orb 색 3개 (좌상/우하/중앙). */
  hubOrbs?: [string, string, string];
};

export const THEMES: Theme[] = [
  // ===== Classic 테마 — 기존 4종 (허브에선 자체 팔레트로 동적 배경) =====
  {
    id: 'modena-cupertino',
    name: 'Modena × Cupertino',
    tagline: '페라리의 따뜻한 다크 캔버스와 애플의 절제된 타이포그래피',
    category: 'classic',
    preview: { canvas: '#181818', elevated: '#1f1f21', primary: '#da291c', ink: '#ffffff' },
    hubOrbs: ['#da291c', '#f97316', '#fbbf24'],
  },
  {
    id: 'cupertino-pearl',
    name: 'Cupertino Pearl',
    tagline: '애플 파치먼트 캔버스와 액션 블루 강조색',
    category: 'classic',
    preview: { canvas: '#f5f5f7', elevated: '#ffffff', primary: '#0066cc', ink: '#1d1d1f' },
    hubOrbs: ['#0066cc', '#2997ff', '#5ab1ff'],
  },
  {
    id: 'monaco-night',
    name: 'Monaco Night',
    tagline: '한밤의 진흑과 일렉트릭 블루 전압',
    category: 'classic',
    preview: { canvas: '#0a0a0c', elevated: '#141418', primary: '#2997ff', ink: '#ffffff' },
    hubOrbs: ['#2997ff', '#06b6d4', '#5ab1ff'],
  },
  {
    id: 'paddock-green',
    name: 'Paddock Green',
    tagline: '브리티시 레이싱 그린과 골든 강조색',
    category: 'classic',
    preview: { canvas: '#0d3320', elevated: '#13402a', primary: '#f6d24c', ink: '#f9f7ed' },
    hubOrbs: ['#f6d24c', '#10b981', '#fde047'],
  },
  // ===== Space 테마 — 동적 우주 정거장 배경 =====
  {
    id: 'space-nebula',
    name: 'Nebula 보라',
    tagline: '보라 성운과 시안 네뷸라가 천천히 일렁이는 정거장',
    category: 'space',
    preview: { canvas: '#0a0a14', elevated: '#13131e', primary: '#a855f7', ink: '#f5f5ff' },
    hubOrbs: ['#a855f7', '#06b6d4', '#ec4899'],
  },
  {
    id: 'space-sunset',
    name: 'Cosmic Sunset',
    tagline: '주황빛 가스 구름과 진홍 별자리가 흐르는 우주의 일몰',
    category: 'space',
    preview: { canvas: '#150708', elevated: '#1f0e10', primary: '#fb923c', ink: '#fef3c7' },
    hubOrbs: ['#fb923c', '#dc2626', '#facc15'],
  },
  {
    id: 'space-aurora',
    name: 'Aurora 오로라',
    tagline: '에메랄드 오로라와 사이언 빛 띠가 정거장 창밖을 채우는 풍경',
    category: 'space',
    preview: { canvas: '#04140e', elevated: '#0a1f17', primary: '#10b981', ink: '#ecfdf5' },
    hubOrbs: ['#10b981', '#06b6d4', '#a855f7'],
  },
  {
    id: 'space-plasma',
    name: 'Plasma 핑크',
    tagline: '핑크·마젠타·바이올렛이 박동하는 네온 플라즈마 룸',
    category: 'space',
    preview: { canvas: '#0e0612', elevated: '#180a1c', primary: '#ec4899', ink: '#fdf4ff' },
    hubOrbs: ['#ec4899', '#a855f7', '#22d3ee'],
  },
];

export const DEFAULT_THEME_ID = 'modena-cupertino';

export function getTheme(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}
