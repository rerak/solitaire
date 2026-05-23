/**
 * 룸 가구 카탈로그 — 종류, 기본 사이즈, 색상 옵션 정의.
 *
 * 각 가구는 SVG group 으로 렌더링됨 (renderer 는 MyRoom 에서 분기).
 * 데이터 모델: { id, kind, x, y, color? } — x/y 는 SVG 좌표 (가구 중심).
 */

export type FurnitureKind =
  | 'couch'
  | 'bookshelf'
  | 'plant'
  | 'frame'
  | 'clock'
  | 'rug'
  | 'computer-desk'
  | 'lamp'
  | 'bed'
  | 'chair'
  | 'tv';

export type FurnitureItem = {
  id: string;
  kind: FurnitureKind;
  x: number;
  y: number;
  color?: string;
};

export type FurnitureSpec = {
  kind: FurnitureKind;
  label: string;
  /** approximate bounding box for layout / drag clamping */
  width: number;
  height: number;
  /** default color (some items have multiple palettes) */
  defaultColor: string;
  /** rotating click cycles through these colors in edit mode */
  colorOptions: string[];
};

export const FURNITURE_CATALOG: Record<FurnitureKind, FurnitureSpec> = {
  couch: {
    kind: 'couch',
    label: '소파',
    width: 180,
    height: 80,
    defaultColor: '#3b3a52',
    colorOptions: ['#3b3a52', '#7c2d12', '#1e3a8a', '#dc2626', '#22c55e'],
  },
  bookshelf: {
    kind: 'bookshelf',
    label: '책장',
    width: 100,
    height: 120,
    defaultColor: '#5c3a1d',
    colorOptions: ['#5c3a1d', '#1f1633', '#0f172a', '#7c2d12'],
  },
  plant: {
    kind: 'plant',
    label: '화분',
    width: 60,
    height: 70,
    defaultColor: '#22c55e',
    colorOptions: ['#22c55e', '#84cc16', '#16a34a', '#f97316'],
  },
  frame: {
    kind: 'frame',
    label: '액자',
    width: 80,
    height: 60,
    defaultColor: '#22d3ee',
    colorOptions: ['#22d3ee', '#a855f7', '#f472b6', '#fde047', '#22c55e'],
  },
  clock: {
    kind: 'clock',
    label: '벽시계',
    width: 64,
    height: 64,
    defaultColor: '#fef3c7',
    colorOptions: ['#fef3c7', '#1f2937', '#7c2d12'],
  },
  rug: {
    kind: 'rug',
    label: '카펫',
    width: 460,
    height: 130,
    defaultColor: '#a855f7',
    colorOptions: ['#a855f7', '#dc2626', '#22d3ee', '#fde047', '#22c55e', '#f472b6'],
  },
  'computer-desk': {
    kind: 'computer-desk',
    label: '컴퓨터 책상',
    width: 180,
    height: 110,
    defaultColor: '#5c3a1d',
    colorOptions: ['#5c3a1d', '#1f1633', '#0f172a'],
  },
  lamp: {
    kind: 'lamp',
    label: '램프',
    width: 40,
    height: 90,
    defaultColor: '#fde047',
    colorOptions: ['#fde047', '#22d3ee', '#f472b6', '#a855f7'],
  },
  bed: {
    kind: 'bed',
    label: '침대',
    width: 200,
    height: 120,
    defaultColor: '#f472b6',
    colorOptions: ['#f472b6', '#3b82f6', '#22c55e', '#a855f7', '#dc2626'],
  },
  chair: {
    kind: 'chair',
    label: '의자',
    width: 60,
    height: 70,
    defaultColor: '#7c2d12',
    colorOptions: ['#7c2d12', '#3b3a52', '#1e3a8a', '#22c55e'],
  },
  tv: {
    kind: 'tv',
    label: 'TV',
    width: 100,
    height: 70,
    defaultColor: '#1f1633',
    colorOptions: ['#1f1633', '#0c0a1a'],
  },
};

export const ALL_KINDS: FurnitureKind[] = Object.keys(FURNITURE_CATALOG) as FurnitureKind[];

