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

export type GuestbookEntry = {
  id: number;
  visitor_id: number;
  visitor_name: string;
  message: string;
  created_at: string;
};

export function fetchRoom(roomCode: number): Promise<RoomPublic> {
  return apiRequest<RoomPublic>(`/api/rooms/${encodeURIComponent(roomCode)}`);
}

export function fetchGuestbook(roomCode: number): Promise<GuestbookEntry[]> {
  return apiRequest<GuestbookEntry[]>(`/api/rooms/${encodeURIComponent(roomCode)}/guestbook`);
}

export function postGuestbook(roomCode: number, message: string): Promise<GuestbookEntry> {
  return apiRequest<GuestbookEntry>(`/api/rooms/${encodeURIComponent(roomCode)}/guestbook`, {
    method: 'POST',
    body: { message },
  });
}

export function fetchUnreadGuestbook(): Promise<{ count: number }> {
  return apiRequest<{ count: number }>('/api/rooms/guestbook/unread-count');
}

// === 룸 가구 배치 ===
export type FurnitureItemDto = {
  id: string;
  kind: string;
  x: number;
  y: number;
  color?: string | null;
};

export type RoomLayoutDto = {
  items: FurnitureItemDto[];
};

export function fetchRoomLayout(roomCode: number): Promise<RoomLayoutDto> {
  return apiRequest<RoomLayoutDto>(`/api/rooms/${encodeURIComponent(roomCode)}/layout`);
}

export function saveRoomLayout(items: FurnitureItemDto[]): Promise<RoomLayoutDto> {
  return apiRequest<RoomLayoutDto>('/api/rooms/layout', {
    method: 'PUT',
    body: { items },
  });
}
