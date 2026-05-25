/**
 * 테트리스 (Tetris) — 코어 로직.
 *
 * 보드: 10×20 그리드. 7-bag 랜덤화 (I/O/T/S/Z/L/J 각 1개씩 셔플 후 순차 공급).
 * 종료: 새 piece 가 스폰 자리에서 즉시 충돌 = game over.
 *
 * 모든 함수는 순수 — state → new state. 이동/회전/홀드/소프트드롭/하드드롭은
 * 불가능하면 원본 그대로 반환. 시간 기반 (gravity) 은 컴포넌트가 setInterval 로.
 *
 * 핵심 설계:
 *  - 시드 RNG: mulberry32. 솔로 모드는 매 게임 새 시드, 일일 챌린지는 todaySeed,
 *    멀티는 양쪽 같은 시드 — 즉 piece 순서가 deterministic.
 *  - 회전: 단순 SRS-ish 벽킥 (0,0 → ±1, ±2, 0,-1 순서). 본격 SRS 는 미구현 (캐주얼 톤).
 *  - T-spin 판정 (detectTSpin): T piece 의 3×3 박스 4 코너 중 3개 이상 채워짐 = T-spin.
 *    "마지막 액션이 회전" 조건은 단순화로 생략.
 *  - 점수: 표준 (single 100·double 300·triple 500·tetris 800) × level. T-spin 보너스.
 *  - 멀티 공격 라인 (computeAttackLines): single 0, double 1, triple 2, tetris 4,
 *    T-spin 보너스 2배, B2B +1.
 *  - addGarbageLines: 멀티 대전에서 받은 공격 — 보드 하단에 회색 'G' 셀로 push,
 *    위에 한 컬럼만 hole. 위로 밀린 블록이 천장 넘으면 game over.
 *  - tickInterval(level, speedTier): 레벨 + 점수 티어로 중력 간격 계산. 점수 100당 1티어.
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
    hold: null,
    holdUsedThisTurn: false,
    lastWasTSpin: false,
    backToBack: false,
  };
}

/**
 * Hold 슬롯에 현재 piece 를 넣고, 보관된 piece 를 꺼냄 (없으면 next 사용).
 * 한 piece 의 turn 동안 한 번만 사용 가능.
 */
export function holdPiece(state: GameState): GameState {
  if (state.isGameOver || state.isPaused) return state;
  if (state.holdUsedThisTurn) return state;
  const currentType = state.current.type;
  if (state.hold === null) {
    // 보관된 게 없으면 — 현재 보관, 다음 piece 꺼냄
    const newPiece = spawnPiece(state.next);
    if (collides(state.board, newPiece)) {
      return { ...state, hold: currentType, current: newPiece, next: randomType(), holdUsedThisTurn: true, isGameOver: true };
    }
    return {
      ...state,
      hold: currentType,
      current: newPiece,
      next: randomType(),
      holdUsedThisTurn: true,
    };
  }
  // 이미 보관된 게 있으면 — swap (next 는 그대로)
  const newPiece = spawnPiece(state.hold);
  if (collides(state.board, newPiece)) {
    return { ...state, hold: currentType, current: newPiece, holdUsedThisTurn: true, isGameOver: true };
  }
  return {
    ...state,
    hold: currentType,
    current: newPiece,
    holdUsedThisTurn: true,
  };
}

/**
 * T-Spin 판정 — lock 직전 T piece 의 3x3 박스 4 코너 중 3 개 이상이
 * 채워져(또는 보드 밖) 있으면 T-Spin 으로 인정.
 *
 * 표준 SRS 는 "마지막 액션이 회전" 도 요구하지만, 단순화 — 일단 좁은 구멍에
 * T 가 박혀있으면 보너스 인정.
 */
