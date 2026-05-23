/**
 * 테트리스 게임 로직.
 *
 * 모든 함수는 순수 — 상태를 받아 새 상태(또는 null)를 반환.
 */
import {
  BOARD_COLS,
  BOARD_ROWS,
  type Board,
  type Cell,
  type GameState,
  type Piece,
  type TetrominoType,
} from './types';
import { ALL_TYPES, PIECES } from './pieces';

function emptyBoard(): Board {
  return Array.from({ length: BOARD_ROWS }, () => Array<Cell>(BOARD_COLS).fill(0));
}

function randomType(): TetrominoType {
  return ALL_TYPES[Math.floor(rand() * ALL_TYPES.length)];
}

function spawnPiece(type: TetrominoType): Piece {
  // 보드 위쪽 중앙에 등장. y=-1 로 시작해 첫 틱에 0행으로 진입.
  return { type, x: 3, y: -1, rotation: 0 };
}

export function createGame(seed?: number): GameState {
  // 시드가 주어지면 결정적 RNG — 일일 챌린지 모드용
  if (seed !== undefined) {
    setSeed(seed);
  } else {
    resetSeed();
  }
  return {
    board: emptyBoard(),
    current: spawnPiece(randomType()),
    next: randomType(),
    score: 0,
    lines: 0,
    level: 1,
    isGameOver: false,
    isPaused: false,
    combo: 0,
    lastClearCount: 0,
  };
}

