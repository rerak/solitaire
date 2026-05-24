/**
 * 스도쿠 puzzle 생성 — Web Worker.
 *
 * 백트래킹 정답 보드 빌드 + 유일성 검증 cell 제거가 hard 난이도(55 홀) 에서
 * 메인 스레드를 100ms~500ms 블로킹할 수 있어 worker 로 옮김.
 *
 * 메시지 프로토콜:
 *   in:  { difficulty: 'easy' | 'normal' | 'hard' }
 *   out: { solution: number[][], puzzle: number[][] }
 */

type Difficulty = 'easy' | 'normal' | 'hard';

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
      grid[y][x] = saved;
    } else {
      removed += 1;
    }
  }
  return grid;
}

self.onmessage = (e: MessageEvent<{ difficulty: Difficulty }>) => {
  const { difficulty } = e.data;
  const solution = buildFullBoard();
  const puzzle = makePuzzleWithUniqueSolution(solution, HOLES[difficulty]);
  (self as unknown as { postMessage: (m: unknown) => void }).postMessage({
    solution,
    puzzle,
  });
};
