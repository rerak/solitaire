import type { CSSProperties, ReactNode } from 'react';

type Props = {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
};

export function Badge({ children, className = '', style }: Props) {
  return (
    <span className={`ds-badge ${className}`.trim()} style={style}>
      {children}
    </span>
  );
}

export function Eyebrow({ children, className = '', style }: Props) {
  return (
    <div className={`ds-eyebrow ${className}`.trim()} style={style}>
      {children}
    </div>
  );
}
