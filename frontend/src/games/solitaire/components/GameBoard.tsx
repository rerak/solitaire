import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../../shared/auth/AuthContext';
import { triggerFx } from '../../../shared/fx/effectsBus';
import { playBgm, playSfx } from '../../../shared/fx/sound';
import { matchesBinding } from '../../../shared/keybindings';
import { HiOutlineEye, HiOutlineLightBulb, HiOutlineBolt, HiOutlineSparkles } from 'react-icons/hi2';
import type { CardDesign } from '../../../shared/cards/designs';
import type { GameState, PileId } from '../types';
import {
  autoFoundationTarget,
  drawFromStock,
  elapsedSeconds,
  findCard,
  isAutoCompletable,
  isWon,
  moveCard,
  newGame,
  nextAutoStep,
} from '../logic/logic';
import { describeHint, findHint, hintKey, type Hint } from '../logic/hint';
import { getDifficulty, type Difficulty } from '../difficulty';
import { completeSolitaireGame } from '../api';
import type { GameCompleteResponse } from '../../../shared/api/games';
import { Button } from '../../../shared/components/Button';
import { PageHeader } from '../../../shared/components/PageHeader';
import { CardBack } from '../../../shared/cards/CardBack';
import { CardView } from '../../../shared/cards/CardView';
import { PileSlot } from '../../../shared/cards/PileSlot';
import { WinOverlay } from './WinOverlay';

const CARD_W_MAX = 100;
// 모바일 좁은 화면(~320px) 에서도 7 컬럼이 들어가도록 min 을 더 낮춤.
const CARD_W_MIN = 32;
const GAP_RATIO = 0.2;
// 겹친 카드의 노출 영역. rank+suit 코너 표시(폰트+패딩 ~24px) 보다 충분히
// 커야 뒷장이 무슨 카드인지 한눈에 들어옴.
const TABLEAU_OFFSET_UP_RATIO = 0.3;
const TABLEAU_OFFSET_DOWN_RATIO = 0.07;
// 작은 화면에서도 카드 코너(rank+suit)가 충분히 보이도록 픽셀 단위 최소값.
const TABLEAU_OFFSET_UP_MIN_PX = 26;
// 태블로 컬럼이 카드 적재 깊이와 무관하게 항상 이만큼 차지 — 보드가 게임
// 진행 중 위아래로 출렁이지 않도록 고정.
const TABLEAU_RESERVED_FACEUP_CARDS = 12;

