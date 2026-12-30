/**
 * 게임 허브 — 10개 게임을 그림 카드로 한 화면에 보여준다.
 *
 * 캐릭터를 움직여 들어가는 2D 광장(Hub2D)은 "광장" 보기로 남겨 두고,
 * 마지막에 고른 보기를 기억한다.
 */
import { useEffect, useState, type CSSProperties } from 'react';
import { useQuery } from '@tanstack/react-query';
import { HiOutlineCheck, HiOutlineHome, HiOutlineSpeakerWave, HiOutlineSpeakerXMark } from 'react-icons/hi2';
import { Hub2D } from '../hub2d/Hub2D';
import { useAuth } from '../auth/AuthContext';
import { fetchDailyMissions } from '../api/dailyMissions';
import { TodayWidget } from './TodayWidget';
import { isBgmEnabled, playBgm, setBgmEnabled } from '../fx/sound';
import { GAMES, GAME_ORDER, type GameId } from '../games/catalog';
import { GameArt } from '../games/GameArt';
import { GameAction, GamePills } from '../games/GameFrame';

type HubView = 'cards' | 'plaza';
const LS_HUB_VIEW = 'rerak-hub-view';

type Props = {
  onOpen: (id: GameId) => void;
  onEnterMyRoom: () => void;
  onGoDaily: () => void;
  onGoNotifications: () => void;
};

export function GameHub({ onOpen, onEnterMyRoom, onGoDaily, onGoNotifications }: Props) {
  const { isGuest } = useAuth();
  const [view, setView] = useState<HubView>(() =>
    localStorage.getItem(LS_HUB_VIEW) === 'plaza' ? 'plaza' : 'cards',
  );
  const [bgmOn, setBgmOn] = useState(isBgmEnabled);
  const { data: missions = [] } = useQuery({
    queryKey: ['daily-missions'],
    queryFn: fetchDailyMissions,
    staleTime: 60_000,
    enabled: !isGuest,
  });

  useEffect(() => {
    playBgm('hub');
  }, []);

  function toggleBgm() {
    const next = !bgmOn;
    setBgmEnabled(next);
    setBgmOn(next);
    if (next) playBgm('hub');
  }

  function changeView(v: HubView) {
    setView(v);
    localStorage.setItem(LS_HUB_VIEW, v);
  }

  return (
    <div className="ds-hub">
      <header className="ds-hub__head">
        <h1>무슨 게임을 할까요?</h1>
        <div className="ds-hub__tools">
          <GamePills
            label="보기 방식"
            value={view}
            options={[
              { value: 'cards', label: '한눈에' },
              { value: 'plaza', label: '광장' },
            ]}
            onChange={changeView}
          />
          <GameAction icon={<HiOutlineHome size={16} />} label="마이룸" onClick={onEnterMyRoom} />
          <button
            type="button"
            className="ds-game__icon-btn"
            onClick={toggleBgm}
            aria-label={bgmOn ? '배경 음악 끄기' : '배경 음악 켜기'}
            title={bgmOn ? '배경 음악 끄기' : '배경 음악 켜기'}
          >
            {bgmOn ? <HiOutlineSpeakerWave size={20} /> : <HiOutlineSpeakerXMark size={20} />}
          </button>
        </div>
      </header>

      <TodayWidget onGoDaily={onGoDaily} onGoNotifications={onGoNotifications} />

      {view === 'cards' ? (
        <div className="ds-hub__grid">
          {GAME_ORDER.map((id) => {
            const g = GAMES[id];
            const locked = id === 'yutnori' && isGuest;
            const mission = missions.find((m) => m.game_type === id);
            return (
              <button
                key={id}
                type="button"
                className="ds-hub-card"
                style={{ ['--game-accent' as string]: g.accent } as CSSProperties}
                onClick={() => onOpen(id)}
                disabled={locked}
              >
                <GameArt id={id} className="ds-hub-card__art" />
                <span className="ds-hub-card__text">
                  <span className="ds-hub-card__name">{g.name}</span>
                  <span className="ds-hub-card__goal">{locked ? '로그인하면 함께 할 수 있어요' : g.goal}</span>
                </span>
                {mission && (
                  <span
                    className={`ds-hub-card__mission${mission.completed ? ' ds-hub-card__mission--done' : ''}`}
                    title={`오늘의 미션: ${mission.label}`}
                  >
                    {mission.completed ? <HiOutlineCheck size={12} /> : null}
                    미션
                  </span>
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <Hub2D
          onPlaySolitaire={() => onOpen('solitaire')}
          onPlayTetris={() => onOpen('tetris')}
          onPlayYutnori={() => onOpen('yutnori')}
          onPlayBreakout={() => onOpen('breakout')}
          onPlayFreeCell={() => onOpen('freecell')}
          onPlay2048={() => onOpen('g2048')}
          onPlayMatch3={() => onOpen('match3')}
          onPlayMinesweeper={() => onOpen('minesweeper')}
          onPlaySudoku={() => onOpen('sudoku')}
          onPlayWordOfTheDay={() => onOpen('wordoftheday')}
          onEnterMyRoom={onEnterMyRoom}
          yutnoriDisabled={isGuest}
        />
      )}
    </div>
  );
}
