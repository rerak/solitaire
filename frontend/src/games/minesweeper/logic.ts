/**
 * 마인스위퍼 — 첫 클릭 안전 + no-guess 보장 + flood-fill + chord (체크) 액션.
 *
 * 좌표계: cells[y][x] (행 우선). 보드는 직사각형 (난이도별 크기/지뢰수).
 *
 * 첫 클릭 안전:
 *  - createGame 직후 seeded=false — 보드에 mine 0개.
 *  - 첫 openCell(x, y) 시점에 seedMines 호출 → (x, y) + 8 이웃을 safe set 에서 제외하고
 *    나머지 후보에서 random 으로 mine 배치. 첫 클릭이 즉사 / 1칸 공개로 끝나지 않게.
 *
 * No-guess 보장 (핵심 차별점):
 *  - placeMinesRandom → isLogicallySolvable 검증 → 실패 시 재배치, 최대 80회 반복.
 *  - 검증 로직: 시작 칸 flood-fill 후 두 추론 규칙만 반복.
 *      규칙 A (만족): open cell 의 인접 flag 수 == 숫자 → 나머지 unrevealed 안전 → open.
 *      규칙 B (강제): flag + unrevealed 수 == 숫자 → 나머지 unrevealed 모두 mine → flag.
 *    이 두 규칙만으로 모든 non-mine 칸이 열리면 "순수 deduction 가능" = no-guess.
 *  - 80회 안에 못 찾으면 마지막 random 배치로 fallback (noGuess=false 마킹 → UI 가
 *    "추측 필요할 수 있음" 표시 가능).
 *  - 어려움 (24×16, 99) 검증은 메인 스레드 블로킹이 큼 → seedMinesAsync 가 Web Worker
 *    로 위임. Worker 실패 시 main thread fallback.
 *
 * 모바일 어려움 그리드 자동 축소:
 *  - 24×16 은 폰에서 셀이 13px 이하 → MOBILE_HARD_PRESET (16×14, 58) 로 축소.
 *  - mine 비율은 ~26% 유지.
 *
 * 액션:
 *  - openCell: 폭탄이면 즉사 + 모든 폭탄 공개. 0 인 칸이면 stack-based flood-fill 로
 *    인접 0/숫자 자동 공개. 숫자면 그 칸만 공개.
 *  - toggleFlag: 우클릭/길게 누름 토글. 공개된 칸엔 불가.
 *  - chord (체크): 이미 공개된 숫자 칸 클릭 → 주변 깃발 수가 숫자와 같으면 나머지를
 *    한 번에 개방. 깃발 잘못 꽂혀 있으면 즉사 (실수 패널티 의도된 디자인).
 *  - checkWin: 폭탄 외 모든 칸 open 시 승리.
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
  /** No-guess 보드인지 — solver 가 순수 논리만으로 끝까지 풀 수 있는 deal. */
  noGuess: boolean;
};

export const PRESETS: Record<Difficulty, { width: number; height: number; mines: number; label: string }> = {
  easy:   { width: 9,  height: 9,  mines: 10, label: '쉬움 (9×9, 10)' },
  normal: { width: 16, height: 16, mines: 40, label: '보통 (16×16, 40)' },
  hard:   { width: 24, height: 16, mines: 99, label: '어려움 (24×16, 99)' },
};

/** 모바일 (≤640px) 한정 어려움 그리드 — 24×16 은 폰에서 셀이 너무 작음 (13px 이하).
 *  16×14 로 줄이고 mine 비율은 비슷하게 유지 (≈26% → 58개). */
export const MOBILE_HARD_PRESET = {
  width: 16,
  height: 14,
  mines: 58,
  label: '어려움 (모바일 16×14, 58)',
};

/** 데스크탑/모바일 환경에 따라 적절한 difficulty preset 을 골라준다. */
export function presetFor(
  difficulty: Difficulty,
  isMobile: boolean,
): { width: number; height: number; mines: number; label: string } {
  if (difficulty === 'hard' && isMobile) return MOBILE_HARD_PRESET;
  return PRESETS[difficulty];
}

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
  // 모바일 화면에서는 어려움 그리드를 줄여서 셀 가독성 확보.
  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 640;
  const p = presetFor(difficulty, isMobile);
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
    noGuess: false,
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

/** 한 번의 random mine 배치 — 첫 클릭 + 그 8 이웃은 mine 제외. */
function placeMinesRandom(state: GameState, safeX: number, safeY: number): void {
  // 기존 mine/count 초기화 (재시도 시)
  for (let y = 0; y < state.height; y++) {
    for (let x = 0; x < state.width; x++) {
      state.board[y][x].mine = false;
      state.board[y][x].count = 0;
    }
  }

  const safe = new Set<number>();
  safe.add(safeY * state.width + safeX);
  for (const n of neighbors(state, safeX, safeY)) safe.add(n.y * state.width + n.x);

  const total = state.width * state.height;
  const candidates: number[] = [];
  for (let i = 0; i < total; i++) if (!safe.has(i)) candidates.push(i);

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
}

