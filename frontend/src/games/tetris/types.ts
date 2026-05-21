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
};

export const BOARD_COLS = 10;
export const BOARD_ROWS = 20;
