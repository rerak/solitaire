import { apiRequest } from './client';
import type { PlayerIdx } from '../games/yutnori/types';

export type CreateRoomResp = {
  code: string;
  your_player_idx: PlayerIdx;
};

export function createYutnoriRoom(hostName: string): Promise<CreateRoomResp> {
  return apiRequest<CreateRoomResp>('/api/yutnori/rooms', {
    method: 'POST',
    body: { host_name: hostName },
  });
}

export function joinYutnoriRoom(code: string, guestName: string): Promise<CreateRoomResp> {
  return apiRequest<CreateRoomResp>(`/api/yutnori/rooms/${encodeURIComponent(code)}/join`, {
    method: 'POST',
    body: { guest_name: guestName },
  });
}