function useResponsiveCardWidth() {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [cardW, setCardW] = useState<number>(CARD_W_MAX);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const compute = (w: number) => {
      const denom = 7 + 6 * GAP_RATIO;
      const target = Math.max(CARD_W_MIN, Math.min(CARD_W_MAX, Math.floor(w / denom)));
      setCardW(target);
    };
    compute(el.clientWidth);
    const ro = new ResizeObserver(([entry]) => compute(entry.contentRect.width));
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

export type GameStartOpts = {
  difficulty: Difficulty;
  seed?: number;
  isDaily?: boolean;
  dailyDate?: string;
  /** 사용자가 선택한 drawCount (난이도 기본을 덮어씀). */
  drawCount?: 1 | 3;
};

type Props = {
  design: CardDesign;
  startOpts: GameStartOpts;
  /** 사용자가 "그만두기" 를 눌러 게임 화면을 나갈 때 호출 */
  onEndGame: () => void;
};

const RANK_LABELS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
function rankLabel(r: number): string {
  return RANK_LABELS[r] ?? String(r);
}
function suitLabel(s: string): string {
  return s === 'spades' ? '♠' : s === 'hearts' ? '♥' : s === 'diamonds' ? '♦' : '♣';
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function GameBoard({ design, startOpts, onEndGame }: Props) {
  const queryClient = useQueryClient();
  const auth = useAuth();
  const [state, setState] = useState<GameState>(() =>
    newGame({
      difficulty: startOpts.difficulty,
      seed: startOpts.seed,
      isDaily: !!startOpts.isDaily,
      drawCount: startOpts.drawCount,
    }),
  );
  const [history, setHistory] = useState<GameState[]>([]);
  const won = useMemo(() => isWon(state), [state]);
  const [reported, setReported] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [winResp, setWinResp] = useState<GameCompleteResponse | null>(null);
  const [hint, setHint] = useState<Hint | null>(null);
  const [hintMessage, setHintMessage] = useState<string | null>(null);
  const hintTimeoutRef = useRef<number | null>(null);
  // 같은 상태에서 힌트를 여러 번 눌렀을 때 매번 다른 후보를 보여주기 위해 최근에 본
  // hint key 들을 누적. 상태(state.moves)가 변하면 reset.
  const recentHintsRef = useRef<Set<string>>(new Set());
  const recentHintsMovesRef = useRef<number>(-1);
  const [autoPlaying, setAutoPlaying] = useState(false);

  const { wrapperRef, cardW } = useResponsiveCardWidth();
  useTick(!won);

  // BGM
  useEffect(() => {
    playBgm('solitaire');
  }, []);

  // === 파워업 토큰 (게임당 1회씩) ===
  // peek: 스톡 다음 3장 face-up 표시
  // autoFnd: foundation 으로 갈 수 있는 모든 카드 즉시 이동
  // hintRun: 현재 힌트를 실제로 두기
  const [tokens, setTokens] = useState({ peek: 1, autoFnd: 1, hintRun: 1 });
  const [peekActive, setPeekActive] = useState(false);
  useEffect(() => {
    if (!peekActive) return;
    const id = window.setTimeout(() => setPeekActive(false), 3000);
    return () => window.clearTimeout(id);
  }, [peekActive]);

  // foundation 슬롯의 화면 위치를 알기 위한 ref — sparkle 효과 발사용
  const foundationRefs = useRef<Array<HTMLDivElement | null>>([null, null, null, null]);
  // 직전 foundation 카드 수 — 새로 카드가 올라온 슬롯만 감지
  const prevFoundationCountsRef = useRef<number[]>(state.foundations.map((p) => p.length));
  useEffect(() => {
    const prev = prevFoundationCountsRef.current;
    state.foundations.forEach((pile, i) => {
      if (pile.length > (prev[i] ?? 0)) {
        const el = foundationRefs.current[i];
        const rect = el?.getBoundingClientRect();
        const cx = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
        const cy = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
        // 에이스(첫 장)는 더 화려하게, 나머지는 잔잔하게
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

  const diffInfo = getDifficulty(state.difficulty);
  const cardH = Math.round(cardW * (112 / 80));
  const colGap = Math.max(6, Math.round(cardW * GAP_RATIO));
  const upOffset = Math.max(TABLEAU_OFFSET_UP_MIN_PX, Math.round(cardH * TABLEAU_OFFSET_UP_RATIO));
  const downOffset = Math.round(cardH * TABLEAU_OFFSET_DOWN_RATIO);
  const boardWidth = 7 * cardW + 6 * colGap;
  const wrapperMax = 7 * CARD_W_MAX + 6 * Math.round(CARD_W_MAX * GAP_RATIO);
  // 모든 태블로 컬럼이 동일한 고정 높이를 유지 — 카드 적재/제거에 따라
  // 보드 전체가 위아래로 늘었다 줄지 않도록.
  const tableauHeight = cardH + TABLEAU_RESERVED_FACEUP_CARDS * upOffset;

  // 카드/슬롯이 하이라이트 대상인지 빠르게 조회하기 위한 셋
  const highlightedCardId = hint?.kind === 'move' ? hint.sourceCardId : null;
  const highlightedStock = hint?.kind === 'stock';
  const highlightedTarget: PileId | null = hint?.kind === 'move' ? hint.target : null;
  /** Substack 이동 시 source 카드 + 그 아래 (같이 옮겨질) 카드 모두 강조 — 사용자가
   *  어느 묶음이 어디로 가는지 한눈에 보이도록. */
  const highlightedSubstack: Set<string> = useMemo(() => {
    const ids = new Set<string>();
    if (!highlightedCardId) return ids;
    const found = findCard(state, highlightedCardId);
    if (!found || found.pile.kind !== 'tableau') {
      ids.add(highlightedCardId);
      return ids;
    }
    const col = state.tableau[found.pile.index];
    for (let i = found.index; i < col.length; i++) ids.add(col[i].id);
    return ids;
  }, [highlightedCardId, state]);

  function clearHint() {
    if (hintTimeoutRef.current !== null) {
      window.clearTimeout(hintTimeoutRef.current);
      hintTimeoutRef.current = null;
    }
    setHint(null);
    setHintMessage(null);
  }

  const handleHint = useCallback(() => {
    if (won) return;
    // 같은 board 상태에서 힌트를 또 누르면 직전에 본 후보들을 제외하고 차순위 추천.
    // moves 가 바뀌면 (사용자가 한 수 둠) 누적 reset.
    if (recentHintsMovesRef.current !== state.moves) {
      recentHintsRef.current = new Set();
      recentHintsMovesRef.current = state.moves;
    }
    const result = findHint(state, recentHintsRef.current);
    if (result.kind !== 'none') {
      recentHintsRef.current.add(hintKey(result));
    }
    setHint(result.kind === 'none' ? null : result);
    setHintMessage(describeHint(state, result));
    if (hintTimeoutRef.current !== null) window.clearTimeout(hintTimeoutRef.current);
    hintTimeoutRef.current = window.setTimeout(() => {
      setHint(null);
      setHintMessage(null);
      hintTimeoutRef.current = null;
    }, 6000);
  }, [state, won]);

  useEffect(
    () => () => {
      if (hintTimeoutRef.current !== null) window.clearTimeout(hintTimeoutRef.current);
    },
    [],
  );

  const handleUndoRef = useRef<() => void>(() => {});

  // 키보드 단축키:
  //   H — 힌트
  //   R — 되돌리기
  // input/textarea/contentEditable 포커스 중일 땐 무시 — 일반 타이핑을 방해하지 않도록.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      const tag = t?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || t?.isContentEditable) return;
      if (won || autoPlaying) return;
      if (matchesBinding(e, 'solitaire.hint')) {
        e.preventDefault();
        handleHint();
      } else if (matchesBinding(e, 'solitaire.undo')) {
        e.preventDefault();
        handleUndoRef.current();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleHint, won, autoPlaying]);

  // 사용자가 어떤 동작을 하면 힌트는 자동으로 해제
  function withClearHint<T extends unknown[]>(fn: (...args: T) => void) {
    return (...args: T) => {
      if (hint) clearHint();
      fn(...args);
    };
  }

  // 자동 완성 — 100ms 간격으로 한 수씩 진행. 더 둘 곳이 없거나 승리하면 정지.
  useEffect(() => {
    if (!autoPlaying) return;
    if (won) {
      setAutoPlaying(false);
      return;
    }
    const step = nextAutoStep(state);
    if (!step) {
      setAutoPlaying(false);
      return;
    }
    const id = window.setTimeout(() => {
      setState((prev) => {
        if (step.kind === 'draw') return drawFromStock(prev);
        return moveCard(prev, step.cardId, step.target);
      });
    }, 110);
    return () => window.clearTimeout(id);
  }, [autoPlaying, state, won]);

  const canAutoComplete = useMemo(
    () => !autoPlaying && isAutoCompletable(state),
    [autoPlaying, state],
  );

  function handleAutoComplete() {
    if (won) return;
    if (autoPlaying) {
      setAutoPlaying(false);
      return;
    }
    if (!canAutoComplete) return;
    clearHint();
    setHistory((h) => h.concat(state));
    setAutoPlaying(true);
  }

  // 승리 시 자동 API 보고
  useEffect(() => {
    if (!won || reported) return;
    setReported(true);
    playSfx('gameWin');
    completeSolitaireGame({
      difficulty: state.difficulty,
      won: true,
      moves: state.moves,
      duration_seconds: elapsedSeconds(state),
      is_daily: state.isDaily,
      daily_date: state.isDaily ? startOpts.dailyDate : undefined,
    })
      .then((resp) => {
        setWinResp(resp);
        // 응답에 새 stats 가 들어있으니 query cache 를 직접 갱신 + 무효화.
        // 이렇게 하면 사용자가 통계 탭으로 가도 즉시 최신 값이 보임.
        queryClient.setQueryData(['stats'], resp.stats);
        queryClient.invalidateQueries({ queryKey: ['stats'] });
        queryClient.invalidateQueries({ queryKey: ['daily-missions'] });
        queryClient.invalidateQueries({ queryKey: ['achievements'] });
        if (resp.progression) auth.updateProgression(resp.progression);
        if (resp.xp_reward) auth.reportReward(resp.xp_reward);
        if (resp.newly_unlocked) auth.reportUnlocks(resp.newly_unlocked);
      })
      .catch((err) => setReportError(err?.message ?? '결과 저장에 실패했습니다.'));
  }, [won, reported, state, startOpts.dailyDate, queryClient, auth]);

  function push(next: GameState) {
    setHistory((h) => h.concat(state));
    setState(next);
  }

  const handleStockClick = withClearHint(() => push(drawFromStock(state)));

  // 드래그 중인 카드 ID (데스크탑 드래그) + 선택된 카드 ID (모바일 탭).
  // HTML5 drag&drop 은 모바일에서 작동 안 하므로, 모바일에서는 카드 탭으로 선택 →
  // 가능한 drop zone 탭으로 이동하는 패턴을 함께 지원한다.
  const [draggingCardId, setDraggingCardId] = useState<string | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);

  // valid-target 시각 표시 + drop 시 사용할 카드 ID — 드래그 중이거나 선택 중인 것.
  const activeCardId = draggingCardId ?? selectedCardId;

  function handleDragStart(e: React.DragEvent, cardId: string) {
    e.dataTransfer.setData('text/card-id', cardId);
    e.dataTransfer.effectAllowed = 'move';
    setDraggingCardId(cardId);
    setSelectedCardId(null); // 드래그 시작하면 탭-선택은 해제
  }

  function handleDragEnd() {
    setDraggingCardId(null);
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  }

  const handleDrop = (e: React.DragEvent, target: PileId) => {
    e.preventDefault();
    setDraggingCardId(null);
    const cardId = e.dataTransfer.getData('text/card-id') || draggingCardId || '';
    if (!cardId) return;
    const next = moveCard(state, cardId, target);
    if (next !== state) {
      // 성공적인 이동만 힌트 해제 — 잘못 드롭한 경우엔 힌트 유지.
      if (hint) clearHint();
      push(next);
    }
  };

  // 모바일 — drop zone (foundation/tableau) 탭. 선택된 카드가 있으면 이동.
  const handleDropZoneClick = (target: PileId) => {
    if (!selectedCardId) return;
    const next = moveCard(state, selectedCardId, target);
    setSelectedCardId(null);
    if (next !== state) {
      if (hint) clearHint();
      push(next);
    }
  };

  // 카드 탭(클릭) — 모바일/데스크탑 공통. 데스크탑에서 드래그가 우선이지만,
  // 짧은 탭이면 선택/해제 토글로 동작.
  const handleCardTap = withClearHint((cardId: string) => {
    if (selectedCardId === cardId) {
      // 같은 카드 다시 탭 — 선택 해제
      setSelectedCardId(null);
      return;
    }
    if (selectedCardId) {
      // 다른 카드가 선택된 상태에서 새 카드 탭 → 그 카드 위치(pile) 를 target 으로.
      const located = findCard(state, cardId);
      if (located) {
        const next = moveCard(state, selectedCardId, located.pile);
        if (next !== state) {
          push(next);
          setSelectedCardId(null);
          return;
        }
      }
    }
    // 이동 못 했거나 첫 탭 — 선택
    setSelectedCardId(cardId);
  });

  // 드래그 중인 / 선택된 카드가 이 pile 로 갈 수 있는지 (시각 표시용)
  function isValidDropTarget(target: PileId): boolean {
    if (!activeCardId) return false;
    const next = moveCard(state, activeCardId, target);
    return next !== state;
  }

  /** 탭으로 카드를 선택한 상태(모바일 패턴) — 드래그 중이 아닐 때만 true.
   *  드래그 중에는 hint 표시 안 함 (이전 사용자 요청). 탭 선택 시에는 어디로 갈 수
   *  있는지 모르므로 시각 표시가 필요. */
  const isTapTargetMode = !!selectedCardId && !draggingCardId;

  const handleDoubleClick = withClearHint((cardId: string) => {
    const target = autoFoundationTarget(state, cardId);
    if (!target) return;
    const next = moveCard(state, cardId, target);
    if (next !== state) push(next);
  });

  function handleNewGame() {
    clearHint();
    setAutoPlaying(false);
    setHistory([]);
    setReported(false);
    setWinResp(null);
    setReportError(null);
    setTokens({ peek: 1, autoFnd: 1, hintRun: 1 });
    setPeekActive(false);
    setState(
      newGame({
        difficulty: startOpts.difficulty,
        isDaily: !!startOpts.isDaily,
        seed: startOpts.seed,
        drawCount: startOpts.drawCount,
      }),
    );
  }

  function usePeek() {
    if (tokens.peek <= 0 || won) return;
    setTokens((t) => ({ ...t, peek: t.peek - 1 }));
    setPeekActive(true);
  }
  function useAutoFnd() {
    if (tokens.autoFnd <= 0 || won) return;
    setTokens((t) => ({ ...t, autoFnd: t.autoFnd - 1 }));
    // 한 번에 가능한 모든 foundation 이동 — autoPlaying 토글
    setHistory((h) => h.concat(state));
    setAutoPlaying(true);
  }
  function useHintRun() {
    if (tokens.hintRun <= 0 || won) return;
    const result = findHint(state);
    if (result.kind === 'none') return;
    setTokens((t) => ({ ...t, hintRun: t.hintRun - 1 }));
    if (result.kind === 'stock') {
      push(drawFromStock(state));
    } else if (result.kind === 'move') {
      push(moveCard(state, result.sourceCardId, result.target));
    }
  }

  function handleUndo() {
    if (!history.length || autoPlaying) return;
    clearHint();
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setState(prev);
  }
  handleUndoRef.current = handleUndo;

  function isHighlightedTarget(target: PileId): boolean {
    if (!highlightedTarget) return false;
    if (highlightedTarget.kind !== target.kind) return false;
    if ('index' in highlightedTarget && 'index' in target) {
      return highlightedTarget.index === target.index;
    }
    return true;
  }

  const recycleLabel = state.recyclesLeft === Infinity ? '∞' : `${state.recyclesLeft}회 남음`;

  return (
    <div className="ds-page">
      <div ref={wrapperRef} className="ds-page__inner" style={{ maxWidth: wrapperMax }}>
        <PageHeader
          eyebrow={state.isDaily ? '일일 챌린지' : '진행 중'}
          title={`${diffInfo.name} 게임`}
          actions={
            <>
              {/* 핵심 액션 먼저 — 모바일 가로 스크롤 헤더에서 좌측 우선 노출 */}
              <Button
                variant="secondary"
                onClick={handleUndo}
                disabled={!history.length || won || autoPlaying}
                title="단축키: R"
              >
                되돌리기 (R)
              </Button>
              <Button
                variant="secondary"
                onClick={handleHint}
                disabled={won || autoPlaying}
                title="단축키: H"
              >
                힌트 (H)
              </Button>
              {(canAutoComplete || autoPlaying) && (
                <Button
                  variant="primary"
                  onClick={handleAutoComplete}
                  disabled={won}
                  aria-label={autoPlaying ? '자동 완성 정지' : '자동 완성 시작'}
                >
                  {autoPlaying ? (
                    '정지'
                  ) : (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <HiOutlineSparkles size={14} /> 자동 완성
                    </span>
                  )}
                </Button>
              )}
              <Button variant="secondary" onClick={handleNewGame}>
                다시 시작
              </Button>
              <Button variant="primary" onClick={onEndGame}>
                그만두기
              </Button>
              {/* 토큰 기반 보조 액션 — 자주 안 쓰니 뒤에 (스크롤 끝쪽) */}
              <Button
                variant="secondary"
                onClick={usePeek}
                disabled={won || autoPlaying || tokens.peek <= 0}
                title="스톡 다음 3장 미리보기 (게임당 1회)"
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <HiOutlineEye size={14} /> 미리보기 ({tokens.peek})
                </span>
              </Button>
              <Button
                variant="secondary"
                onClick={useHintRun}
                disabled={won || autoPlaying || tokens.hintRun <= 0}
                title="힌트의 수를 자동으로 둠 (게임당 1회)"
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <HiOutlineLightBulb size={14} /> 힌트 실행 ({tokens.hintRun})
                </span>
              </Button>
              <Button
                variant="secondary"
                onClick={useAutoFnd}
                disabled={won || autoPlaying || tokens.autoFnd <= 0 || !canAutoComplete}
                title="가능한 모든 카드를 foundation 으로 (게임당 1회)"
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <HiOutlineBolt size={14} /> 자동완성 ({tokens.autoFnd})
                </span>
              </Button>
            </>
          }
        />

        {/* 자동 완성 안내 배너 — 면업 완료된 시점부터 노출 */}
        {canAutoComplete && !autoPlaying && (
          <div
            className="ds-caption mb-4 p-3"
            style={{
              background: 'var(--color-canvas-elevated)',
              borderLeft: '3px solid var(--color-primary)',
              color: 'var(--color-ink-on-canvas)',
            }}
          >
            모든 카드가 열렸어요. <strong>✨ 자동 완성</strong> 으로 나머지를 한 번에 정리할 수
            있습니다.
          </div>
        )}
        {autoPlaying && (
          <div
            className="ds-caption mb-4 p-3"
            style={{
              background: 'var(--color-canvas-elevated)',
              borderLeft: '3px solid var(--color-primary)',
              color: 'var(--color-ink-on-canvas)',
            }}
          >
            자동 완성 중… 정지하려면 다시 버튼을 누르세요.
          </div>
        )}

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
          <StatusItem label={`Draw ${state.drawCount}`} value={`순환 ${recycleLabel}`} />
          {state.isDaily && (
            <span
              className="ds-badge"
              style={{ marginLeft: 'auto', background: 'var(--color-primary)' }}
            >
              일일 챌린지
            </span>
          )}
        </div>

        {hintMessage && (
          <div
            className="ds-caption mb-4 p-3"
            style={{
              background: 'var(--color-canvas-elevated)',
              borderLeft: '3px solid var(--color-primary)',
              color: 'var(--color-ink-on-canvas)',
            }}
          >
            {hintMessage}
          </div>
        )}

        <div className="relative" style={{ width: boardWidth }}>
          {/* Top row */}
          <div className="flex mb-6" style={{ gap: colGap }}>
            <div style={{ position: 'relative' }}>
              <PileSlot
                width={cardW}
                height={cardH}
                clickable
                onClick={handleStockClick}
                ariaLabel="스톡"
                highlighted={highlightedStock}
              >
                {state.stock.length > 0 ? (
                  <CardBack
                    width={cardW}
                    height={cardH}
                    back={design.back}
                    highlighted={highlightedStock}
                  />
                ) : (
                  <div className="ds-pile-slot__stock-icon">{state.recyclesLeft > 0 ? '↻' : '×'}</div>
                )}
              </PileSlot>
              {peekActive && state.stock.length > 0 && (
                <div className="ds-peek-popup">
                  <div className="ds-eyebrow" style={{ marginBottom: 6 }}>다음 카드</div>
                  <div className="flex gap-1">
                    {state.stock.slice(-3).reverse().map((c) => (
                      <div
                        key={c.id}
                        className="ds-peek-card"
                        style={{ color: c.suit === 'hearts' || c.suit === 'diamonds' ? '#dc2626' : '#0c0a1a' }}
                      >
                        <span>{rankLabel(c.rank)}</span>
                        <span>{suitLabel(c.suit)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <PileSlot width={cardW} height={cardH} ariaLabel="웨이스트">
              {state.waste.length > 0 && (
                <CardView
                  card={state.waste[state.waste.length - 1]}
                  design={design}
                  cardW={cardW}
                  draggable
                  onDragStart={handleDragStart}
                  onDragEnd={handleDragEnd}
                  onClick={handleCardTap}
                  onDoubleClick={handleDoubleClick}
                  highlighted={
                    highlightedCardId === state.waste[state.waste.length - 1].id ||
                    selectedCardId === state.waste[state.waste.length - 1].id
                  }
                />
              )}
            </PileSlot>

            <div style={{ width: cardW }} />

            {[0, 1, 2, 3].map((i) => {
              const target: PileId = {
                kind: 'foundation',
                index: i as 0 | 1 | 2 | 3,
              };
              const pile = state.foundations[i];
              const top = pile[pile.length - 1];
              const validFnd = isValidDropTarget(target);
              return (
                <div
                  key={i}
                  ref={(el) => {
                    foundationRefs.current[i] = el;
                  }}
                  className={[
                    won ? 'ds-foundation--win' : '',
                    'ds-drop-zone',
                    validFnd ? 'ds-drop-zone--valid' : '',
                    validFnd && isTapTargetMode ? 'ds-drop-zone--tap-target' : '',
                  ].filter(Boolean).join(' ')}
                  style={{ animationDelay: won ? `${i * 80}ms` : undefined }}
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, target)}
                  onClick={() => handleDropZoneClick(target)}
                >
                  <PileSlot
                    width={cardW}
                    height={cardH}
                    highlighted={isHighlightedTarget(target)}
                  >
                    {top ? (
                      <CardView
                        card={top}
                        design={design}
                        cardW={cardW}
                        draggable
                        onDragStart={handleDragStart}
                        onDragEnd={handleDragEnd}
                        onClick={handleCardTap}
                        onDoubleClick={handleDoubleClick}
                        highlighted={highlightedCardId === top.id || selectedCardId === top.id}
                      />
                    ) : (
                      <div className="ds-pile-slot__label">A</div>
                    )}
                  </PileSlot>
                </div>
              );
            })}
          </div>

          {/* Tableau */}
          <div className="flex" style={{ gap: colGap }}>
            {state.tableau.map((col, i) => {
              const target: PileId = {
                kind: 'tableau',
                index: i as 0 | 1 | 2 | 3 | 4 | 5 | 6,
              };
              let offset = 0;
              // 각 컬럼은 항상 동일한 고정 높이를 차지. 내부 PileSlot 은
              // 빈 슬롯 표시용으로 한 장 크기만 유지하고, 쌓인 카드들은
              // 그 위에 absolute 로 흘러내림.
              const validDrop = isValidDropTarget(target);
              return (
                <div
                  key={i}
                  className={`ds-drop-zone${validDrop ? ' ds-drop-zone--valid' : ''}${
                    validDrop && isTapTargetMode ? ' ds-drop-zone--tap-target' : ''
                  }`}
                  style={{ width: cardW, height: tableauHeight, position: 'relative' }}
                  // 컬럼 전체를 drop 가능 영역으로 — 카드 쌓인 가장 아래쪽에 떨어뜨려도 인식
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, target)}
                  // 빈 컬럼에 click → 선택된 카드 이동.
                  // 카드 있는 컬럼은 onClick 이 자식 카드에서 처리.
                  onClick={(e) => {
                    if (e.target === e.currentTarget && col.length === 0) {
                      handleDropZoneClick(target);
                    }
                  }}
                >
                  <PileSlot
                    width={cardW}
                    height={cardH}
                    hideBorder={col.length > 0}
                    highlighted={col.length === 0 && isHighlightedTarget(target)}
                  >
                    {col.map((card, idx) => {
                      const top = offset;
                      if (idx < col.length - 1) {
                        offset += card.faceUp ? upOffset : downOffset;
                      }
                      // 비어 있지 않은 컬럼의 강조 표시 — 마지막 카드 위에 outline.
                      // substack 하이라이트 (source + 아래 카드들) 와 겹치지 않게 분리.
                      const isInHintSubstack = highlightedSubstack.has(card.id);
                      const isTopHighlighted =
                        idx === col.length - 1 &&
                        col.length > 0 &&
                        isHighlightedTarget(target) &&
                        !isInHintSubstack;
                      return (
                        <CardView
                          key={card.id}
                          card={card}
                          design={design}
                          cardW={cardW}
                          stackOffset={top}
                          draggable={card.faceUp}
                          onDragStart={handleDragStart}
                          onDragEnd={handleDragEnd}
                          onClick={card.faceUp ? handleCardTap : undefined}
                          onDoubleClick={handleDoubleClick}
                          highlighted={
                            isInHintSubstack ||
                            isTopHighlighted ||
                            selectedCardId === card.id
                          }
                        />
                      );
                    })}
                  </PileSlot>
                </div>
              );
            })}
          </div>

          {won && (
            <WinOverlay
              onPlayAgain={handleNewGame}
              newlyUnlocked={winResp?.newly_unlocked.map((a) => a.name) ?? []}
              durationSeconds={elapsedSeconds(state)}
              moves={state.moves}
              error={reportError}
            />
          )}
        </div>

        <p className="ds-caption" style={{ marginTop: 24 }}>
          스톡을 클릭해서 카드를 뽑습니다. 카드를 드래그해 이동하고, 더블클릭하면 파운데이션으로
          보냅니다. 단축키: <strong>H</strong> 힌트, <strong>R</strong> 되돌리기.
        </p>
      </div>
    </div>
  );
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
