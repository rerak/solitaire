import type { ReactNode } from 'react';
import { HiOutlineArrowLeft } from 'react-icons/hi2';
import { Eyebrow } from './Badge';
import { GAMES, type GameId } from '../games/catalog';
import { GameArt } from '../games/GameArt';

type Props = {
  eyebrow?: ReactNode;
  title: ReactNode;
  actions?: ReactNode;
  /** 게임 로비 — 게임 화면과 같은 그림, 이름, 나가기 위치를 쓴다 */
  game?: GameId;
  onBack?: () => void;
  backLabel?: string;
};

export function PageHeader({ eyebrow, title, actions, game, onBack, backLabel = '게임 목록' }: Props) {
  return (
    <header className={`ds-page__header${game ? ' ds-page__header--game' : ''}`}>
      {onBack && (
        <button type="button" className="ds-game__exit" onClick={onBack}>
          <HiOutlineArrowLeft size={18} />
          <span>{backLabel}</span>
        </button>
      )}
      {game && <GameArt id={game} className="ds-page__game-art" />}
      <div>
        {game ? <Eyebrow>{GAMES[game].name}</Eyebrow> : eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <h1 className="ds-display" style={{ marginTop: eyebrow || game ? 4 : 0 }}>
          {title}
        </h1>
        {game && <p className="ds-caption">{GAMES[game].goal}</p>}
      </div>
      {actions && <div className="ds-page__actions">{actions}</div>}
    </header>
  );
}
