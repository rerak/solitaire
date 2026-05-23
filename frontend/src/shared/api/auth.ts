import { apiRequest } from './client';

export type ProgressionPublic = {
  total_xp: number;
  level: number;
  xp_into_level: number;
  xp_needed: number;
};

export type UserPublic = {
  id: number;
  email: string;
  created_at: string;
  display_name?: string | null;
  progression?: ProgressionPublic | null;
  coins?: number;
  unlocked_items?: string[];
  login_streak?: number;
};

export type TokenResponse = {
  access_token: string;
  token_type: 'bearer';
  user: UserPublic;
};

export function register(email: string, password: string): Promise<TokenResponse> {
  return apiRequest<TokenResponse>('/api/auth/register', {
    method: 'POST',
    body: { email, password },
    auth: false,
  });
}

export function login(email: string, password: string): Promise<TokenResponse> {
  return apiRequest<TokenResponse>('/api/auth/login', {
    method: 'POST',
    body: { email, password },
    auth: false,
  });
}

export function fetchMe(): Promise<UserPublic> {
  return apiRequest<UserPublic>('/api/auth/me');
}

export function updateProfile(patch: { display_name?: string | null }): Promise<UserPublic> {
  return apiRequest<UserPublic>('/api/auth/me', {
    method: 'PATCH',
    body: patch,
  });
}
