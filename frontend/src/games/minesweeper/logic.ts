/**
 * 마인스위퍼 로직 — 첫 클릭 안전 보장 + flood-fill open + 깃발/체크/풀이 판정.
 *
 * 좌표계: cells[y][x]. 보드는 직사각형.
 */

export type Difficulty = 'easy' | 'normal' | 'hard';

export type Cell = {
  /** 폭탄 여부 */
  mine: boolean;
  /** 인접 폭탄 수 (0..8). 폭탄 칸은 -1 로 둠 (UI 가 별도 처리). */
  count: number;
  /** 공개 상태 */
  open: boolean;
  /** 깃발 (마우스 우클릭 / 길게 누름) */
  flag: boolean;
};

export type Board = Cell[][];

export type GameState = {
  width: number;
  height: number;
  mines: number;
  /** 첫 클릭 안전을 위해 첫 open 전에는 폭탄을 배치하지 않음. */
  board: Board;
  /** 폭탄이 실제로 배치되었는지 — 첫 클릭 후 true. */
  seeded: boolean;
  flagsUsed: number;
  isGameOver: boolean;
  isWon: boolean;
  /** 폭탄 칸을 잘못 열어 패배할 때, 그 칸을 표시 — UI 가 깜빡임 효과에 활용. */
  exploded?: { x: number; y: number };
  difficulty: Difficulty;
};

export const PRESETS: Record<Difficulty, { width: number; height: number; mines: number; label: string }> = {
  easy:   { width: 9,  height: 9,  mines: 10, label: '쉬움 (9×9, 10)' },
  normal: { width: 16, height: 16, mines: 40, label: '보통 (16×16, 40)' },
  hard:   { width: 24, height: 16, mines: 99, label: '어려움 (24×16, 99)' },
};

function emptyBoard(w: number, h: number): Board {
  const board: Board = [];
  for (let y = 0; y < h; y++) {
    const row: Cell[] = [];
    for (let x = 0; x < w; x++) row.push({ mine: false, count: 0, open: false, flag: false });
    board.push(row);
  }
  return board;
}

export function createGame(difficulty: Difficulty): GameState {
  const p = PRESETS[difficulty];
  return {
    width: p.width,
    height: p.height,
    mines: p.mines,
    board: emptyBoard(p.width, p.height),
    seeded: false,
    flagsUsed: 0,
    isGameOver: false,
    isWon: false,
    difficulty,
  };
}

function neighbors(state: GameState, x: number, y: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= state.width || ny >= state.height) continue;
      out.push({ x: nx, y: ny });
    }
  }
  return out;
}

/** 첫 클릭 칸과 그 주변 8칸은 폭탄이 되지 않도록 배치. */
function seedMines(state: GameState, safeX: number, safeY: number): void {
  const safe = new Set<number>();
  safe.add(safeY * state.width + safeX);
  for (const n of neighbors(state, safeX, safeY)) safe.add(n.y * state.width + n.x);

  const total = state.width * state.height;
  const candidates: number[] = [];
  for (let i = 0; i < total; i++) if (!safe.has(i)) candidates.push(i);

  // Fisher-Yates shuffle, take first `mines`.
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const mines = Math.min(state.mines, candidates.length);
  for (let i = 0; i < mines; i++) {
    const idx = candidates[i];
    const x = idx % state.width;
    const y = Math.floor(idx / state.width);
    state.board[y][x].mine = true;
  }
  // count 채우기
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      if (state.board[y][x].mine) {
        state.board[y][x].count = -1;
        continue;
      }
      let c = 0;
      for (const n of neighbors(state, x, y)) if (state.board[n.y][n.x].mine) c++;
      state.board[y][x].count = c;
    }
  }
  state.seeded = true;
}

function cloneState(s: GameState): GameState {
  const board: Board = s.board.map((row) => row.map((c) => ({ ...c })));
  return { ...s, board, exploded: s.exploded ? { ...s.exploded } : undefined };
}

/** 칸 열기 — 첫 클릭이면 폭탄 배치 후 진행. */
export function openCell(state: GameState, x: number, y: number): GameState {
  if (state.isGameOver) return state;
  const next = cloneState(state);
  if (!next.seeded) seedMines(next, x, y);
  const cell = next.board[y][x];
  if (cell.open || cell.flag) return state;

  if (cell.mine) {
    cell.open = true;
    next.isGameOver = true;
    next.exploded = { x, y };
    // 모든 폭탄을 공개 (사용자에게 폭탄 위치 보여주기)
    for (let yy = 0; yy < next.height; yy++) {
      for (let xx = 0; xx < next.width; xx++) {
        if (next.board[yy][xx].mine) next.board[yy][xx].open = true;
      }
    }
    return next;
  }

  // flood-fill — 0 인 칸은 주변까지 자동 공개.
  const stack: { x: number; y: number }[] = [{ x, y }];
  while (stack.length) {
    const cur = stack.pop()!;
    const c = next.board[cur.y][cur.x];
    if (c.open || c.flag) continue;
    c.open = true;
    if (c.count === 0) {
      for (const n of neighbors(next, cur.x, cur.y)) {
        const nc = next.board[n.y][n.x];
        if (!nc.open && !nc.mine && !nc.flag) stack.push(n);
      }
    }
  }

  next.isWon = checkWin(next);
  if (next.isWon) next.isGameOver = true;
  return next;
}

/** 깃발 토글 — 우클릭/길게 누름. */
export function toggleFlag(state: GameState, x: number, y: number): GameState {
  if (state.isGameOver) return state;
  const cell = state.board[y][x];
  if (cell.open) return state;
  const next = cloneState(state);
  const c = next.board[y][x];
  c.flag = !c.flag;
  next.flagsUsed += c.flag ? 1 : -1;
  return next;
}

/** 이미 공개된 숫자 칸 클릭 — 주변 깃발 수가 숫자와 같으면 나머지를 모두 연다 (체크 / chord). */
export function chord(state: GameState, x: number, y: number): GameState {
  if (state.isGameOver) return state;
  const cell = state.board[y][x];
  if (!cell.open || cell.count <= 0) return state;
  const ns = neighbors(state, x, y);
  const flagged = ns.reduce((acc, n) => acc + (state.board[n.y][n.x].flag ? 1 : 0), 0);
  if (flagged !== cell.count) return state;
  let s = state;
  for (const n of ns) {
    const nc = s.board[n.y][n.x];
    if (!nc.open && !nc.flag) {
      s = openCell(s, n.x, n.y);
      if (s.isGameOver) break;
    }
  }
  return s;
}

function checkWin(state: GameState): boolean {
  // 폭탄 외 모든 칸이 열렸으면 승리.
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      const c = state.board[y][x];
      if (!c.mine && !c.open) return false;
    }
  }
  return true;
}

export function remainingMines(state: GameState): number {
  return state.mines - state.flagsUsed;
}

export function openCellCount(state: GameState): number {
  let n = 0;
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) if (state.board[y][x].open) n++;
  }
  return n;
}
