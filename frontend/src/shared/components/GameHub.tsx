import { useEffect } from 'react';
import { PageHeader } from './PageHeader';
import { Hub2D } from '../hub2d/Hub2D';
import { useAuth } from '../auth/AuthContext';
import { DailyMissionsPanel } from './DailyMissionsPanel';
import { playBgm } from '../fx/sound';

type GameCardSpec = {
  id: 'solitaire' | 'tetris' | 'yutnori' | 'breakout' | 'freecell';
  eyebrow: string;
  title: string;
  tagline: string;
  preview: React.ReactNode;
  onClick: () => void;
};

type Props = {
  onPlaySolitaire: () => void;
  onPlayTetris: () => void;
  onPlayYutnori: () => void;
  onPlayBreakout: () => void;
  onPlayFreeCell: () => void;
  onEnterMyRoom: () => void;
};

export function GameHub({
  onPlaySolitaire,
  onPlayTetris,
  onPlayYutnori,
  onPlayBreakout,
  onPlayFreeCell,
  onEnterMyRoom,
}: Props) {
  const { isGuest } = useAuth();
  useEffect(() => {
    playBgm('hub');
  }, []);
  const games: (GameCardSpec & { disabled?: boolean; disabledReason?: string })[] = [
    {
      id: 'solitaire',
      eyebrow: '카드 · 1인',
      title: '클론다이크 솔리테어',
      tagline: '4단계 난이도와 일일 챌린지가 준비된 정통 카드 게임.',
      preview: <SolitairePreview />,
      onClick: onPlaySolitaire,
    },
    {
      id: 'freecell',
      eyebrow: '카드 · 1인',
      title: 'FreeCell',
      tagline: '모든 카드가 처음부터 보이는 전략 솔리테어. 자유 칸 4개로 풀어보세요.',
      preview: <FreeCellPreview />,
      onClick: onPlayFreeCell,
    },
    {
      id: 'tetris',
      eyebrow: '액션 · 1인',
      title: '테트리스',
      tagline: '떨어지는 테트로미노로 줄을 채워 점수를 올리세요.',
      preview: <TetrisPreview />,
      onClick: onPlayTetris,
    },
    {
      id: 'breakout',
      eyebrow: '아케이드 · 1인',
      title: '벽돌깨기',
      tagline: '아이템이 떨어지는 3 스테이지 — 공을 튕겨 벽돌을 모두 부수세요.',
      preview: <BreakoutPreview />,
      onClick: onPlayBreakout,
    },
    {
      id: 'yutnori',
      eyebrow: '보드 · 2인 멀티',
      title: '윷놀이',
      tagline: '방 코드를 공유해 친구와 실시간으로 즐기는 전통 보드 게임.',
      preview: <YutnoriPreview />,
      onClick: onPlayYutnori,
      disabled: isGuest,
      disabledReason: '게스트는 멀티 게임을 즐길 수 없습니다',
    },
  ];

  return (
    <div className="ds-page ds-page--hub">
      <div className="ds-page__inner">
        <PageHeader
          eyebrow="게임 허브"
          title="캐릭터를 움직여 포털로 들어가세요"
        />
        <DailyMissionsPanel />
        <Hub2D
          onPlaySolitaire={onPlaySolitaire}
          onPlayTetris={onPlayTetris}
          onPlayYutnori={onPlayYutnori}
          onPlayBreakout={onPlayBreakout}
          onPlayFreeCell={onPlayFreeCell}
          onEnterMyRoom={onEnterMyRoom}
          yutnoriDisabled={isGuest}
        />
        {/* 빠른 진입 — 3D 가 불편하거나 키보드/접근성 유저용 fallback */}
        <details className="ds-quick-pick" style={{ marginTop: 16 }}>
          <summary className="ds-eyebrow" style={{ cursor: 'pointer' }}>
            바로 들어가기 (목록)
          </summary>
          <div
            className="flex flex-wrap gap-2"
            style={{ marginTop: 12 }}
          >
            {games.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={g.onClick}
                disabled={g.disabled}
                className="ds-btn ds-btn--secondary"
                style={{
                  padding: '8px 14px',
                  opacity: g.disabled ? 0.4 : 1,
                }}
                title={g.disabled ? g.disabledReason : undefined}
              >
                {g.title}
              </button>
            ))}
          </div>
        </details>
      </div>
    </div>
  );
}

function SolitairePreview() {
  return (
    <div className="flex items-center gap-2" style={{ height: 96 }}>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          style={{
            width: 56,
            height: 78,
            background: '#ffffff',
            borderRadius: 6,
            boxShadow: '2px 4px 12px rgba(0,0,0,0.35)',
            transform: `translateY(${(i - 1) * 2}px) rotate(${(i - 1) * 4}deg)`,
            position: 'relative',
            color: i === 1 ? '#da291c' : '#1d1d1f',
            fontFamily: 'var(--font-display)',
            fontSize: 14,
            fontWeight: 600,
          }}
        >
          <span style={{ position: 'absolute', top: 6, left: 6 }}>{['K', 'A', '7'][i]}</span>
        </div>
      ))}
    </div>
  );
}