// === Seedable RNG ===
let rngState: number | null = null;
function setSeed(seed: number) {
  rngState = seed >>> 0;
}
function resetSeed() {
  rngState = null;
}
function rand(): number {
  if (rngState === null) return Math.random();
  // mulberry32
  rngState = (rngState + 0x6d2b79f5) >>> 0;
  let t = rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** 어떤 위치/회전에서 piece 가 board 와 충돌하는지 확인. */
function collides(board: Board, piece: Piece): boolean {
  const shape = PIECES[piece.type].shapes[piece.rotation];
  for (let dy = 0; dy < 4; dy++) {
    for (let dx = 0; dx < 4; dx++) {
      if (!shape[dy][dx]) continue;
      const x = piece.x + dx;
      const y = piece.y + dy;
      if (x < 0 || x >= BOARD_COLS || y >= BOARD_ROWS) return true;
      // y < 0 은 보드 위쪽 — 빈 공간으로 간주
      if (y >= 0 && board[y][x] !== 0) return true;
    }
  }
  return false;
}

/**
 * piece 를 board 에 잠근다. 새 board 를 반환.
 */
function lock(board: Board, piece: Piece): Board {
  const next = board.map((row) => row.slice());
  const shape = PIECES[piece.type].shapes[piece.rotation];
  for (let dy = 0; dy < 4; dy++) {
    for (let dx = 0; dx < 4; dx++) {
      if (!shape[dy][dx]) continue;
      const y = piece.y + dy;
      const x = piece.x + dx;
      if (y >= 0 && y < BOARD_ROWS && x >= 0 && x < BOARD_COLS) {
        next[y][x] = piece.type;
      }
    }
  }
  return next;
}

/**
 * 가득 찬 줄을 제거하고 위에서 빈 줄로 채운다.
 * @returns [새 board, 제거된 줄 수]
 */
function clearLines(board: Board): [Board, number] {
  const remaining = board.filter((row) => row.some((c) => c === 0));
  const cleared = BOARD_ROWS - remaining.length;
  if (cleared === 0) return [board, 0];
  const filler = Array.from({ length: cleared }, () => Array<Cell>(BOARD_COLS).fill(0));
  return [filler.concat(remaining), cleared];
}

/**
 * 줄 수에 따른 점수 (level 배수).
 */
function lineScore(linesCleared: number, level: number): number {
  const base = [0, 100, 300, 500, 800][linesCleared] ?? 0;
  return base * level;
}

// ----- 액션들. 가능하면 새 상태, 불가능하면 원본 그대로. -----

export function tryMove(state: GameState, dx: number, dy: number): GameState {
  if (state.isGameOver || state.isPaused) return state;
  const moved = { ...state.current, x: state.current.x + dx, y: state.current.y + dy };
  if (collides(state.board, moved)) return state;
  return { ...state, current: moved };
}

export function tryRotate(state: GameState, dir: 1 | -1): GameState {
  if (state.isGameOver || state.isPaused) return state;
  const r = ((state.current.rotation + dir + 4) % 4) as Piece['rotation'];
  // 간단한 벽킥: (0,0) → (±1,0) → (±2,0) → (0,-1) 순서로 시도
  const kicks: [number, number][] = [
    [0, 0],
    [-1, 0],
    [1, 0],
    [-2, 0],
    [2, 0],
    [0, -1],
  ];
  for (const [kx, ky] of kicks) {
    const candidate: Piece = {
      ...state.current,
      rotation: r,
      x: state.current.x + kx,
      y: state.current.y + ky,
    };
    if (!collides(state.board, candidate)) {
      return { ...state, current: candidate };
    }
  }
  return state;
}

/** 1칸 아래로. 더 못 내려가면 lock + 다음 piece. */
export function stepDown(state: GameState): GameState {
  if (state.isGameOver || state.isPaused) return state;
  const moved = { ...state.current, y: state.current.y + 1 };
  if (!collides(state.board, moved)) {
    return { ...state, current: moved };
  }
  return lockAndAdvance(state);
}

/** 소프트 드롭 — 1칸 내려가면 점수 +1, 못 내려가면 lock. */
export function softDrop(state: GameState): GameState {
  if (state.isGameOver || state.isPaused) return state;
  const moved = { ...state.current, y: state.current.y + 1 };
  if (!collides(state.board, moved)) {
    return { ...state, current: moved, score: state.score + 1 };
  }
  return lockAndAdvance(state);
}

/** 하드 드롭 — 더 내려갈 수 없을 때까지 떨어뜨림. 칸당 +2. */
export function hardDrop(state: GameState): GameState {
  if (state.isGameOver || state.isPaused) return state;
  let fall = 0;
  let cur = state.current;
  while (!collides(state.board, { ...cur, y: cur.y + 1 })) {
    cur = { ...cur, y: cur.y + 1 };
    fall++;
  }
  return lockAndAdvance({ ...state, current: cur, score: state.score + fall * 2 });
}

export function ghostY(state: GameState): number {
  let cur = state.current;
  while (!collides(state.board, { ...cur, y: cur.y + 1 })) {
    cur = { ...cur, y: cur.y + 1 };
  }
  return cur.y;
}

function lockAndAdvance(state: GameState): GameState {
  const lockedBoard = lock(state.board, state.current);
  const [cleared, count] = clearLines(lockedBoard);
  const newLines = state.lines + count;
  const newLevel = Math.floor(newLines / 10) + 1;
  // 콤보 계산 — 라인 클리어가 연속될 때마다 카운트, 없으면 0.
  const newCombo = count > 0 ? state.combo + 1 : 0;
  // 점수: 기본 lineScore × 콤보 보너스 (콤보 2 부터 1.5x, 3+ 부터 2x)
  let comboMult = 1;
  if (newCombo >= 5) comboMult = 3;
  else if (newCombo >= 3) comboMult = 2;
  else if (newCombo >= 2) comboMult = 1.5;
  const earned = Math.floor(lineScore(count, state.level) * comboMult);

  const nextPiece = spawnPiece(state.next);
  const isGameOver = collides(cleared, nextPiece);

  return {
    ...state,
    board: cleared,
    current: nextPiece,
    next: randomType(),
    score: state.score + earned,
    lines: newLines,
    level: newLevel,
    isGameOver,
    combo: newCombo,
    lastClearCount: count,
  };
}

export function togglePause(state: GameState): GameState {
  if (state.isGameOver) return state;
  return { ...state, isPaused: !state.isPaused };
}

/** 점수 기준 속도 티어 — 500점 마다 1 단계씩 올라간다. */
export function speedTierOf(score: number): number {
  return Math.floor(score / 500);
}

/**
 * 중력 틱 주기 (ms).
 * - 레벨이 1 오르면 약 15% 빨라짐 (라인 클리어 기반의 큰 단계).
 * - 추가로 속도 티어 1 단계당 약 7% 빨라짐 (점수 기반의 부드러운 가속).
 *
 * 최소 50ms 로 클램프 — 그 이상 빨라지면 사실상 플레이 불가.
 */
export function tickInterval(level: number, speedTier: number = 0): number {
  const fromLevel = Math.pow(0.85, level - 1);
  const fromScore = Math.pow(0.93, speedTier);
  return Math.max(50, Math.floor(800 * fromLevel * fromScore));
}

/**
 * 현재 속도 배수 (기준 = 레벨 1, 티어 0 의 800ms).
 * 정보 패널에 "1.4×" 같이 표시한다.
 */
export function speedMultiplier(level: number, speedTier: number): number {
  return 800 / tickInterval(level, speedTier);
}
