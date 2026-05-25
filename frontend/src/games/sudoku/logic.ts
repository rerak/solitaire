/**
 * 스도쿠 — 9×9, 유일해 보장 (unique solution) + 후보 메모 + 자동 채우기 + 힌트.
 *
 * 생성 전략 (2단계):
 *  1. buildFullBoard: 빈 보드에서 backtracking + 매 셀마다 1~9 순서 셔플 → 무작위
 *     완전판 (랜덤 시작 보드).
 *  2. makePuzzleWithUniqueSolution: 완전판에서 한 칸씩 0 으로 비우되, 매 제거 후
 *     countSolutions(grid, limit=2) 가 정확히 1 인 경우만 유지 — 유일해 깨지는 제거는 되돌림.
 *     난이도별 목표 hole 수: easy=32, normal=45, hard=55.
 *
 * countSolutions (핵심):
 *  - backtracking 으로 해를 세지만 limit 도달 시 즉시 중단 — 다중 해는 2 발견 시점에 stop.
 *  - grid 를 일시적으로 mutate 후 원상복구 (recursion frame 별 set/unset).
 *
 * Worker 위임 (createGameAsync):
 *  - hard (55 홀) 의 puzzle 생성이 main thread 100~500ms 블로킹 가능 →
 *    sudokuWorker.ts 에 위임. Worker 미지원 환경은 main thread fallback.
 *
 * 액션:
 *  - setCell: 같은 값 다시 누르면 지움 (toggle). 다른 값이면 메모 클리어 + 정답 비교로
 *    mistakes 카운트. given 셀은 변경 불가.
 *  - toggleNote: 후보 메모 set 토글. value 가 있으면 0 으로 비우고 메모만 유지.
 *  - autoNotes: 빈 칸마다 현재 보드 기준 가능한 후보 자동 채움 (행/열/박스 isAllowed 검사).
 *  - giveHint: 빈 칸 중 무작위로 1개를 정답으로 채움.
 *  - findConflicts: 같은 행/열/3×3 박스에 중복된 숫자가 있는 셀 모두 마킹 — UI 빨간 표시.
 *
 * 승리 판정 (checkWin): 모든 셀이 solution 과 일치하면 win. invalid 검사가 아닌 정답
 * 일치 검사 — 빈 칸 + 1개 오답 조합도 자연스럽게 win 아님.
 */

export type Difficulty = 'easy' | 'normal' | 'hard';

export type Cell = {
  value: number; // 0 = empty
  given: boolean; // 초기값이면 수정 불가
  notes: Set<number>; // 후보 메모
};

export type Board = Cell[][];

export type GameState = {
  board: Board;
  solution: number[][]; // 정답 보드
  difficulty: Difficulty;
  isWon: boolean;
  /** 검증 모드 — 잘못 채운 셀을 빨갛게 표시. */
  showErrors: boolean;
  mistakes: number;
};

const HOLES: Record<Difficulty, number> = {
  easy: 32,
  normal: 45,
  hard: 55,
};

function shuffled<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 빈 9x9 보드에 백트래킹으로 가득찬 정답판 생성. */
function buildFullBoard(): number[][] {
  const board: number[][] = Array.from({ length: 9 }, () => Array(9).fill(0));
  function tryFill(idx: number): boolean {
    if (idx === 81) return true;
    const y = Math.floor(idx / 9);
    const x = idx % 9;
    if (board[y][x] !== 0) return tryFill(idx + 1);
    for (const v of shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9])) {
      if (isAllowed(board, x, y, v)) {
        board[y][x] = v;
        if (tryFill(idx + 1)) return true;
        board[y][x] = 0;
      }
    }
    return false;
  }
  tryFill(0);
  return board;
}

function isAllowed(board: number[][], x: number, y: number, v: number): boolean {
  for (let i = 0; i < 9; i++) {
    if (board[y][i] === v) return false;
    if (board[i][x] === v) return false;
  }
  const bx = Math.floor(x / 3) * 3;
  const by = Math.floor(y / 3) * 3;
  for (let yy = by; yy < by + 3; yy++)
    for (let xx = bx; xx < bx + 3; xx++) if (board[yy][xx] === v) return false;
  return true;
}