function TetrisPreview() {
  // 작은 4x4 격자에 T 조각 미리보기
  const CELL = 18;
  const blocks: [number, number, string][] = [
    [1, 0, '#a855f7'],
    [0, 1, '#a855f7'],
    [1, 1, '#a855f7'],
    [2, 1, '#a855f7'],
    [3, 3, '#06b6d4'],
    [2, 3, '#06b6d4'],
    [1, 3, '#06b6d4'],
    [0, 3, '#06b6d4'],
  ];
  return (
    <div
      style={{
        height: 96,
        display: 'grid',
        gridTemplateColumns: `repeat(4, ${CELL}px)`,
        gridTemplateRows: `repeat(4, ${CELL}px)`,
        gap: 2,
        background: '#0a0a0c',
        padding: 6,
        width: 'fit-content',
      }}
    >
      {Array.from({ length: 16 }, (_, i) => {
        const x = i % 4;
        const y = Math.floor(i / 4);
        const found = blocks.find((b) => b[0] === x && b[1] === y);
        return (
          <div
            key={i}
            style={{
              background: found ? found[2] : 'rgba(255,255,255,0.04)',
            }}
          />
        );
      })}
    </div>
  );
}

function FreeCellPreview() {
  // 4개 빈 셀 + 4개 파운데이션 + 살짝 펼쳐진 카드 묶음
  return (
    <div style={{ height: 96, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', gap: 4 }}>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <div
            key={i}
            style={{
              width: 16,
              height: 22,
              background: i === 0 || i === 4 ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.02)',
              border: '1px dashed rgba(255,255,255,0.18)',
              borderRadius: 2,
            }}
          />
        ))}
      </div>
      <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <div key={i} style={{ position: 'relative', width: 16 }}>
            {[0, 1, 2].map((r) => (
              <div
                key={r}
                style={{
                  position: 'absolute',
                  top: r * 6,
                  left: 0,
                  width: 16,
                  height: 22,
                  background: '#ffffff',
                  borderRadius: 2,
                  boxShadow: '1px 1px 2px rgba(0,0,0,0.4)',
                  color: (i + r) % 2 === 0 ? '#da291c' : '#1d1d1f',
                  fontSize: 7,
                  fontWeight: 700,
                  padding: '1px 2px',
                  fontFamily: 'var(--font-display)',
                }}
              >
                {['A', '2', '3', '4', '5', '6', '7', '8'][i]}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function BreakoutPreview() {
  // 작은 벽돌 격자 + 공 + 패들 미리보기.
  return (
    <div
      style={{
        position: 'relative',
        height: 96,
        width: 156,
        background: '#0a0a0e',
        border: '1px solid var(--color-hairline)',
      }}
    >
      {/* 벽돌 행 */}
      {(['#60a5fa', '#facc15', '#f97316'] as const).map((c, row) => (
        <div
          key={row}
          style={{
            position: 'absolute',
            top: 8 + row * 12,
            left: 8,
            right: 8,
            display: 'flex',
            gap: 3,
          }}
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              style={{
                flex: 1,
                height: 8,
                background: c,
                opacity: row === 1 && i === 2 ? 0.3 : 1,
                borderRadius: 1,
              }}
            />
          ))}
        </div>
      ))}
      {/* 공 */}
      <div
        style={{
          position: 'absolute',
          left: 70,
          top: 64,
          width: 8,
          height: 8,
          borderRadius: '50%',
          background: '#ffffff',
        }}
      />
      {/* 패들 */}
      <div
        style={{
          position: 'absolute',
          left: 48,
          bottom: 8,
          width: 48,
          height: 5,
          background: '#22c55e',
          borderRadius: 2,
        }}
      />
    </div>
  );
}

function YutnoriPreview() {
  // 윷가락 4개 미리보기 — 막대 두 개는 평면(밝은 면), 두 개는 둥근면.
  return (
    <div
      style={{
        height: 96,
        display: 'flex',
        alignItems: 'center',
        gap: 6,
      }}
    >
      {[true, false, true, false].map((flat, i) => (
        <div
          key={i}
          style={{
            width: 14,
            height: 80,
            background: flat
              ? 'linear-gradient(180deg, #d4a574 0%, #b88452 100%)'
              : 'linear-gradient(180deg, #5a3a20 0%, #3a2410 100%)',
            borderRadius: 7,
            boxShadow: '2px 2px 6px rgba(0,0,0,0.3)',
            transform: `rotate(${(i - 1.5) * 6}deg)`,
          }}
        />
      ))}
      <div
        style={{
          marginLeft: 4,
          color: 'var(--color-primary)',
          fontFamily: 'var(--font-display)',
          fontSize: 22,
          fontWeight: 700,
        }}
      >
        걸
      </div>
    </div>
  );
}
