import { useState } from 'react';
import { ApiError } from '../../shared/api/client';
import { useAuth } from '../../shared/auth/AuthContext';
import { createYutnoriRoom, joinYutnoriRoom, type BotDifficulty } from './api';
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
  const { user } = useAuth();
  // 닉네임 시스템에서 자동 결정 — 따로 입력받지 않는다.
  const myName =
    user?.display_name?.trim() ||
    user?.email?.split('@')[0] ||
    '플레이어';

  const [mode, setMode] = useState<'choose' | 'create' | 'join'>('choose');
  const [code, setCode] = useState('');
  const [maxPlayers, setMaxPlayers] = useState<2 | 3 | 4>(2);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('normal');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(vsBot = false) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await createYutnoriRoom(myName, maxPlayers, vsBot, botDifficulty);
      onJoined(res.code, res.your_player_idx, myName);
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
      const res = await joinYutnoriRoom(code.trim(), myName);
      onJoined(res.code, res.your_player_idx, myName);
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

        {/* 현재 사용자 표시명 — 닉네임은 설정 페이지에서 변경 */}
        <div
          className="ds-caption"
          style={{
            marginBottom: 16,
            padding: '8px 12px',
            background: 'var(--color-canvas-elevated)',
            border: '1px solid var(--color-hairline)',
            borderRadius: 8,
            display: 'inline-block',
          }}
        >
          입장 이름:{' '}
          <span style={{ color: 'var(--color-primary)', fontWeight: 600 }}>{myName}</span>
          <span style={{ marginLeft: 8, opacity: 0.6, fontSize: 11 }}>
            (변경: 설정 → 닉네임)
          </span>
        </div>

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
            <div>
              <div className="ds-eyebrow" style={{ marginBottom: 6 }}>봇 난이도 (봇과 플레이 시)</div>
              <div className="flex flex-wrap gap-2">
                {(['easy', 'normal', 'hard'] as BotDifficulty[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setBotDifficulty(d)}
                    className="ds-btn ds-btn--secondary"
                    style={{
                      padding: '6px 12px',
                      borderColor: botDifficulty === d ? 'var(--color-primary)' : undefined,
                      borderWidth: botDifficulty === d ? 2 : 1,
                    }}
                    disabled={busy}
                  >
                    {d === 'easy' ? '🟢 쉬움' : d === 'normal' ? '🟡 보통' : '🔴 어려움'}
                  </button>
                ))}
              </div>
              <p className="ds-caption" style={{ marginTop: 6, fontSize: 11 }}>
                {botDifficulty === 'easy'
                  ? '봇이 거의 무작위로 둠 — 처음 배울 때 좋음.'
                  : botDifficulty === 'normal'
                    ? '봇이 잡기 / 진행 휴리스틱으로 둠 — 균형잡힌 상대.'
                    : '봇이 위험 회피 + 업기 보너스까지 고려 — 진짜 게임.'}
              </p>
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
