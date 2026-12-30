/**
 * 게임별 대표 그림 — 이름을 읽지 않아도 무슨 게임인지 알 수 있도록
 * 실제 판의 모습을 단순하게 그린다. 허브, 로비, 게임 화면에서 함께 쓴다.
 */
import type { ReactNode } from 'react';
import type { GameId } from './catalog';

const RED = '#dc2626';
const INK = '#1f2937';

function Card({ x, y, r = 0, label, color }: { x: number; y: number; r?: number; label: string; color: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r})`}>
      <rect x={-14} y={-20} width={28} height={40} rx={4} fill="#fff" stroke="#cbd5e1" />
      <text x={0} y={-3} textAnchor="middle" fontSize={13} fontWeight={800} fill={color}>
        {label[0]}
      </text>
      <text x={0} y={14} textAnchor="middle" fontSize={16} fill={color}>
        {label[1]}
      </text>
    </g>
  );
}

function Blocks({ cells, size, color }: { cells: [number, number][]; size: number; color: string }) {
  return (
    <>
      {cells.map(([x, y]) => (
        <rect
          key={`${x}-${y}`}
          x={x * size + 0.75}
          y={y * size + 0.75}
          width={size - 1.5}
          height={size - 1.5}
          rx={2}
          fill={color}
        />
      ))}
    </>
  );
}

const ART: Record<GameId, ReactNode> = {
  solitaire: (
    <>
      <Card x={38} y={43} r={-14} label="K♠" color={INK} />
      <Card x={60} y={39} label="Q♥" color={RED} />
      <Card x={82} y={43} r={14} label="J♣" color={INK} />
    </>
  ),
  freecell: (
    <>
      {[0, 1, 2, 3].map((i) => (
        <rect
          key={i}
          x={14 + i * 24}
          y={6}
          width={20}
          height={26}
          rx={3}
          fill="none"
          stroke="#c4b5fd"
          strokeWidth={2}
          strokeDasharray="4 3"
        />
      ))}
      <Card x={24} y={56} label="8♦" color={RED} />
      <Card x={60} y={56} label="7♠" color={INK} />
      <Card x={96} y={56} label="6♥" color={RED} />
    </>
  ),
  tetris: (
    <g transform="translate(25 5)">
      <Blocks size={14} color="#a855f7" cells={[[2, 0], [1, 1], [2, 1], [3, 1]]} />
      <Blocks size={14} color="#22d3ee" cells={[[0, 4], [1, 4], [2, 4], [3, 4]]} />
      <Blocks size={14} color="#f97316" cells={[[0, 3], [4, 3], [4, 4]]} />
      <Blocks size={14} color="#facc15" cells={[[1, 3]]} />
    </g>
  ),
  g2048: (
    <>
      {[
        ['2', '#eee4da', '#776e65'],
        ['4', '#f2b179', '#fff'],
        ['8', '#f65e3b', '#fff'],
        ['16', '#edc22e', '#fff'],
      ].map(([n, bg, fg], i) => (
        <g key={n} transform={`translate(${26 + (i % 2) * 35} ${6 + Math.floor(i / 2) * 35})`}>
          <rect width={32} height={32} rx={5} fill={bg} />
          <text x={16} y={22} textAnchor="middle" fontSize={16} fontWeight={800} fill={fg}>
            {n}
          </text>
        </g>
      ))}
    </>
  ),
  match3: (
    <>
      {['🌻', '🍀', '🌸', '🌹', '🌹', '🌹'].map((e, i) => (
        <g key={i} transform={`translate(${12 + (i % 3) * 33} ${7 + Math.floor(i / 3) * 34})`}>
          <rect
            width={30}
            height={30}
            rx={6}
            fill={i < 3 ? '#fdf2f8' : '#fecaca'}
            stroke={i < 3 ? 'none' : '#f43f5e'}
            strokeWidth={2.5}
          />
          <text x={15} y={22} textAnchor="middle" fontSize={18}>
            {e}
          </text>
        </g>
      ))}
    </>
  ),
  breakout: (
    <>
      {[0, 1, 2].flatMap((row) =>
        [0, 1, 2, 3].map((col) =>
          row === 2 && col === 2 ? null : (
            <rect
              key={`${row}-${col}`}
              x={13 + col * 24}
              y={6 + row * 12}
              width={22}
              height={10}
              rx={2}
              fill={['#ef4444', '#f97316', '#facc15'][row]}
            />
          ),
        ),
      )}
      <path d="M72 38 L60 56" stroke="#fff" strokeOpacity={0.45} strokeWidth={2} strokeDasharray="3 4" />
      <circle cx={72} cy={40} r={5} fill="#fff" />
      <rect x={40} y={66} width={40} height={7} rx={3.5} fill="#e5e7eb" />
    </>
  ),
  minesweeper: (
    <>
      {['1', '2', '1', '1', '💣', '2', '🚩', '2', '1'].map((v, i) => {
        const closed = v === '🚩';
        return (
          <g key={i} transform={`translate(${24 + (i % 3) * 24} ${4 + Math.floor(i / 3) * 24})`}>
            <rect width={23} height={23} rx={2} fill={closed ? '#94a3b8' : '#e2e8f0'} />
            <text
              x={11.5}
              y={17}
              textAnchor="middle"
              fontSize={14}
              fontWeight={800}
              fill={v === '1' ? '#1976d2' : '#388e3c'}
            >
              {v}
            </text>
          </g>
        );
      })}
    </>
  ),
  sudoku: (
    <g transform="translate(24 4)">
      <rect width={72} height={72} rx={4} fill="#fff" />
      <rect x={24} y={24} width={24} height={24} fill="#fde68a" />
      <path d="M24 0V72M48 0V72M0 24H72M0 48H72" stroke="#94a3b8" />
      <rect width={72} height={72} rx={4} fill="none" stroke={INK} strokeWidth={2.5} />
      {['5', '3', '', '6', '7', '1', '', '9', '8'].map((n, i) => (
        <text
          key={i}
          x={12 + (i % 3) * 24}
          y={18 + Math.floor(i / 3) * 24}
          textAnchor="middle"
          fontSize={16}
          fontWeight={700}
          fill={i === 4 ? '#1976d2' : INK}
        >
          {n}
        </text>
      ))}
    </g>
  ),
  wordoftheday: (
    <>
      <path d="M22 8h76a8 8 0 0 1 8 8v22a8 8 0 0 1-8 8H52L40 57V46H22a8 8 0 0 1-8-8V16a8 8 0 0 1 8-8Z" fill="#fff" />
      <text x={60} y={33} textAnchor="middle" fontSize={18} fontWeight={800} fill="#047857">
        단어 = ?
      </text>
      {[84, 58, 30].map((w, i) => (
        <rect key={w} x={14} y={60 + i * 6} width={w} height={4} rx={2} fill={['#ef4444', '#f59e0b', '#60a5fa'][i]} />
      ))}
    </>
  ),
  yutnori: (
    <>
      {[-18, -6, 7, 19].map((r, i) => (
        <g key={r} transform={`translate(${30 + i * 20} 40) rotate(${r})`}>
          <rect x={-7} y={-31} width={14} height={62} rx={7} fill={i === 3 ? '#8b5a2b' : '#f3d9a4'} stroke="#8b5a2b" strokeWidth={2} />
          {i !== 3 &&
            [-14, 0, 14].map((y) => (
              <path key={y} d={`M-3 ${y - 3}L3 ${y + 3}M3 ${y - 3}L-3 ${y + 3}`} stroke="#8b5a2b" strokeWidth={1.8} />
            ))}
        </g>
      ))}
    </>
  ),
};

export function GameArt({ id, className }: { id: GameId; className?: string }) {
  return (
    <svg viewBox="0 0 120 80" className={className} aria-hidden="true" focusable="false">
      {ART[id]}
    </svg>
  );
}
