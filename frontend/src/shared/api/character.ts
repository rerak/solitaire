import { apiRequest } from './client';

export type CharacterAppearance = {
  skin_color: string;
  hair_color: string;
  top_color: string;
  bottom_color: string;
  /** 'short' | 'long' | 'cap' */
  hair_style: string;
  /** 'none' | 'wizard' | 'crown' */
  accessory: string;
};

export function fetchCharacter(): Promise<CharacterAppearance> {
  return apiRequest<CharacterAppearance>('/api/character');
}

export function updateCharacter(patch: Partial<CharacterAppearance>): Promise<CharacterAppearance> {
  return apiRequest<CharacterAppearance>('/api/character', {
    method: 'PUT',
    body: patch,
  });
}

export const DEFAULT_CHARACTER: CharacterAppearance = {
  skin_color: '#fcd5b5',
  hair_color: '#3a2a1a',
  top_color: '#3b82f6',
  bottom_color: '#1f2937',
  hair_style: 'short',
  accessory: 'none',
};
