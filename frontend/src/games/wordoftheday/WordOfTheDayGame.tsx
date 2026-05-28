/**
 * "오늘의 단어" — 의미 유사도 기반 한국어 단어 추측 게임.
 *
 * 규칙:
 *  - 매일 비밀 단어 1개 (서버가 결정, 모든 사용자 동일).
 *  - 사용자가 단어를 추측 → 비밀 단어와의 의미 유사도 + 순위 반환.
 *  - 정답 맞출 때까지 무제한 추측.
 *  - 사전에 없는 단어는 거부 (어휘 2만).
 *
 * 클라이언트 상태:
 *  - 추측 이력은 localStorage 에 보관 (날짜 키) — 새로고침해도 유지.
 *  - 정답 맞춘 후 give-up 으로 단어 공개 가능 (포기 또는 결과 확인용).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '../../shared/components/Button';
import { PageHeader } from '../../shared/components/PageHeader';
import { Eyebrow } from '../../shared/components/Badge';
import {
  fetchHints,
  fetchGiveUp,
  fetchNearest,
  fetchToday,
  postGuess,
  type GuessResult,
  type Hint,
  type NearestWord,
} from './api';
import { triggerFx } from '../../shared/fx/effectsBus';
import { playSfx } from '../../shared/fx/sound';
import { apiRequest } from '../../shared/api/client';
import type { GameCompleteResponse } from '../../shared/api/games';

type Props = {
  onEndGame: () => void;
};

type StoredGuess = GuessResult & { order: number };

const LS_PREFIX = 'word-of-day:';

function loadGuesses(date: string): StoredGuess[] {
  try {
    const raw = localStorage.getItem(LS_PREFIX + date);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as StoredGuess[];
  } catch {
    return [];
  }
}

function saveGuesses(date: string, guesses: StoredGuess[]): void {
  try {
    localStorage.setItem(LS_PREFIX + date, JSON.stringify(guesses));
  } catch {
    // localStorage 가득 참 등 — 무시.
  }
}

// 유사도 → -100 ~ +100 정수 점수 (실제 꼬맨틀과 동일, 음수도 표시).
function toScore(sim: number): number {
  return Math.round(sim * 100);
}

// 유사도 → 색상 (음수=차가운 파랑, +100=뜨거운 빨강).
function tempColor(sim: number): string {
  const s = Math.max(0, Math.min(1, sim)); // 색은 0~1 구간만 매핑 (음수는 가장 차갑게)
  // HSL: 220 (차가운 파랑) → 0 (빨강)
  const hue = 220 - s * 220;
  const sat = 30 + s * 60;
  const light = 38 + s * 18;
  return `hsl(${hue}, ${sat}%, ${light}%)`;
}

// 유사도 막대 너비 (%) — 음수는 0, 양수는 비례.
function barWidthFor(sim: number): number {
  return Math.max(0, Math.min(100, Math.round(sim * 100)));
}

export function WordOfTheDayGame({ onEndGame }: Props) {
  const [todayDate, setTodayDate] = useState<string | null>(null);
  const [vocabSize, setVocabSize] = useState<number>(0);
  const [guesses, setGuesses] = useState<StoredGuess[]>([]);
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [revealedWord, setRevealedWord] = useState<string | null>(null);
  const [nearest, setNearest] = useState<NearestWord[] | null>(null);
  const [hints, setHints] = useState<Hint[] | null>(null);
  const [hintsOpen, setHintsOpen] = useState(false);
  const [hintsLoading, setHintsLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastGuessOrder = useRef(0);
  const completionReported = useRef(false);
  const startedAt = useRef<number>(Date.now());
  const queryClient = useQueryClient();

  // 초기 로딩 — 오늘 날짜 + 기존 추측 복원.
  useEffect(() => {
    let cancelled = false;
    fetchToday()
      .then((info) => {
        if (cancelled) return;
        setTodayDate(info.date);
        setVocabSize(info.vocab_size);
        const prev = loadGuesses(info.date);
        setGuesses(prev);
        lastGuessOrder.current = prev.reduce((m, g) => Math.max(m, g.order), 0);
        // localStorage 에 이미 승리 기록이 있으면 서버 보고 중복 방지.
        if (prev.some((g) => g.is_correct)) {
          completionReported.current = true;
          // 정답 드러내기 — 마지막에 맞춘 단어.
          const winner = prev.find((g) => g.is_correct);
          if (winner) setRevealedWord(winner.word);
        }
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message || '서버 연결 실패');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 추측 후 자동 저장.
  useEffect(() => {
    if (!todayDate) return;
    saveGuesses(todayDate, guesses);
  }, [todayDate, guesses]);

  // 게임 종료(정답/포기 → revealedWord 설정) 시 가장 가까운 10개 단어 로드.
  useEffect(() => {
    if (!revealedWord || !todayDate || nearest) return;
    let cancelled = false;
    fetchNearest(todayDate)
      .then((r) => {
        if (!cancelled) setNearest(r.words);
      })
      .catch(() => {
        // 실패해도 게임엔 영향 없음.
      });
    return () => {
      cancelled = true;
    };
  }, [revealedWord, todayDate, nearest]);

  // 추측이 추가되거나 제출이 끝날 때마다 입력창에 자동 포커스 →
  // 사용자가 클릭하지 않아도 바로 다음 단어 입력 가능.
  // (Enter 키로 form submit 시 button 으로 포커스가 옮겨가는 브라우저 동작 방어)
  useEffect(() => {
    if (!todayDate || submitting) return;
    // RAF 로 layout 후 안전하게 focus.
    const raf = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, [guesses.length, submitting, todayDate]);

  const isWon = guesses.some((g) => g.is_correct);

  // 정렬된 추측 — 유사도 내림차순 + 마지막 추측 표시.
  const sortedGuesses = useMemo(() => {
    return [...guesses].sort((a, b) => b.similarity - a.similarity);
  }, [guesses]);

  const lastGuess = useMemo(() => {
    if (guesses.length === 0) return null;
    return guesses[guesses.length - 1];
  }, [guesses]);

  const handleSubmit = useCallback(
    async (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      const word = input.trim();
      // 정답을 맞힌 뒤에도 계속 추측 가능 (실제 꼬맨틀과 동일) — isWon 가드 제거.
      if (!word || !todayDate || submitting) return;

      // 이미 시도한 단어면 그 자리로 스크롤 + 강조 — 새 요청 X.
      const existing = guesses.find((g) => g.word === word);
      if (existing) {
        setError(`'${word}' 은(는) 이미 시도한 단어입니다.`);
        setTimeout(() => setError(null), 2000);
        setInput('');
        return;
      }

      setSubmitting(true);
      setError(null);
      try {
        const result = await postGuess(word, todayDate);
        lastGuessOrder.current += 1;
        const stored: StoredGuess = { ...result, order: lastGuessOrder.current };
        setGuesses((prev) => [...prev, stored]);
        setInput('');

        if (result.is_correct) {
          playSfx('gameWin');
          triggerFx('sparkle', { color: '#facc15', count: 18 });
          triggerFx('floatText', { text: '정답!', color: '#facc15' });
          setRevealedWord(result.word);
          // 서버에 완료 보고 — 통계 / 도전과제 / 미션 / 리더보드 / XP 한꺼번에 처리.
          // 게스트면 mock 응답 (저장 안 됨), 게스트 모드 처리는 client 가 알아서.
          // 중복 호출 방지 — completionReported ref 로 한 게임당 1회만.
          if (!completionReported.current && todayDate) {
            completionReported.current = true;
            const elapsedSec = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
            const guessCount = guesses.length + 1; // 이번 guess 포함
            apiRequest<GameCompleteResponse>('/api/games/complete', {
              method: 'POST',
              body: {
                game_type: 'wordoftheday',
                won: true,
                moves: guessCount,
                duration_seconds: elapsedSec,
                is_daily: true,
                daily_date: todayDate,
              },
              queueIfOffline: true,
            })
              .then(() => {
                // 통계 + 미션 진행도 즉시 갱신.
                queryClient.invalidateQueries({ queryKey: ['stats'] });
                queryClient.invalidateQueries({ queryKey: ['daily-missions'] });
                queryClient.invalidateQueries({ queryKey: ['achievements'] });
              })
              .catch(() => {
                // 보고 실패는 게임에 영향 없음 — 다음 진입 시 다시 시도되지 않음
                // (게임은 클라이언트 localStorage 기반). 큐잉으로 충분.
              });
          }
        } else if (result.rank !== null && result.rank <= 10) {
          playSfx('foundation');
          triggerFx('floatText', { text: `${result.rank}위!`, color: '#fb923c' });
        } else if (result.rank !== null) {
          playSfx('itemGet');
        } else {
          playSfx('click');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '추측 실패';
        setError(msg);
        // 사전에 없는 단어 등 검증 실패는 input 을 비워 다음 단어를 바로 입력하게.
        // (네트워크 오류여도 같은 단어 재시도하는 경우는 드물어서 일관되게 클리어.)
        setInput('');
        // 에러 메시지는 3초 후 자동 해제.
        window.setTimeout(() => setError(null), 3000);
      } finally {
        setSubmitting(false);
        // 포커스 복원은 useEffect 가 guesses.length/submitting 변화 시 처리.
      }
    },
    [input, todayDate, submitting, isWon, guesses],
  );

  const handleGiveUp = useCallback(async () => {
    if (!todayDate) return;
    if (!window.confirm('포기하시겠습니까? 정답이 공개됩니다.')) return;
    try {
      const { word } = await fetchGiveUp(todayDate);
      setRevealedWord(word);
    } catch (e) {
      setError(e instanceof Error ? e.message : '실패');
    }
  }, [todayDate]);

  const handleShowHints = useCallback(async () => {
    if (!todayDate) return;
    if (hints) {
      setHintsOpen((v) => !v);
      return;
    }
    setHintsLoading(true);
    try {
      const r = await fetchHints(todayDate);
      setHints(r.hints);
      setHintsOpen(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : '힌트 실패');
    } finally {
      setHintsLoading(false);
    }
  }, [todayDate, hints]);

  const handleReset = useCallback(() => {
    if (!todayDate) return;
    if (!window.confirm('오늘의 추측 기록을 모두 지우시겠습니까?')) return;
    setGuesses([]);
    setRevealedWord(null);
    localStorage.removeItem(LS_PREFIX + todayDate);
    lastGuessOrder.current = 0;
  }, [todayDate]);

  return (
    <div className="ds-page">
      <div className="ds-page__inner" style={{ maxWidth: 760 }}>
        <PageHeader
          eyebrow={todayDate ? `${todayDate}` : ''}
          title="오늘의 단어"
          actions={
            <>
              <Button variant="secondary" onClick={handleShowHints} disabled={hintsLoading || !todayDate}>
                {hintsLoading ? '...' : hintsOpen && hints ? '힌트 접기' : '💡 힌트'}
              </Button>
              <Button variant="secondary" onClick={onEndGame}>
                나가기
              </Button>
            </>
          }
        />

        <p className="ds-caption mb-4">
          매일 새로운 단어가 선정됩니다 (한국 시간 자정 교체). 비밀 단어와 의미가 가까운 단어를
          추측해 정답을 맞춰보세요. 유사도 -100 ~ +100 (의미가 가까울수록 높음) + 가장 가까운
          1,000 단어 안에 들면 순위가 표시됩니다. 정답을 맞힌 뒤에도 계속 추측할 수 있어요.
          어휘 {vocabSize ? vocabSize.toLocaleString() : '—'} 개.
        </p>

        {hintsOpen && hints && (
          <div
            className="p-3 mb-4"
            style={{
              background: 'var(--color-canvas-elevated)',
              border: '1px solid var(--color-hairline)',
            }}
          >
            <Eyebrow>유사도 기준선</Eyebrow>
            <div className="ds-caption mt-2 mb-2">
              "정답에 N번째로 가까운 단어"의 유사도 — 이 값보다 높으면 그 안에 들어옵니다.
            </div>
            <div className="flex flex-wrap gap-3">
              {hints.map((h) => (
                <div key={h.rank} className="flex flex-col items-center px-2">
                  <span className="ds-caption" style={{ opacity: 0.7 }}>
                    {h.rank}위
                  </span>
                  <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, color: tempColor(h.similarity) }}>
                    {toScore(h.similarity)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {revealedWord && (
          <div
            className="p-4 mb-4 text-center"
            style={{
              background: isWon ? 'var(--color-primary)' : 'var(--color-canvas-elevated)',
              color: isWon ? '#fff' : 'var(--color-body)',
              border: '1px solid var(--color-hairline)',
            }}
          >
            <Eyebrow style={{ color: isWon ? '#fff' : 'var(--color-body-muted)', opacity: 0.85 }}>
              {isWon ? '🎉 정답!' : '오늘의 단어'}
            </Eyebrow>
            <div className="ds-display-sm mt-1" style={{ fontWeight: 700 }}>
              {revealedWord}
            </div>
            {isWon && (
              <div className="ds-caption mt-2" style={{ color: '#fff', opacity: 0.85 }}>
                총 {guesses.length}번 추측에 맞히셨습니다.
              </div>
            )}
          </div>
        )}

        {/* 게임 종료 후 — 정답에 가장 가까운 10개 단어 공개. */}
        {revealedWord && nearest && nearest.length > 0 && (
          <div
            className="p-3 mb-4"
            style={{
              background: 'var(--color-canvas-elevated)',
              border: '1px solid var(--color-hairline)',
            }}
          >
            <Eyebrow>정답과 가장 가까운 단어 TOP 10</Eyebrow>
            <div className="ds-wod-list mt-2">
              {nearest.map((n) => {
                const score = toScore(n.similarity);
                const color = tempColor(n.similarity);
                const barWidth = barWidthFor(n.similarity);
                const isAnswer = n.rank === 1;
                return (
                  <div
                    key={n.rank}
                    className="ds-wod-row"
                    style={{
                      borderColor: isAnswer ? 'var(--color-primary)' : 'var(--color-hairline)',
                      background: 'var(--color-canvas)',
                    }}
                  >
                    <span className="ds-wod-row__order">{n.rank}위</span>
                    <span
                      className="ds-wod-row__word"
                      style={{ color: isAnswer ? 'var(--color-primary)' : undefined }}
                    >
                      {n.word}
                      {isAnswer && ' ✓'}
                    </span>
                    <span className="ds-wod-row__score" style={{ color }}>
                      {score}
                    </span>
                    <span className="ds-wod-row__rank" />
                    <div className="ds-wod-row__bar" style={{ width: `${barWidth}%`, background: color }} />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 정답을 맞힌 뒤에도 입력창 유지 — 유사도 탐색용 (실제 꼬맨틀과 동일). */}
        <form onSubmit={handleSubmit} className="flex gap-2 mb-2">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={isWon ? '다른 단어로 유사도 더 살펴보기' : '단어 입력 (예: 학교)'}
            className="ds-input flex-1"
            autoFocus
            // 입력 가능 상태 유지 — disabled 면 focus 가 풀려서 다음 단어를
            // 바로 못 침. 제출 중에는 button 만 disabled.
            disabled={!todayDate}
            maxLength={20}
          />
          <Button variant="primary" disabled={!input.trim() || submitting || !todayDate}>
            {submitting ? '...' : '추측'}
          </Button>
        </form>

        {error && (
          <div className="ds-field-error mb-3" role="alert">
            {error}
          </div>
        )}

        {!isWon && guesses.length >= 10 && (
          <div className="flex gap-2 mb-4">
            <Button variant="secondary" onClick={handleGiveUp}>
              포기 (정답 공개)
            </Button>
            <Button variant="secondary" onClick={handleReset}>
              기록 초기화
            </Button>
          </div>
        )}

        {lastGuess && (
          <div
            className="p-3 mb-3"
            style={{
              background: 'var(--color-canvas-elevated)',
              border: `2px solid ${tempColor(lastGuess.similarity)}`,
            }}
          >
            <div className="ds-caption" style={{ opacity: 0.7 }}>
              마지막 추측
            </div>
            <GuessRow guess={lastGuess} highlight />
          </div>
        )}

        <div>
          <div className="ds-eyebrow mb-2 flex items-center justify-between">
            <span>추측 {guesses.length}개</span>
            <span style={{ opacity: 0.6, fontSize: 11 }}>유사도 내림차순</span>
          </div>
          {guesses.length === 0 ? (
            <div
              className="p-6 text-center ds-caption"
              style={{ background: 'var(--color-canvas-elevated)', border: '1px solid var(--color-hairline)' }}
            >
              아직 추측이 없습니다. 첫 단어를 입력해 보세요.
            </div>
          ) : (
            <div className="ds-wod-list">
              {sortedGuesses.map((g) => (
                <GuessRow key={`${g.word}-${g.order}`} guess={g} isLast={lastGuess?.word === g.word} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function GuessRow({
  guess,
  highlight,
  isLast,
}: {
  guess: StoredGuess;
  highlight?: boolean;
  isLast?: boolean;
}) {
  const score = toScore(guess.similarity);
  const color = tempColor(guess.similarity);
  const barWidth = barWidthFor(guess.similarity);
  return (
    <div
      className="ds-wod-row"
      style={{
        borderColor: isLast ? color : 'var(--color-hairline)',
        background: highlight ? 'transparent' : 'var(--color-canvas-elevated)',
      }}
    >
      <span className="ds-wod-row__order">#{guess.order}</span>
      <span className="ds-wod-row__word" style={{ color: guess.is_correct ? 'var(--color-primary)' : undefined }}>
        {guess.word}
        {guess.is_correct && ' ✓'}
      </span>
      <span className="ds-wod-row__score" style={{ color }}>
        {score}
      </span>
      <span className="ds-wod-row__rank">
        {guess.rank !== null ? `${guess.rank}위` : '-'}
      </span>
      <div
        className="ds-wod-row__bar"
        style={{
          width: `${barWidth}%`,
          background: color,
        }}
      />
    </div>
  );
}
