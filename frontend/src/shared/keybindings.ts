/**
 * 키 바인딩 — 게임별 단축키를 사용자가 커스터마이즈.
 *
 * 저장소: localStorage (per-device 설정. 백엔드 저장 안 함).
 * 게임 코드는 `matchesBinding(e, 'tetris.left')` 로 키 매칭.
 * 설정 UI 는 `getBinding('tetris.left')` 로 현재 값을 읽어 표시.
 */

export type GameAction =
  // === Tetris ===
  | 'tetris.left'
  | 'tetris.right'
  | 'tetris.down'
  | 'tetris.rotate-cw'
  | 'tetris.rotate-ccw'
  | 'tetris.hard-drop'
  | 'tetris.pause'
  | 'tetris.hold'
  // === Solitaire ===
  | 'solitaire.hint'
  | 'solitaire.undo'
  // === FreeCell ===
  | 'freecell.hint'
  | 'freecell.undo'
  // === Breakout ===
  | 'breakout.left'
  | 'breakout.right'
  | 'breakout.launch'
  | 'breakout.pause';

export type ActionMeta = {
  key: GameAction;
  game: 'tetris' | 'solitaire' | 'freecell' | 'breakout';
  label: string; // 사용자에게 보일 액션 이름
};

export const ACTION_CATALOG: ActionMeta[] = [
  // Tetris
  { key: 'tetris.left', game: 'tetris', label: '좌로 이동' },
  { key: 'tetris.right', game: 'tetris', label: '우로 이동' },
  { key: 'tetris.down', game: 'tetris', label: '소프트 드롭' },
  { key: 'tetris.rotate-cw', game: 'tetris', label: '회전 (시계)' },
  { key: 'tetris.rotate-ccw', game: 'tetris', label: '회전 (반시계)' },
  { key: 'tetris.hard-drop', game: 'tetris', label: '하드 드롭' },
  { key: 'tetris.pause', game: 'tetris', label: '일시정지' },
  { key: 'tetris.hold', game: 'tetris', label: 'Hold (보관)' },
  // Solitaire
  { key: 'solitaire.hint', game: 'solitaire', label: '힌트' },
  { key: 'solitaire.undo', game: 'solitaire', label: '되돌리기' },
  // FreeCell
  { key: 'freecell.hint', game: 'freecell', label: '힌트' },
  { key: 'freecell.undo', game: 'freecell', label: '되돌리기' },
  // Breakout
  { key: 'breakout.left', game: 'breakout', label: '패들 좌로' },
  { key: 'breakout.right', game: 'breakout', label: '패들 우로' },
  { key: 'breakout.launch', game: 'breakout', label: '발사 / 진행' },
  { key: 'breakout.pause', game: 'breakout', label: '일시정지' },
];

export const GAME_LABELS = {
  tetris: '테트리스',
  solitaire: '솔리테어',
  freecell: 'FreeCell',
  breakout: '벽돌깨기',
} as const;

/**
 * 기본 바인딩. e.key 값을 그대로 저장. 문자 키는 소문자 형태로 통일.
 * (matchesBinding 이 case-insensitive 비교)
 */
export const DEFAULT_BINDINGS: Record<GameAction, string> = {
  'tetris.left': 'ArrowLeft',
  'tetris.right': 'ArrowRight',
  'tetris.down': 'ArrowDown',
  'tetris.rotate-cw': 'ArrowUp',
  'tetris.rotate-ccw': 'z',
  'tetris.hard-drop': ' ', // Space
  'tetris.pause': 'p',
  'tetris.hold': 'q',
  'solitaire.hint': 'h',
  'solitaire.undo': 'r',
  'freecell.hint': 'h',
  'freecell.undo': 'r',
  'breakout.left': 'ArrowLeft',
  'breakout.right': 'ArrowRight',
  'breakout.launch': ' ',
  'breakout.pause': 'p',
};

const LS_KEY = 'rerak-keybindings-v1';

function loadFromStorage(): Record<GameAction, string> {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return { ...DEFAULT_BINDINGS };
    const parsed = JSON.parse(raw) as Partial<Record<GameAction, string>>;
    return { ...DEFAULT_BINDINGS, ...parsed };
  } catch {
    return { ...DEFAULT_BINDINGS };
  }
}

let current: Record<GameAction, string> = loadFromStorage();
const listeners = new Set<() => void>();

function persist(): void {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(current));
  } catch {
    // localStorage 가 막혀있을 수 있음 (private 모드 등) — 메모리에만 유지
  }
}

export function getBinding(action: GameAction): string {
  return current[action];
}

export function getAllBindings(): Record<GameAction, string> {
  return { ...current };
}

export function setBinding(action: GameAction, key: string): void {
  current = { ...current, [action]: key };
  persist();
  listeners.forEach((fn) => fn());
}

export function resetBindings(): void {
  current = { ...DEFAULT_BINDINGS };
  persist();
  listeners.forEach((fn) => fn());
}

export function subscribeBindings(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * 입력 이벤트가 특정 액션의 바인딩과 일치하는지.
 * 문자 키는 대소문자 무시. Space 는 ' ' 로 저장됨.
 */
export function matchesBinding(e: KeyboardEvent, action: GameAction): boolean {
  const bound = current[action];
  if (!bound) return false;
  const ek = e.key;
  // 단일 문자 키 — 소문자로 비교
  if (bound.length === 1 && ek.length === 1) {
    return bound.toLowerCase() === ek.toLowerCase();
  }
  return bound === ek;
}

/**
 * 키 라벨 — 설정 UI 표시용. ' ' → 'Space', 'ArrowUp' → '↑', 'h' → 'H' 등.
 */
export function displayKey(key: string): string {
  if (key === ' ') return 'Space';
  if (key === 'ArrowUp') return '↑';
  if (key === 'ArrowDown') return '↓';
  if (key === 'ArrowLeft') return '←';
  if (key === 'ArrowRight') return '→';
  if (key === 'Shift') return 'Shift';
  if (key === 'Control') return 'Ctrl';
  if (key === 'Alt') return 'Alt';
  if (key === 'Escape') return 'Esc';
  if (key === 'Enter') return 'Enter';
  if (key === 'Tab') return 'Tab';
  if (key.length === 1) return key.toUpperCase();
  return key;
}
