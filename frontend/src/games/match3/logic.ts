/**
 * 로얄 정원 — Match-3 퍼즐 (특수 타일 + 콤보 시스템).
 *
 * 8x8 보드, 5색 타일. 인접한 두 타일을 드래그/스와이프로 swap.
 *
 * 매치 룰:
 *   3매치 → 단순 제거
 *   가로 4매치 → 세로 폭탄 spawn (그 라인 활성화 시 column 전체 제거)
 *   세로 4매치 → 가로 폭탄 spawn
 *   L / T / ㄱ / ㄴ 등 코너 매치 (가로 + 세로 동시) → 3x3 박스 폭탄
 *   가로 또는 세로 5+ 매치 → 무지개 (color bomb)
 *
 * 콤보 (두 특수 타일을 swap 시점에 함께):
 *   h-bomb + v-bomb → 십자가 (해당 행 + 열 전체)
 *   h-bomb + h-bomb → 두 가로 줄
 *   v-bomb + v-bomb → 두 세로 줄
 *   h-bomb + box    → 가로 3줄 (box 중심 row±1)
 *   v-bomb + box    → 세로 3줄 (box 중심 col±1)
 *   box + box       → 6x6 영역
 *   rainbow + 일반   → 그 색 전부 제거
 *   rainbow + h-bomb → 그 색 전부를 h-bomb 으로 바꿔 동시 발동
 *   rainbow + v-bomb → 그 색 전부를 v-bomb 으로 바꿔 동시 발동
 *   rainbow + box    → 그 색 전부를 box 로 바꿔 동시 발동
 *   rainbow + rainbow → 보드 전체 제거
 */

export const BOARD_SIZE = 8;
export const NUM_COLORS = 5;
export const MAX_MOVES = 25;

/** 특수 타일 종류. 'normal' 은 평범한 색 타일. */
export type Special = 'normal' | 'h-bomb' | 'v-bomb' | 'box-bomb' | 'rainbow';

export type Tile = {
  /** 0..NUM_COLORS-1. rainbow 의 경우 의미 없음 (-1 사용). */
  color: number;
  special: Special;
  /** React key 안정용. */
  id: string;
};

export type Cell = Tile | null;
export type Board = Cell[][];

export type GameState = {
  board: Board;
  score: number;
  movesLeft: number;
  /** 마지막 swap 의 cascade depth (FX 트리거용). */
  lastCascade: number;
  /** 마지막 사이클에서 제거된 타일 수. */
  lastClearedCount: number;
  /** 마지막 swap 직후 제거된 자리들 "r,c" — UI 폭발 효과 위치 계산용. */
  lastAffectedKeys: string[];
  /** 마지막 swap 으로 발동된 특수 타일의 종류 (FX 선택용). */
  lastSpecialsTriggered: Special[];
  isOver: boolean;
};

// === Seedable RNG ===
let rngState: number | null = null;
export function setSeed(seed: number | null): void {
  rngState = seed === null ? null : seed >>> 0;
}
function rand(): number {
  if (rngState === null) return Math.random();
  rngState = (rngState! + 0x6d2b79f5) >>> 0;
  let t = rngState!;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

let _nextId = 0;
function freshId(): string {
  _nextId += 1;
  return `t${_nextId}`;
}

function randomColor(): number {
  return Math.floor(rand() * NUM_COLORS);
}

function makeTile(color?: number, special: Special = 'normal'): Tile {
  return {
    color: color !== undefined ? color : randomColor(),
    special,
    id: freshId(),
  };
}

function generateBoardNoMatches(): Board {
  const board: Board = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    const row: Cell[] = [];
    for (let c = 0; c < BOARD_SIZE; c++) {
      const banned = new Set<number>();
      if (r >= 2) {
        const a = board[r - 1]?.[c]?.color;
        const b = board[r - 2]?.[c]?.color;
        if (a !== undefined && a === b) banned.add(a);
      }
      if (c >= 2) {
        const a = row[c - 1]?.color;
        const b = row[c - 2]?.color;
        if (a !== undefined && a === b) banned.add(a);
      }
      let color = randomColor();
      let tries = 0;
      while (banned.has(color) && tries < 10) {
        color = randomColor();
        tries++;
      }
      row.push(makeTile(color));
    }
    board.push(row);
  }
  return board;
}