/**
 * 첫 클릭 칸과 8 이웃에 mine 이 없는 보드를 배치.
 * 추가로 N 회까지 재시도해서 "순수 논리 deduction 만으로" 끝까지 풀 수 있는
 * deal 을 만들면 noGuess=true. N 회 안에 못 찾으면 마지막 random 으로 fallback.
 */
function seedMines(state: GameState, safeX: number, safeY: number): void {
  const MAX_ATTEMPTS = 80;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    placeMinesRandom(state, safeX, safeY);
    if (isLogicallySolvable(state, safeX, safeY)) {
      state.seeded = true;
      state.noGuess = true;
      return;
    }
  }
  // Fallback: 마지막 배치 그대로 (no-guess 실패).
  state.seeded = true;
  state.noGuess = false;
}

/**
 * 시작 칸에서 flood-fill open 후, 기본 두 추론 규칙을 반복 적용.
 *   규칙 A — 만족: open cell N 의 인접 flag 수 == N 이면 인접 unrevealed 모두 안전 → open
 *   규칙 B — 강제: open cell N 의 인접 (unrevealed + flag) 수 == N 이면 인접 unrevealed 모두 mine → flag
 * 더 이상 진전 없을 때, 폭탄 아닌 모든 칸이 open 됐는지 확인.
 */
function isLogicallySolvable(state: GameState, startX: number, startY: number): boolean {
  const w = state.width;
  const h = state.height;
  const opened: boolean[][] = Array.from({ length: h }, () => Array(w).fill(false));
  const flagged: boolean[][] = Array.from({ length: h }, () => Array(w).fill(false));

  // 시작 셀 flood-fill (게임 본 로직과 동일).
  function floodOpen(x: number, y: number) {
    const stack: { x: number; y: number }[] = [{ x, y }];
    while (stack.length) {
      const cur = stack.pop()!;
      if (opened[cur.y][cur.x] || flagged[cur.y][cur.x]) continue;
      opened[cur.y][cur.x] = true;
      const c = state.board[cur.y][cur.x];
      if (c.count === 0 && !c.mine) {
        for (const n of neighbors(state, cur.x, cur.y)) {
          if (!opened[n.y][n.x] && !flagged[n.y][n.x] && !state.board[n.y][n.x].mine) {
            stack.push(n);
          }
        }
      }
    }
  }
  floodOpen(startX, startY);

  // 추론 반복.
  let progress = true;
  while (progress) {
    progress = false;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!opened[y][x]) continue;
        const cell = state.board[y][x];
        if (cell.count <= 0) continue; // mine 이거나 0 (이미 자동 확장됨)
        let flagCount = 0;
        let unrevealedCount = 0;
        const unrevealed: { x: number; y: number }[] = [];
        for (const n of neighbors(state, x, y)) {
          if (flagged[n.y][n.x]) flagCount++;
          else if (!opened[n.y][n.x]) {
            unrevealedCount++;
            unrevealed.push(n);
          }
        }
        // 규칙 A — 만족: 인접 flag 수가 숫자랑 같으면 나머지 unrevealed 모두 open.
        if (flagCount === cell.count && unrevealedCount > 0) {
          for (const u of unrevealed) {
            floodOpen(u.x, u.y);
          }
          progress = true;
        }
        // 규칙 B — 강제: flag + unrevealed = 숫자 → 모두 mine.
        else if (flagCount + unrevealedCount === cell.count && unrevealedCount > 0) {
          for (const u of unrevealed) flagged[u.y][u.x] = true;
          progress = true;
        }
      }
    }
  }

  // 모든 non-mine 칸이 open 됐는지.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!state.board[y][x].mine && !opened[y][x]) return false;
    }
  }
  return true;
}

/**
 * Web Worker 로 mine 배치 — 어려움 보드의 no-guess 검증이 메인을 블로킹하지 않게.
 * 결과 mineCells 를 받아서 state 에 주입.
 */
export function seedMinesAsync(
  state: GameState,
  safeX: number,
  safeY: number,
): Promise<GameState> {
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL('./minesweeperWorker.ts', import.meta.url), {
        type: 'module',
      });
    } catch {
      // Worker 미지원 — main thread fallback
      const next = cloneState(state);
      seedMines(next, safeX, safeY);
      resolve(next);
      return;
    }
    worker.onmessage = (
      e: MessageEvent<{ mineCells: number[][]; noGuess: boolean }>,
    ) => {
      const { mineCells, noGuess } = e.data;
      worker.terminate();
      const next = cloneState(state);
      for (let y = 0; y < next.height; y++) {
        for (let x = 0; x < next.width; x++) {
          const v = mineCells[y][x];
          next.board[y][x].mine = v === -1;
          next.board[y][x].count = v;
        }
      }
      next.seeded = true;
      next.noGuess = noGuess;
      resolve(next);
    };
    worker.onerror = (err) => {
      worker.terminate();
      reject(err);
    };
    worker.postMessage({
      width: state.width,
      height: state.height,
      mines: state.mines,
      safeX,
      safeY,
    });
  });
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
