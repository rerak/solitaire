/**
 * 윷놀이 보드 노드의 SVG 좌표.
 *
 * viewBox 좌표계 0..100 x 0..100 (정사각형). 보드 그릴 때 그 안에서
 * 각 노드 위치 + 모서리 강조 등을 함께 사용.
 *
 * 배치 (보는 사람 기준):
 *   - 출발/도착(20): 오른쪽 아래 모서리
 *   - 외곽 반시계: 위로 올라가서 (5번 오른쪽 위), 왼쪽으로 (10번 왼쪽 위),
 *     아래로 내려가서 (15번 왼쪽 아래), 오른쪽으로 돌아 (20번 도착)
 *   - 지름길: 5↔28 (\ 방향), 10↔28 (/ 방향)
 */
export type NodeCoord = {
  id: number;
  x: number;
  y: number;
  /** 일반 노드 / 모서리 / 중앙 — 시각적 강조 차이 */
  kind: 'normal' | 'corner' | 'center' | 'start';
};

// 외곽: 좌표가 (좌상=10,10) (우상=90,10) (우하=90,90) (좌하=10,90) 정사각형의 4변.
// 각 변에는 모서리 1 + 사이 4개 = 총 6점, 그 중 4점은 내부, 양 끝은 모서리.
// 외곽 한 변에 5칸 (모서리 포함). 20번이 우하, 5번이 우상, 10번이 좌상, 15번이 좌하.

const SIZE = 100;
const PADDING = 10;
const INNER = SIZE - PADDING * 2; // 80

function _outerCoord(idx: number): { x: number; y: number } {
  // idx 0..19, 시작=20 위치이지만 OUTER_ORDER 상 0번
  // OUTER_ORDER: [20, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]
  //
  // 20번: (right, bottom) = 우하
  // 1..4: 우변 (위로 올라감)
  // 5번: 우상
  // 6..9: 상변 (왼쪽으로)
  // 10번: 좌상
  // 11..14: 좌변 (아래로)
  // 15번: 좌하
  // 16..19: 하변 (오른쪽으로)

  // idx → (x, y)
  // 한 변 = INNER / 5 간격 (5칸이지만 시작점부터 4번 이동)
  const step = INNER / 5;

  if (idx === 0) {
    // 20번 (우하)
    return { x: PADDING + INNER, y: PADDING + INNER };
  }
  if (idx >= 1 && idx <= 5) {
    // 1..5: 우변 위로 (idx=5 가 우상)
    return { x: PADDING + INNER, y: PADDING + INNER - step * idx };
  }
  if (idx >= 6 && idx <= 10) {
    // 6..10: 상변 왼쪽 (idx=10 이 좌상)
    return { x: PADDING + INNER - step * (idx - 5), y: PADDING };
  }
  if (idx >= 11 && idx <= 15) {
    // 11..15: 좌변 아래 (idx=15 가 좌하)
    return { x: PADDING, y: PADDING + step * (idx - 10) };
  }
  // 16..19: 하변 오른쪽
  return { x: PADDING + step * (idx - 15), y: PADDING + INNER };
}

const OUTER_ORDER = [20, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];

function _outer(): NodeCoord[] {
  return OUTER_ORDER.map((id, i) => {
    const { x, y } = _outerCoord(i);
    let kind: NodeCoord['kind'] = 'normal';
    if (id === 5 || id === 10 || id === 15) kind = 'corner';
    if (id === 20) kind = 'start';
    return { id, x, y, kind };
  });
}

// 지름길:
// 5번 (우상) → 21 → 22 → 28(center) → 27 → 26 → 도착(20 방향) — 대각선 \
// 10번 (좌상) → 23 → 24 → 28(center) → 27 → 26 → 도착          — 대각선 /
// 두 지름길 모두 center 를 거치고 동일한 후반 경로(27, 26 → GOAL)를 공유.

const CENTER = { x: SIZE / 2, y: SIZE / 2 };

const DIAGONAL: NodeCoord[] = [
  // 5(우상) → center 방향 — 두 점 균등 분할
  {
    id: 21,
    x: _interp(_outerCoord(5).x, CENTER.x, 1 / 3),
    y: _interp(_outerCoord(5).y, CENTER.y, 1 / 3),
    kind: 'normal',
  },
  {
    id: 22,
    x: _interp(_outerCoord(5).x, CENTER.x, 2 / 3),
    y: _interp(_outerCoord(5).y, CENTER.y, 2 / 3),
    kind: 'normal',
  },
  // 10(좌상) → center
  {
    id: 23,
    x: _interp(_outerCoord(10).x, CENTER.x, 1 / 3),
    y: _interp(_outerCoord(10).y, CENTER.y, 1 / 3),
    kind: 'normal',
  },
  {
    id: 24,
    x: _interp(_outerCoord(10).x, CENTER.x, 2 / 3),
    y: _interp(_outerCoord(10).y, CENTER.y, 2 / 3),
    kind: 'normal',
  },
  // center
  { id: 28, x: CENTER.x, y: CENTER.y, kind: 'center' },
  // center → 20(우하) 방향
  {
    id: 27,
    x: _interp(CENTER.x, _outerCoord(0).x, 1 / 3),
    y: _interp(CENTER.y, _outerCoord(0).y, 1 / 3),
    kind: 'normal',
  },
  {
    id: 26,
    x: _interp(CENTER.x, _outerCoord(0).x, 2 / 3),
    y: _interp(CENTER.y, _outerCoord(0).y, 2 / 3),
    kind: 'normal',
  },
  // 25는 백엔드에 fallback 으로 정의되어 있지만 실제 게임에서는 거의 안 쓰임.
  // SVG 에 표시 안 하더라도 어쨌든 객체에는 포함 (디버그용).
  {
    id: 25,
    x: _interp(CENTER.x, _outerCoord(15).x, 1 / 2),
    y: _interp(CENTER.y, _outerCoord(15).y, 1 / 2),
    kind: 'normal',
  },
];

function _interp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export const NODES: NodeCoord[] = [..._outer(), ...DIAGONAL];

export const NODE_BY_ID: Record<number, NodeCoord> = Object.fromEntries(
  NODES.map((n) => [n.id, n]),
);

// 지름길 시각화용 선분 (출발 노드, 도착 노드 쌍)
export const SHORTCUT_LINES: [number, number][] = [
  [5, 21],
  [21, 22],
  [22, 28],
  [10, 23],
  [23, 24],
  [24, 28],
  [28, 27],
  [27, 26],
  [26, 20],
];
