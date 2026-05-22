import type { Card } from '../types';
import { isRed, rankLabel, suitSymbol } from '../logic/logic';
import type { CardDesign, FaceVariant } from '../cardDesigns';
import { CardBack } from './CardBack';

type Props = {
  card: Card;
  design: CardDesign;
  cardW: number;
  onDragStart?: (e: React.DragEvent, cardId: string) => void;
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
      }}
    >
      <FaceContent card={card} face={design.face} cardW={cardW} />
    </div>
  );
}

function FaceContent({
  card,
  face,
  cardW,
}: {
  card: Card;
  face: FaceVariant;
  cardW: number;
}) {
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
      className={`absolute flex items-baseline leading-none ${
        isBottom ? 'rotate-180' : ''
      }`}
      style={{
        ...(isBottom ? { bottom: pad, right: pad } : { top: pad, left: pad }),
        gap: 2,
      }}
    >
      <span
        className="font-semibold tracking-tight"
        style={{ fontSize: rankSize, lineHeight: 1 }}
      >
        {rank}
      </span>
      <span style={{ fontSize: suitSize, lineHeight: 1 }}>{suit}</span>
    </div>
  );
}
