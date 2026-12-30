/**
 * 모든 게임이 함께 쓰는 화면 틀.
 *
 *   나가기 · 그림 · 이름과 목표            행동 버튼 · 소리 · 도움말
 *   점수 같은 현재 상태                     난이도 같은 선택
 *   ┌─────────────── 게임 판 (남는 공간 전부) ───────────────┐
 *   터치 조작 버튼 (필요한 게임만)
 *
 * 틀 전체가 화면 높이에 고정되고, 판은 남은 공간의 폭과 높이에 맞춰 커지거나
 * 작아진다. 그래서 어떤 게임도 페이지를 스크롤하지 않는다.
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import {
  HiOutlineArrowLeft,
  HiOutlineQuestionMarkCircle,
  HiOutlineSpeakerWave,
  HiOutlineSpeakerXMark,
  HiOutlineXMark,
} from 'react-icons/hi2';
import { isBgmEnabled, playBgm, setBgmEnabled } from '../fx/sound';
import { GAMES, type GameId } from './catalog';
import { GameArt } from './GameArt';
import { useExitLabel } from './hooks';

export type GameStat = { label: string; value: ReactNode };

type FrameProps = {
  game: GameId;
  /** 난이도, 챌린지처럼 지금 하고 있는 방식 */
  mode?: string;
  onExit: () => void;
  exitLabel?: string;
  stats?: GameStat[];
  /** 상태 줄 오른쪽 — 난이도 선택, 보조 기능 */
  tools?: ReactNode;
  /** 주요 행동 버튼 (GameAction) */
  actions?: ReactNode;
  /** 판 위에 고정되는 입력 줄 (오늘의 단어) */
  top?: ReactNode;
  /** 판 아래쪽에 잠깐 떠 있는 안내 — 판 크기를 바꾸지 않는다 */
  notice?: ReactNode;
  footer?: ReactNode;
  /** 일시정지, 결과 화면 */
  overlay?: ReactNode;
  /** 도움말에 덧붙일 내용 */
  help?: ReactNode;
  /** 도움말을 열 때 — 실시간 게임은 여기서 멈춘다 */
  onHelpOpen?: () => void;
  /** 목록처럼 길어질 수 있는 내용은 판 안에서만 스크롤 */
  scroll?: boolean;
  children: ReactNode;
};

export function GameFrame({
  game,
  mode,
  onExit,
  exitLabel,
  stats = [],
  tools,
  actions,
  top,
  notice,
  footer,
  overlay,
  help,
  onHelpOpen,
  scroll,
  children,
}: FrameProps) {
  const info = GAMES[game];
  const exitTo = useExitLabel(game, exitLabel);
  const [helpOpen, setHelpOpen] = useState(false);
  const [bgmOn, setBgmOn] = useState(isBgmEnabled);

  function toggleBgm() {
    const next = !bgmOn;
    setBgmEnabled(next);
    setBgmOn(next);
    if (next) playBgm(info.bgm ?? 'hub');
  }

  return (
    <section
      className="ds-game"
      aria-label={info.name}
      style={{ ['--game-accent' as string]: info.accent } as CSSProperties}
    >
      <div className="ds-game__inner">
        <header className="ds-game__head">
          <button type="button" className="ds-game__exit" onClick={onExit} aria-label={`나가기: ${exitTo}`}>
            <HiOutlineArrowLeft size={18} />
            <span>{exitTo}</span>
          </button>
          <GameArt id={game} className="ds-game__art" />
          <div className="ds-game__title">
            <h1>
              {info.name}
              {mode && <span className="ds-game__mode">{mode}</span>}
            </h1>
            <p>{info.goal}</p>
          </div>
        </header>

        {actions && <div className="ds-game__actions">{actions}</div>}

        <div className="ds-game__utils">
          <button
            type="button"
            className="ds-game__icon-btn"
            onClick={toggleBgm}
            aria-label={bgmOn ? '배경 음악 끄기' : '배경 음악 켜기'}
            title={bgmOn ? '배경 음악 끄기' : '배경 음악 켜기'}
          >
            {bgmOn ? <HiOutlineSpeakerWave size={20} /> : <HiOutlineSpeakerXMark size={20} />}
          </button>
          <button
            type="button"
            className="ds-game__icon-btn"
            onClick={() => {
              onHelpOpen?.();
              setHelpOpen(true);
            }}
            aria-label="게임 방법"
            title="게임 방법"
          >
            <HiOutlineQuestionMarkCircle size={22} />
          </button>
        </div>

        {(stats.length > 0 || tools) && (
          <div className="ds-game__bar">
            {stats.length > 0 && (
              <dl className="ds-game__stats">
                {stats.map((s) => (
                  <div key={s.label}>
                    <dt>{s.label}</dt>
                    <dd>{s.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {tools && <div className="ds-game__tools">{tools}</div>}
          </div>
        )}

        {top && <div className="ds-game__top">{top}</div>}

        <div className={`ds-game__stage-wrap${scroll ? ' ds-game__stage-wrap--scroll' : ''}`}>
          <div className="ds-game__stage">{children}</div>
          {notice && (
            <div className="ds-game__notice" role="status">
              {notice}
            </div>
          )}
        </div>

        {footer && <div className="ds-game__footer">{footer}</div>}
        <p className="ds-game__hint">{info.controls}</p>
      </div>

      {overlay}
      {helpOpen && (
        <GameHelp game={game} onClose={() => setHelpOpen(false)}>
          {help}
        </GameHelp>
      )}
    </section>
  );
}

function GameHelp({ game, onClose, children }: { game: GameId; onClose: () => void; children?: ReactNode }) {
  const info = GAMES[game];
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="ds-game-overlay" onClick={onClose}>
      <div
        className="ds-game-panel ds-game-panel--help"
        role="dialog"
        aria-modal="true"
        aria-label={`${info.name} 게임 방법`}
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="ds-game__icon-btn ds-game-panel__close" onClick={onClose} aria-label="닫기">
          <HiOutlineXMark size={20} />
        </button>
        <GameArt id={game} className="ds-game-panel__art" />
        <h2>{info.name}</h2>
        <p className="ds-game-panel__goal">{info.goal}</p>
        <ul>
          {info.rules.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
        <p className="ds-game-panel__keys ds-game-panel__keys--mouse">{info.controls}</p>
        <p className="ds-game-panel__keys ds-game-panel__keys--touch">{info.touch}</p>
        {children}
      </div>
    </div>
  );
}

type ActionProps = {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  /** 화면마다 하나만 — 가장 자주 쓰는 행동 */
  primary?: boolean;
  active?: boolean;
  disabled?: boolean;
  title?: string;
};

export function GameAction({ icon, label, onClick, primary, active, disabled, title }: ActionProps) {
  return (
    <button
      type="button"
      className={`ds-game-action${primary ? ' ds-game-action--primary' : ''}${active ? ' ds-game-action--active' : ''}`}
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-pressed={active}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

export function GamePills<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="ds-game-pills" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
