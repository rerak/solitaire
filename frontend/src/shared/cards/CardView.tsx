import type { Card, Suit } from './types';
import { isRed, rankLabel, suitSymbol } from './helpers';
import type { CardDesign, FaceVariant } from './designs';
import { CardBack } from './CardBack';

/** Starship face 에서 카드 무늬를 우주선/UFO/위성 emoji 로 매핑.
 *  isRed/suit 데이터는 그대로 — 게임 규칙 영향 없음. */
const STARSHIP_GLYPH: Record<Suit, string> = {
  spades: '🚀', // 추진 우주선 (다크)
  hearts: '🛸', // UFO (레드)
  diamonds: '⭐', // 광채 별 (레드)
  clubs: '🛰', // 위성 (다크)
};

type Props = {
  card: Card;
  design: CardDesign;
  cardW: number;
  onDragStart?: (e: React.DragEvent, cardId: string) => void;
  onDragEnd?: () => void;
  /** 짧은 탭/클릭 — 모바일에서 드래그가 안 되므로 선택 패턴 지원용. */
  onClick?: (cardId: string) => void;
  onDoubleClick?: (cardId: string) => void;
  draggable?: boolean;
  stackOffset?: number;
  /** 힌트 등으로 강조 표시 */
  highlighted?: boolean;
};

export function CardView({
  card,
  design,
  cardW,
  onDragStart,
  onDragEnd,
  onClick,
  onDoubleClick,
  draggable,
  stackOffset = 0,
  highlighted,
}: Props) {
  const cardH = Math.round(cardW * (112 / 80));

  if (!card.faceUp) {
    return (
      <CardBack
        width={cardW}
        height={cardH}
        back={design.back}
        top={stackOffset}
        highlighted={highlighted}
      />
    );
  }

  const red = isRed(card.suit);
  const border = design.faceBorder;
  const className = `ds-card-face ${highlighted ? 'ds-card-face--hint' : ''} cursor-grab active:cursor-grabbing`;

  return (
    <div
      draggable={draggable}
      onDragStart={(e) => onDragStart?.(e, card.id)}
      onDragEnd={() => onDragEnd?.()}
      onClick={(e) => {
        // 드래그 시작 직후의 mouseup → click 충돌 방지: dataTransfer 가 있으면 무시.
        // 일반 탭은 통과.
        if (onClick) {
          e.stopPropagation();
          onClick(card.id);
        }
      }}
      onDoubleClick={() => onDoubleClick?.(card.id)}
      className={className}
      data-suit={red ? 'red' : 'black'}
      data-card-id={card.id}
      style={{
        top: stackOffset,
        width: cardW,
        height: cardH,
        borderColor: border ?? 'transparent',
        borderStyle: border ? 'solid' : 'none',
        borderWidth: border ? 1 : 0,
        touchAction: 'manipulation',
      }}
    >
      <FaceContent card={card} face={design.face} cardW={cardW} />
    </div>
  );
}

function FaceContent({ card, face, cardW }: { card: Card; face: FaceVariant; cardW: number }) {
  const rank = rankLabel(card.rank);
  const suit = suitSymbol(card.suit);
  const cornerPad = Math.max(4, Math.round(cardW * 0.08));
  const rankSize = Math.max(11, Math.round(cardW * 0.22));
  const suitSmallSize = Math.max(10, Math.round(cardW * 0.18));
  const centerSize = Math.max(20, Math.round(cardW * 0.46));

  if (face === 'classic') {
    return (
      <>
        <Corner
          rank={rank}
          suit={suit}
          rankSize={rankSize}
          suitSize={suitSmallSize}
          pad={cornerPad}
          position="top-left"
        />
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{ fontSize: centerSize, lineHeight: 1, opacity: 0.9 }}
        >
          {suit}
        </div>
        <Corner
          rank={rank}
          suit={suit}
          rankSize={rankSize}
          suitSize={suitSmallSize}
          pad={cornerPad}
          position="bottom-right"
        />
      </>
    );
  }

  if (face === 'racing') {
    const racingRank = Math.max(28, Math.round(cardW * 0.7));
    return (
      <>
        {/* 상단 코너: tableau 에서 겹쳐도 rank 와 suit 둘 다 보이게 가로 배치. */}
        <Corner
          rank={rank}
          suit={suit}
          rankSize={rankSize}
          suitSize={suitSmallSize}
          pad={cornerPad}
          position="top-left"
        />
        {/* 중앙: racing 의 시그니처 — 큼지막한 rank 글자.
            tableau 에서 겹쳐 가려질 땐 어차피 안 보이므로, 위의 코너가
            rank/suit 를 책임지고 여기는 상단이 노출됐을 때 시각적 강조 역할만. */}
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: racingRank,
            fontWeight: 700,
            letterSpacing: -2,
            lineHeight: 1,
            opacity: 0.5,
          }}
          aria-hidden
        >
          {rank}
        </div>
        <Corner
          rank={rank}
          suit={suit}
          rankSize={rankSize}
          suitSize={suitSmallSize}
          pad={cornerPad}
          position="bottom-right"
        />
      </>
    );
  }

  if (face === 'starship') {
    // 카드 무늬 대신 우주선 이모지 + 네온 글로우. 코너엔 rank + 미니 우주선.
    const ship = STARSHIP_GLYPH[card.suit];
    const shipBig = Math.max(24, Math.round(cardW * 0.5));
    const shipSmall = Math.max(12, Math.round(cardW * 0.2));
    const red = isRed(card.suit);
    const glow = red ? 'rgba(244, 63, 94, 0.55)' : 'rgba(34, 211, 238, 0.55)';
    return (
      <>
        <Corner
          rank={rank}
          suit={ship}
          rankSize={rankSize}
          suitSize={shipSmall}
          pad={cornerPad}
          position="top-left"
        />
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{
            fontSize: shipBig,
            lineHeight: 1,
            filter: `drop-shadow(0 0 6px ${glow})`,
            transition: 'transform 200ms ease',
          }}
        >
          {ship}
        </div>
        <Corner
          rank={rank}
          suit={ship}
          rankSize={rankSize}
          suitSize={shipSmall}
          pad={cornerPad}
          position="bottom-right"
        />
      </>
    );
  }

  // minimal — top-left only
  return (
    <Corner
      rank={rank}
      suit={suit}
      rankSize={rankSize}
      suitSize={suitSmallSize}
      pad={cornerPad}
      position="top-left"
    />
  );
}

function Corner({
  rank,
  suit,
  rankSize,
  suitSize,
  pad,
  position,
}: {
  rank: string;
  suit: string;
  rankSize: number;
  suitSize: number;
  pad: number;
  position: 'top-left' | 'bottom-right';
}) {
  const isBottom = position === 'bottom-right';
  // Tableau 에서 카드가 겹쳤을 때 위 카드의 가려진 부분만으로도 어떤 카드인지
  // 알 수 있게, rank 와 suit 를 가로로 배치 (예: "8♥").
  // 세로 배치(rank 위, suit 아래)는 stack 가려질 때 suit 가 안 보임.
  return (
    <div
      className={`absolute flex items-baseline leading-none ${isBottom ? 'rotate-180' : ''}`}
      style={{
        ...(isBottom ? { bottom: pad, right: pad } : { top: pad, left: pad }),
        gap: 2,
      }}
    >
      <span className="font-semibold tracking-tight" style={{ fontSize: rankSize, lineHeight: 1 }}>
        {rank}
      </span>
      <span style={{ fontSize: suitSize, lineHeight: 1 }}>{suit}</span>
    </div>
  );
}
