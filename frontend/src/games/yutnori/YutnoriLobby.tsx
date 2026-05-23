import { useState } from 'react';
import { ApiError } from '../../shared/api/client';
import { createYutnoriRoom, joinYutnoriRoom } from './api';
import { Button } from '../../shared/components/Button';
import { Eyebrow } from '../../shared/components/Badge';
import { FormField } from '../../shared/components/FormField';
import { PageHeader } from '../../shared/components/PageHeader';
import type { PlayerIdx } from './types';

type Props = {
  onJoined: (roomCode: string, playerIdx: PlayerIdx, displayName: string) => void;
  onBackToHub: () => void;
};

export function YutnoriLobby({ onJoined, onBackToHub }: Props) {
  const [mode, setMode] = useState<'choose' | 'create' | 'join'>('choose');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [maxPlayers, setMaxPlayers] = useState<2 | 3 | 4>(2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(vsBot = false) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await createYutnoriRoom(name.trim() || '플레이어 1', maxPlayers, vsBot);
      onJoined(res.code, res.your_player_idx, name.trim() || '플레이어 1');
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
      const res = await joinYutnoriRoom(code.trim(), name.trim() || '플레이어 2');
      onJoined(res.code, res.your_player_idx, name.trim() || '플레이어 2');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '방 참여에 실패했습니다.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ds-page">
      <div className="ds-page__inner" style={{ maxWidth: 720 }}>
        <PageHeader
          eyebrow="윷놀이 — 멀티플레이"
          title={
            mode === 'choose'
              ? '방을 만들거나 친구 방에 참여하세요'
              : mode === 'create'
                ? '새 방 만들기'
                : '방 참여하기'
          }
          actions={
            <Button variant="secondary" onClick={onBackToHub}>
              ← 게임 허브로
            </Button>
          }
        />

        {mode === 'choose' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <button type="button" onClick={() => setMode('create')} className="ds-choice-card">
              <Eyebrow>호스트</Eyebrow>
              <div className="ds-choice-card__title">방 만들기</div>
              <div className="ds-caption">새 방을 만들고 친구에게 4자 코드를 알려주세요.</div>
            </button>
            <button type="button" onClick={() => setMode('join')} className="ds-choice-card">
              <Eyebrow>게스트</Eyebrow>
              <div className="ds-choice-card__title">방 참여하기</div>
              <div className="ds-caption">친구에게 받은 방 코드를 입력해 참여합니다.</div>
            </button>
          </div>
        )}

        {mode === 'create' && (
          <div className="flex flex-col gap-5 max-w-md">
            <FormField
              label="내 이름"
              value={name}
              onChange={setName}
              placeholder="플레이어 1"
              autoFocus
              disabled={busy}
            />
            <div>
              <div className="ds-eyebrow mb-2">인원수</div>
              <div className="flex gap-2">
                {([2, 3, 4] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setMaxPlayers(n)}
                    disabled={busy}
                    className={`ds-btn ${maxPlayers === n ? 'ds-btn--primary' : 'ds-btn--secondary'}`}
                    style={{ flex: 1 }}
                  >
                    {n} 인
                  </button>
                ))}
              </div>
              <div className="ds-caption mt-2">
                {maxPlayers === 2
                  ? '1:1 대전. 가장 빠르게 진행.'
                  : maxPlayers === 3
                    ? '3명이 돌아가며 진행. 잡기/업기가 더 복잡해집니다.'
                    : '4명 — 가장 전통적인 가족 윷놀이 인원.'}
              </div>
            </div>
            {error && <div className="ds-field-error">{error}</div>}
            <div className="flex gap-2 justify-end flex-wrap">
              <Button variant="secondary" onClick={() => setMode('choose')} disabled={busy}>
                뒤로
              </Button>
              <Button variant="secondary" onClick={() => handleCreate(true)} disabled={busy}>
                {busy ? '...' : '🤖 봇과 플레이'}
              </Button>
              <Button variant="primary" onClick={() => handleCreate(false)} disabled={busy}>
                {busy ? '방 만드는 중…' : '방 만들고 입장'}
              </Button>
            </div>
          </div>
        )}

        {mode === 'join' && (
          <div className="flex flex-col gap-5 max-w-md">
            <FormField
              label="방 코드"
              value={code}
              onChange={(v) => setCode(v.toUpperCase().slice(0, 4))}
              placeholder="ABCD"
              autoFocus
              disabled={busy}
            />
            <FormField
              label="내 이름"
              value={name}
              onChange={setName}
              placeholder="플레이어 2"
              disabled={busy}
            />
            {error && <div className="ds-field-error">{error}</div>}
            <div className="flex gap-2 justify-end">
              <Button variant="secondary" onClick={() => setMode('choose')} disabled={busy}>
                뒤로
              </Button>
              <Button variant="primary" onClick={handleJoin} disabled={busy || code.length < 4}>
                {busy ? '참여 중…' : '참여하기'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
