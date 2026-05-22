/**
 * 윷놀이 — 클라이언트 측 타입.
 * 백엔드 `app/games/yutnori/schemas.py` 의 state_to_dict 출력과 정합.
 */

// 0..3 — 2~4인 모드 지원
export type PlayerIdx = number;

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
  id: number; // 0..3 per player
  owner: PlayerIdx;
  position: number; // node id, -1 if finished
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
  max_players: number;
  players: Player[];
  current_player: PlayerIdx;
  phase: GamePhase;
  pending_throws: YutThrow[];
  last_throw: YutThrow | null;
  winner: PlayerIdx | null;
  rematch_votes: PlayerIdx[];
  /** 현재 플레이어가 액션해야 하는 마감 시각 (epoch seconds, 서버 시계). */
  turn_deadline_epoch: number | null;
  /** pending_throws 로 어떤 말이든 이동할 수 있는지. false 면 "턴 넘기기" 안내. */
  has_valid_move: boolean;
};

/** 2-4인 플레이어 색상 팔레트. 보드/사이드 카드에서 동일 색을 사용한다. */
export const PLAYER_COLORS: string[] = [
  '#da291c', // red
  '#2997ff', // blue
  '#22c55e', // green
  '#facc15', // yellow
];

export function playerColor(idx: PlayerIdx): string {
  return PLAYER_COLORS[idx % PLAYER_COLORS.length];
}

// 보드 상수
export const START_NODE = 20;
export const GOAL_NODE = -1;
