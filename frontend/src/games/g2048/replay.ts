/**
 * 2048 리플레이 — 게임 재현 시스템.
 *
 * 핵심 아이디어: logic.ts 의 mulberry32 RNG 가 deterministic 이므로
 * (seed + 이동 방향 시퀀스) 만으로 게임 전체를 1:1 재구성 가능.
 * 보드 스냅샷을 저장할 필요가 전혀 없음 — 수십 KB → 수십 바이트.
 *
 * 재생 (RePlayer 컴포넌트):
 *  - createGame(seed) 로 초기 상태 복원 → moves[i] 순차 적용 → 매 프레임 보드 그림.
 *
 * 저장소:
 *  - IndexedDB 'rerak-replays' DB / store 'g2048', autoIncrement id.
 *  - localStorage 가 아닌 IndexedDB 사용 이유: 동기 I/O 차단 회피 + 구조화된 객체 직접 저장.
 *  - 보관 정책: 최근 10개 (endedAt 기준 오래된 것부터 자동 삭제) — 무한 증가 방지.
 *  - 저장 실패는 silent — 게임 진행에 절대 영향 X (try/catch로 모두 swallow).
 *
 * 스키마:
 *  - mode: 'classic' (자유) | 'daily' (일일 챌린지, 시드 = 날짜 해시)
 *  - seed: RNG 초기값
 *  - moves: Direction[] — timestamp 없음 (일정 간격으로 재생)
 *  - score, maxTile: 결과 메타 (목록에서 미리보기 표시용)
 *  - startedAt, endedAt: epoch ms — 정렬 + 정리 키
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
