import type { ReactNode } from 'react';

type Props = {
  selected: boolean;
  onSelect: () => void;
  preview: ReactNode;
  eyebrow: string;
  title: string;
  tagline: string;
  /** Override the selected border / badge color. */
  accent?: string;
  /** 잠겨있으면 선택 비활성 + 자물쇠 오버레이. */
  locked?: boolean;
  /** 잠금 시 표시할 라벨 (예: "🔒 300 코인" / "상점에서 구매"). */
  lockedLabel?: string;
  /** 잠금 상태에서 클릭 시 — 상점 페이지로 이동 등. */
  onLockedClick?: () => void;
};

export function ChoiceCard({
  selected,
  onSelect,
  preview,
  eyebrow,
  title,
  tagline,
  accent,
  locked,
  lockedLabel,
  onLockedClick,
}: Props) {
  const accentStyle = accent && selected ? { borderColor: accent } : undefined;
  const badgeStyle = accent ? { background: accent } : undefined;

  return (
    <button
      type="button"
      onClick={locked ? onLockedClick : onSelect}
      className={`ds-choice-card ${selected ? 'ds-choice-card--selected' : ''} ${
        locked ? 'ds-choice-card--locked' : ''
      }`.trim()}
      style={accentStyle}
      aria-disabled={locked && !onLockedClick ? true : undefined}
      title={locked ? (lockedLabel ?? '잠김 — 상점에서 구매') : undefined}
    >
      {selected && (
        <span className="ds-choice-card__badge" style={badgeStyle}>
          선택됨
        </span>
      )}
      {locked && (
        <span className="ds-choice-card__lock">
          <span aria-hidden style={{ fontSize: 20 }}>🔒</span>
          <span style={{ fontSize: 11, fontWeight: 600, marginTop: 4 }}>
            {lockedLabel ?? '상점에서 잠금해제'}
          </span>
        </span>
      )}
      <div className="ds-choice-card__preview">{preview}</div>
      <div className="ds-eyebrow">{eyebrow}</div>
      <div className="ds-choice-card__title">{title}</div>
      <div className="ds-caption" style={{ minHeight: 32 }}>
        {tagline}
      </div>
    </button>
  );
}