/** 처음 가구 없을 때 보여줄 기본 배치 — 예전 정적 인테리어 비슷하게. */
export const DEFAULT_LAYOUT_ITEMS: FurnitureItem[] = [
  { id: 'default-rug', kind: 'rug', x: 500, y: 380, color: '#a855f7' },
  { id: 'default-couch', kind: 'couch', x: 150, y: 460, color: '#3b3a52' },
  { id: 'default-bookshelf', kind: 'bookshelf', x: 590, y: 360, color: '#5c3a1d' },
  { id: 'default-plant', kind: 'plant', x: 405, y: 470, color: '#22c55e' },
  { id: 'default-desk', kind: 'computer-desk', x: 850, y: 400, color: '#5c3a1d' },
  { id: 'default-clock', kind: 'clock', x: 780, y: 70, color: '#fef3c7' },
  { id: 'default-frame', kind: 'frame', x: 640, y: 60, color: '#22d3ee' },
];

/**
 * SVG 그룹으로 가구 한 개 그리기 — 데이터에서 직접.
 * (positionMode='center' — x/y 는 가구 중심)
 */
export function renderFurniture(item: FurnitureItem): React.ReactNode {
  const spec = FURNITURE_CATALOG[item.kind];
  const color = item.color ?? spec.defaultColor;

  switch (item.kind) {
    case 'rug':
      return (
        <g transform={`translate(${item.x}, ${item.y})`}>
          <ellipse cx={0} cy={0} rx={spec.width / 2} ry={spec.height / 2} fill={color} opacity={0.25} />
          <ellipse cx={0} cy={0} rx={spec.width / 2 - 40} ry={spec.height / 2 - 18} fill={color} opacity={0.4} />
        </g>
      );
    case 'couch':
      return (
        <g transform={`translate(${item.x}, ${item.y})`}>
          {/* 좌판 */}
          <rect x={-90} y={-10} width={180} height={50} rx={8} fill={color} stroke="#1f1633" strokeWidth={2} />
          {/* 등받이 */}
          <rect x={-90} y={-40} width={180} height={32} rx={8} fill={shade(color, 1.15)} stroke="#1f1633" strokeWidth={2} />
          {/* 팔걸이 */}
          <rect x={-95} y={-30} width={20} height={70} rx={4} fill={color} stroke="#1f1633" strokeWidth={2} />
          <rect x={75} y={-30} width={20} height={70} rx={4} fill={color} stroke="#1f1633" strokeWidth={2} />
        </g>
      );
    case 'bookshelf':
      return (
        <g transform={`translate(${item.x}, ${item.y})`}>
          <rect x={-50} y={-60} width={100} height={120} fill={color} stroke="#3b2410" strokeWidth={2} />
          {[-30, 0, 30].map((yy) => (
            <line key={yy} x1={-50} y1={yy} x2={50} y2={yy} stroke="#3b2410" strokeWidth={2} />
          ))}
          {/* 책들 */}
          {(['#dc2626', '#facc15', '#22c55e', '#a855f7', '#06b6d4'] as const).map((c, i) => (
            <rect key={i} x={-44 + i * 15} y={-50} width={12} height={20} fill={c} stroke="#1f1633" strokeWidth={1} />
          ))}
          {(['#f472b6', '#3b82f6', '#fde047', '#22c55e'] as const).map((c, i) => (
            <rect key={i} x={-40 + i * 15} y={10} width={12} height={20} fill={c} stroke="#1f1633" strokeWidth={1} />
          ))}
        </g>
      );
    case 'plant':
      return (
        <g transform={`translate(${item.x}, ${item.y})`}>
          {/* 화분 */}
          <rect x={-25} y={10} width={50} height={25} fill="#7c2d12" stroke="#3b2410" strokeWidth={1.5} />
          {/* 잎 */}
          <ellipse cx={0} cy={0} rx={32} ry={18} fill={color} />
          <ellipse cx={-10} cy={-12} rx={22} ry={14} fill={color} />
          <ellipse cx={13} cy={-10} rx={20} ry={14} fill={shade(color, 0.85)} />
        </g>
      );
    case 'frame':
      return (
        <g transform={`translate(${item.x}, ${item.y})`}>
          <rect x={-40} y={-30} width={80} height={60} fill="#3b2410" stroke="#7c5e3a" strokeWidth={3} />
          <rect x={-32} y={-22} width={64} height={44} fill={color} opacity={0.5} />
          <text x={0} y={6} textAnchor="middle" fill="#fff" fontSize={18} fontWeight={700}>★</text>
        </g>
      );
    case 'clock':
      return (
        <g transform={`translate(${item.x}, ${item.y})`}>
          <circle r={32} fill={color} stroke="#7c2d12" strokeWidth={3} />
          <line x1={0} y1={0} x2={0} y2={-22} stroke="#0c0a1a" strokeWidth={3} strokeLinecap="round" />
          <line x1={0} y1={0} x2={17} y2={0} stroke="#0c0a1a" strokeWidth={2} strokeLinecap="round" />
          <circle r={3} fill="#0c0a1a" />
        </g>
      );
    case 'computer-desk':
      return (
        <g transform={`translate(${item.x}, ${item.y})`} data-action="computer">
          {/* 책상 윗판 */}
          <rect x={-90} y={20} width={180} height={20} fill={color} stroke="#3b2410" strokeWidth={2} />
          {/* 다리 */}
          <rect x={-86} y={40} width={10} height={50} fill={color} stroke="#3b2410" strokeWidth={2} />
          <rect x={76} y={40} width={10} height={50} fill={color} stroke="#3b2410" strokeWidth={2} />
          {/* 모니터 */}
          <rect x={-40} y={-24} width={80} height={44} fill="#1f1633" stroke="#0c0a1a" strokeWidth={2} />
          <rect x={-36} y={-20} width={72} height={34} fill="#06b6d4" opacity={0.6} />
          <text x={0} y={6} textAnchor="middle" fill="#fff" fontSize={9} fontWeight={700} style={{ pointerEvents: 'none' }}>HUB</text>
          <rect x={-10} y={20} width={20} height={6} fill="#3b3a52" />
        </g>
      );
    case 'lamp':
      return (
        <g transform={`translate(${item.x}, ${item.y})`}>
          {/* 갓 */}
          <polygon points="-18,-30 18,-30 22,-10 -22,-10" fill={color} stroke="#1f1633" strokeWidth={1.5} />
          {/* 기둥 */}
          <rect x={-3} y={-10} width={6} height={50} fill="#3b3a52" />
          {/* 받침 */}
          <ellipse cx={0} cy={42} rx={16} ry={4} fill="#1f1633" />
          {/* 발광 */}
          <ellipse cx={0} cy={-5} rx={26} ry={8} fill={color} opacity={0.25} />
        </g>
      );
    case 'bed':
      return (
        <g transform={`translate(${item.x}, ${item.y})`}>
          {/* 침대 프레임 */}
          <rect x={-100} y={-50} width={200} height={120} rx={6} fill="#5c3a1d" stroke="#3b2410" strokeWidth={2} />
          {/* 매트리스 */}
          <rect x={-94} y={-44} width={188} height={70} fill="#f5f5ff" stroke="#3b2410" strokeWidth={1} />
          {/* 베개 */}
          <rect x={-86} y={-38} width={50} height={28} rx={4} fill="#fef3c7" stroke="#7c2d12" strokeWidth={1} />
          {/* 이불 */}
          <rect x={-94} y={-10} width={188} height={36} fill={color} stroke="#1f1633" strokeWidth={1} />
        </g>
      );
    case 'chair':
      return (
        <g transform={`translate(${item.x}, ${item.y})`}>
          <rect x={-22} y={-30} width={44} height={30} rx={4} fill={shade(color, 1.1)} stroke="#1f1633" strokeWidth={2} />
          <rect x={-22} y={-2} width={44} height={10} fill={color} stroke="#1f1633" strokeWidth={2} />
          <rect x={-22} y={8} width={6} height={25} fill={color} />
          <rect x={16} y={8} width={6} height={25} fill={color} />
        </g>
      );
    case 'tv':
      return (
        <g transform={`translate(${item.x}, ${item.y})`}>
          <rect x={-50} y={-32} width={100} height={60} fill={color} stroke="#0c0a1a" strokeWidth={2} />
          <rect x={-46} y={-28} width={92} height={50} fill="#06b6d4" opacity={0.7} />
          <rect x={-46} y={-28} width={92} height={50} fill="url(#tv-static)" opacity={0.3} />
          <rect x={-15} y={28} width={30} height={6} fill="#0c0a1a" />
        </g>
      );
  }
  return null;
}

/** 색 셰이드 (lighter > 1, darker < 1) — 단순 multiplier. */
function shade(hex: string, factor: number): string {
  const h = hex.replace('#', '');
  const r = Math.min(255, Math.round(parseInt(h.slice(0, 2), 16) * factor));
  const g = Math.min(255, Math.round(parseInt(h.slice(2, 4), 16) * factor));
  const b = Math.min(255, Math.round(parseInt(h.slice(4, 6), 16) * factor));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}
