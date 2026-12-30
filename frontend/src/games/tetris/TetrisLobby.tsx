/**
 * 테트리스 로비 — 솔로 모드 + 멀티 입구 선택.
 *
 * 솔로: 클래식 / Sprint 40 / Marathon 100 / 일일 챌린지
 * 멀티: 2인 대전 (TetrisMultiLobby 로 이동)
 */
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
    title: '스프린트 40줄',
    desc: '40줄을 가장 빨리 클리어 — 짧고 굵게.',
    accent: '#22d3ee',
  },
  {
    id: 'marathon100',
    title: '마라톤 100줄',
    desc: '100줄까지 — 장기전. 점수보다 지구력.',
    accent: '#a855f7',
  },
  {
    id: 'daily',
    title: '오늘의 챌린지',
    desc: '매일 모두에게 같은 순서로 블록이 나와요. 같은 조건에서 겨뤄 보세요.',
    accent: '#f97316',
  },
];

export function TetrisLobby({ onPlaySolo, onPlayMulti, onBack }: Props) {
  const { isGuest } = useAuth();
  return (
    <div className="ds-page">
      <div className="ds-page__inner" style={{ maxWidth: 880 }}>
        <PageHeader
          game="tetris"
          title="어떤 방식으로 할까요?"
          onBack={onBack}
        />

        {/* 솔로 */}
        <div className="ds-eyebrow" style={{ marginTop: 24, marginBottom: 12 }}>
          혼자 플레이
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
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
              <Eyebrow style={{ color: c.accent }}>{c.id === 'daily' ? '하루 한 판' : '혼자'}</Eyebrow>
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
            친구와 2인 대전
          </div>
          <div className="ds-caption">
            방을 만들거나 친구가 알려준 4자리 코드로 들어가요. 같은 블록 순서로 겨루고, 줄을 지우면 상대를 공격해요.
            {isGuest && (
              <span style={{ display: 'block', marginTop: 4, color: '#f59e0b' }}>
                로그인 후 이용할 수 있습니다.
              </span>
            )}
          </div>
        </button>
      </div>
    </div>
  );
}