export function createGame(seed?: number): GameState {
  if (seed !== undefined) setSeed(seed);
  else setSeed(null);
  return {
    board: generateBoardNoMatches(),
    score: 0,
    movesLeft: MAX_MOVES,
    lastCascade: 0,
    lastClearedCount: 0,
    lastAffectedKeys: [],
    lastSpecialsTriggered: [],
    isOver: false,
  };
}

function cloneBoard(board: Board): Board {
  return board.map((row) => row.slice());
}

export function areAdjacent(r1: number, c1: number, r2: number, c2: number): boolean {
  return Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1;
}

function keyOf(r: number, c: number): string {
  return `${r},${c}`;
}
function parseKey(k: string): [number, number] {
  const [r, c] = k.split(',').map(Number);
  return [r, c];
}

// ============================================================
// 매치 검출 — 그룹 단위로
// ============================================================

type MatchGroup = {
  cells: string[]; // "r,c"
  rows: Set<number>;
  cols: Set<number>;
  color: number; // 그룹의 대표 색
};

/** 가로 또는 세로로 같은 색이 3+ 연속인 모든 자리를 찾는다. */
function findAllRuns(board: Board): { allMatched: Set<string>; adj: Map<string, Set<string>> } {
  const allMatched = new Set<string>();
  // 같은 run 내 인접 자리들끼리 연결해서 그룹 BFS 에 사용.
  const adj = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    if (!adj.has(a)) adj.set(a, new Set());
    if (!adj.has(b)) adj.set(b, new Set());
    adj.get(a)!.add(b);
    adj.get(b)!.add(a);
  };

  // 가로 run
  for (let r = 0; r < BOARD_SIZE; r++) {
    let runStart = 0;
    for (let c = 1; c <= BOARD_SIZE; c++) {
      const prev = board[r][c - 1];
      const cur = c < BOARD_SIZE ? board[r][c] : null;
      const sameColor =
        !!(prev && cur) &&
        prev.color === cur.color &&
        prev.special !== 'rainbow' &&
        cur.special !== 'rainbow';
      if (!sameColor) {
        const runLen = c - runStart;
        if (runLen >= 3) {
          for (let k = runStart; k < c; k++) {
            allMatched.add(keyOf(r, k));
            if (k > runStart) link(keyOf(r, k - 1), keyOf(r, k));
          }
        }
        runStart = c;
      }
    }
  }

  // 세로 run
  for (let c = 0; c < BOARD_SIZE; c++) {
    let runStart = 0;
    for (let r = 1; r <= BOARD_SIZE; r++) {
      const prev = board[r - 1][c];
      const cur = r < BOARD_SIZE ? board[r][c] : null;
      const sameColor =
        !!(prev && cur) &&
        prev.color === cur.color &&
        prev.special !== 'rainbow' &&
        cur.special !== 'rainbow';
      if (!sameColor) {
        const runLen = r - runStart;
        if (runLen >= 3) {
          for (let k = runStart; k < r; k++) {
            allMatched.add(keyOf(k, c));
            if (k > runStart) link(keyOf(k - 1, c), keyOf(k, c));
          }
        }
        runStart = r;
      }
    }
  }

  return { allMatched, adj };
}

