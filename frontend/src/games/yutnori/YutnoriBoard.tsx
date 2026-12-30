import type { GameState, Piece } from './types';
import { playerColor } from './types';
import { GOAL, NODES, NODE_BY_ID, SHORTCUT_LINES } from './board';

type Props = {
  state: GameState;
  /** 현재 플레이어가 선택 가능한 말 id 들 (대답상 highlightable) */
  selectablePieceIds?: Set<string>;
  /**
   * 윷 결과 선택 후, 각 선택 가능한 말이 이동할 목적지 노드 id.
   * key = pieceKey, value = destination node id (GOAL=-1 이면 완주 위치).
   * 보드에 ghost 마커로 표시한다.
   */
  destinationsByPiece?: Map<string, number>;
  /** 내 팀 색 — destination 마커에 사용 */
  myPlayerColor?: string;
  /** 사용자가 자기 말을 클릭했을 때 */
  onPieceClick?: (piece: Piece) => void;
  /** 강조 (방금 선택된 말) */
  highlightedPieceKey?: string;
};

function pieceKey(p: Piece): string {
  return `${p.owner}-${p.id}`;
}

/** 아직 출발하지 않은 말의 자리 — 출발 칸 바로 아래에 팀별로 나란히. */
function waitingSpot(team: number, teams: number): { x: number; y: number } {
  return { x: 96 - (teams - 1 - team) * 6.4, y: 96.6 };
}

