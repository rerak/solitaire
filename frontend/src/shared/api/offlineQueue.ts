/**
 * 오프라인 게임 결과 큐 — IndexedDB 에 게임 완료 payload 를 임시 보관.
 *
 * 동작:
 *  1) /api/games/complete 같은 mutation 이 오프라인 상태에서 실패하면 큐에 enqueue
 *  2) 'online' 이벤트 또는 다음 mutation 시도 시 큐를 비우면서 순차 재전송
 *  3) 성공한 항목은 큐에서 제거
 *
 * 대상: 단일 플레이어 게임 (solitaire/freecell/2048/match3/minesweeper/sudoku) 의
 * /api/games/complete 만. 멀티 (테트리스/윷놀이) 는 실시간이라 큐잉 의미 없음.
 */

const DB_NAME = 'rerak-offline-queue';
const STORE = 'queue';
const DB_VERSION = 1;

type QueuedRequest = {
  id?: number; // auto-increment 키
  path: string;
  method: string;
  body: unknown;
  token: string | null;
  createdAt: number;
};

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

export async function enqueueOfflineRequest(payload: Omit<QueuedRequest, 'id' | 'createdAt'>): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).add({ ...payload, createdAt: Date.now() } as QueuedRequest);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // IndexedDB 사용 불가 — 큐 자체를 못 씀. silent drop (offline 게임이 그냥 통계에 안 잡힘).
  }
}

export async function readQueue(): Promise<QueuedRequest[]> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, 'readonly');
    const store = tx.objectStore(STORE);
    return await new Promise<QueuedRequest[]>((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as QueuedRequest[]).sort((a, b) => a.createdAt - b.createdAt));
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function removeFromQueue(id: number): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function queueLength(): Promise<number> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, 'readonly');
    return await new Promise<number>((resolve, reject) => {
      const req = tx.objectStore(STORE).count();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return 0;
  }
}
