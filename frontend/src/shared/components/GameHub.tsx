/**
 * 게임 허브 — 헤더 + 일일 미션 + 2D 탑다운 맵 (Hub2D) + 접근성용 빠른 진입 목록.
 *
 * 게임 진입은 Hub2D 의 포털 클릭 / 캐릭터 워킹 / E 키로 이루어짐. 키보드/스크린
 * 리더 사용자를 위해 하단에 `<details>` 로 텍스트 버튼 목록을 둠.
 */
import { useEffect } from 'react';
import { PageHeader } from './PageHeader';
import { Hub2D } from '../hub2d/Hub2D';
import { useAuth } from '../auth/AuthContext';
import { DailyMissionsPanel } from './DailyMissionsPanel';
import { TodayWidget } from './TodayWidget';
import { playBgm } from '../fx/sound';

type GameCardSpec = {
  id: 'solitaire' | 'tetris' | 'tetris-multi' | 'yutnori' | 'breakout' | 'freecell' | 'g2048' | 'match3' | 'minesweeper' | 'sudoku';
  title: string;
  onClick: () => void;
  disabled?: boolean;
  disabledReason?: string;
};

type Props = {
  onPlaySolitaire: () => void;
  onPlayTetris: () => void;
  onPlayTetrisMulti: () => void;
  onPlayYutnori: () => void;
  onPlayBreakout: () => void;
  onPlayFreeCell: () => void;
  onPlay2048: () => void;
  onPlayMatch3: () => void;
  onPlayMinesweeper: () => void;
  onPlaySudoku: () => void;
  onEnterMyRoom: () => void;
  onGoDaily: () => void;
  onGoNotifications: () => void;
};

export function GameHub({
  onPlaySolitaire,
  onPlayTetris,
  onPlayTetrisMulti,
  onPlayYutnori,
  onPlayBreakout,
  onPlayFreeCell,
  onPlay2048,
  onPlayMatch3,
  onPlayMinesweeper,
  onPlaySudoku,
  onEnterMyRoom,
  onGoDaily,
  onGoNotifications,
}: Props) {
  const { isGuest } = useAuth();
  useEffect(() => {
    playBgm('hub');
  }, []);
  const games: GameCardSpec[] = [
    { id: 'solitaire', title: '클론다이크 솔리테어', onClick: onPlaySolitaire },
    { id: 'freecell', title: 'FreeCell', onClick: onPlayFreeCell },
    { id: 'tetris', title: '테트리스', onClick: onPlayTetris },
    {
      id: 'tetris-multi',
      title: '테트리스 2인 대전',
      onClick: onPlayTetrisMulti,
      disabled: isGuest,
      disabledReason: '게스트는 멀티 게임을 즐길 수 없습니다',
    },
    { id: 'g2048', title: '2048', onClick: onPlay2048 },
    { id: 'match3', title: '로얄 정원', onClick: onPlayMatch3 },
    { id: 'breakout', title: '벽돌깨기', onClick: onPlayBreakout },
    { id: 'minesweeper', title: '지뢰찾기', onClick: onPlayMinesweeper },
    { id: 'sudoku', title: '스도쿠', onClick: onPlaySudoku },
    {
      id: 'yutnori',
      title: '윷놀이',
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
        <TodayWidget onGoDaily={onGoDaily} onGoNotifications={onGoNotifications} />
        <DailyMissionsPanel />
        <Hub2D
          onPlaySolitaire={onPlaySolitaire}
          onPlayTetris={onPlayTetris}
          onPlayTetrisMulti={onPlayTetrisMulti}
          onPlayYutnori={onPlayYutnori}
          onPlayBreakout={onPlayBreakout}
          onPlayFreeCell={onPlayFreeCell}
          onPlay2048={onPlay2048}
          onPlayMatch3={onPlayMatch3}
          onPlayMinesweeper={onPlayMinesweeper}
          onPlaySudoku={onPlaySudoku}
          onEnterMyRoom={onEnterMyRoom}
          yutnoriDisabled={isGuest}
          multiDisabled={isGuest}
        />
        {/* 빠른 진입 — 3D 가 불편하거나 키보드/접근성 유저용 fallback */}
        <details className="ds-quick-pick" style={{ marginTop: 16 }}>
          <summary className="ds-eyebrow" style={{ cursor: 'pointer' }}>
            바로 들어가기 (목록)
          </summary>
          <div className="flex flex-wrap gap-2" style={{ marginTop: 12 }}>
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
