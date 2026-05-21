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
};

export function ChoiceCard({
  selected,
  onSelect,
  preview,
  eyebrow,
  title,
  tagline,
  accent,
}: Props) {
  const accentStyle = accent && selected ? { borderColor: accent } : undefined;
  const badgeStyle = accent ? { background: accent } : undefined;

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`ds-choice-card ${selected ? 'ds-choice-card--selected' : ''}`.trim()}
      style={accentStyle}
    >
      {selected && (
        <span className="ds-choice-card__badge" style={badgeStyle}>
          선택됨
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