/**
 * 부분 보드에 가능한 해(solution) 개수를 limit 까지 카운트.
 *   - 0 → 해가 없음 (유효하지 않은 puzzle)
 *   - 1 → 유일한 해 (= 정상 sudoku)
 *   - 2 → 다중 해 (= 유효하지 않은 sudoku)
 * limit=2 로 호출하면 2 개 이상 발견 시 즉시 종료해 빠르게 판단.
 *
 * grid 는 0=빈칸. 함수는 grid 를 일시적으로 수정하지만 반환 시 원상복구.
 */
function countSolutions(grid: number[][], limit: number = 2): number {
  let count = 0;
  function backtrack(idx: number): boolean {
    if (count >= limit) return true;
    if (idx === 81) {
      count += 1;
      return count >= limit;
    }
    const y = Math.floor(idx / 9);
    const x = idx % 9;
    if (grid[y][x] !== 0) return backtrack(idx + 1);
    for (let v = 1; v <= 9; v++) {
      if (isAllowed(grid, x, y, v)) {
        grid[y][x] = v;
        const done = backtrack(idx + 1);
        grid[y][x] = 0;
        if (done) return true;
      }
    }
    return false;
  }
  backtrack(0);
  return count;
}

/**
 * 정답 보드에서 셀을 하나씩 제거하되, 매 제거 후에도 puzzle 의 해가 유일하게
 * 유지되는지 확인. 유일성을 깨는 제거는 되돌리고 다음 후보로 진행.
 * targetHoles 개를 채우거나 더 이상 제거 불가하면 종료.
 */
function makePuzzleWithUniqueSolution(
  solution: number[][],
  targetHoles: number,
): number[][] {
  const grid = solution.map((row) => row.slice());
  const positions = shuffled(Array.from({ length: 81 }, (_, i) => i));
  let removed = 0;
  for (const pos of positions) {
    if (removed >= targetHoles) break;
    const y = Math.floor(pos / 9);
    const x = pos % 9;
    const saved = grid[y][x];
    grid[y][x] = 0;
    if (countSolutions(grid, 2) !== 1) {
      grid[y][x] = saved; // 다중 해 — 되돌림
    } else {
      removed += 1;
    }
  }
  return grid;
}

/**
 * 메인 스레드용 동기 생성 — fallback (worker 사용 불가 환경) 또는 small unit test.
 * 실제 게임 진입은 createGameAsync 를 사용.
 */
export function createGame(difficulty: Difficulty): GameState {
  const solution = buildFullBoard();
  const puzzle = makePuzzleWithUniqueSolution(solution, HOLES[difficulty]);
  return buildState(solution, puzzle, difficulty);
}

/**
 * Web Worker 로 puzzle 생성 — main thread 차단 없음.
 * 어려움 (55 홀) deal 이 메인에서 100~500ms 블로킹할 수 있어 hard 난이도에서 특히 중요.
 */
export function createGameAsync(difficulty: Difficulty): Promise<GameState> {
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL('./sudokuWorker.ts', import.meta.url), {
        type: 'module',
      });
    } catch {
      // Worker 지원 안 되는 환경 — main thread fallback
      resolve(createGame(difficulty));
      return;
    }
    worker.onmessage = (e: MessageEvent<{ solution: number[][]; puzzle: number[][] }>) => {
      const { solution, puzzle } = e.data;
      worker.terminate();
      resolve(buildState(solution, puzzle, difficulty));
    };
    worker.onerror = (err) => {
      worker.terminate();
      reject(err);
    };
    worker.postMessage({ difficulty });
  });
}

function buildState(
  solution: number[][],
  puzzle: number[][],
  difficulty: Difficulty,
): GameState {
  const board: Board = Array.from({ length: 9 }, (_, y) =>
    Array.from({ length: 9 }, (_, x) => {
      const v = puzzle[y][x];
      return {
        value: v,
        given: v !== 0,
        notes: new Set<number>(),
      };
    }),
  );
  return { board, solution, difficulty, isWon: false, showErrors: false, mistakes: 0 };
}

function cloneState(s: GameState): GameState {
  const board: Board = s.board.map((row) =>
    row.map((c) => ({ value: c.value, given: c.given, notes: new Set(c.notes) })),
  );
  return { ...s, board, solution: s.solution };
}

/** 셀 값 설정 (given 셀은 무시). 잘못된 값이면 mistakes 증가. */
export function setCell(state: GameState, x: number, y: number, value: number): GameState {
  if (state.isWon) return state;
  if (state.board[y][x].given) return state;
  if (value < 0 || value > 9) return state;
  const next = cloneState(state);
  const cell = next.board[y][x];
  // 같은 값 다시 누르면 지움.
  if (cell.value === value) {
    cell.value = 0;
  } else {
    cell.value = value;
    cell.notes = new Set();
    if (value !== 0 && state.solution[y][x] !== value) {
      next.mistakes += 1;
    }
  }
  next.isWon = checkWin(next);
  return next;
}

