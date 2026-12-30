import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../shared/auth/AuthContext';
import { triggerFx } from '../../shared/fx/effectsBus';
import { playBgm, playSfx } from '../../shared/fx/sound';
import { Button } from '../../shared/components/Button';
import {
  HiOutlineArrowPath,
  HiOutlineArrowUpTray,
  HiOutlineArrowUturnLeft,
  HiOutlineLightBulb,
  HiOutlineSparkles,
} from 'react-icons/hi2';
import { GameAction, GameFrame, GamePills } from '../../shared/games/GameFrame';
import { GameResult } from '../../shared/games/GameResult';
import { useElementSize } from '../../shared/games/hooks';
import { CardView } from '../../shared/cards/CardView';
import { PileSlot } from '../../shared/cards/PileSlot';
import type { CardDesign } from '../../shared/cards/designs';
import { suitSymbol } from '../../shared/cards/helpers';
import { matchesBinding } from '../../shared/keybindings';
import { completeFreeCellGame } from './api';
import {
  autoCollectFoundation,
  autoFoundationTarget,
  createGame,
  elapsedSeconds,
  findHint,
  isWon,
  moveCard,
  supermoveLimit,
  type Hint,
} from './logic';

const LS_AUTOCOLLECT = 'rerak-freecell-autocollect';
import type { FreeCellPileId, GameState } from './types';

type Props = {
  design: CardDesign;
  onEndGame: () => void;
};

const GAP_RATIO = 0.16;
const ROW_GAP = 14;
const TABLEAU_OFFSET_RATIO = 0.28;
const TABLEAU_OFFSET_MIN = 24;
function useTick(active: boolean): void {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [active]);
}

/** YYYY-MM-DD → 결정적 시드. 모든 유저가 같은 보드. */
function todaySeed(): number {
  const d = new Date().toISOString().slice(0, 10);
  let h = 7;
  for (const ch of d) h = ((h * 31) + ch.charCodeAt(0)) >>> 0;
  return h;
}

