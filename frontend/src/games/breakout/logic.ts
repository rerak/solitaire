/**
 * 벽돌깨기 — 16레벨 캠페인 + 6종 아이템 + 보스 벽돌 + 폭발 / 무적 / 다중 hp 벽돌.
 *
 * 한 화면 안에 모든 상태가 들어가는 고전 Arkanoid 변형. 패들로 공 튕기며 벽돌 제거,
 * 마지막 부숴지는(breakable) 벽돌까지 깨면 다음 레벨. 아이템은 패들로 catch.
 *
 * 핵심 알고리즘:
 *  - step(state, dt, input, now): 한 프레임 시뮬레이션. 모든 mutation 의 단일 진입점.
 *    순서: expireEffects → 패들 따라가기 → 공 이동/충돌 → 잃은 공 정리 → 라이프 차감
 *         → 아이템 낙하/catch → 보스 좌우 이동 → 레이저 진행 → 죽은 벽돌 제거 → 클리어 판정.
 *  - moveBall: 매 프레임 속도를 (base × levelScale × stall × effectMult) 로 정규화 →
 *    아이템 효과가 frame compounding 으로 폭주하는 것을 방지.
 *  - 공-패들 충돌: 반사각을 패들의 hit 위치(rel ∈ [-1, 1])로 결정 — 중앙=수직, 양 끝=±60도.
 *    "공을 의도한 방향으로 보낼 수 있다"는 조작감의 핵심.
 *  - 공-벽돌 충돌: 가장 가까운 벽돌 1개만 처리 (한 프레임 다중 충돌 시 이상한 튕김 방지).
 *    충돌면 결정은 (dx vs dy) 절대값 비교 — 수평/수직 반사 결정.
 *  - 폭발 벽돌: damageBrick 에서 hp=0 시 radius 내 모든 breakable 에 1 데미지 (chain X — 1단계만).
 *  - 무적 벽돌: hp 감소 X, 클리어 조건에서도 제외 (영원히 남아도 OK).
 *
 * 속도 곡선:
 *  - scaleForLevel: L1=1.0 → 매 레벨 +8%, L9 부터 1.64 cap. 후반 급가속 방지.
 *  - stallBoost: 한 레벨 내 60초마다 +6%, 최대 +18%. 지루함 방지용 시간 가속.
 *  - 두 배율 모두 매 프레임 정규화 단계에서 적용 → "런치 시 한 번만 적용" 버그를 제거.
 *
 * 아이템 콤보 규칙:
 *  - grow / fast / laser: 같은 효과가 활성 중일 때 multiplier 가산 + 지속시간 누적 (캡 있음).
 *  - shrink: 디버프, 콤보 X (그냥 덮어쓰기).
 *  - multi: 활성 공 1개 기준으로 ±0.35 rad 각도 새 공 2개 spawn.
 *  - life: lives +1.
 *
 * 시드 RNG (mulberry32): 일일 챌린지 시 아이템 드롭 + 공 launch 각도 deterministic.
 */
import { buildBricksForLevel } from './levels';
import {
  BALL_BASE_SPEED,
  BALL_R,
  BRICK_H,
  BRICK_W,
  FIELD_H,
  FIELD_W,
  ITEM_COLOR,
  ITEM_DROP_CHANCE,
  ITEM_FALL_SPEED,
  ITEM_H,
  ITEM_LABEL,
  ITEM_TYPES,
  ITEM_W,
  MAX_LEVEL,
  PADDLE_BASE_W,
  PADDLE_H,
  PADDLE_Y,
  STARTING_LIVES,
  type Ball,
  type Brick,
  type GameState,
  type Item,
  type ItemType,
  type Paddle,
} from './types';

