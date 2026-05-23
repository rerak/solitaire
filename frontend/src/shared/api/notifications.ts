import { apiRequest } from './client';

export type NotificationKind =
  | 'guestbook'
  | 'achievement'
  | 'level_up'
  | 'room_visit'
  | string;

export type Notification = {
  id: number;
  kind: NotificationKind;
  message: string;
  data: string; // JSON string
  created_at: string;
  seen: boolean;
};

export function fetchNotifications(): Promise<Notification[]> {
  return apiRequest<Notification[]>('/api/notifications');
}

export function fetchUnreadNotifications(): Promise<{ count: number }> {
  return apiRequest<{ count: number }>('/api/notifications/unread');
}

export function markNotificationsSeen(): Promise<{ marked: number }> {
  return apiRequest<{ marked: number }>('/api/notifications/seen', { method: 'POST' });
}
