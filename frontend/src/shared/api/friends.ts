import { apiRequest } from './client';

export type Friend = {
  user_id: number;
  display_name: string;
  level: number;
  added_at: string;
};

export type RelationshipStatus =
  | 'none'
  | 'friend'
  | 'outgoing_pending'
  | 'incoming_pending';

export type SearchHit = Friend & { relationship: RelationshipStatus };

export type FriendRequestPublic = {
  id: number;
  from_user_id: number;
  from_display_name: string;
  from_level: number;
  to_user_id: number;
  to_display_name: string;
  to_level: number;
  status: string;
  created_at: string;
};

export function fetchFriends(): Promise<Friend[]> {
  return apiRequest<Friend[]>('/api/friends');
}

export function searchUsers(q: string): Promise<SearchHit[]> {
  return apiRequest<SearchHit[]>(`/api/friends/search?q=${encodeURIComponent(q)}`);
}

/** 친구 요청 보내기 (양방향 mutual 시스템).
 *  상대가 이미 나에게 보낸 pending 이 있으면 자동으로 양쪽 수락 처리됨.
 */
export function sendFriendRequest(targetId: number): Promise<{ status: string; request_id: number }> {
  return apiRequest(`/api/friends/${targetId}`, { method: 'POST' });
}

export function removeFriend(targetId: number): Promise<{ removed: boolean }> {
  return apiRequest(`/api/friends/${targetId}`, { method: 'DELETE' });
}

export function checkFriend(targetId: number): Promise<{ is_friend: boolean; relationship: RelationshipStatus }> {
  return apiRequest(`/api/friends/check/${targetId}`);
}

// === 요청 관리 ===

export function fetchIncomingRequests(): Promise<FriendRequestPublic[]> {
  return apiRequest<FriendRequestPublic[]>('/api/friends/requests/incoming');
}

export function fetchOutgoingRequests(): Promise<FriendRequestPublic[]> {
  return apiRequest<FriendRequestPublic[]>('/api/friends/requests/outgoing');
}

export function acceptFriendRequest(requestId: number): Promise<{ status: string }> {
  return apiRequest(`/api/friends/requests/${requestId}/accept`, { method: 'POST' });
}

export function rejectFriendRequest(requestId: number): Promise<{ status: string }> {
  return apiRequest(`/api/friends/requests/${requestId}/reject`, { method: 'POST' });
}

export function cancelFriendRequest(requestId: number): Promise<{ status: string }> {
  return apiRequest(`/api/friends/requests/${requestId}`, { method: 'DELETE' });
}