/** 매치 자리들을 BFS 로 그룹화 (한 그룹 = 한 라인 또는 L/T 같은 연결된 다중 라인). */
function buildGroups(board: Board): MatchGroup[] {
  const { allMatched, adj } = findAllRuns(board);
  const visited = new Set<string>();
  const groups: MatchGroup[] = [];

  for (const start of allMatched) {
    if (visited.has(start)) continue;
    const cells: string[] = [];
    const rows = new Set<number>();
    const cols = new Set<number>();
    const queue = [start];
    visited.add(start);
    let color = -1;
    while (queue.length > 0) {
      const k = queue.shift()!;
      cells.push(k);
      const [r, c] = parseKey(k);
      rows.add(r);
      cols.add(c);
      const tile = board[r][c];
      if (tile && tile.special !== 'rainbow' && color === -1) color = tile.color;
      const neighbors = adj.get(k);
      if (neighbors) {
        for (const n of neighbors) {
          if (!visited.has(n)) {
            visited.add(n);
            queue.push(n);
          }
        }
      }
    }
    groups.push({ cells, rows, cols, color: color === -1 ? 0 : color });
  }
  return groups;
}

/** 그룹의 모양 → 생성할 special 결정. swap 자리에 가까운 cell 을 spawn 위치로. */
function specialForGroup(
  group: MatchGroup,
  swapCells?: string[],
): { special: Special; spawnKey: string } | null {
  const multiRow = group.rows.size >= 2;
  const multiCol = group.cols.size >= 2;
  const horizontal = !multiRow && multiCol; // 한 row 안의 가로 line
  const vertical = !multiCol && multiRow;   // 한 col 안의 세로 line

  let special: Special = 'normal';
  if (multiRow && multiCol) {
    // L / T / + / ㄱ / ㄴ 등 — box-bomb. 단 길이 3 줄 두 개만이 만나도 box.
    special = 'box-bomb';
  } else if (horizontal) {
    const len = group.cells.length;
    if (len >= 5) special = 'rainbow';
    else if (len === 4) special = 'v-bomb';
  } else if (vertical) {
    const len = group.cells.length;
    if (len >= 5) special = 'rainbow';
    else if (len === 4) special = 'h-bomb';
  } else {
    return null; // 길이 3 일반 매치
  }
  if (special === 'normal') return null;

  // Spawn 위치 — swap 자리 우선, 없으면 box-bomb 의 경우 교차점, 그 외 그룹 중앙.
  let spawnKey = group.cells[Math.floor(group.cells.length / 2)];
  if (swapCells) {
    for (const sc of swapCells) {
      if (group.cells.includes(sc)) {
        spawnKey = sc;
        break;
      }
    }
  } else if (multiRow && multiCol) {
    // box 의 경우 교차점 — row 와 col 빈도 가장 높은 자리.
    const counts = new Map<string, number>();
    for (const k of group.cells) {
      const [r, c] = parseKey(k);
      const score = (group.rows.has(r) ? 1 : 0) + (group.cols.has(c) ? 1 : 0);
      counts.set(k, score);
    }
    let best = -1;
    for (const k of group.cells) {
      const sc = counts.get(k) || 0;
      if (sc > best) {
        best = sc;
        spawnKey = k;
      }
    }
  }
  return { special, spawnKey };
}

// ============================================================
// 특수 타일 효과 영역
// ============================================================

function effectArea(
  board: Board,
  r: number,
  c: number,
  special: Special,
  rainbowColor?: number,
): Set<string> {
  const out = new Set<string>();
  if (special === 'h-bomb') {
    for (let cc = 0; cc < BOARD_SIZE; cc++) out.add(keyOf(r, cc));
  } else if (special === 'v-bomb') {
    for (let rr = 0; rr < BOARD_SIZE; rr++) out.add(keyOf(rr, c));
  } else if (special === 'box-bomb') {
    for (let rr = r - 1; rr <= r + 1; rr++) {
      for (let cc = c - 1; cc <= c + 1; cc++) {
        if (rr >= 0 && rr < BOARD_SIZE && cc >= 0 && cc < BOARD_SIZE) {
          out.add(keyOf(rr, cc));
        }
      }
    }
  } else if (special === 'rainbow') {
    // 무지개 단독 발동 — 대표 색 (rainbowColor) 의 모든 타일.
    const targetColor = rainbowColor ?? 0;
    for (let rr = 0; rr < BOARD_SIZE; rr++) {
      for (let cc = 0; cc < BOARD_SIZE; cc++) {
        const t = board[rr][cc];
        if (t && t.color === targetColor && t.special !== 'rainbow') {
          out.add(keyOf(rr, cc));
        }
      }
    }
  }
  return out;
}

