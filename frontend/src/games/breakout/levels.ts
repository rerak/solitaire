/**
 * 스테이지 레이아웃. 각 셀은 0=빈칸, 숫자=벽돌 hp.
 * 가로 12칸 × 세로는 가변. 위에서 BRICK_TOP 부터 채움.
 */
import { BRICK_GAP, BRICK_H, BRICK_TOP, BRICK_W, FIELD_W, type Brick } from './types';

const COLS = 12;

const COLORS_BY_HP: Record<number, string> = {
  1: '#60a5fa',
  2: '#facc15',
  3: '#f97316',
  4: '#ef4444',
};

type LevelGrid = number[][];

const LEVEL_1: LevelGrid = [
  [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0],
  [0, 1, 1, 2, 1, 1, 1, 1, 2, 1, 1, 0],
  [1, 1, 2, 2, 1, 1, 1, 1, 2, 2, 1, 1],
  [0, 1, 1, 2, 1, 1, 1, 1, 2, 1, 1, 0],
];

const LEVEL_2: LevelGrid = [
  [0, 0, 0, 0, 1, 2, 2, 1, 0, 0, 0, 0],
  [0, 0, 1, 2, 2, 3, 3, 2, 2, 1, 0, 0],
  [0, 1, 2, 2, 3, 3, 3, 3, 2, 2, 1, 0],
  [1, 2, 2, 3, 3, 3, 3, 3, 3, 2, 2, 1],
  [0, 0, 1, 1, 2, 2, 2, 2, 1, 1, 0, 0],
];

const LEVEL_3: LevelGrid = [
  [3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3],
  [2, 2, 0, 2, 2, 2, 2, 2, 2, 0, 2, 2],
  [1, 1, 0, 1, 2, 3, 3, 2, 1, 0, 1, 1],
  [1, 1, 0, 1, 1, 2, 2, 1, 1, 0, 1, 1],
  [0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 4, 0],
  [0, 0, 4, 0, 0, 0, 0, 0, 0, 4, 0, 0],
];

const LEVELS: LevelGrid[] = [LEVEL_1, LEVEL_2, LEVEL_3];

const BOSS_W = 240;
const BOSS_H = 60;
const BOSS_HP = 30;

export function buildBricksForLevel(level: number): Brick[] {
  // 4 스테이지 = 보스 — 좌우로 움직이는 큰 벽돌 + 가벼운 호위
  if (level === 4) {
    const bossX = (FIELD_W - BOSS_W) / 2;
    const bossY = BRICK_TOP + 30;
    const out: Brick[] = [
      {
        x: bossX,
        y: bossY,
        hp: BOSS_HP,
        maxHp: BOSS_HP,
        color: '#dc2626',
        score: 500,
        isBoss: true,
        bossW: BOSS_W,
        bossH: BOSS_H,
        bossVx: 140,
      },
    ];
    // 보스 좌우에 호위 — 3장씩
    const escortStartY = bossY + BOSS_H + 24;
    for (let i = 0; i < 6; i++) {
      const col = i + 3;
      out.push({
        x: col * (BRICK_W + BRICK_GAP) + 24,
        y: escortStartY,
        hp: 2,
        maxHp: 2,
        color: COLORS_BY_HP[2] ?? '#facc15',
        score: 20,
      });
    }
    return out;
  }
  const grid = LEVELS[(level - 1) % LEVELS.length];
  const totalGridW = COLS * BRICK_W + (COLS - 1) * BRICK_GAP;
  const startX = (FIELD_W - totalGridW) / 2;
  const out: Brick[] = [];
  grid.forEach((row, ry) => {
    row.forEach((hp, cx) => {
      if (hp <= 0) return;
      out.push({
        x: startX + cx * (BRICK_W + BRICK_GAP),
        y: BRICK_TOP + ry * (BRICK_H + BRICK_GAP),
        hp,
        maxHp: hp,
        color: COLORS_BY_HP[hp] ?? '#94a3b8',
        score: hp * 10,
      });
    });
  });
  return out;
}
