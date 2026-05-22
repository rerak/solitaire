/**
 * 윷놀이 — 클라이언트 측 타입.
 * 백엔드 `app/games/yutnori/schemas.py` 의 state_to_dict 출력과 정합.
 */

export type PlayerIdx = 0 | 1;

export type YutThrow = 'do' | 'gae' | 'geol' | 'yut' | 'mo' | 'back';

export const THROW_LABEL: Record<YutThrow, string> = {
  do: '도',
  gae: '개',
  geol: '걸',
  yut: '윷',
  mo: '모',
  back: '빽도',
};

export const THROW_DISTANCE: Record<YutThrow, number> = {
  do: 1,
  gae: 2,
  geol: 3,
  yut: 4,
  mo: 5,
  back: -1,
};


export type Piece = {
  id: number;        // 0..3 per player
  owner: PlayerIdx;
  position: number;  // node id, -1 if finished
  finished: boolean;
};


export type Player = {
  idx: PlayerIdx;
  name: string;
  pieces: Piece[];
  finished_count: number;
};


export type GamePhase = 'waiting' | 'throw' | 'move' | 'finished';


export type GameState = {
  room_code: string;
  players: Player[];
  current_player: PlayerIdx;
  phase: GamePhase;
  pending_throws: YutThrow[];
  last_throw: YutThrow | null;
  winner: PlayerIdx | null;
};


// 보드 상수
export const START_NODE = 20;
export const GOAL_NODE = -1;