export function YutnoriBoard({
  state,
  selectablePieceIds,
  destinationsByPiece,
  myPlayerColor = '#22d3ee',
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

  // 지금 누를 수 있는 말과, 그 말의 도착 위치. 도착 위치를 눌러도 말이 움직인다.
  const hitTargets: { key: string; x: number; y: number; r: number; piece: Piece }[] = [];
  const movable = state.players.flatMap((pl) =>
    pl.pieces.filter((pc) => !pc.finished && selectablePieceIds?.has(pieceKey(pc))),
  );
  for (const pc of movable) {
    const spot = pc.position === 20 ? waitingSpot(pc.owner, state.players.length) : NODE_BY_ID[pc.position];
    if (spot) hitTargets.push({ key: `piece-${pieceKey(pc)}`, x: spot.x, y: spot.y, r: 4.5, piece: pc });
  }
  for (const pc of movable) {
    const dest = destinationsByPiece?.get(pieceKey(pc));
    if (dest === undefined) continue;
    // 두 말이 같은 곳에 가거나 그 자리에 옮길 수 있는 말이 있으면 헷갈리므로 말을 직접 누르게 둔다.
    const shared = movable.filter((o) => destinationsByPiece?.get(pieceKey(o)) === dest).length > 1;
    if (shared || movable.some((o) => o.position === dest)) continue;
    const start = NODE_BY_ID[20];
    const spot = dest === GOAL ? start && { x: start.x + 8, y: start.y - 6 } : NODE_BY_ID[dest];
    if (spot) hitTargets.push({ key: `dest-${pieceKey(pc)}`, x: spot.x, y: spot.y, r: 5, piece: pc });
  }

  return (
    <svg
      viewBox="0 0 100 100"
      style={{
        width: '100%',
        height: '100%',
        display: 'block',
        background: 'var(--color-canvas-elevated)',
        border: '1px solid var(--color-hairline)',
        borderRadius: 12,
        aspectRatio: '1 / 1',
      }}
    >
      {/* 지름길 선분 — 점선보다는 옅은 실선으로. (이전엔 strokeDasharray="1 1"
          + strokeWidth=0.5 라서 끊어진 점선처럼 보였음) */}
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
            stroke="var(--color-body-muted)"
            strokeWidth={0.8}
            strokeOpacity={0.5}
            strokeLinecap="round"
          />
        );
      })}

      {/* 외곽 사각형 — 노드들을 잇는 실선. 두께를 키워 잘 보이게. */}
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
            stroke="var(--color-body-muted)"
            strokeWidth={1.2}
            strokeOpacity={0.85}
            strokeLinecap="round"
          />
        ));
      })()}

      {/* === 이동 가능한 목적지 미리보기 — 윷 결과 선택 시 표시 === */}
      {destinationsByPiece && destinationsByPiece.size > 0 && (() => {
        // 같은 목적지를 가진 말이 여럿이면 한 번만 그림.
        const uniqueDests = [...new Set(destinationsByPiece.values())];
        return uniqueDests.map((destId, i) => {
          if (destId === GOAL) {
            // 완주 — START(20) 노드 위쪽에 별 + "완주" 라벨
            const startNode = NODE_BY_ID[20];
            if (!startNode) return null;
            return (
              <g
                key={`dest-goal-${i}`}
                style={{ pointerEvents: 'none' }}
                className="ds-yut-dest-marker"
              >
                <circle
                  cx={startNode.x + 8}
                  cy={startNode.y - 6}
                  r={3.5}
                  fill={myPlayerColor}
                  opacity={0.9}
                />
                <text
                  x={startNode.x + 8}
                  y={startNode.y - 4.7}
                  fontSize={3.5}
                  textAnchor="middle"
                  fill="#fff"
                  fontWeight="bold"
                  style={{ pointerEvents: 'none' }}
                >
                  ★
                </text>
                <text
                  x={startNode.x + 8}
                  y={startNode.y - 11}
                  fontSize={2.4}
                  textAnchor="middle"
                  fill={myPlayerColor}
                  fontWeight="bold"
                  style={{ pointerEvents: 'none' }}
                >
                  완주
                </text>
              </g>
            );
          }
          const node = NODE_BY_ID[destId];
          if (!node) return null;
          return (
            <g
              key={`dest-${destId}-${i}`}
              style={{ pointerEvents: 'none' }}
              className="ds-yut-dest-marker"
            >
              {/* 펄스하는 외곽 링 */}
              <circle
                cx={node.x}
                cy={node.y}
                r={5}
                fill="none"
                stroke={myPlayerColor}
                strokeWidth={0.7}
                strokeDasharray="1.5 1"
                opacity={0.95}
              >
                <animate
                  attributeName="r"
                  values="5;7;5"
                  dur="1.2s"
                  repeatCount="indefinite"
                />
                <animate
                  attributeName="opacity"
                  values="0.95;0.35;0.95"
                  dur="1.2s"
                  repeatCount="indefinite"
                />
              </circle>
              {/* 내부 반투명 색 표시 */}
              <circle cx={node.x} cy={node.y} r={4.5} fill={myPlayerColor} opacity={0.18} />
            </g>
          );
        });
      })()}

      {/* 노드 원 — 모든 NODES 렌더 (25, 30 좌하 대각선 시각용 포함). */}
      {NODES.map((n) => {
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

      {/* 말 — 칸별로 그림. 같은 칸에 있는 동일 팀 말들은 stack 으로 묶어 한 묶음 + 개수 표시. */}
      {[...buckets.entries()].map(([pos, pieces]) => {
        const node = NODE_BY_ID[pos];
        if (!node) return null;

        // 팀별로 그룹화. 출발선(20)은 stack 이 아니라 대기열 → 팀별로도 따로 펼침.
        const teamGroups = new Map<number, Piece[]>();
        for (const pc of pieces) {
          const arr = teamGroups.get(pc.owner) ?? [];
          arr.push(pc);
          teamGroups.set(pc.owner, arr);
        }

        const renderGroup = (
          team: number,
          group: Piece[],
          groupIndex: number,
          totalGroups: number,
        ) => {
          // 출발선이면 팀마다 말 하나와 남은 개수만 — 겹쳐 그리면 누를 말이 가려진다.
          // 보드 위면 stack 1개를 그리고 개수 뱃지 표시 (대표 말 1개 클릭으로 전체 이동).
          if (pos === 20) {
            const spot = waitingSpot(team, state.players.length);
            const isSelectable = group.some((pc) => selectablePieceIds?.has(pieceKey(pc)));
            return (
              <g key={`waiting-${team}`} style={{ pointerEvents: 'none' }}>
                <circle
                  cx={spot.x}
                  cy={spot.y}
                  r={2.9}
                  fill={playerColor(team as Piece['owner'])}
                  stroke={isSelectable ? '#fff' : 'rgba(0,0,0,0.5)'}
                  strokeWidth={isSelectable ? 0.7 : 0.4}
                />
                <text
                  x={spot.x}
                  y={spot.y + 1}
                  fontSize={2.8}
                  textAnchor="middle"
                  fill="#fff"
                  style={{ fontFamily: 'var(--font-text)', fontWeight: 700 }}
                >
                  ×{group.length}
                </text>
              </g>
            );
          }
          // 보드 위 — stack 1 묶음. 대표 = 첫 번째.
          const rep = group[0];
          const key = pieceKey(rep);
          const isSelectable = selectablePieceIds?.has(key);
          const isHighlighted = highlightedPieceKey === key;
          const xOffset = groupIndex * 3 - (totalGroups - 1) * 1.5;
          return (
            <g key={`stack-${team}`}>
              <circle
                cx={node.x + xOffset}
                cy={node.y - 0.5}
                r={2.7}
                fill={playerColor(rep.owner)}
                stroke={isHighlighted ? '#fff' : 'rgba(0,0,0,0.6)'}
                strokeWidth={isHighlighted ? 1.2 : 0.5}
                onClick={() => isSelectable && onPieceClick?.(rep)}
                style={{
                  cursor: isSelectable ? 'pointer' : 'default',
                  filter: isSelectable
                    ? 'drop-shadow(0 0 1.5px rgba(255,255,255,0.55))'
                    : undefined,
                  transition:
                    'cx 360ms cubic-bezier(0.4, 0.0, 0.2, 1), cy 360ms cubic-bezier(0.4, 0.0, 0.2, 1)',
                }}
              />
              {group.length > 1 && (
                <text
                  x={node.x + xOffset}
                  y={node.y + 0.4}
                  fontSize={2.6}
                  textAnchor="middle"
                  fill="#fff"
                  style={{
                    fontFamily: 'var(--font-text)',
                    fontWeight: 700,
                    pointerEvents: 'none',
                  }}
                >
                  ×{group.length}
                </text>
              )}
            </g>
          );
        };

        const groupArr = [...teamGroups.entries()];
        return groupArr.map(([team, group], i) => renderGroup(team, group, i, groupArr.length));
      })}
      {/* 누르는 영역 — 말과 도착 위치를 손가락으로도 누를 수 있게 넉넉히. */}
      {hitTargets.map((h) => (
        <circle
          key={h.key}
          cx={h.x}
          cy={h.y}
          r={h.r}
          fill="transparent"
          style={{ cursor: 'pointer' }}
          onClick={() => onPieceClick?.(h.piece)}
        />
      ))}
    </svg>
  );
}
