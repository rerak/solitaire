import type { DragEvent, ReactNode } from 'react';

type Props = {
  width: number;
  height: number;
  clickable?: boolean;
  hideBorder?: boolean;
  highlighted?: boolean;
  onClick?: () => void;
  onDragOver?: (e: DragEvent) => void;
  onDrop?: (e: DragEvent) => void;
  ariaLabel?: string;
  children?: ReactNode;
};

export function PileSlot({
  width,
  height,
  clickable,
  hideBorder,
  highlighted,
  onClick,
  onDragOver,
  onDrop,
  ariaLabel,
  children,
}: Props) {
  const classes = [
    'ds-pile-slot',
    clickable ? 'ds-pile-slot--clickable' : '',
    hideBorder ? 'ds-pile-slot--no-border' : '',
    highlighted ? 'ds-pile-slot--hint' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={classes}
      style={{ width, height }}
      onClick={onClick}
      onDragOver={onDragOver}
      onDrop={onDrop}
      aria-label={ariaLabel}
    >
      {children}
    </div>
  );
}
