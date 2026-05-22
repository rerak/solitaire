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
  /** Preview colors used by the SettingsPage swatches. */
  preview: {
    canvas: string;
    elevated: string;
    primary: string;
    ink: string;
  };
};

export const THEMES: Theme[] = [
  {
    id: 'modena-cupertino',
    name: 'Modena × Cupertino',
    tagline: '페라리의 따뜻한 다크 캔버스와 애플의 절제된 타이포그래피',
    preview: { canvas: '#181818', elevated: '#1f1f21', primary: '#da291c', ink: '#ffffff' },
  },
  {
    id: 'cupertino-pearl',
    name: 'Cupertino Pearl',
    tagline: '애플 파치먼트 캔버스와 액션 블루 강조색',
    preview: { canvas: '#f5f5f7', elevated: '#ffffff', primary: '#0066cc', ink: '#1d1d1f' },
  },
  {
    id: 'monaco-night',
    name: 'Monaco Night',
    tagline: '한밤의 진흑과 일렉트릭 블루 전압',
    preview: { canvas: '#0a0a0c', elevated: '#141418', primary: '#2997ff', ink: '#ffffff' },
  },
  {
    id: 'paddock-green',
    name: 'Paddock Green',
    tagline: '브리티시 레이싱 그린과 골든 강조색',
    preview: { canvas: '#0d3320', elevated: '#13402a', primary: '#f6d24c', ink: '#f9f7ed' },
  },
];

export const DEFAULT_THEME_ID = 'modena-cupertino';

export function getTheme(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}