/** 활성화 자리에 있는 특수 타일들이 추가 영역을 만들고, 그 영역의 특수 타일이
 *  또 다른 영역을 만드는 chain 처리. 시작 set 의 super-set 을 반환. */
function expandActivation(
  board: Board,
  initial: Set<string>,
  preservedSpawns: Set<string>,
): Set<string> {
  const toClear = new Set(initial);
  const queue: string[] = [...initial];
  const processed = new Set<string>(); // 특수 타일 발동 중복 방지

  while (queue.length > 0) {
    const k = queue.shift()!;
    if (processed.has(k)) continue;
    processed.add(k);
    if (preservedSpawns.has(k)) continue; // 이 자리는 spawn 이라 활성화 X
    const [r, c] = parseKey(k);
    const tile = board[r][c];
    if (!tile || tile.special === 'normal') continue;
    const rainbowColor = tile.special === 'rainbow' ? mostCommonColor(board) : undefined;
    const eff = effectArea(board, r, c, tile.special, rainbowColor);
    for (const ek of eff) {
      if (!toClear.has(ek)) {
        toClear.add(ek);
        queue.push(ek);
      }
    }
  }
  return toClear;
}

function mostCommonColor(board: Board): number {
  const counts = new Array(NUM_COLORS).fill(0);
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const t = board[r][c];
      if (t && t.special !== 'rainbow') counts[t.color]++;
    }
  }
  let best = 0;
  for (let i = 1; i < NUM_COLORS; i++) if (counts[i] > counts[best]) best = i;
  return best;
}

// ============================================================
// 콤보 (두 특수 타일 swap 시)
// ============================================================