export function toggleNote(state: GameState, x: number, y: number, n: number): GameState {
  if (state.isWon) return state;
  if (state.board[y][x].given) return state;
  const next = cloneState(state);
  const cell = next.board[y][x];
  cell.value = 0;
  if (cell.notes.has(n)) cell.notes.delete(n);
  else cell.notes.add(n);
  return next;
}

export function toggleShowErrors(state: GameState): GameState {
  return { ...state, showErrors: !state.showErrors };
}

/** 해당 칸의 값이 정답과 다른지. value === 0 이면 false. */
export function isWrong(state: GameState, x: number, y: number): boolean {
  const v = state.board[y][x].value;
  if (v === 0) return false;
  return state.solution[y][x] !== v;
}

/** 보드에 invalid 한 셀이 있는지 (같은 행/열/박스에 같은 숫자). */
export function findConflicts(state: GameState): boolean[][] {
  const conf: boolean[][] = Array.from({ length: 9 }, () => Array(9).fill(false));
  // 행/열/박스 별로 같은 숫자 발견 시 표시.
  for (let y = 0; y < 9; y++) {
    const map = new Map<number, number[]>();
    for (let x = 0; x < 9; x++) {
      const v = state.board[y][x].value;
      if (v === 0) continue;
      if (!map.has(v)) map.set(v, []);
      map.get(v)!.push(x);
    }
    for (const xs of map.values()) {
      if (xs.length > 1) for (const x of xs) conf[y][x] = true;
    }
  }
  for (let x = 0; x < 9; x++) {
    const map = new Map<number, number[]>();
    for (let y = 0; y < 9; y++) {
      const v = state.board[y][x].value;
      if (v === 0) continue;
      if (!map.has(v)) map.set(v, []);
      map.get(v)!.push(y);
    }
    for (const ys of map.values()) {
      if (ys.length > 1) for (const y of ys) conf[y][x] = true;
    }
  }
  for (let by = 0; by < 9; by += 3) {
    for (let bx = 0; bx < 9; bx += 3) {
      const map = new Map<number, { x: number; y: number }[]>();
      for (let yy = by; yy < by + 3; yy++) {
        for (let xx = bx; xx < bx + 3; xx++) {
          const v = state.board[yy][xx].value;
          if (v === 0) continue;
          if (!map.has(v)) map.set(v, []);
          map.get(v)!.push({ x: xx, y: yy });
        }
      }
      for (const cells of map.values()) {
        if (cells.length > 1) for (const c of cells) conf[c.y][c.x] = true;
      }
    }
  }
  return conf;
}

function checkWin(state: GameState): boolean {
  for (let y = 0; y < 9; y++) {
    for (let x = 0; x < 9; x++) {
      if (state.board[y][x].value !== state.solution[y][x]) return false;
    }
  }
  return true;
}

/** 후보 메모 자동 채우기 — 빈 칸에 가능한 숫자 후보를 모두 표시. */
export function autoNotes(state: GameState): GameState {
  const next = cloneState(state);
  // 현재 보드를 숫자 그리드로 변환.
  const grid: number[][] = next.board.map((row) => row.map((c) => c.value));
  for (let y = 0; y < 9; y++) {
    for (let x = 0; x < 9; x++) {
      const c = next.board[y][x];
      if (c.given || c.value !== 0) continue;
      c.notes = new Set();
      for (let v = 1; v <= 9; v++) {
        if (isAllowed(grid, x, y, v)) c.notes.add(v);
      }
    }
  }
  return next;
}

/** 한 칸 힌트 — 빈 칸 중 하나의 정답을 채워줌. */
export function giveHint(state: GameState): GameState {
  if (state.isWon) return state;
  const empties: { x: number; y: number }[] = [];
  for (let y = 0; y < 9; y++)
    for (let x = 0; x < 9; x++) if (state.board[y][x].value === 0) empties.push({ x, y });
  if (empties.length === 0) return state;
  const pick = empties[Math.floor(Math.random() * empties.length)];
  return setCell(state, pick.x, pick.y, state.solution[pick.y][pick.x]);
}
