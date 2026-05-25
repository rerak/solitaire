/**
 * 2048 — 4×4 그리드 슬라이드 머지 퍼즐. 같은 숫자 두 타일이 만나면 합쳐서 2배.
 * 목표: 2048 타일 생성 (이후 'continue' 로 계속 가능). 게임 종료: 빈 칸 없음 + 머지 불가.
 *
 * 모든 함수는 순수 — state + action → new state.
 *
 * 핵심 설계:
 *  - slideRowLeft: 한 줄을 왼쪽으로 모은 뒤 인접 동일 값 1회 머지 ('cascading merge' 금지 —
 *    [2,2,4] → [4,4] 가 아니라 [4,4,0]). 표준 2048 룰.
 *  - slideBoard: 방향별로 transpose / reverseRows 조합으로 왼쪽 슬라이드를 재활용.
 *  - tryMove: 보드가 변하지 않으면 (boardsEqual) 새 타일 spawn 안 함 — '제자리 무동작' 보호.
 *  - spawnTile: 90% 확률 2, 10% 확률 4 — 표준 분포.
 *  - 시드 RNG: 일일 챌린지 + 리플레이 deterministic 보장. seed 고정 + 같은 move 시퀀스
 *    → 보드 완벽 재현 (이게 replay.ts 의 기반).
 *  - hasAnyMoves: 빈 칸 있거나 인접 동일 값 있으면 진행 가능. 둘 다 없으면 game over.
 */

export const BOARD_SIZE = 4;
export const TARGET_TILE = 2048;

export type Tile = number; // 0 = empty
export type Board = Tile[][];

export type Direction = 'up' | 'down' | 'left' | 'right';

export type GameState = {
  board: Board;
  score: number;
  isGameOver: boolean;
  /** 2048 도달 시점 — once 만 true (계속 플레이 가능) */
  hasReached2048: boolean;
  /** 사용자가 "계속" 을 눌렀는지. 누르면 isGameOver 가 (보드 막혔을 때만) 발동. */
  continued: boolean;
  /** 이번 액션으로 만들어진 가장 큰 합쳐진 타일 (FX 용) */
  lastMergeMax: number;
};

function emptyBoard(): Board {
  return Array.from({ length: BOARD_SIZE }, () =>
    Array<Tile>(BOARD_SIZE).fill(0),
  );
}

function emptyCells(board: Board): Array<[number, number]> {
  const cells: Array<[number, number]> = [];
  for (let y = 0; y < BOARD_SIZE; y++) {
    for (let x = 0; x < BOARD_SIZE; x++) {
      if (board[y][x] === 0) cells.push([y, x]);
    }
  }
  return cells;
}

// ---- 시드 가능한 RNG (mulberry32) ----
let rngState: number | null = null;
function setSeed(seed: number) {
  rngState = seed >>> 0;
}
function resetSeed() {
  rngState = null;
}
function rand(): number {
  if (rngState === null) return Math.random();
  rngState = (rngState + 0x6d2b79f5) >>> 0;
  let t = rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function spawnTile(board: Board): Board {
  const empties = emptyCells(board);
  if (empties.length === 0) return board;
  const [y, x] = empties[Math.floor(rand() * empties.length)];
  const next = board.map((row) => row.slice());
  // 90% 확률 2, 10% 확률 4
  next[y][x] = rand() < 0.9 ? 2 : 4;
  return next;
}

export function createGame(seed?: number): GameState {
  if (seed !== undefined) setSeed(seed);
  else resetSeed();
  let board = emptyBoard();
  board = spawnTile(board);
  board = spawnTile(board);
  return {
    board,
    score: 0,
    isGameOver: false,
    hasReached2048: false,
    continued: false,
    lastMergeMax: 0,
  };
}

/** 한 줄 (왼쪽으로 모음 + 같은 값 한 번만 병합). 점수와 max merge tile 도 반환. */
function slideRowLeft(row: Tile[]): { row: Tile[]; gained: number; mergeMax: number } {
  const compact = row.filter((v) => v !== 0);
  const merged: Tile[] = [];
  let gained = 0;
  let mergeMax = 0;
  for (let i = 0; i < compact.length; i++) {
    if (i + 1 < compact.length && compact[i] === compact[i + 1]) {
      const m = compact[i] * 2;
      merged.push(m);
      gained += m;
      if (m > mergeMax) mergeMax = m;
      i++; // skip next
    } else {
      merged.push(compact[i]);
    }
  }
  while (merged.length < BOARD_SIZE) merged.push(0);
  return { row: merged, gained, mergeMax };
}

function transpose(board: Board): Board {
  const next = emptyBoard();
  for (let y = 0; y < BOARD_SIZE; y++) {
    for (let x = 0; x < BOARD_SIZE; x++) {
      next[x][y] = board[y][x];
    }
  }
  return next;
}

function reverseRows(board: Board): Board {
  return board.map((row) => row.slice().reverse());
}

function boardsEqual(a: Board, b: Board): boolean {
  for (let y = 0; y < BOARD_SIZE; y++) {
    for (let x = 0; x < BOARD_SIZE; x++) {
      if (a[y][x] !== b[y][x]) return false;
    }
  }
  return true;
}

function slideBoardLeft(board: Board): { board: Board; gained: number; mergeMax: number } {
  let gained = 0;
  let mergeMax = 0;
  const next: Board = [];
  for (const row of board) {
    const r = slideRowLeft(row);
    gained += r.gained;
    if (r.mergeMax > mergeMax) mergeMax = r.mergeMax;
    next.push(r.row);
  }
  return { board: next, gained, mergeMax };
}

function slideBoard(board: Board, dir: Direction): { board: Board; gained: number; mergeMax: number } {
  if (dir === 'left') return slideBoardLeft(board);
  if (dir === 'right') {
    const r = slideBoardLeft(reverseRows(board));
    return { ...r, board: reverseRows(r.board) };
  }
  if (dir === 'up') {
    const r = slideBoardLeft(transpose(board));
    return { ...r, board: transpose(r.board) };
  }
  // down
  const r = slideBoardLeft(reverseRows(transpose(board)));
  return { ...r, board: transpose(reverseRows(r.board)) };
}

function hasAnyMoves(board: Board): boolean {
  if (emptyCells(board).length > 0) return true;
  // 인접 셀과 동일한 값이 있으면 movable
  for (let y = 0; y < BOARD_SIZE; y++) {
    for (let x = 0; x < BOARD_SIZE; x++) {
      const v = board[y][x];
      if (x + 1 < BOARD_SIZE && board[y][x + 1] === v) return true;
      if (y + 1 < BOARD_SIZE && board[y + 1][x] === v) return true;
    }
  }
  return false;
}

export function tryMove(state: GameState, dir: Direction): GameState {
  if (state.isGameOver) return state;
  const { board: moved, gained, mergeMax } = slideBoard(state.board, dir);
  if (boardsEqual(state.board, moved)) {
    // 변화 없음 — 동작 X
    return state;
  }
  const withSpawn = spawnTile(moved);
  const reached2048 = state.hasReached2048 || mergeMax >= TARGET_TILE;
  const blocked = !hasAnyMoves(withSpawn);
  return {
    ...state,
    board: withSpawn,
    score: state.score + gained,
    hasReached2048: reached2048,
    isGameOver: blocked,
    lastMergeMax: mergeMax,
  };
}

export function continueAfterWin(state: GameState): GameState {
  return { ...state, continued: true };
}

/** 가장 큰 타일 값 — UI 표시용. */
export function maxTile(state: GameState): number {
  let m = 0;
  for (const row of state.board) for (const v of row) if (v > m) m = v;
  return m;
}