/** swap 된 두 자리의 콤보 효과로 제거할 cell + 새 spawn 들. */
function comboEffect(
  board: Board,
  r1: number,
  c1: number,
  r2: number,
  c2: number,
): { cleared: Set<string>; transformSpecials: Map<string, Special> } | null {
  const a = board[r1][c1];
  const b = board[r2][c2];
  if (!a || !b) return null;
  if (a.special === 'normal' && b.special === 'normal') return null;
  // 한쪽이라도 rainbow 면 콤보 발동
  // 둘 다 special (rainbow 아닌 bomb 끼리) 면 콤보 발동
  // 한쪽만 special 이고 다른 쪽이 normal 이면 콤보 발동 X (일반 매치 처리)
  const aIsRainbow = a.special === 'rainbow';
  const bIsRainbow = b.special === 'rainbow';
  const aIsBomb = a.special !== 'normal' && !aIsRainbow;
  const bIsBomb = b.special !== 'normal' && !bIsRainbow;

  if (!aIsRainbow && !bIsRainbow && !(aIsBomb && bIsBomb)) {
    // 한쪽만 special + 다른쪽 normal → 콤보 아님
    return null;
  }

  const cleared = new Set<string>();
  const transformSpecials = new Map<string, Special>();

  // === Rainbow combos ===
  if (aIsRainbow && bIsRainbow) {
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) cleared.add(keyOf(r, c));
    }
    return { cleared, transformSpecials };
  }
  if (aIsRainbow || bIsRainbow) {
    const rainbow = aIsRainbow ? a : b;
    const other = aIsRainbow ? b : a;
    void rainbow;
    if (other.special === 'normal') {
      // 그 색 모두 제거
      for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          const t = board[r][c];
          if (t && t.color === other.color && t.special !== 'rainbow') {
            cleared.add(keyOf(r, c));
          }
        }
      }
      // 무지개 자리도 제거
      cleared.add(keyOf(r1, c1));
      cleared.add(keyOf(r2, c2));
      return { cleared, transformSpecials };
    }
    // rainbow + h/v/box: 같은 색 모든 타일을 그 special 로 변환 후 동시 발동.
    const targetColor = other.color;
    const promoteTo = other.special;
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const t = board[r][c];
        if (t && t.color === targetColor && t.special !== 'rainbow') {
          transformSpecials.set(keyOf(r, c), promoteTo);
          cleared.add(keyOf(r, c));
        }
      }
    }
    // 변환된 타일 각자의 효과 영역도 발동
    for (const k of [...cleared]) {
      const [r, c] = parseKey(k);
      const eff = effectArea(board, r, c, promoteTo);
      for (const ek of eff) cleared.add(ek);
    }
    cleared.add(keyOf(r1, c1));
    cleared.add(keyOf(r2, c2));
    return { cleared, transformSpecials };
  }

  // === Bomb + Bomb 조합 ===
  // 두 특수 타일 자체는 항상 제거.
  cleared.add(keyOf(r1, c1));
  cleared.add(keyOf(r2, c2));

  if (a.special === 'h-bomb' && b.special === 'h-bomb') {
    // 두 행 제거
    for (let c = 0; c < BOARD_SIZE; c++) {
      cleared.add(keyOf(r1, c));
      cleared.add(keyOf(r2, c));
    }
  } else if (a.special === 'v-bomb' && b.special === 'v-bomb') {
    // 두 열 제거
    for (let r = 0; r < BOARD_SIZE; r++) {
      cleared.add(keyOf(r, c1));
      cleared.add(keyOf(r, c2));
    }
  } else if (
    (a.special === 'h-bomb' && b.special === 'v-bomb') ||
    (a.special === 'v-bomb' && b.special === 'h-bomb')
  ) {
    // 십자가 — 그 행 + 그 열
    // h-bomb 의 row + v-bomb 의 col 사용
    const hBomb = a.special === 'h-bomb' ? { r: r1, c: c1 } : { r: r2, c: c2 };
    const vBomb = a.special === 'v-bomb' ? { r: r1, c: c1 } : { r: r2, c: c2 };
    for (let c = 0; c < BOARD_SIZE; c++) cleared.add(keyOf(hBomb.r, c));
    for (let r = 0; r < BOARD_SIZE; r++) cleared.add(keyOf(r, vBomb.c));
  } else if (
    (a.special === 'h-bomb' && b.special === 'box-bomb') ||
    (a.special === 'box-bomb' && b.special === 'h-bomb')
  ) {
    // 가로 3줄 — box 중심 row±1
    const box = a.special === 'box-bomb' ? { r: r1, c: c1 } : { r: r2, c: c2 };
    for (let dr = -1; dr <= 1; dr++) {
      const r = box.r + dr;
      if (r < 0 || r >= BOARD_SIZE) continue;
      for (let c = 0; c < BOARD_SIZE; c++) cleared.add(keyOf(r, c));
    }
  } else if (
    (a.special === 'v-bomb' && b.special === 'box-bomb') ||
    (a.special === 'box-bomb' && b.special === 'v-bomb')
  ) {
    // 세로 3줄
    const box = a.special === 'box-bomb' ? { r: r1, c: c1 } : { r: r2, c: c2 };
    for (let dc = -1; dc <= 1; dc++) {
      const c = box.c + dc;
      if (c < 0 || c >= BOARD_SIZE) continue;
      for (let r = 0; r < BOARD_SIZE; r++) cleared.add(keyOf(r, c));
    }
  } else if (a.special === 'box-bomb' && b.special === 'box-bomb') {
    // 6x6 — box 중심을 r1,c1 으로 잡고 ±3.
    const cr = r1;
    const cc = c1;
    for (let dr = -3; dr <= 2; dr++) {
      for (let dc = -3; dc <= 2; dc++) {
        const r = cr + dr;
        const c = cc + dc;
        if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE) {
          cleared.add(keyOf(r, c));
        }
      }
    }
  }

  return { cleared, transformSpecials };
}