export function FreeCellGame({ design, onEndGame }: Props) {
  const [isDaily, setIsDaily] = useState(false);
  const [state, setState] = useState<GameState>(() => createGame());
  const [history, setHistory] = useState<GameState[]>([]);
  const [autoCollect, setAutoCollect] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return localStorage.getItem(LS_AUTOCOLLECT) !== 'off';
  });
  const won = useMemo(() => isWon(state), [state]);
  const [reported, setReported] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const auth = useAuth();

  const { ref: fitRef, w: fitW, h: fitH } = useElementSize<HTMLDivElement>();
  useTick(!won);

  // BGM
  useEffect(() => {
    playBgm('freecell');
  }, []);

  // foundation 슬롯 위치를 알기 위한 ref + 직전 카드 수 비교로 sparkle 효과
  const foundationRefs = useRef<Array<HTMLDivElement | null>>([null, null, null, null]);
  const prevFoundationCountsRef = useRef<number[]>(state.foundations.map((p) => p.length));
  useEffect(() => {
    const prev = prevFoundationCountsRef.current;
    state.foundations.forEach((pile, i) => {
      if (pile.length > (prev[i] ?? 0)) {
        const el = foundationRefs.current[i];
        const rect = el?.getBoundingClientRect();
        const cx = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
        const cy = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
        const isAce = pile.length === 1;
        triggerFx('sparkle', {
          x: cx,
          y: cy,
          count: isAce ? 9 : 6,
          color: isAce ? '#fbbf24' : '#fde68a',
        });
        playSfx('foundation');
      }
    });
    prevFoundationCountsRef.current = state.foundations.map((p) => p.length);
  }, [state.foundations]);

  // 카드 크기 — 8줄이 폭에 들어가고, 위아래로도 충분히 펼쳐지는 크기.
  const cardW = Math.max(
    30,
    Math.min(120, Math.floor(Math.min(fitW / (8 + 7 * GAP_RATIO), (fitH - ROW_GAP) / 5.8))),
  );
  const cardH = Math.round(cardW * (112 / 80));
  const colGap = Math.max(5, Math.floor(cardW * GAP_RATIO));
  const upOffset = Math.max(TABLEAU_OFFSET_MIN, Math.round(cardH * TABLEAU_OFFSET_RATIO));
  const boardWidth = 8 * cardW + 7 * colGap;
  const tableauHeight = Math.max(cardH, fitH - cardH - ROW_GAP);

  // ====== 입력 핸들러 ======

  function push(next: GameState) {
    setHistory((h) => h.concat(state));
    if (autoCollect) {
      const collected = autoCollectFoundation(next, 'strict');
      setState(collected.state);
    } else {
      setState(next);
    }
  }

  function toggleAutoCollect() {
    const v = !autoCollect;
    setAutoCollect(v);
    try {
      localStorage.setItem(LS_AUTOCOLLECT, v ? 'on' : 'off');
    } catch {
      // ignore
    }
    if (v) {
      // 토글 켜는 순간 즉시 청소.
      const collected = autoCollectFoundation(state, 'strict');
      if (collected.moves > 0) {
        setHistory((h) => h.concat(state));
        setState(collected.state);
      }
    }
  }

  function handleCollectAll() {
    const collected = autoCollectFoundation(state, 'forced');
    if (collected.moves > 0) {
      setHistory((h) => h.concat(state));
      setState(collected.state);
    }
  }

  // 모바일에서 HTML5 drag&drop 이 안 되므로 탭으로 선택 → 탭으로 이동 패턴도 지원.
  const [selected, setSelected] = useState<{ cardId: string; source: FreeCellPileId } | null>(null);

  function handleDragStart(e: React.DragEvent, cardId: string, source: FreeCellPileId) {
    e.dataTransfer.setData('text/card-id', cardId);
    e.dataTransfer.setData('text/source', JSON.stringify(source));
    e.dataTransfer.effectAllowed = 'move';
    setSelected(null);
  }
  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  }
  function handleDrop(e: React.DragEvent, dest: FreeCellPileId) {
    e.preventDefault();
    const cardId = e.dataTransfer.getData('text/card-id');
    const sourceRaw = e.dataTransfer.getData('text/source');
    if (!cardId || !sourceRaw) return;
    let source: FreeCellPileId;
    try {
      source = JSON.parse(sourceRaw);
    } catch {
      return;
    }
    const next = moveCard(state, source, cardId, dest);
    if (next) push(next);
  }

  function handleCardTap(cardId: string, source: FreeCellPileId) {
    if (selected && selected.cardId === cardId) {
      setSelected(null);
      return;
    }
    if (selected) {
      // 이미 다른 카드를 선택 중 — 탭한 카드의 위치(source) 를 목적지로 이동 시도.
      const next = moveCard(state, selected.source, selected.cardId, source);
      if (next) {
        push(next);
        setSelected(null);
        return;
      }
    }
    setSelected({ cardId, source });
  }

  function handleDropZoneClick(dest: FreeCellPileId) {
    if (!selected) return;
    const next = moveCard(state, selected.source, selected.cardId, dest);
    setSelected(null);
    if (next) push(next);
  }

  function handleDoubleClick(cardId: string, source: FreeCellPileId) {
    const target = autoFoundationTarget(state, cardId);
    if (!target) return;
    const next = moveCard(state, source, cardId, target);
    if (next) push(next);
  }

  function handleRestart() {
    setState(createGame(isDaily ? { seed: todaySeed() } : {}));
    setHistory([]);
    setReported(false);
    setReportError(null);
  }

  // 힌트
  const [hint, setHint] = useState<Hint | null>(null);
  const hintTimerRef = useRef<number | null>(null);
  function showHint() {
    if (won) return;
    const result = findHint(state);
    setHint(result);
    if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
    hintTimerRef.current = window.setTimeout(() => setHint(null), 4000);
  }
  function runHint() {
    if (!hint || hint.kind !== 'move') return;
    const next = moveCard(state, hint.source, hint.cardId, hint.target);
    if (next) push(next);
    setHint(null);
  }

  function toggleDaily() {
    const next = !isDaily;
    setIsDaily(next);
    setState(createGame(next ? { seed: todaySeed() } : {}));
    setHistory([]);
    setReported(false);
    setReportError(null);
  }

  function handleUndo() {
    if (!history.length) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setState(prev);
  }

  // R 키로 undo
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.tagName === 'INPUT' || t?.tagName === 'TEXTAREA' || t?.isContentEditable) return;
      if (matchesBinding(e, 'freecell.undo')) {
        e.preventDefault();
        handleUndo();
      } else if (matchesBinding(e, 'freecell.hint')) {
        e.preventDefault();
        showHint();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history.length, state, won]);

  // 승리 시 보고
  useEffect(() => {
    if (!won || reported) return;
    setReported(true);
    playSfx('gameWin');
    completeFreeCellGame({
      won: true,
      moves: state.moves,
      duration_seconds: elapsedSeconds(state),
    })
      .then((resp) => {
        queryClient.setQueryData(['stats'], resp.stats);
        queryClient.invalidateQueries({ queryKey: ['stats'] });
        queryClient.invalidateQueries({ queryKey: ['daily-missions'] });
        queryClient.invalidateQueries({ queryKey: ['achievements'] });
        if (resp.progression) auth.updateProgression(resp.progression);
        if (resp.xp_reward) auth.reportReward(resp.xp_reward);
        if (resp.newly_unlocked) auth.reportUnlocks(resp.newly_unlocked);
      })
      .catch((err) => setReportError(err?.message ?? '결과 저장에 실패했습니다.'));
  }, [won, reported, state, queryClient, auth]);

  const supermoveCap = supermoveLimit(state, false);

  return (
    <GameFrame
      game="freecell"
      onExit={onEndGame}
      stats={[
        { label: '시간', value: formatDuration(elapsedSeconds(state)) },
        { label: '이동', value: `${state.moves}수` },
        { label: '한 번에', value: `${supermoveCap}장` },
      ]}
      tools={
        <>
          <GamePills
            label="방식"
            value={isDaily ? 'daily' : 'normal'}
            options={[
              { value: 'normal', label: '일반' },
              { value: 'daily', label: '오늘의 챌린지' },
            ]}
            onChange={(v) => {
              if ((v === 'daily') !== isDaily) toggleDaily();
            }}
          />
          <GameAction
            icon={<HiOutlineSparkles size={16} />}
            label="자동 올리기"
            active={autoCollect}
            onClick={toggleAutoCollect}
            title="올려도 안전한 카드를 자동으로 올려요"
          />
        </>
      }
      actions={
        <>
          <GameAction
            primary
            icon={<HiOutlineLightBulb size={18} />}
            label="힌트"
            onClick={showHint}
            disabled={won}
            title="단축키: H"
          />
          <GameAction
            icon={<HiOutlineArrowUturnLeft size={18} />}
            label="되돌리기"
            onClick={handleUndo}
            disabled={!history.length || won}
            title="단축키: R"
          />
          <GameAction
            icon={<HiOutlineArrowUpTray size={18} />}
            label="모두 올리기"
            onClick={handleCollectAll}
            disabled={won}
            title="올릴 수 있는 카드를 모두 올려요"
          />
          <GameAction icon={<HiOutlineArrowPath size={18} />} label="새 게임" onClick={handleRestart} />
        </>
      }
      notice={
        hint && (
          <>
            <span>{hint.reason}</span>
            {hint.kind === 'move' && (
              <Button variant="primary" onClick={runHint}>
                이대로 두기
              </Button>
            )}
          </>
        )
      }
      overlay={
        won ? (
          <GameResult
            game="freecell"
            tone="win"
            title="모두 정리했어요!"
            score={formatDuration(elapsedSeconds(state))}
            detail={`${state.moves}수`}
            error={reportError}
            primary={{ label: '다시 하기', onClick: handleRestart }}
            onExit={onEndGame}
          />
        ) : null
      }
    >
      <div ref={fitRef} className="ds-game__fit ds-game__fit--top">
        <div className="relative" style={{ width: boardWidth }}>
          <div className="flex" style={{ gap: colGap, marginBottom: ROW_GAP }}>
            {[0, 1, 2, 3].map((i) => {
              const dest: FreeCellPileId = { kind: 'free', index: i as 0 | 1 | 2 | 3 };
              const card = state.free[i];
              return (
                <PileSlot
                  key={`free-${i}`}
                  width={cardW}
                  height={cardH}
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, dest)}
                  onClick={() => handleDropZoneClick(dest)}
                >
                  {card ? (
                    <CardView
                      card={card}
                      design={design}
                      cardW={cardW}
                      draggable
                      onDragStart={(e, id) => handleDragStart(e, id, dest)}
                      onClick={(id) => handleCardTap(id, dest)}
                      onDoubleClick={(id) => handleDoubleClick(id, dest)}
                      highlighted={selected?.cardId === card.id}
                    />
                  ) : (
                    <div className="ds-pile-slot__label">빈칸</div>
                  )}
                </PileSlot>
              );
            })}

            {[0, 1, 2, 3].map((i) => {
              const dest: FreeCellPileId = { kind: 'foundation', index: i as 0 | 1 | 2 | 3 };
              const pile = state.foundations[i];
              const top = pile[pile.length - 1];
              return (
                <div
                  key={`fnd-${i}`}
                  ref={(el) => {
                    foundationRefs.current[i] = el;
                  }}
                >
                <PileSlot
                  width={cardW}
                  height={cardH}
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, dest)}
                  onClick={() => handleDropZoneClick(dest)}
                >
                  {top ? (
                    <CardView
                      card={top}
                      design={design}
                      cardW={cardW}
                      draggable
                      onDragStart={(e, id) => handleDragStart(e, id, dest)}
                      onClick={(id) => handleCardTap(id, dest)}
                      onDoubleClick={(id) => handleDoubleClick(id, dest)}
                      highlighted={selected?.cardId === top.id}
                    />
                  ) : (
                    <div
                      className="ds-pile-slot__label"
                      style={{ fontSize: 14, opacity: 0.35 }}
                    >
                      {suitSymbol(['spades', 'hearts', 'diamonds', 'clubs'][i] as never)}
                    </div>
                  )}
                </PileSlot>
                </div>
              );
            })}
          </div>

          {/* Tableau: 8 columns, fixed height */}
          <div className="flex" style={{ gap: colGap }}>
            {state.tableau.map((col, i) => {
              const dest: FreeCellPileId = {
                kind: 'tableau',
                index: i as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7,
              };
              // 카드가 많이 쌓인 줄은 간격을 좁혀 화면 아래로 넘치지 않게.
              const offset =
                col.length > 1 ? Math.min(upOffset, (tableauHeight - cardH) / (col.length - 1)) : upOffset;
              return (
                <div
                  key={i}
                  style={{
                    width: cardW,
                    height: tableauHeight,
                    position: 'relative',
                  }}
                >
                  <PileSlot
                    width={cardW}
                    height={cardH}
                    hideBorder={col.length > 0}
                    onDragOver={handleDragOver}
                    onDrop={(e) => handleDrop(e, dest)}
                    onClick={col.length === 0 ? () => handleDropZoneClick(dest) : undefined}
                  >
                    {col.map((card, idx) => (
                      <CardView
                        key={card.id}
                        card={card}
                        design={design}
                        cardW={cardW}
                        stackOffset={idx * offset}
                        draggable
                        onDragStart={(e, id) => handleDragStart(e, id, dest)}
                        onClick={(id) => handleCardTap(id, dest)}
                        onDoubleClick={(id) => handleDoubleClick(id, dest)}
                        highlighted={selected?.cardId === card.id}
                      />
                    ))}
                  </PileSlot>
                </div>
              );
            })}
          </div>

        </div>
      </div>
    </GameFrame>
  );
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

