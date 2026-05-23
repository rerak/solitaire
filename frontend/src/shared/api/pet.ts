import { apiRequest } from './client';

export type PetStage = 'kitten' | 'young' | 'adult' | 'legend';

export type PetState = {
  treats: number;
  stage: PetStage;
  next_threshold: number | null;
};

export function fetchPetState(): Promise<PetState> {
  return apiRequest<PetState>('/api/pet');
}
