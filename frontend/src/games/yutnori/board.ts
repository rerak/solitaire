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
  // 좌하 대각선 — 시각적 대칭용 (표준 한국 윷판은 X 형태).
  // 게임 룰상 15(좌하)엔 지름길이 없어 BOARD_GRAPH 에 path 는 없지만, 보드를
  // Y 가 아닌 X 로 보여주기 위해 시각적 노드만 추가. piece 가 여기 도달할 일 X.
  {
    id: 25,
    x: _interp(CENTER.x, _outerCoord(15).x, 1 / 3),
    y: _interp(CENTER.y, _outerCoord(15).y, 1 / 3),
    kind: 'normal',
  },
  {
    id: 30,
    x: _interp(CENTER.x, _outerCoord(15).x, 2 / 3),
    y: _interp(CENTER.y, _outerCoord(15).y, 2 / 3),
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

// 지름길 시각화용 선분 (출발 노드, 도착 노드 쌍).
// 표준 한국 윷판 = X 대칭 — 4개 대각선 모두 시각화.
// 게임 룰상 15(좌하) 지름길은 없지만, 시각적 대칭을 위해 28↔25↔30↔15 도 그림.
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
  [28, 25],
  [25, 30],
  [30, 15],
];

// ============================================================
// 보드 그래프 — 백엔드 backend/app/games/yutnori/board.py 와 동일.
// 클라이언트에서도 destination 계산이 필요해서 포트.
// ============================================================

/** 가상 도착 노드 — piece.position == GOAL 이면 완주 상태. */
export const GOAL = -1;
export const START = 20;

type NodeRule = {
  default_next: number;
  shortcut_next?: number;
  is_corner_choice?: boolean;
};

const BOARD_GRAPH: Record<number, NodeRule> = {
  20: { default_next: 1 },
  1: { default_next: 2 },
  2: { default_next: 3 },
  3: { default_next: 4 },
  4: { default_next: 5 },
  5: { default_next: 6, shortcut_next: 21, is_corner_choice: true },
  6: { default_next: 7 },
  7: { default_next: 8 },
  8: { default_next: 9 },
  9: { default_next: 10 },
  10: { default_next: 11, shortcut_next: 23, is_corner_choice: true },
  11: { default_next: 12 },
  12: { default_next: 13 },
  13: { default_next: 14 },
  14: { default_next: 15 },
  // 15 (왼쪽 아래 모서리) — 표준 윷놀이엔 이 모서리에 지름길이 없음. 외곽으로만 진행.
  15: { default_next: 16 },
  16: { default_next: 17 },
  17: { default_next: 18 },
  18: { default_next: 19 },
  19: { default_next: GOAL },
  21: { default_next: 22 },
  22: { default_next: 28 },
  23: { default_next: 24 },
  24: { default_next: 28 },
  28: { default_next: 27 },
  27: { default_next: 26 },
  26: { default_next: GOAL },
  25: { default_next: 26 },
};

// 빽도(-1) 시 들어온 길 한 칸 뒤. 백엔드 _DIAG_PREV 그대로.
const DIAG_PREV: Record<number, number> = {
  21: 5,
  22: 21,
  23: 10,
  24: 23,
  28: 22,
  27: 28,
  26: 27,
};

function isCornerChoice(pos: number): boolean {
  const r = BOARD_GRAPH[pos];
  return !!(r && r.is_corner_choice && r.shortcut_next !== undefined);
}

function nextPosition(pos: number, takeShortcut = false): number {
  if (pos === GOAL) return GOAL;
  const r = BOARD_GRAPH[pos];
  if (!r) return GOAL;
  if (takeShortcut && r.shortcut_next !== undefined) return r.shortcut_next;
  return r.default_next;
}

function prevPosition(pos: number): number {
  const idx = OUTER_ORDER.indexOf(pos);
  if (idx >= 0) {
    return OUTER_ORDER[(idx - 1 + OUTER_ORDER.length) % OUTER_ORDER.length];
  }
  return DIAG_PREV[pos] ?? pos;
}

/**
 * start 에서 steps 칸 진행했을 때의 최종 위치.
 * 모서리에 정확히 도착하면 자동으로 지름길을 탄다 (백엔드 compute_path 와 일치).
 * 빽도(steps<0) 는 들어온 길 역행.
 */
export function destinationFor(start: number, steps: number): number {
  if (steps === 0) return start;
  if (start === GOAL) return GOAL;
  let pos = start;
  if (steps > 0) {
    for (let i = 0; i < steps; i++) {
      const takeShort = i === 0 && isCornerChoice(pos);
      pos = nextPosition(pos, takeShort);
      if (pos === GOAL) break;
    }
  } else {
    for (let i = 0; i < -steps; i++) {
      const next = prevPosition(pos);
      if (next === pos) break;
      pos = next;
    }
  }
  return pos;
}
