/**
 * 테트리스 2인 멀티 로비 — 방 만들기 / 코드로 참여.
 */
import { useState } from 'react';
import { Button } from '../../shared/components/Button';
import { Eyebrow } from '../../shared/components/Badge';
import { PageHeader } from '../../shared/components/PageHeader';
import { ApiError } from '../../shared/api/client';
import { createTetrisRoom, joinTetrisRoom } from './multi';

type Props = {
  onJoined: (code: string, seed: number, yourIdx: number) => void;
  onSpectate?: (code: string) => void;
  onBack: () => void;
};

export function TetrisMultiLobby({ onJoined, onSpectate, onBack }: Props) {
  const [mode, setMode] = useState<'choose' | 'join' | 'spectate'>('choose');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await createTetrisRoom();
      onJoined(res.code, res.seed, res.your_idx);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '방 만들기에 실패했습니다.');
    } finally {
      setBusy(false);
    }
  }

  async function handleJoin() {
    if (busy) return;
    if (code.trim().length < 4) {
      setError('방 코드 4자를 입력해 주세요.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await joinTetrisRoom(code.trim());
      onJoined(res.code, res.seed, res.your_idx);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '방 참여에 실패했습니다.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ds-page">
      <div className="ds-page__inner" style={{ maxWidth: 640 }}>
        <PageHeader
          eyebrow="테트리스 — 2인 대전"
          title={mode === 'choose' ? '방을 만들거나 친구 방에 참여하세요' : '방 참여하기'}
          actions={<Button variant="secondary" onClick={onBack}>← 허브</Button>}
        />

        {mode === 'choose' && (
          <div className="grid gap-4 sm:grid-cols-3 mt-6">
            <button
              type="button"
              onClick={handleCreate}
              disabled={busy}
              className="ds-choice-card"
            >
              <Eyebrow>호스트</Eyebrow>
              <div className="ds-choice-card__title">방 만들기</div>
              <div className="ds-caption">
                새 방을 만들고 친구에게 4자 코드를 알려주세요. 둘 다 같은 조각 순서로 시작합니다.
              </div>
            </button>
            <button
              type="button"
              onClick={() => setMode('join')}
              disabled={busy}
              className="ds-choice-card"
            >
              <Eyebrow>게스트</Eyebrow>
              <div className="ds-choice-card__title">방 참여하기</div>
              <div className="ds-caption">친구에게 받은 방 코드를 입력하세요.</div>
            </button>
            {onSpectate && (
              <button
                type="button"
                onClick={() => setMode('spectate')}
                disabled={busy}
                className="ds-choice-card"
              >
                <Eyebrow>관전</Eyebrow>
                <div className="ds-choice-card__title">👁 관전하기</div>
                <div className="ds-caption">
                  방 코드를 입력해 두 플레이어 보드를 동시에 관전하고 채팅하세요.
                </div>
              </button>
            )}
          </div>
        )}

        {(mode === 'join' || mode === 'spectate') && (
          <div className="flex flex-col gap-4 mt-6 max-w-md">
            <div>
              <Eyebrow>방 코드</Eyebrow>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 4))}
                placeholder="ABCD"
                autoFocus
                disabled={busy}
                style={{
                  marginTop: 8,
                  padding: '10px 14px',
                  fontSize: 22,
                  fontFamily: 'var(--font-display)',
                  fontWeight: 700,
                  letterSpacing: 6,
                  width: '100%',
                  background: 'var(--color-canvas)',
                  border: '1px solid var(--color-hairline)',
                  borderRadius: 8,
                  color: 'var(--color-ink-on-canvas)',
                  textAlign: 'center',
                }}
              />
            </div>
            {error && <div className="ds-field-error">{error}</div>}
            <div className="flex gap-2 justify-end">
              <Button variant="secondary" onClick={() => setMode('choose')} disabled={busy}>
                뒤로
              </Button>
              {mode === 'join' ? (
                <Button
                  variant="primary"
                  onClick={handleJoin}
                  disabled={busy || code.length < 4}
                >
                  {busy ? '참여 중…' : '참여하기'}
                </Button>
              ) : (
                <Button
                  variant="primary"
                  onClick={() => {
                    if (code.trim().length < 4) {
                      setError('방 코드 4자를 입력해 주세요.');
                      return;
                    }
                    onSpectate?.(code.trim());
                  }}
                  disabled={code.length < 4}
                >
                  👁 관전 시작
                </Button>
              )}
            </div>
          </div>
        )}

        {mode === 'choose' && error && (
          <div className="ds-field-error mt-4">{error}</div>
        )}
      </div>
    </div>
  );
}
