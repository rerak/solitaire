import { apiRequest } from '../../shared/api/client';
import type { PlayerIdx } from './types';

export type CreateRoomResp = {
  code: string;
  your_player_idx: PlayerIdx;
  max_players: number;
};

export type BotDifficulty = 'easy' | 'normal' | 'hard';

export function createYutnoriRoom(
  hostName: string,
  maxPlayers: 2 | 3 | 4,
  vsBot: boolean = false,
  botDifficulty: BotDifficulty = 'normal',
): Promise<CreateRoomResp> {
  return apiRequest<CreateRoomResp>('/api/yutnori/rooms', {
    method: 'POST',
    body: {
      host_name: hostName,
      max_players: maxPlayers,
      vs_bot: vsBot,
      bot_difficulty: botDifficulty,
    },
  });
}

export function joinYutnoriRoom(code: string, guestName: string): Promise<CreateRoomResp> {
  return apiRequest<CreateRoomResp>(`/api/yutnori/rooms/${encodeURIComponent(code)}/join`, {
    method: 'POST',
    body: { guest_name: guestName },
  });
}

export type RoomInfoResp = {
  code: string;
  max_players: number;
  player_count: number;
};

/** 재연결 전에 방이 살아있는지 확인. */
export function fetchYutnoriRoomInfo(code: string): Promise<RoomInfoResp> {
  return apiRequest<RoomInfoResp>(`/api/yutnori/rooms/${encodeURIComponent(code)}`, {
    auth: false,
  });
}
