import type { ReactNode } from 'react';
import { Eyebrow } from './Badge';

type Props = {
  eyebrow?: ReactNode;
  title: ReactNode;
  actions?: ReactNode;
};

export function PageHeader({ eyebrow, title, actions }: Props) {
  return (
    <header className="ds-page__header">
      <div>
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <h1 className="ds-display" style={{ marginTop: eyebrow ? 8 : 0 }}>
          {title}
        </h1>
      </div>
      {actions && <div className="ds-page__actions">{actions}</div>}
    </header>
  );
}
