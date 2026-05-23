/**
 * Match-3 퍼즐 (꿈의정원·애니팡·로얄매치 스타일).
 *
 * - 8x8 보드, 5 종류 타일.
 * - 인접한 두 타일을 swap 했을 때 3+ 매치가 생기면 적용, 아니면 되돌림.
 * - 매치 제거 → 위에서 내려오는 중력 → 빈 자리 새 타일 생성 → 새 매치 검사
 *   순으로 cascade 진행. 한 swap 으로 여러 단계 연쇄 가능.
 * - 25 moves 안에 최대 점수 (간단 모드, MVP).
 */

export const BOARD_SIZE = 8;
export const NUM_COLORS = 5;
export const MAX_MOVES = 25;

/** 한 타일. color = 0..NUM_COLORS-1. id 는 React key 안정용. */
export type Tile = {
  color: number;
  /** 매번 새 타일이 생기면 새 id. 같은 칸을 계속 차지하는 타일은 id 유지. */
  id: string;
};

export type Cell = Tile | null;
export type Board = Cell[][]; // [row][col]

export type GameState = {
  board: Board;
  score: number;
  movesLeft: number;
  /** 마지막 swap 이후의 cascade depth (보너스 점수 계산용) */
  lastCascade: number;
  /** 이번 매치로 제거된 타일 수 (FX 트리거용) */
  lastClearedCount: number;
  isOver: boolean;
};

// === 시드 가능한 RNG ===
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

function makeTile(color?: number): Tile {
  return { color: color ?? randomColor(), id: freshId() };
}

/** 매치 없이 시작하는 초기 보드 생성. */
function generateBoardNoMatches(): Board {
  const board: Board = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    const row: Cell[] = [];
    for (let c = 0; c < BOARD_SIZE; c++) {
      // 위 두 칸 또는 왼쪽 두 칸과 같은 색이 되면 매치되므로 그 색은 제외.
      const banned = new Set<number>();
      if (r >= 2 && row[c] === undefined) {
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
    isOver: false,
  };
}

function cloneBoard(board: Board): Board {
  return board.map((row) => row.slice());
}

/** 인접 칸인지 (상하좌우만). */
export function areAdjacent(r1: number, c1: number, r2: number, c2: number): boolean {
  return Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1;
}

/** 매치 검출 — 같은 색이 가로/세로로 3개 이상 연속된 자리들. 중복 제거된 set. */
export function findMatchedPositions(board: Board): Set<string> {
  const matched = new Set<string>();
  // 가로
  for (let r = 0; r < BOARD_SIZE; r++) {
    let runStart = 0;
    for (let c = 1; c <= BOARD_SIZE; c++) {
      const prev = board[r][c - 1];
      const cur = c < BOARD_SIZE ? board[r][c] : null;
      const sameColor = !!(prev && cur && prev.color === cur.color);
      if (!sameColor) {
        const runLen = c - runStart;
        if (runLen >= 3) {
          for (let k = runStart; k < c; k++) matched.add(`${r},${k}`);
        }
        runStart = c;
      }
    }
  }
  // 세로
  for (let c = 0; c < BOARD_SIZE; c++) {
    let runStart = 0;
    for (let r = 1; r <= BOARD_SIZE; r++) {
      const prev = board[r - 1][c];
      const cur = r < BOARD_SIZE ? board[r][c] : null;
      const sameColor = !!(prev && cur && prev.color === cur.color);
      if (!sameColor) {
        const runLen = r - runStart;
        if (runLen >= 3) {
          for (let k = runStart; k < r; k++) matched.add(`${k},${c}`);
        }
        runStart = r;
      }
    }
  }
  return matched;
}

/** 매치된 자리를 null 로 비운 새 보드 + 점수 증가량. */
function removeMatches(board: Board, matched: Set<string>): { board: Board; gained: number } {
  const next = cloneBoard(board);
  let gained = 0;
  for (const key of matched) {
    const [r, c] = key.split(',').map(Number);
    next[r][c] = null;
    gained += 10;
  }
  // 3개 초과 매치 보너스 — 단순 처리: 매치당 1.2배 곱이 아니라 개수×개수×1.5
  if (matched.size >= 4) gained = Math.floor(gained * 1.3);
  if (matched.size >= 5) gained = Math.floor(gained * 1.5);
  return { board: next, gained };
}

/** 중력 — 빈 칸 위의 타일이 내려옴 + 위쪽 빈 자리는 새 타일로 채움. */
function applyGravityAndRefill(board: Board): Board {
  const next = cloneBoard(board);
  for (let c = 0; c < BOARD_SIZE; c++) {
    // 아래에서 위로 — 빈 자리를 위쪽의 첫 non-null 로 채움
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
    // 남은 위쪽 칸들 새 타일로
    for (let r = writeRow; r >= 0; r--) {
      next[r][c] = makeTile();
    }
  }
  return next;
}

/**
 * swap 후 매치가 있는지 — 있으면 cascade 끝까지 적용한 결과 반환.
 * 매치가 없으면 null (호출자가 swap 을 되돌림).
 */
export function tryApplySwap(
  state: GameState,
  r1: number,
  c1: number,
  r2: number,
  c2: number,
): GameState | null {
  if (state.movesLeft <= 0 || state.isOver) return null;
  if (!areAdjacent(r1, c1, r2, c2)) return null;

  let board = cloneBoard(state.board);
  const a = board[r1][c1];
  const b = board[r2][c2];
  if (!a || !b) return null;
  board[r1][c1] = b;
  board[r2][c2] = a;

  let matched = findMatchedPositions(board);
  if (matched.size === 0) return null; // 무효한 swap — 호출자가 시각적 되돌림

  let totalGained = 0;
  let cascade = 0;
  let totalCleared = 0;
  while (matched.size > 0) {
    const { board: cleared, gained } = removeMatches(board, matched);
    totalGained += gained;
    totalCleared += matched.size;
    cascade += 1;
    // cascade 보너스 — 2단째부터 1.5x, 3단째 2x ...
    if (cascade >= 2) {
      totalGained = Math.floor(totalGained * 1.0 + gained * (0.5 * (cascade - 1)));
    }
    board = applyGravityAndRefill(cleared);
    matched = findMatchedPositions(board);
  }

  const movesLeft = state.movesLeft - 1;
  return {
    ...state,
    board,
    score: state.score + totalGained,
    movesLeft,
    lastCascade: cascade,
    lastClearedCount: totalCleared,
    isOver: movesLeft <= 0,
  };
}

/** 가능한 move 가 하나라도 있는지 — 게임오버 조기 판단용. (MVP 는 사용 안 함) */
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
        if (findMatchedPositions(test).size > 0) return true;
      }
    }
  }
  return false;
}