function detectTSpin(board: Board, piece: Piece): boolean {
  if (piece.type !== 'T') return false;
  const corners = [
    [piece.x, piece.y],
    [piece.x + 2, piece.y],
    [piece.x, piece.y + 2],
    [piece.x + 2, piece.y + 2],
  ];
  let filled = 0;
  for (const [cx, cy] of corners) {
    if (cx < 0 || cx >= BOARD_COLS || cy < 0 || cy >= BOARD_ROWS) {
      filled++;
      continue;
    }
    if (board[cy][cx] !== 0) filled++;
  }
  return filled >= 3;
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
  // T-Spin 은 lock 직전 (lock 으로 가구 옮기기 전) 보드 + piece 로 판정
  const isTSpin = detectTSpin(state.board, state.current);
  const lockedBoard = lock(state.board, state.current);
  const [cleared, count] = clearLines(lockedBoard);
  const newLines = state.lines + count;
  const newLevel = Math.floor(newLines / 10) + 1;
  // 콤보 — 클리어 연속, 없으면 0
  const newCombo = count > 0 ? state.combo + 1 : 0;
  // 콤보 멀티: 2 → ×1.5, 3 → ×2, 5+ → ×3
  let comboMult = 1;
  if (newCombo >= 5) comboMult = 3;
  else if (newCombo >= 3) comboMult = 2;
  else if (newCombo >= 2) comboMult = 1.5;
  // T-Spin 보너스: T-Spin 라인 클리어 점수 가산
  let bonus = lineScore(count, state.level);
  if (isTSpin && count > 0) {
    // 표준 T-Spin 점수: single 800, double 1200, triple 1600 (× level)
    const tsScores: Record<number, number> = { 1: 800, 2: 1200, 3: 1600 };
    bonus = (tsScores[count] ?? bonus) * state.level;
  }
  // Back-to-back 보너스: 직전 클리어도 difficult (T-spin 또는 tetris) 였으면 ×1.5
  const isDifficult = isTSpin || count === 4;
  const b2b = state.backToBack && isDifficult && count > 0;
  if (b2b) bonus = Math.floor(bonus * 1.5);
  const earned = Math.floor(bonus * comboMult);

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
    holdUsedThisTurn: false, // 새 piece 시작 — hold 다시 사용 가능
    lastWasTSpin: isTSpin && count > 0,
    // 다음에 B2B 가 유지되려면 이번도 difficult clear 여야 함. 단순 클리어면 끊김.
    backToBack: count > 0 ? isDifficult : state.backToBack,
  };
}

/**
 * 라인 클리어 결과로 상대에게 보낼 공격 라인 수 (표준 versus 룰).
 *   single (1)         → 0
 *   double (2)         → 1
 *   triple (3)         → 2
 *   tetris (4)         → 4
 *   T-spin single      → 2
 *   T-spin double      → 4
 *   T-spin triple      → 6
 *   B2B (직전도 difficult) → +1
 */
export function computeAttackLines(clearedCount: number, isTSpin: boolean, isB2B: boolean): number {
  let n = 0;
  if (isTSpin) {
    if (clearedCount === 1) n = 2;
    else if (clearedCount === 2) n = 4;
    else if (clearedCount === 3) n = 6;
  } else {
    if (clearedCount === 2) n = 1;
    else if (clearedCount === 3) n = 2;
    else if (clearedCount === 4) n = 4;
  }
  if (n > 0 && isB2B) n += 1;
  return n;
}

/**
 * 상대로부터 받은 공격 라인을 보드 아래에 추가.
 * - 한 줄에 빈 칸(hole) 하나, 나머지는 'G' (garbage) 셀.
 * - 보드 위쪽이 잘리는데, 잘리는 행에 카드가 있으면 게임오버.
 * - 여러 라인이라도 hole 위치는 같음 (현실 표준).
 */
export function addGarbageLines(
  state: GameState,
  count: number,
  holeCol?: number,
): GameState {
  if (count <= 0 || state.isGameOver) return state;
  const hole = holeCol !== undefined
    ? Math.max(0, Math.min(BOARD_COLS - 1, holeCol))
    : Math.floor(Math.random() * BOARD_COLS);
  const board = state.board;
  // 위 count 행 — 잘리는 영역. 거기에 카드가 있으면 게임오버.
  for (let r = 0; r < count; r++) {
    const row = board[r];
    if (row && row.some((c) => c !== 0)) {
      return { ...state, isGameOver: true };
    }
  }
  const garbageRow = (): Cell[] => {
    const row: Cell[] = Array(BOARD_COLS).fill('G' as Cell);
    row[hole] = 0;
    return row;
  };
  const next: Board = [];
  for (let r = count; r < BOARD_ROWS; r++) next.push(board[r].slice());
  for (let i = 0; i < count; i++) next.push(garbageRow());
  // 현재 떨어지고 있는 piece 가 새 보드 와 충돌하면 게임오버 (보드 솟구침)
  if (collides(next, state.current)) {
    return { ...state, board: next, isGameOver: true };
  }
  return { ...state, board: next };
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
