/**
 * 테트리스 로비 — 솔로 모드 + 멀티 입구 선택.
 *
 * 솔로: 클래식 / Sprint 40 / Marathon 100 / 일일 챌린지
 * 멀티: 2인 대전 (TetrisMultiLobby 로 이동)
 */
import { Button } from '../../shared/components/Button';
import { Eyebrow } from '../../shared/components/Badge';
import { PageHeader } from '../../shared/components/PageHeader';
import { useAuth } from '../../shared/auth/AuthContext';

export type TetrisMode = 'classic' | 'sprint40' | 'marathon100' | 'daily';

type Props = {
  onPlaySolo: (mode: TetrisMode) => void;
  onPlayMulti: () => void;
  onBack: () => void;
};

type SoloChoice = {
  id: TetrisMode;
  title: string;
  desc: string;
  accent: string;
};

const SOLO_CHOICES: SoloChoice[] = [
  {
    id: 'classic',
    title: '클래식',
    desc: '시간 제한 없는 무한 모드. 점수가 쌓일수록 속도가 빨라집니다.',
    accent: '#fde047',
  },
  {
    id: 'sprint40',
    title: 'Sprint 40',
    desc: '40줄을 가장 빨리 클리어 — 짧고 굵게.',
    accent: '#22d3ee',
  },
  {
    id: 'marathon100',
    title: 'Marathon 100',
    desc: '100줄까지 — 장기전. 점수보다 지구력.',
    accent: '#a855f7',
  },
  {
    id: 'daily',
    title: '오늘의 챌린지',
    desc: '매일 같은 시드. 다른 사람들과 같은 조건에서 경쟁하세요.',
    accent: '#f97316',
  },
];

export function TetrisLobby({ onPlaySolo, onPlayMulti, onBack }: Props) {
  const { isGuest } = useAuth();
  return (
    <div className="ds-page">
      <div className="ds-page__inner" style={{ maxWidth: 880 }}>
        <PageHeader
          eyebrow="테트리스"
          title="모드를 선택하세요"
          actions={<Button variant="ghost-light" onClick={onBack}>← 허브</Button>}
        />

        {/* 솔로 */}
        <div className="ds-eyebrow" style={{ marginTop: 24, marginBottom: 12 }}>
          혼자 플레이
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 12,
          }}
        >
          {SOLO_CHOICES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onPlaySolo(c.id)}
              className="ds-choice-card"
              style={{ textAlign: 'left' }}
            >
              <Eyebrow style={{ color: c.accent }}>{c.id === 'daily' ? '데일리' : '솔로'}</Eyebrow>
              <div className="ds-choice-card__title" style={{ color: c.accent }}>
                {c.title}
              </div>
              <div className="ds-caption">{c.desc}</div>
            </button>
          ))}
        </div>

        {/* 멀티 */}
        <div className="ds-eyebrow" style={{ marginTop: 28, marginBottom: 12 }}>
          친구와 함께
        </div>
        <button
          type="button"
          onClick={() => {
            if (isGuest) return;
            onPlayMulti();
          }}
          disabled={isGuest}
          className="ds-choice-card"
          style={{
            textAlign: 'left',
            width: '100%',
            opacity: isGuest ? 0.5 : 1,
            background:
              'linear-gradient(135deg, rgba(245, 158, 11, 0.14), rgba(124, 58, 237, 0.12))',
            borderColor: 'rgba(245, 158, 11, 0.4)',
          }}
          title={isGuest ? '게스트는 멀티 게임을 즐길 수 없습니다' : undefined}
        >
          <Eyebrow style={{ color: '#f59e0b' }}>1:1 대전</Eyebrow>
          <div className="ds-choice-card__title" style={{ color: '#f59e0b' }}>
            🥊 2인 대전 (호스트 / 게스트 / 관전)
          </div>
          <div className="ds-caption">
            방을 만들거나 4자 코드로 친구 방에 참여. 같은 조각 순서 + 공격 라인 + 채팅 + 재대전 지원.
            {isGuest && (
              <span style={{ display: 'block', marginTop: 4, color: '#f59e0b' }}>
                ⚠ 로그인 후 이용할 수 있습니다.
              </span>
            )}
          </div>
        </button>
      </div>
    </div>
  );
}
