/**
 * 2048 리플레이 — 시드 + 방향 이동 시퀀스만 기록하면 게임 재현 가능 (deterministic).
 *
 * 저장: IndexedDB 'rerak-replays' DB 의 store 'g2048'.
 * 보관 정책: 최근 10 개만 유지 (낡은 것부터 자동 삭제).
 *
 * 공유: encodeReplay(replay) → URL safe base64 문자열.
 */
import type { Direction } from './logic';

export type Replay2048 = {
  /** 'classic' or 'daily' */
  mode: 'classic' | 'daily';
  /** RNG 시드 (daily 면 그 날 시드, classic 이면 createGame 호출 시 생성된 값). */
  seed: number;
  /** 이동 시퀀스 — direction 만 (timestamp 는 일정 간격으로 재생). */
  moves: Direction[];
  /** 최종 점수. */
  score: number;
  /** 최고 타일. */
  maxTile: number;
  /** 시작 시각 (epoch ms). */
  startedAt: number;
  /** 종료 시각 (epoch ms). */
  endedAt: number;
};

const DB_NAME = 'rerak-replays';
const STORE = 'g2048';
const DB_VERSION = 1;
const MAX_KEEP = 10;

let dbPromise: Promise<IDBDatabase> | null = null;
function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

export async function saveReplay(replay: Replay2048): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).add(replay);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    // 오래된 것 정리
    await pruneOldReplays();
  } catch {
    // ignore — replay 저장 실패는 게임에 영향 없음
  }
}

async function pruneOldReplays(): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const all = await new Promise<(Replay2048 & { id: number })[]>((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result as (Replay2048 & { id: number })[]);
      req.onerror = () => reject(req.error);
    });
    if (all.length <= MAX_KEEP) return;
    // 가장 오래된 것 (endedAt 기준) 부터 삭제
    const sorted = all.sort((a, b) => a.endedAt - b.endedAt);
    const toDelete = sorted.slice(0, sorted.length - MAX_KEEP);
    for (const r of toDelete) store.delete(r.id);
  } catch {
    // ignore
  }
}

export async function loadLastReplay(): Promise<Replay2048 | null> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, 'readonly');
    const all = await new Promise<(Replay2048 & { id: number })[]>((resolve, reject) => {
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => resolve(req.result as (Replay2048 & { id: number })[]);
      req.onerror = () => reject(req.error);
    });
    if (all.length === 0) return null;
    return all.sort((a, b) => b.endedAt - a.endedAt)[0];
  } catch {
    return null;
  }
}
