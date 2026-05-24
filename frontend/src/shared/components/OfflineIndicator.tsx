/**
 * 오프라인 상태 + 큐 카운트 표시기 — 화면 우상단(또는 모바일 우하단)에 작게.
 *
 * - navigator.onLine 으로 오프라인 감지
 * - 큐에 게임 결과가 쌓여 있으면 "동기화 대기 N" 표시
 * - online 복귀 시 drainOfflineQueue 가 자동 실행 (client.ts 에서) → 큐 비워짐
 */
import { useEffect, useState } from 'react';
import { drainOfflineQueue } from '../api/client';
import { queueLength } from '../api/offlineQueue';

export function OfflineIndicator() {
  const [online, setOnline] = useState<boolean>(
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const [queued, setQueued] = useState(0);

  useEffect(() => {
    function on() {
      setOnline(true);
      // online 전환 후 drain 결과를 큐에 반영.
      void drainOfflineQueue().then(() => {
        void queueLength().then(setQueued);
      });
    }
    function off() {
      setOnline(false);
    }
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    // 주기적으로 큐 카운트 확인 (다른 탭에서 큐 변경 가능).
    const id = window.setInterval(() => {
      void queueLength().then(setQueued);
    }, 5000);
    // 초기 카운트.
    void queueLength().then(setQueued);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
      window.clearInterval(id);
    };
  }, []);

  if (online && queued === 0) return null;

  return (
    <div
      role="status"
      style={{
        position: 'fixed',
        top: 'max(8px, env(safe-area-inset-top))',
        right: 'max(8px, env(safe-area-inset-right))',
        zIndex: 90,
        padding: '6px 12px',
        background: online ? 'var(--color-canvas-elevated)' : '#dc2626',
        color: online ? 'var(--color-ink-on-canvas)' : '#fff',
        border: online
          ? '1px solid var(--color-primary)'
          : '1px solid #fff',
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 700,
        boxShadow: '0 4px 14px rgba(0,0,0,0.35)',
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        pointerEvents: 'none',
        userSelect: 'none',
      }}
    >
      {online ? (
        <>⏳ 동기화 대기 {queued}</>
      ) : (
        <>📴 오프라인 — 게임 결과는 복귀 시 자동 동기화</>
      )}
    </div>
  );
}
