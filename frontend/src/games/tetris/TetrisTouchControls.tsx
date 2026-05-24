/**
 * 테트리스 모바일 터치 컨트롤 — D-pad + 회전 + 하드드롭 + 홀드.
 *
 * 데스크탑(> 1024px) 에서는 자동 숨김 (키보드가 1차). 작은 화면 + 터치 디바이스에선 표시.
 * 각 버튼은 pointerdown 시 즉시 액션 발사 + auto-repeat (왼/오/아래 만) 으로 길게 눌러 연속 이동.
 */
import { useEffect, useRef, useState } from 'react';

type Props = {
  onLeft: () => void;
  onRight: () => void;
  onSoftDrop: () => void;
  onHardDrop: () => void;
  onRotateCW: () => void;
  onRotateCCW: () => void;
  onHold: () => void;
  disabled?: boolean;
};

/** 가장 흔한 모바일 화면 폭 기준 + 터치 능력 감지. */
function useShouldShow(): boolean {
  const [show, setShow] = useState(false);
  useEffect(() => {
    function check() {
      const small = window.innerWidth <= 1024;
      const touch = 'ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0;
      setShow(small && touch);
    }
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);
  return show;
}

export function TetrisTouchControls(props: Props) {
  const show = useShouldShow();
  if (!show) return null;
  return (
    <div className="ds-tetris-touch">
      {/* 왼쪽: D-pad — 왼/아래/오른 */}
      <div className="ds-tetris-touch__dpad">
        <RepeatButton
          label="←"
          ariaLabel="왼쪽"
          onAction={props.onLeft}
          disabled={props.disabled}
          big
        />
        <RepeatButton
          label="↓"
          ariaLabel="소프트 드롭"
          onAction={props.onSoftDrop}
          disabled={props.disabled}
          big
        />
        <RepeatButton
          label="→"
          ariaLabel="오른쪽"
          onAction={props.onRight}
          disabled={props.disabled}
          big
        />
      </div>

      {/* 오른쪽: 회전 / 하드드롭 / 홀드 */}
      <div className="ds-tetris-touch__actions">
        <div style={{ display: 'flex', gap: 8 }}>
          <TapButton label="⟲" ariaLabel="반시계 회전" onAction={props.onRotateCCW} disabled={props.disabled} />
          <TapButton label="⟳" ariaLabel="시계 회전" onAction={props.onRotateCW} disabled={props.disabled} />
        </div>
        <TapButton
          label="HOLD"
          ariaLabel="홀드"
          onAction={props.onHold}
          disabled={props.disabled}
          variant="ghost"
        />
        <TapButton
          label="DROP ⬇⬇"
          ariaLabel="하드 드롭"
          onAction={props.onHardDrop}
          disabled={props.disabled}
          variant="accent"
        />
      </div>
    </div>
  );
}

/** auto-repeat 버튼 (이동/소프트드롭 처럼 길게 누름이 자연스러운 입력). */
function RepeatButton({
  label,
  ariaLabel,
  onAction,
  disabled,
  big,
}: {
  label: string;
  ariaLabel: string;
  onAction: () => void;
  disabled?: boolean;
  big?: boolean;
}) {
  const heldRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  function cancel() {
    heldRef.current = false;
    if (timerRef.current != null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }
  function start(e: React.PointerEvent) {
    if (disabled) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    onAction();
    heldRef.current = true;
    // 첫 액션 후 150ms 대기 → 60ms 마다 repeat
    window.setTimeout(() => {
      if (!heldRef.current) return;
      timerRef.current = window.setInterval(() => {
        if (heldRef.current) onAction();
      }, 60);
    }, 150);
  }
  function end(e: React.PointerEvent) {
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
    cancel();
  }
  useEffect(() => () => cancel(), []);

  return (
    <button
      type="button"
      className={`ds-tetris-touch__btn${big ? ' ds-tetris-touch__btn--big' : ''}`}
      onPointerDown={start}
      onPointerUp={end}
      onPointerCancel={end}
      onPointerLeave={end}
      disabled={disabled}
      aria-label={ariaLabel}
    >
      {label}
    </button>
  );
}

/** 단발 탭 버튼 (회전/홀드/하드드롭). */
function TapButton({
  label,
  ariaLabel,
  onAction,
  disabled,
  variant,
}: {
  label: string;
  ariaLabel: string;
  onAction: () => void;
  disabled?: boolean;
  variant?: 'ghost' | 'accent';
}) {
  function handle(e: React.PointerEvent) {
    if (disabled) return;
    e.preventDefault();
    onAction();
  }
  return (
    <button
      type="button"
      className={
        `ds-tetris-touch__btn` +
        (variant === 'ghost' ? ' ds-tetris-touch__btn--ghost' : '') +
        (variant === 'accent' ? ' ds-tetris-touch__btn--accent' : '')
      }
      onPointerDown={handle}
      disabled={disabled}
      aria-label={ariaLabel}
    >
      {label}
    </button>
  );
}