// === Seedable RNG (일일 챌린지용) ===
let rngState: number | null = null;
export function setBreakoutSeed(seed: number | null): void {
  rngState = seed === null ? null : seed >>> 0;
}
function brnd(): number {
  if (rngState === null) return Math.random();
  rngState = (rngState! + 0x6d2b79f5) >>> 0;
  let t = rngState!;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * 레벨당 공 속도 배율.
 *
 * 곡선 설계:
 *  - L1 = 1.00 (기준, 부드러운 시작)
 *  - 매 레벨 +8% (1.08, 1.16, ...)
 *  - L9 부터 1.64 로 cap → 후반에 갑자기 너무 빨라지지 않도록.
 *
 * 이전엔 launch 에서만 levelSpeedScale 을 곱했고 step normalize 에서는
 * BALL_BASE_SPEED 로 리셋해버려서, 실제 게임 중에는 레벨 가속이 사실상 없었음.
 * 이제 step normalize 도 이 값을 사용해 일관되게 빨라진다.
 */
export function scaleForLevel(level: number): number {
  const PER_LEVEL = 0.08;
  const MAX = 1.64; // ~ L9 부터 cap
  return Math.min(MAX, 1 + (Math.max(1, level) - 1) * PER_LEVEL);
}

/**
 * 한 레벨 안에서 너무 오래 끌면 살짝씩 가속해 지루함 방지.
 * 60초마다 +6%, 최대 +18% 까지.
 */
export function stallBoost(levelStartedAt: number, now: number): number {
  const elapsed = Math.max(0, now - levelStartedAt) / 1000; // sec
  const tiers = Math.floor(elapsed / 60); // 0,1,2,3,...
  const boost = Math.min(0.18, tiers * 0.06);
  return 1 + boost;
}

export function createGame(level = 1): GameState {
  const paddle: Paddle = { x: FIELD_W / 2, w: PADDLE_BASE_W };
  const balls: Ball[] = [makeStuckBall(paddle)];
  return {
    level,
    levelSpeedScale: scaleForLevel(level),
    levelStartedAt: Date.now(),
    score: 0,
    lives: STARTING_LIVES,
    bricksBroken: 0,
    itemsCollected: 0,
    paddle,
    balls,
    bricks: buildBricksForLevel(level),
    items: [],
    lasers: [],
    effects: { paddleSize: null, ballSpeed: null, laser: null },
    running: true,
    paused: false,
    phase: 'playing',
    combo: 0,
    fxQueue: [],
  };
}

function makeStuckBall(paddle: Paddle): Ball {
  return {
    x: paddle.x,
    y: PADDLE_Y - BALL_R,
    vx: 0,
    vy: 0,
    stuck: true,
  };
}

/** 패들에 붙어있는 공을 위쪽으로 발사. */
/**
 * 정체된 공들을 발사. levelSpeedScale 인자는 deprecated — state.levelSpeedScale
 * 을 자동 사용한다. 외부 호출자가 명시적으로 0이 아닌 값을 전달하면 그것이 우선
 * (테스트 / 디버그 용).
 */
export function launchStuckBalls(state: GameState, override?: number): void {
  const levelScale = override ?? state.levelSpeedScale ?? 1;
  const stall = stallBoost(state.levelStartedAt ?? Date.now(), Date.now());
  const speed =
    BALL_BASE_SPEED * levelScale * stall * effectMultiplier(state.effects.ballSpeed);
  for (const b of state.balls) {
    if (!b.stuck) continue;
    // 살짝 비스듬히 위로
    const angle = -Math.PI / 2 + (brnd() - 0.5) * 0.6;
    b.vx = Math.cos(angle) * speed;
    b.vy = Math.sin(angle) * speed;
    b.stuck = false;
  }
}

function effectMultiplier(eff: { multiplier: number; expires: number } | null): number {
  if (!eff) return 1;
  return eff.multiplier;
}

/** 시간 만료된 효과를 정리. paddle 사이즈는 base 로 복귀. */
export function expireEffects(state: GameState, now: number): void {
  if (state.effects.paddleSize && state.effects.paddleSize.expires <= now) {
    state.effects.paddleSize = null;
    state.paddle.w = PADDLE_BASE_W;
  }
  if (state.effects.ballSpeed && state.effects.ballSpeed.expires <= now) {
    state.effects.ballSpeed = null;
  }
  if (state.effects.laser && state.effects.laser.expires <= now) {
    state.effects.laser = null;
  }
}

/**
 * 한 프레임 진행. dt 는 초 단위.
 *
 * @param input.paddleX 마우스/키보드로 목표하는 패들 중심 x. clamp 는 내부에서.
 */
export function step(
  state: GameState,
  dt: number,
  input: { paddleX: number },
  now: number,
): void {
  if (state.paused || state.phase !== 'playing') return;

  expireEffects(state, now);

  // 패들 위치 — 즉시 따라감 (가속도 모델 없이). 화면 밖 clamp.
  state.paddle.x = clamp(input.paddleX, state.paddle.w / 2, FIELD_W - state.paddle.w / 2);

  // 패들에 붙은 공은 패들 따라감.
  for (const b of state.balls) {
    if (b.stuck) {
      b.x = state.paddle.x;
      b.y = PADDLE_Y - BALL_R - 1;
    }
  }

  // 공 이동 + 충돌
  for (const b of state.balls) {
    if (b.stuck) continue;
    moveBall(state, b, dt);
  }
  // 잃은 공 제거
  state.balls = state.balls.filter((b) => b.y - BALL_R < FIELD_H);

  // 공이 모두 사라졌으면 라이프 차감, 새 공 부여
  if (state.balls.length === 0) {
    state.lives -= 1;
    state.combo = 0;
    if (state.lives <= 0) {
      state.phase = 'lost';
      return;
    }
    state.balls.push(makeStuckBall(state.paddle));
    state.paddle.w = PADDLE_BASE_W;
    state.effects.paddleSize = null;
  }

  // 아이템 낙하 + 패들 캐치
  state.items = state.items.filter((it) => {
    it.y += ITEM_FALL_SPEED * dt;
    if (it.y > FIELD_H) return false; // 놓침
    if (paddleCatches(it, state.paddle)) {
      applyItem(state, it.type, now);
      state.itemsCollected += 1;
      state.fxQueue.push({
        kind: 'item',
        x: it.x + ITEM_W / 2,
        y: PADDLE_Y,
        label: ITEM_LABEL[it.type],
        color: ITEM_COLOR[it.type],
      });
      return false;
    }
    return true;
  });

  // 보스 벽돌 — 좌우 이동 + 가장자리에서 반사
  for (const br of state.bricks) {
    if (!br.isBoss) continue;
    const w = br.bossW ?? BRICK_W;
    br.x += (br.bossVx ?? 0) * dt;
    if (br.x < 12) {
      br.x = 12;
      br.bossVx = Math.abs(br.bossVx ?? 0);
    } else if (br.x + w > FIELD_W - 12) {
      br.x = FIELD_W - 12 - w;
      br.bossVx = -Math.abs(br.bossVx ?? 0);
    }
  }

  // 레이저 이동 + 벽돌 충돌
  state.lasers = state.lasers.filter((l) => {
    l.y -= 700 * dt;
    if (l.y < 0) return false;
    for (const br of state.bricks) {
      const w = br.isBoss ? (br.bossW ?? BRICK_W) : BRICK_W;
      const h = br.isBoss ? (br.bossH ?? BRICK_H) : BRICK_H;
      if (l.x >= br.x && l.x <= br.x + w && l.y >= br.y && l.y <= br.y + h) {
        damageBrick(state, br, now);
        return false; // 레이저 소멸
      }
    }
    return true;
  });

  // 죽은 벽돌 제거
  state.bricks = state.bricks.filter((b) => b.hp > 0);

  // 클리어 판정 — 무적 벽돌은 클리어 조건에서 제외 (영원히 깨지지 않으므로).
  const breakableLeft = state.bricks.some((b) => b.kind !== 'indestructible');
  if (!breakableLeft) {
    if (state.level >= MAX_LEVEL) {
      state.phase = 'won';
    } else {
      state.phase = 'next';
    }
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function moveBall(state: GameState, b: Ball, dt: number): void {
  const speedMul = effectMultiplier(state.effects.ballSpeed);
  const levelScale = state.levelSpeedScale ?? 1;
  // 한 레벨 안에서 시간이 지나면 살짝씩 가속 — 너무 오래 끌리는 답답함 방지.
  const stall = stallBoost(state.levelStartedAt ?? Date.now(), Date.now());
  // 효과 배율은 현재 vx,vy 의 크기에 곱한 후 정규화 — 매 프레임 다시 곱해지지 않도록
  // base 속도 * 레벨 가속 * 시간 가속 * 효과 배율 로 target 결정.
  const len = Math.hypot(b.vx, b.vy);
  if (len > 0) {
    const target = BALL_BASE_SPEED * levelScale * stall * speedMul;
    if (Math.abs(len - target) > 1) {
      const k = target / len;
      b.vx *= k;
      b.vy *= k;
    }
  }

  b.x += b.vx * dt;
  b.y += b.vy * dt;

  // 벽 충돌
  if (b.x < BALL_R) {
    b.x = BALL_R;
    b.vx = Math.abs(b.vx);
  } else if (b.x > FIELD_W - BALL_R) {
    b.x = FIELD_W - BALL_R;
    b.vx = -Math.abs(b.vx);
  }
  if (b.y < BALL_R) {
    b.y = BALL_R;
    b.vy = Math.abs(b.vy);
  }

  // 패들 충돌 — 위쪽으로 튕김. 패들 가로 위치에 따라 vx 보정 (각도 변화).
  if (
    b.vy > 0 &&
    b.y + BALL_R >= PADDLE_Y &&
    b.y - BALL_R <= PADDLE_Y + PADDLE_H &&
    b.x >= state.paddle.x - state.paddle.w / 2 - BALL_R &&
    b.x <= state.paddle.x + state.paddle.w / 2 + BALL_R
  ) {
    b.y = PADDLE_Y - BALL_R;
    const rel = (b.x - state.paddle.x) / (state.paddle.w / 2); // -1..1
    const speed = Math.hypot(b.vx, b.vy);
    // 패들의 어느 부분에 맞았느냐로 새 각도 결정. 중앙 60도, 양 끝 75도 까지.
    const angle = (-Math.PI / 2) + clamp(rel, -1, 1) * (Math.PI / 3);
    b.vx = Math.cos(angle) * speed;
    b.vy = Math.sin(angle) * speed;
    state.combo = 0;
  }

  // 벽돌 충돌 — 가장 가까운 벽돌 한 개만 처리 (한 프레임에 여러 충돌 방지).
  let hit: { brick: Brick; nx: number; ny: number } | null = null;
  for (const br of state.bricks) {
    if (br.hp <= 0) continue;
    const bw = br.isBoss ? (br.bossW ?? BRICK_W) : BRICK_W;
    const bh = br.isBoss ? (br.bossH ?? BRICK_H) : BRICK_H;
    const cx = clamp(b.x, br.x, br.x + bw);
    const cy = clamp(b.y, br.y, br.y + bh);
    const dx = b.x - cx;
    const dy = b.y - cy;
    if (dx * dx + dy * dy < BALL_R * BALL_R) {
      hit = { brick: br, nx: dx, ny: dy };
      break;
    }
  }
  if (hit) {
    const { brick, nx, ny } = hit;
    // 충돌면 결정 — x 변위가 더 크면 좌/우, 아니면 상/하.
    if (Math.abs(nx) > Math.abs(ny)) b.vx = -b.vx;
    else b.vy = -b.vy;
    damageBrick(state, brick, performance.now());
  }
}

function paddleCatches(it: Item, paddle: Paddle): boolean {
  const left = paddle.x - paddle.w / 2;
  const right = paddle.x + paddle.w / 2;
  const itemRight = it.x + ITEM_W;
  const itemBottom = it.y + ITEM_H;
  return (
    itemBottom >= PADDLE_Y &&
    it.y <= PADDLE_Y + PADDLE_H &&
    itemRight >= left &&
    it.x <= right
  );
}

function damageBrick(state: GameState, br: Brick, now: number): void {
  // 무적 벽돌은 공이 튕기지만 hp 소모 없음 (collision 위치에서 호출되긴 함).
  if (br.kind === 'indestructible') return;
  br.hp -= 1;
  if (br.hp <= 0) {
    onBrickDestroyed(state, br, now);
    // 폭발 벽돌이면 주변 3x3 cell 영역 (BRICK_W+gap 기준) 의 벽돌 모두에 1 데미지.
    if (br.kind === 'explosive') {
      const cx = br.x + BRICK_W / 2;
      const cy = br.y + BRICK_H / 2;
      const radius = Math.max(BRICK_W, BRICK_H) * 1.4;
      for (const neighbor of state.bricks) {
        if (neighbor === br) continue;
        if (neighbor.hp <= 0) continue;
        if (neighbor.kind === 'indestructible') continue;
        const nx = neighbor.x + BRICK_W / 2;
        const ny = neighbor.y + BRICK_H / 2;
        if (Math.hypot(nx - cx, ny - cy) <= radius) {
          neighbor.hp -= 1;
          if (neighbor.hp <= 0) onBrickDestroyed(state, neighbor, now);
        }
      }
    }
  }
}

function onBrickDestroyed(state: GameState, br: Brick, now: number): void {
  void now;
  state.bricksBroken += 1;
  state.combo += 1;
  const comboBonus = Math.max(0, state.combo - 1) * 5;
  state.score += br.score + comboBonus;
  // 시각 효과: 깨진 벽돌 위치 + 색깔
  state.fxQueue.push({
    kind: 'brick',
    x: br.x + BRICK_W / 2,
    y: br.y + BRICK_H / 2,
    color: br.color,
  });
  // 아이템 드롭 (폭발로 chain destroyed 된 벽돌도 동일 룰)
  if (brnd() < ITEM_DROP_CHANCE) {
    const type = ITEM_TYPES[Math.floor(brnd() * ITEM_TYPES.length)];
    state.items.push({
      type,
      x: br.x + BRICK_W / 2 - ITEM_W / 2,
      y: br.y + BRICK_H / 2,
    });
  }
}

export function applyItem(state: GameState, type: ItemType, now: number): void {
  switch (type) {
    case 'grow': {
      // 콤보 — 이미 grow 활성이면 multiplier 누적 (최대 2.2배), 지속시간 누적
      const cur = state.effects.paddleSize;
      const baseMult = 1.5;
      let newMult = baseMult;
      let newExpires = now + 15_000;
      if (cur && cur.multiplier > 1) {
        newMult = Math.min(2.2, cur.multiplier + 0.25);
        newExpires = Math.max(cur.expires, now) + 8_000;
      }
      state.effects.paddleSize = { multiplier: newMult, expires: newExpires };
      state.paddle.w = PADDLE_BASE_W * newMult;
      break;
    }
    case 'shrink':
      // shrink 는 콤보 X — 그냥 덮어쓰기 (디버프)
      state.effects.paddleSize = { multiplier: 0.7, expires: now + 10_000 };
      state.paddle.w = PADDLE_BASE_W * 0.7;
      break;
    case 'life':
      state.lives += 1;
      break;
    case 'multi': {
      // 활성 공(stuck 아닌) 들 중 첫 번째를 기준으로 추가 공 2개 — 작은 각도 변경.
      const src = state.balls.find((b) => !b.stuck);
      if (!src) break;
      const speed = Math.hypot(src.vx, src.vy);
      const base = Math.atan2(src.vy, src.vx);
      for (const da of [-0.35, 0.35]) {
        const a = base + da;
        state.balls.push({
          x: src.x,
          y: src.y,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          stuck: false,
        });
      }
      break;
    }
    case 'fast': {
      // 콤보 — 누적 가속, 최대 2.5배
      const cur = state.effects.ballSpeed;
      let newMult = 1.5;
      let newExpires = now + 8_000;
      if (cur) {
        newMult = Math.min(2.5, cur.multiplier + 0.3);
        newExpires = Math.max(cur.expires, now) + 5_000;
      }
      state.effects.ballSpeed = { multiplier: newMult, expires: newExpires };
      break;
    }
    case 'laser': {
      // 콤보 — 지속시간 +5초, 발사 간격은 lastShot 으로 별도 제어하니 그대로
      const cur = state.effects.laser;
      const newExpires = cur ? Math.max(cur.expires, now) + 6_000 : now + 10_000;
      state.effects.laser = { expires: newExpires, lastShot: cur?.lastShot ?? 0 };
      break;
    }
  }
}

/** 레이저 활성 중일 때 일정 간격으로 발사 — 호출 측이 user input 이나 매 tick 에 호출. */
export function maybeShootLaser(state: GameState, now: number): void {
  const laser = state.effects.laser;
  if (!laser) return;
  if (now - laser.lastShot < 280) return; // 발사 간격 (ms)
  laser.lastShot = now;
  const offset = state.paddle.w * 0.35;
  state.lasers.push({ x: state.paddle.x - offset, y: PADDLE_Y });
  state.lasers.push({ x: state.paddle.x + offset, y: PADDLE_Y });
}

export function advanceLevel(state: GameState): GameState {
  if (state.phase !== 'next') return state;
  const nextLevel = state.level + 1;
  return {
    ...createGame(nextLevel),
    // 누적값 보존
    score: state.score,
    lives: state.lives,
    bricksBroken: state.bricksBroken,
    itemsCollected: state.itemsCollected,
    // 명시적으로 — createGame 이 이미 채워주지만 안전 위해 한 번 더.
    levelSpeedScale: scaleForLevel(nextLevel),
    levelStartedAt: Date.now(),
  };
}

/** 현재 효과의 남은 시간(초) — HUD 표시용. */
export function effectsSummary(
  effects: GameState['effects'],
  now: number,
): { label: string; secondsLeft: number; color: string }[] {
  const out: { label: string; secondsLeft: number; color: string }[] = [];
  if (effects.paddleSize) {
    const left = Math.max(0, Math.ceil((effects.paddleSize.expires - now) / 1000));
    out.push({
      label: effects.paddleSize.multiplier > 1 ? '확장' : '축소',
      secondsLeft: left,
      color: effects.paddleSize.multiplier > 1 ? '#22c55e' : '#f97316',
    });
  }
  if (effects.ballSpeed) {
    out.push({
      label: '가속',
      secondsLeft: Math.max(0, Math.ceil((effects.ballSpeed.expires - now) / 1000)),
      color: '#facc15',
    });
  }
  if (effects.laser) {
    out.push({
      label: '레이저',
      secondsLeft: Math.max(0, Math.ceil((effects.laser.expires - now) / 1000)),
      color: '#2997ff',
    });
  }
  return out;
}

// 호환성을 위해 남겨둔 helper 였으나 현재 사용처가 없어 제거.
// 필요 시 effects 객체의 .expires > now 직접 비교.
