import { Eyebrow } from './Badge';
import { PageHeader } from './PageHeader';

type GameCardSpec = {
  id: 'solitaire' | 'tetris' | 'yutnori';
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
};

export function GameHub({ onPlaySolitaire, onPlayTetris, onPlayYutnori }: Props) {
  const games: GameCardSpec[] = [
    {
      id: 'solitaire',
      eyebrow: '카드 · 1인',
      title: '클론다이크 솔리테어',
      tagline: '4단계 난이도와 일일 챌린지가 준비된 정통 카드 게임.',
      preview: <SolitairePreview />,
      onClick: onPlaySolitaire,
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
      id: 'yutnori',
      eyebrow: '보드 · 2인 멀티',
      title: '윷놀이',
      tagline: '방 코드를 공유해 친구와 실시간으로 즐기는 전통 보드 게임.',
      preview: <YutnoriPreview />,
      onClick: onPlayYutnori,
    },
  ];

  return (
    <div className="ds-page">
      <div className="ds-page__inner">
        <PageHeader eyebrow="게임 허브" title="플레이할 게임을 골라주세요" />
        <div className="grid gap-6 sm:grid-cols-2">
          {games.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={g.onClick}
              className="ds-choice-card"
              style={{ padding: 24 }}
            >
              <div className="ds-choice-card__preview">{g.preview}</div>
              <Eyebrow>{g.eyebrow}</Eyebrow>
              <div className="ds-choice-card__title">{g.title}</div>
              <div className="ds-caption">{g.tagline}</div>
            </button>
          ))}
        </div>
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
