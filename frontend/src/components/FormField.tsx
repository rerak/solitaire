import { useId, type ReactNode } from 'react';
import { Input } from './Input';

type Props = {
  label: string;
  type?: 'text' | 'email' | 'password';
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
  error?: string | null;
  hint?: ReactNode;
  disabled?: boolean;
  autoFocus?: boolean;
};

/**
 * 라벨 + 입력 + 에러 메시지를 묶은 폼 필드.
 */
export function FormField({
  label,
  type = 'text',
  value,
  onChange,
  placeholder,
  autoComplete,
  required,
  error,
  hint,
  disabled,
  autoFocus,
}: Props) {
  const id = useId();
  return (
    <div className="w-full">
      <label htmlFor={id} className="ds-field-label">
        {label}
      </label>
      <Input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        invalid={!!error}
        disabled={disabled}
        autoFocus={autoFocus}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error ? (
        <div id={`${id}-error`} className="ds-field-error" role="alert">
          {error}
        </div>
      ) : hint ? (
        <div className="ds-caption mt-1.5">{hint}</div>
      ) : null}
    </div>
  );
}
