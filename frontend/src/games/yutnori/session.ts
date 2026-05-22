/**
 * 윷놀이 활성 방 정보를 localStorage 에 보관해서
 * 새로고침/일시적 연결 끊김 후 자동 재입장할 수 있게 한다.
 *
 * 종료(완주)되거나 사용자가 "나가기"를 누르면 지운다.
 */
import type { PlayerIdx } from './types';

const LS_KEY = 'yutnori-active-room';

export type ActiveYutnoriRoom = {
  roomCode: string;
  playerIdx: PlayerIdx;
  displayName: string;
};

export function saveActiveYutnoriRoom(info: ActiveYutnoriRoom): void {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(info));
  } catch {
    // 저장 실패는 무시 — 재연결만 못할 뿐
  }
}

export function loadActiveYutnoriRoom(): ActiveYutnoriRoom | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      typeof parsed.roomCode === 'string' &&
      typeof parsed.playerIdx === 'number' &&
      typeof parsed.displayName === 'string'
    ) {
      return parsed as ActiveYutnoriRoom;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearActiveYutnoriRoom(): void {
  try {
    localStorage.removeItem(LS_KEY);
  } catch {
    // 무시
  }
}
