import { apiRequest } from './client';

export type Friend = {
  user_id: number;
  display_name: string;
  level: number;
  added_at: string;
};

export type SearchHit = Friend & { is_friend: boolean };

export function fetchFriends(): Promise<Friend[]> {
  return apiRequest<Friend[]>('/api/friends');
}

export function searchUsers(q: string): Promise<SearchHit[]> {
  return apiRequest<SearchHit[]>(`/api/friends/search?q=${encodeURIComponent(q)}`);
}

export function addFriend(targetId: number): Promise<Friend> {
  return apiRequest<Friend>(`/api/friends/${encodeURIComponent(targetId)}`, { method: 'POST' });
}

export function removeFriend(targetId: number): Promise<{ removed: boolean }> {
  return apiRequest<{ removed: boolean }>(`/api/friends/${encodeURIComponent(targetId)}`, {
    method: 'DELETE',
  });
}

export function checkFriend(targetId: number): Promise<{ is_friend: boolean }> {
  return apiRequest<{ is_friend: boolean }>(`/api/friends/check/${encodeURIComponent(targetId)}`);
}
