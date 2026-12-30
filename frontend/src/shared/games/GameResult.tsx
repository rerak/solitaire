/**
 * 한 판이 끝났을 때와 잠시 멈췄을 때의 공통 화면.
 * 어떤 게임이든 "다시 하기 → 나가기 → 다른 게임" 순서로 이어진다.
 */
import { useState, type ReactNode } from 'react';
import { Button } from '../components/Button';
import { GAMES, type GameId } from './catalog';
import { GameArt } from './GameArt';
import { useExitLabel, useGameNav } from './hooks';

const CONFETTI = ['#ffffff', '#facc15', '#2997ff', '#22c55e', '#f97316'];

type Action = { label: string; onClick: () => void; disabled?: boolean };

type Props = {
  game: GameId;
  tone: 'win' | 'lose' | 'done';
  title: string;
  /** 가장 크게 보여줄 값 */
  score?: string;
  detail?: ReactNode;
  badge?: string | null;
  error?: string | null;
  primary: Action;
  extra?: Action | null;
  onExit: () => void;
  exitLabel?: string;
};

export function GameResult({
  game,
  tone,
  title,
  score,
  detail,
  badge,
  error,
  primary,
  extra,
  onExit,
  exitLabel,
}: Props) {
  const [peek, setPeek] = useState(false);
  const nav = useGameNav();
  const exitTo = useExitLabel(game, exitLabel);
  const suggestions = nav ? GAMES[game].next.filter((id) => nav.canOpen(id)) : [];

  if (peek) {
    return (
      <div className="ds-game-peek">
        <Button variant="primary" onClick={() => setPeek(false)}>
          결과 보기
        </Button>
      </div>
    );
  }

  return (
    <div className="ds-game-overlay">
      {tone === 'win' && (
        <div className="ds-win-confetti" aria-hidden="true">
          {Array.from({ length: 30 }).map((_, i) => (
            <span
              key={i}
              className="ds-win-confetti__piece"
              style={{
                left: `${(i / 30) * 100}%`,
                background: CONFETTI[i % CONFETTI.length],
                animationDelay: `${((i * 137) % 100) / 100}s`,
                animationDuration: `${1.6 + ((i * 53) % 100) / 100}s`,
                ['--drift' as string]: `${(((i * 71) % 100) - 50) / 1.2}px`,
              }}
            />
          ))}
        </div>
      )}
      <div className={`ds-game-panel ds-game-panel--${tone}`} role="dialog" aria-label={title}>
        <h2>{title}</h2>
        {score && <div className="ds-game-panel__score">{score}</div>}
        {detail && <div className="ds-game-panel__detail">{detail}</div>}
        {badge && <div className="ds-game-panel__badge">{badge}</div>}
        {error && <p className="ds-field-error">{error}</p>}
        <div className="ds-game-panel__actions">
          <Button variant="primary" onClick={primary.onClick} disabled={primary.disabled}>
            {primary.label}
          </Button>
          {extra && (
            <Button variant="secondary" onClick={extra.onClick} disabled={extra.disabled}>
              {extra.label}
            </Button>
          )}
          <Button variant="secondary" onClick={onExit}>
            {exitTo}
          </Button>
        </div>
        <button type="button" className="ds-game-panel__link" onClick={() => setPeek(true)}>
          판 다시 살펴보기
        </button>
        {suggestions.length > 0 && (
          <div className="ds-game-panel__next">
            <p>이어서 해볼 만한 게임</p>
            <div>
              {suggestions.map((id) => (
                <button key={id} type="button" onClick={() => nav?.openGame(id)}>
                  <GameArt id={id} />
                  <span>{GAMES[id].name}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function GamePause({
  title = '일시정지',
  detail,
  primary,
  extra,
}: {
  title?: string;
  detail?: ReactNode;
  primary: Action;
  extra?: Action;
}) {
  return (
    <div className="ds-game-overlay">
      <div className="ds-game-panel" role="dialog" aria-label={title}>
        <h2>{title}</h2>
        {detail && <div className="ds-game-panel__detail">{detail}</div>}
        <div className="ds-game-panel__actions">
          <Button variant="primary" onClick={primary.onClick}>
            {primary.label}
          </Button>
          {extra && (
            <Button variant="secondary" onClick={extra.onClick}>
              {extra.label}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
