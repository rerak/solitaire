/**
 * 테트리스 도메인 타입.
 *
 * Board: 20행 × 10열. 0 은 빈 칸, 그 외에는 잠긴 셀의 piece 타입 id.
 */
export type TetrominoType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'L' | 'J';

export type Cell = TetrominoType | 0;

export type Board = Cell[][];

export type Piece = {
  type: TetrominoType;
  /** 보드 좌표계의 left-top 위치 (4x4 바운딩 박스 기준) */
  x: number;
  y: number;
  rotation: 0 | 1 | 2 | 3;
};

export type GameState = {
  board: Board;
  current: Piece;
  next: TetrominoType;
  score: number;
  lines: number;
  level: number;
  isGameOver: boolean;
  isPaused: boolean;
  /** 연속 라인 클리어 카운트. 라인 안 깬 lockdown 으로 0 으로 리셋. */
  combo: number;
  /** 가장 최근에 한 번에 깬 라인 수 (1-4) — UI 글로우용. 0 = 직전 lock 은 클리어 없음. */
  lastClearCount: number;
};

export const BOARD_COLS = 10;
export const BOARD_ROWS = 20;
