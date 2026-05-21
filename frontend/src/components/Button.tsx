import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost-light';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
};

export function Button({ variant = 'primary', className = '', ...rest }: Props) {
  return <button {...rest} className={`ds-btn ds-btn--${variant} ${className}`.trim()} />;
}
