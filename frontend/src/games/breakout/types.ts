/**
 * 벽돌깨기 — 도메인 타입.
 *
 * 좌표계: 800x600 논리 픽셀. 캔버스가 디바이스 픽셀에 맞춰 스케일 적용.
 */

export const FIELD_W = 800;
export const FIELD_H = 600;

export const PADDLE_Y = FIELD_H - 40;
export const PADDLE_BASE_W = 110;
export const PADDLE_H = 14;

export const BALL_R = 8;
export const BALL_BASE_SPEED = 420; // px/sec, level 1 기준 — 빠릿하게

export const ITEM_W = 24;
export const ITEM_H = 24;
export const ITEM_FALL_SPEED = 110;
export const ITEM_DROP_CHANCE = 0.18; // 벽돌 깰 때 아이템 드롭 확률

export const BRICK_W = 64;
export const BRICK_H = 22;
export const BRICK_GAP = 4;
export const BRICK_TOP = 60;

export type ItemType =
  | 'grow' // 패들 길이 +50%, 15초
  | 'shrink' // 패들 길이 -30%, 10초 (위험 아이템)
  | 'life' // 즉시 목숨 +1
  | 'multi' // 공 2개 추가
  | 'fast' // 공 속도 1.5배, 8초
  | 'laser'; // 패들에서 발사, 10초

export const ITEM_LABEL: Record<ItemType, string> = {
  grow: '확장',
  shrink: '축소',
  life: '+1',
  multi: '멀티',
  fast: '가속',
  laser: '레이저',
};

export const ITEM_COLOR: Record<ItemType, string> = {
  grow: '#22c55e',
  shrink: '#f97316', // 위험 — 주황
  life: '#ec4899',
  multi: '#a855f7',
  fast: '#facc15',
  laser: '#2997ff',
};

export const ITEM_GLYPH: Record<ItemType, string> = {
  grow: '↔',
  shrink: '><',
  life: '♥',
  multi: '✦',
  fast: '⚡',
  laser: '↑',
};

/** 모든 아이템에 동일 확률 — 위험 아이템도 포함. */
export const ITEM_TYPES: ItemType[] = ['grow', 'shrink', 'life', 'multi', 'fast', 'laser'];

export type Ball = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** true 면 패들에 붙어 launch 대기 중. */
  stuck: boolean;
};

export type Paddle = {
  /** 패들 중심 x. */
  x: number;
  /** 현재 너비 (확장/축소 효과로 변동). */
  w: number;
};

/** 벽돌 종류 — 기본은 'normal'. */
export type BrickKind = 'normal' | 'indestructible' | 'explosive';

export type Brick = {
  /** 좌상단 x */
  x: number;
  /** 좌상단 y */
  y: number;
  /** 남은 체력 (1이면 한 방, 2면 두 방). indestructible 은 Infinity. */
  hp: number;
  /** 최대 체력 — 시각적 강도 표현용. */
  maxHp: number;
  color: string;
  /** 점수 (깼을 때 추가). 보통 maxHp * 10. */
  score: number;
  /** 벽돌 종류 — 'indestructible' 은 공이 튕기지만 hp 안 깎임. 'explosive' 는 파괴 시 3x3 영역 데미지. */
  kind?: BrickKind;
  /** 보스 벽돌 — 일반보다 크고, 좌우로 이동, 더 많은 hp. */
  isBoss?: boolean;
  /** 보스 너비 (일반 BRICK_W 와 별개) */
  bossW?: number;
  /** 보스 높이 */
  bossH?: number;
  /** 보스 이동 속도 (px/sec). 음수면 좌향, 양수면 우향. */
  bossVx?: number;
};

export type Item = {
  type: ItemType;
  x: number;
  y: number;
};

export type Laser = {
  x: number;
  y: number;
};

export type ActiveEffects = {
  /** 패들 사이즈 효과 — 끝나면 base 크기로 복귀. expires: epoch ms. */
  paddleSize: { multiplier: number; expires: number } | null;
  /** 공 속도 배율 효과. */
  ballSpeed: { multiplier: number; expires: number } | null;
  /** 레이저 활성. expires 까지 발사 가능. */
  laser: { expires: number; lastShot: number } | null;
};

export type GameState = {
  level: number; // 1-based, 현재 스테이지
  /** 레벨별 공 속도 배율 — createGame/advanceLevel 에서 계산. step normalize 와 launch 모두 이 값을 사용. */
  levelSpeedScale: number;
  /** 레벨 시작 시각 (epoch ms) — 시간이 길어지면 살짝씩 가속해 지루함 방지. */
  levelStartedAt: number;
  score: number;
  lives: number;
  bricksBroken: number;
  itemsCollected: number;
  paddle: Paddle;
  balls: Ball[];
  bricks: Brick[];
  items: Item[];
  lasers: Laser[];
  effects: ActiveEffects;
  /** true 면 게임 진행, false 면 일시정지/대기. */
  running: boolean;
  paused: boolean;
  /** 'playing' | 'won' | 'lost' | 'next' (스테이지 클리어 대기) */
  phase: 'playing' | 'won' | 'lost' | 'next';
  /** 콤보(연속 벽돌 깨기) — 패들 부딪힐 때마다 리셋. 점수 보너스용. */
  combo: number;
  /** 다음 React 틱에서 EffectsLayer 에 보낼 시각 효과 이벤트 큐.
   *  필드 좌표 (x, y) — 컴포넌트에서 캔버스 rect 로 viewport 변환 후 발사. */
  fxQueue: Array<
    | { kind: 'brick'; x: number; y: number; color: string }
    | { kind: 'item'; x: number; y: number; label: string; color: string }
  >;
};

export const MAX_LEVEL = 4;
export const STARTING_LIVES = 3;