// ============================================================
// Gravity + refill
// ============================================================

function applyGravityAndRefill(board: Board): Board {
  const next = cloneBoard(board);
  for (let c = 0; c < BOARD_SIZE; c++) {
    let writeRow = BOARD_SIZE - 1;
    for (let r = BOARD_SIZE - 1; r >= 0; r--) {
      const t = next[r][c];
      if (t !== null) {
        if (writeRow !== r) {
          next[writeRow][c] = t;
          next[r][c] = null;
        }
        writeRow--;
      }
    }
    for (let r = writeRow; r >= 0; r--) {
      next[r][c] = makeTile();
    }
  }
  return next;
}

// ============================================================
// 매치 → 제거 → 중력 cascade
// ============================================================

type ResolveResult = {
  board: Board;
  totalCleared: number;
  totalGained: number;
  cascade: number;
  /** 모든 cascade 단계에서 제거된 자리들의 union — UI 폭발 위치용. */
  affected: string[];
  /** 활성화된 특수 타일들의 종류 (sparkle/burst FX 색상/모드 결정). */
  specialsTriggered: Special[];
};

/** 매치 + 특수 타일 활성화 + 중력 cascade. swap 자리는 첫 사이클에서만 spawn 우선. */
function resolveCascade(
  board: Board,
  swapCells?: [string, string],
): ResolveResult {
  let cur = board;
  let totalCleared = 0;
  let totalGained = 0;
  let cascade = 0;
  let pendingSwap = swapCells;
  const affected: string[] = [];
  const specialsTriggered: Special[] = [];

  for (let iter = 0; iter < 30; iter++) {
    const groups = buildGroups(cur);
    if (groups.length === 0) break;
    cascade++;

    const allMatched = new Set<string>();
    const spawns: { key: string; special: Special; color: number }[] = [];
    for (const g of groups) {
      for (const k of g.cells) allMatched.add(k);
      const sp = specialForGroup(g, pendingSwap ? [...pendingSwap] : undefined);
      if (sp) {
        spawns.push({ key: sp.spawnKey, special: sp.special, color: g.color });
      }
    }

    const baseGain = allMatched.size * 10;
    const cascadeBonus = cascade >= 2 ? 1 + 0.5 * (cascade - 1) : 1;
    let cycleGain = Math.floor(baseGain * cascadeBonus);
    for (const g of groups) {
      if (g.cells.length >= 5) cycleGain += 50;
      else if (g.cells.length >= 4) cycleGain += 20;
    }
    totalGained += cycleGain;

    const preservedSpawns = new Set(spawns.map((s) => s.key));

    // 사용자 요청: 폭탄이 "자기 멋대로 터지는" 느낌 줄이기.
    //   - 첫 사이클 (swap 직후 매치): 폭탄 활성화 영역 확장 — 사용자가 swap 으로
    //     의도해서 만든 매치이므로 폭탄도 함께 터지는 게 자연스럽다.
    //   - 두 번째 이후 cascade (자동 매치): 폭탄이 휘말려도 활성화 영역 없이 그냥
    //     일반 카드처럼 제거. 사용자가 통제하지 않은 cascade 가 폭탄을 마음대로
    //     발동시키는 일을 막는다.
    const isUserCycle = iter === 0;
    if (isUserCycle) {
      for (const k of allMatched) {
        const [r, c] = parseKey(k);
        const t = cur[r][c];
        if (t && t.special !== 'normal' && !preservedSpawns.has(k)) {
          specialsTriggered.push(t.special);
        }
      }
    }

    const cleared = isUserCycle
      ? expandActivation(cur, allMatched, preservedSpawns)
      : new Set(allMatched);
    totalCleared += cleared.size;
    for (const k of cleared) affected.push(k);

    const next = cloneBoard(cur);
    for (const k of cleared) {
      const [r, c] = parseKey(k);
      next[r][c] = null;
    }
    for (const sp of spawns) {
      const [r, c] = parseKey(sp.key);
      next[r][c] = makeTile(sp.color, sp.special);
    }
    cur = applyGravityAndRefill(next);
    pendingSwap = undefined;
  }
  return { board: cur, totalCleared, totalGained, cascade, affected, specialsTriggered };
}

