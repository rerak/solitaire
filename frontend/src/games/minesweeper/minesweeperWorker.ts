/**
 * 마인스위퍼 mine 배치 — Web Worker.
 *
 * 어려움 24x16/99 + no-guess 검증 (최대 80회 재시도) 가 메인 스레드에서 100ms+
 * 블로킹할 수 있어 worker 로 이전. 첫 클릭 후 호출 — safeX, safeY 주변엔 mine 없음.
 *
 * 메시지 프로토콜:
 *   in:  { width, height, mines, safeX, safeY }
 *   out: { mineCells: number[][], noGuess: boolean }
 *        mineCells[y][x] = -1 if mine, else neighbor mine count (0-8)
 */

type Cell = { mine: boolean; count: number; open: boolean; flag: boolean };
type Board = Cell[][];
type Tiny = { width: number; height: number; board: Board };

function neighbors(w: number, h: number, x: number, y: number) {
  const out: { x: number; y: number }[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      out.push({ x: nx, y: ny });
    }
  }
  return out;
}

function placeMinesRandom(
  s: Tiny,
  totalMines: number,
  safeX: number,
  safeY: number,
): void {
  for (let y = 0; y < s.height; y++) {
    for (let x = 0; x < s.width; x++) {
      s.board[y][x].mine = false;
      s.board[y][x].count = 0;
    }
  }
  const safe = new Set<number>();
  safe.add(safeY * s.width + safeX);
  for (const n of neighbors(s.width, s.height, safeX, safeY))
    safe.add(n.y * s.width + n.x);

  const total = s.width * s.height;
  const candidates: number[] = [];
  for (let i = 0; i < total; i++) if (!safe.has(i)) candidates.push(i);
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const mines = Math.min(totalMines, candidates.length);
  for (let i = 0; i < mines; i++) {
    const idx = candidates[i];
    const x = idx % s.width;
    const y = Math.floor(idx / s.width);
    s.board[y][x].mine = true;
  }
  for (let y = 0; y < s.height; y++) {
    for (let x = 0; x < s.width; x++) {
      if (s.board[y][x].mine) {
        s.board[y][x].count = -1;
        continue;
      }
      let c = 0;
      for (const n of neighbors(s.width, s.height, x, y))
        if (s.board[n.y][n.x].mine) c++;
      s.board[y][x].count = c;
    }
  }
}

function isLogicallySolvable(s: Tiny, startX: number, startY: number): boolean {
  const w = s.width;
  const h = s.height;
  const opened: boolean[][] = Array.from({ length: h }, () => Array(w).fill(false));
  const flagged: boolean[][] = Array.from({ length: h }, () => Array(w).fill(false));

  function floodOpen(x: number, y: number) {
    const stack: { x: number; y: number }[] = [{ x, y }];
    while (stack.length) {
      const cur = stack.pop()!;
      if (opened[cur.y][cur.x] || flagged[cur.y][cur.x]) continue;
      opened[cur.y][cur.x] = true;
      const c = s.board[cur.y][cur.x];
      if (c.count === 0 && !c.mine) {
        for (const n of neighbors(w, h, cur.x, cur.y)) {
          if (!opened[n.y][n.x] && !flagged[n.y][n.x] && !s.board[n.y][n.x].mine) {
            stack.push(n);
          }
        }
      }
    }
  }
  floodOpen(startX, startY);

  let progress = true;
  while (progress) {
    progress = false;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!opened[y][x]) continue;
        const cell = s.board[y][x];
        if (cell.count <= 0) continue;
        let flagCount = 0;
        let unrevealedCount = 0;
        const unrevealed: { x: number; y: number }[] = [];
        for (const n of neighbors(w, h, x, y)) {
          if (flagged[n.y][n.x]) flagCount++;
          else if (!opened[n.y][n.x]) {
            unrevealedCount++;
            unrevealed.push(n);
          }
        }
        if (flagCount === cell.count && unrevealedCount > 0) {
          for (const u of unrevealed) floodOpen(u.x, u.y);
          progress = true;
        } else if (flagCount + unrevealedCount === cell.count && unrevealedCount > 0) {
          for (const u of unrevealed) flagged[u.y][u.x] = true;
          progress = true;
        }
      }
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!s.board[y][x].mine && !opened[y][x]) return false;
    }
  }
  return true;
}

self.onmessage = (
  e: MessageEvent<{
    width: number;
    height: number;
    mines: number;
    safeX: number;
    safeY: number;
  }>,
) => {
  const { width, height, mines, safeX, safeY } = e.data;
  const board: Board = [];
  for (let y = 0; y < height; y++) {
    const row: Cell[] = [];
    for (let x = 0; x < width; x++)
      row.push({ mine: false, count: 0, open: false, flag: false });
    board.push(row);
  }
  const s: Tiny = { width, height, board };

  const MAX_ATTEMPTS = 80;
  let noGuess = false;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    placeMinesRandom(s, mines, safeX, safeY);
    if (isLogicallySolvable(s, safeX, safeY)) {
      noGuess = true;
      break;
    }
  }
  // mineCells 압축: per-cell count (or -1 for mine).
  const mineCells: number[][] = s.board.map((row) =>
    row.map((c) => (c.mine ? -1 : c.count)),
  );
  (self as unknown as { postMessage: (m: unknown) => void }).postMessage({
    mineCells,
    noGuess,
  });
};
