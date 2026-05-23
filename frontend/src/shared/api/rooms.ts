import { apiRequest } from './client';

export type RoomPublic = {
  room_code: number;
  display_name: string;
  level: number;
  skin_color: string;
  hair_color: string;
  top_color: string;
  bottom_color: string;
  hair_style: string;
  accessory: string;
};

export function fetchRoom(roomCode: number): Promise<RoomPublic> {
  return apiRequest<RoomPublic>(`/api/rooms/${encodeURIComponent(roomCode)}`);
}
