import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../shared/auth/AuthContext';
import { triggerFx } from '../../shared/fx/effectsBus';
import { playBgm, playSfx } from '../../shared/fx/sound';
import { Button } from '../../shared/components/Button';
import { Eyebrow } from '../../shared/components/Badge';
import { PageHeader } from '../../shared/components/PageHeader';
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

const CARD_W_MAX = 100;
// FreeCell 은 8 컬럼 — 솔리테어보다 좁아야 함. 360px 모바일에서 카드 코너 라벨이
// 보이려면 최소 32px 필요. 320px 초소형 폰은 가로 스크롤 허용 (overflow-x: auto wrap).
const CARD_W_MIN = 32;
const GAP_RATIO = 0.18;
const TABLEAU_OFFSET_RATIO = 0.28;
const TABLEAU_OFFSET_MIN = 24;
/** 한 컬럼에 K-2 까지 13장이 깔리는 worst case 까지 자리 확보 */
const TABLEAU_RESERVED_CARDS = 14;

function useResponsiveCardWidth() {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [cardW, setCardW] = useState(CARD_W_MAX);
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const compute = (w: number) => {
      // 8 칸 + 7 갭. 한 줄에 모두 들어가야 함.
      const denom = 8 + 7 * GAP_RATIO;
      const t = Math.max(CARD_W_MIN, Math.min(CARD_W_MAX, Math.floor(w / denom)));
      setCardW(t);
    };
    compute(el.clientWidth);
    const ro = new ResizeObserver(([e]) => compute(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { wrapperRef, cardW };
}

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

  const { wrapperRef, cardW } = useResponsiveCardWidth();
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

  const cardH = Math.round(cardW * (112 / 80));
  const colGap = Math.max(6, Math.round(cardW * GAP_RATIO));
  const upOffset = Math.max(TABLEAU_OFFSET_MIN, Math.round(cardH * TABLEAU_OFFSET_RATIO));
  const boardWidth = 8 * cardW + 7 * colGap;
  const wrapperMax = 8 * CARD_W_MAX + 7 * Math.round(CARD_W_MAX * GAP_RATIO);
  const tableauHeight = cardH + TABLEAU_RESERVED_CARDS * upOffset;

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
    <div className="ds-page">
      <div ref={wrapperRef} className="ds-page__inner" style={{ maxWidth: wrapperMax }}>
        <PageHeader
          eyebrow={isDaily ? '📅 일일 챌린지' : 'FreeCell'}
          title="프리셀"
          actions={
            <>
              <Button
                variant="secondary"
                onClick={toggleDaily}
                title="모든 유저가 같은 보드를 푸는 일일 챌린지"
              >
                {isDaily ? '📅 일반 모드' : '📅 일일 챌린지'}
              </Button>
              <Button
                variant="secondary"
                onClick={showHint}
                disabled={won}
                title="다음 한 수 추천"
              >
                💡 힌트 (H)
              </Button>
              <Button
                variant="secondary"
                onClick={handleUndo}
                disabled={!history.length || won}
                title="단축키: R"
              >
                되돌리기 (R)
              </Button>
              <Button
                variant="secondary"
                onClick={toggleAutoCollect}
                title={
                  autoCollect
                    ? '안전한 카드를 자동으로 파운데이션에 보냅니다 — 끄려면 클릭'
                    : '자동 정리 꺼짐 — 클릭하면 켭니다'
                }
                style={{
                  borderColor: autoCollect ? 'var(--color-primary)' : undefined,
                  borderWidth: autoCollect ? 2 : 1,
                }}
              >
                {autoCollect ? '🧹 자동 ON' : '🧹 자동 OFF'}
              </Button>
              <Button
                variant="ghost-light"
                onClick={handleCollectAll}
                disabled={won}
                title="가능한 모든 카드를 강제로 파운데이션에 보냅니다"
              >
                모두 보내기
              </Button>
              <Button variant="secondary" onClick={handleRestart}>
                다시 시작
              </Button>
              <Button variant="primary" onClick={onEndGame}>
                그만두기
              </Button>
            </>
          }
        />

        {/* 상태 바 */}
        <div
          className="flex flex-wrap items-center gap-4 mb-4 p-3"
          style={{
            background: 'var(--color-canvas-elevated)',
            border: '1px solid var(--color-hairline)',
          }}
        >
          <StatusItem label="시간" value={formatDuration(elapsedSeconds(state))} />
          <StatusItem label="이동" value={`${state.moves}수`} />
          <StatusItem
            label="한 번에 옮기기"
            value={`최대 ${supermoveCap}장`}
          />
        </div>

        {hint && (
          <div className="ds-hint-banner" role="status">
            <span style={{ flex: 1 }}>💡 {hint.reason}</span>
            {hint.kind === 'move' && (
              <Button variant="secondary" onClick={runHint}>
                이 수 두기
              </Button>
            )}
          </div>
        )}

        {/* 보드 폭이 viewport 보다 크면 가로 스크롤 허용 — 320px 초소형 폰 fallback. */}
        <div
          style={{
            width: '100%',
            overflowX: boardWidth > 360 ? 'auto' : 'visible',
            WebkitOverflowScrolling: 'touch',
          }}
        >
        <div className="relative" style={{ width: boardWidth, margin: '0 auto' }}>
          {/* Top: free cells 4 + foundations 4 */}
          <div className="flex mb-6" style={{ gap: colGap }}>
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
                    <div className="ds-pile-slot__label">자유</div>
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
                        stackOffset={idx * upOffset}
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

          {won && (
            <div className="ds-win-overlay">
              <div className="ds-win-confetti" aria-hidden>
                {Array.from({ length: 28 }).map((_, i) => {
                  const left = (i / 28) * 100;
                  const delay = ((i * 137) % 100) / 100;
                  const dur = 1.6 + ((i * 53) % 100) / 100;
                  const drift = (((i * 71) % 100) - 50) / 1.2;
                  const colors = ['#22d3ee', '#f472b6', '#facc15', '#a855f7', '#22c55e'];
                  return (
                    <span
                      key={i}
                      className="ds-win-confetti__piece"
                      style={{
                        left: `${left}%`,
                        background: colors[i % colors.length],
                        animationDelay: `${delay}s`,
                        animationDuration: `${dur}s`,
                        ['--drift' as string]: `${drift}px`,
                      }}
                    />
                  );
                })}
              </div>
              <div className="ds-win-overlay__panel">
                <Eyebrow>레이스 우승</Eyebrow>
                <div className="ds-display-md" style={{ marginTop: 8 }}>
                  완료
                </div>
                <div
                  className="mt-4 flex gap-6 text-white"
                  style={{ fontSize: 14, opacity: 0.92 }}
                >
                  <span>{formatDuration(elapsedSeconds(state))}</span>
                  <span>{state.moves}수</span>
                </div>
                {reportError && (
                  <div className="mt-4 text-sm" style={{ color: '#ffd6d2' }}>
                    {reportError}
                  </div>
                )}
                <Button
                  variant="ghost-light"
                  onClick={handleRestart}
                  style={{ marginTop: 24 }}
                >
                  다시 시작
                </Button>
              </div>
            </div>
          )}
        </div>
        </div>

        <p className="ds-caption mt-4">
          모든 카드가 처음부터 보입니다. 자유 칸 4개에 카드를 임시로 둘 수 있어요. 같은 색이 아닌 한 단계 낮은 카드를
          쌓고, 같은 무늬끼리 A→K 순서로 파운데이션에 올리세요. 더블클릭하면 자동으로 파운데이션에 보냅니다.{' '}
          <strong>R</strong> 로 되돌리기. 빈 자유 칸과 빈 컬럼 수에 따라 한 번에 옮길 수 있는 카드 수가 늘어납니다.
        </p>
      </div>
    </div>
  );
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function StatusItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col leading-tight">
      <span className="ds-eyebrow">{label}</span>
      <span style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 600 }}>
        {value}
      </span>
    </div>
  );
}
