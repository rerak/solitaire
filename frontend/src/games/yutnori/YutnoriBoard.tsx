import type { GameState, Piece } from './types';
import { playerColor } from './types';
import { NODES, NODE_BY_ID, SHORTCUT_LINES } from './board';

type Props = {
  state: GameState;
  /** 현재 플레이어가 선택 가능한 말 id 들 (대답상 highlightable) */
  selectablePieceIds?: Set<string>;
  /** 사용자가 자기 말을 클릭했을 때 */
  onPieceClick?: (piece: Piece) => void;
  /** 강조 (방금 선택된 말) */
  highlightedPieceKey?: string;
};

function pieceKey(p: Piece): string {
  return `${p.owner}-${p.id}`;
}

export function YutnoriBoard({
  state,
  selectablePieceIds,
  onPieceClick,
  highlightedPieceKey,
}: Props) {
  // 위치별로 말 그룹화 — 같은 위치에 여러 개면 살짝 옆으로 펼쳐 그림.
  const buckets = new Map<number, Piece[]>();
  for (const pl of state.players) {
    for (const pc of pl.pieces) {
      if (pc.finished) continue;
      const arr = buckets.get(pc.position) ?? [];
      arr.push(pc);
      buckets.set(pc.position, arr);
    }
  }

  return (
    <svg
      viewBox="0 0 100 100"
      style={{
        width: '100%',
        maxWidth: 560,
        background: 'var(--color-canvas-elevated)',
        border: '1px solid var(--color-hairline)',
        borderRadius: 0,
        aspectRatio: '1 / 1',
      }}
    >
      {/* 지름길 선분 */}
      {SHORTCUT_LINES.map(([a, b], i) => {
        const A = NODE_BY_ID[a];
        const B = NODE_BY_ID[b];
        if (!A || !B) return null;
        return (
          <line
            key={i}
            x1={A.x}
            y1={A.y}
            x2={B.x}
            y2={B.y}
            stroke="var(--color-hairline)"
            strokeWidth={0.5}
            strokeDasharray="1 1"
          />
        );
      })}

      {/* 외곽 사각형 — 인접한 외곽 노드들을 잇는 선 */}
      {(() => {
        const outer = NODES.filter((n) => n.id === 20 || (n.id >= 1 && n.id <= 19));
        const segments: { a: (typeof outer)[0]; b: (typeof outer)[0] }[] = [];
        const order = [20, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
        for (let i = 0; i < order.length - 1; i++) {
          const a = NODE_BY_ID[order[i]];
          const b = NODE_BY_ID[order[i + 1]];
          if (a && b) segments.push({ a, b });
        }
        return segments.map((s, i) => (
          <line
            key={i}
            x1={s.a.x}
            y1={s.a.y}
            x2={s.b.x}
            y2={s.b.y}
            stroke="var(--color-hairline)"
            strokeWidth={0.5}
          />
        ));
      })()}

      {/* 노드 원 */}
      {NODES.filter((n) => n.id !== 25).map((n) => {
        const r =
          n.kind === 'start' ? 4 : n.kind === 'corner' ? 3.5 : n.kind === 'center' ? 4.5 : 2.5;
        const fill =
          n.kind === 'start' || n.kind === 'center'
            ? 'var(--color-primary)'
            : n.kind === 'corner'
              ? 'var(--color-canvas)'
              : 'var(--color-canvas)';
        const stroke = 'var(--color-body-muted)';
        return (
          <g key={n.id}>
            <circle
              cx={n.x}
              cy={n.y}
              r={r}
              fill={fill}
              stroke={stroke}
              strokeWidth={0.4}
              opacity={n.kind === 'start' || n.kind === 'center' ? 0.95 : 1}
            />
            {(n.kind === 'start' || n.kind === 'corner' || n.kind === 'center') && (
              <text
                x={n.x}
                y={n.y + 1.5}
                fontSize={2.4}
                textAnchor="middle"
                fill={
                  n.kind === 'start' || n.kind === 'center' ? '#fff' : 'var(--color-body-muted)'
                }
                style={{ fontFamily: 'var(--font-text)', fontWeight: 600, pointerEvents: 'none' }}
              >
                {n.kind === 'start' ? '출발' : n.kind === 'center' ? '방' : ''}
              </text>
            )}
          </g>
        );
      })}

      {/* 말 — cx/cy 에 CSS transition 을 걸어 위치 변경 시 자연스럽게 슬라이드 */}
      {[...buckets.entries()].map(([pos, pieces]) => {
        const node = NODE_BY_ID[pos];
        if (!node) return null;
        return pieces.map((pc, i) => {
          const key = pieceKey(pc);
          const isSelectable = selectablePieceIds?.has(key);
          const isHighlighted = highlightedPieceKey === key;
          const offset = i * 1.8 - (pieces.length - 1) * 0.9;
          return (
            <circle
              key={key}
              cx={node.x + offset}
              cy={node.y - 0.5}
              r={2.4}
              fill={playerColor(pc.owner)}
              stroke={isHighlighted ? '#fff' : 'rgba(0,0,0,0.5)'}
              strokeWidth={isHighlighted ? 1 : 0.4}
              onClick={() => isSelectable && onPieceClick?.(pc)}
              style={{
                cursor: isSelectable ? 'pointer' : 'default',
                filter: isSelectable ? 'drop-shadow(0 0 1.5px rgba(255,255,255,0.5))' : undefined,
                transition:
                  'cx 360ms cubic-bezier(0.4, 0.0, 0.2, 1), cy 360ms cubic-bezier(0.4, 0.0, 0.2, 1)',
              }}
            />
          );
        });
      })}
    </svg>
  );
}