// ============================================================
// 외부 API — swap 시도
// ============================================================

/** swap 후 매치 또는 콤보가 생기면 cascade 끝까지 적용한 결과 반환. 아니면 null. */
export function tryApplySwap(
  state: GameState,
  r1: number,
  c1: number,
  r2: number,
  c2: number,
): GameState | null {
  if (state.movesLeft <= 0 || state.isOver) return null;
  if (!areAdjacent(r1, c1, r2, c2)) return null;

  // 1. swap 실행
  const swapped = cloneBoard(state.board);
  const a = swapped[r1][c1];
  const b = swapped[r2][c2];
  if (!a || !b) return null;
  swapped[r1][c1] = b;
  swapped[r2][c2] = a;

  // 2. 콤보 효과 (둘 다 special 인 경우)
  const combo = comboEffect(swapped, r1, c1, r2, c2);
  let board = swapped;
  let comboGained = 0;
  let comboCleared = 0;

  if (combo) {
    // 변환된 타일들의 special 갱신
    const transformed = cloneBoard(board);
    for (const [k, sp] of combo.transformSpecials) {
      const [r, c] = parseKey(k);
      const t = transformed[r][c];
      if (t) transformed[r][c] = { ...t, special: sp };
    }
    // 콤보 영역 제거
    const next = cloneBoard(transformed);
    for (const k of combo.cleared) {
      const [r, c] = parseKey(k);
      next[r][c] = null;
    }
    comboCleared = combo.cleared.size;
    comboGained = comboCleared * 15; // 콤보는 보너스
    board = applyGravityAndRefill(next);
  } else {
    // 일반 매치 — 매치가 있어야 swap 성공
    const groups = buildGroups(board);
    if (groups.length === 0) return null;
  }

  // 3. cascade
  const swapCells: [string, string] = [keyOf(r1, c1), keyOf(r2, c2)];
  const result = resolveCascade(board, combo ? undefined : swapCells);

  // affected — combo + cascade union
  const affected = [...(combo?.cleared ?? []), ...result.affected];
  // 콤보로 발동된 특수 타일 종류
  const comboSpecials: Special[] = [];
  if (combo) {
    if (a.special !== 'normal') comboSpecials.push(a.special);
    if (b.special !== 'normal') comboSpecials.push(b.special);
  }

  const movesLeft = state.movesLeft - 1;
  return {
    ...state,
    board: result.board,
    score: state.score + comboGained + result.totalGained,
    movesLeft,
    lastCascade: (combo ? 1 : 0) + result.cascade,
    lastClearedCount: comboCleared + result.totalCleared,
    lastAffectedKeys: affected,
    lastSpecialsTriggered: [...comboSpecials, ...result.specialsTriggered],
    isOver: movesLeft <= 0,
  };
}

// ============================================================
// 헬퍼 — 이 보드에 매치가 있는지 (테스트용)
// ============================================================
export function hasAnyMove(board: Board): boolean {
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      for (const [dr, dc] of [
        [0, 1],
        [1, 0],
      ] as const) {
        const r2 = r + dr;
        const c2 = c + dc;
        if (r2 >= BOARD_SIZE || c2 >= BOARD_SIZE) continue;
        const test = cloneBoard(board);
        const a = test[r][c];
        const b = test[r2][c2];
        if (!a || !b) continue;
        test[r][c] = b;
        test[r2][c2] = a;
        if (buildGroups(test).length > 0) return true;
        // rainbow / bomb-bomb 콤보도 가능
        if (
          (a.special !== 'normal' && b.special !== 'normal') ||
          a.special === 'rainbow' ||
          b.special === 'rainbow'
        ) {
          return true;
        }
      }
    }
  }
  return false;
}
