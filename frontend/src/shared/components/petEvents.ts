/**
 * 펫에게 게임 이벤트를 신호 — 단순한 CustomEvent 발신/수신 패턴.
 * 게임 컴포넌트는 `signalPet('cheer')` 처럼 호출만, 펫이 알아서 반응.
 */
export type PetEvent = 'cheer' | 'sad' | 'dance' | 'look';

export function signalPet(event: PetEvent): void {
  window.dispatchEvent(new CustomEvent(`pet:${event}`));
}
