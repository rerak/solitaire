import { useMemo, useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Button } from './Button';
import { Eyebrow } from './Badge';
import { FormField } from './FormField';

type Props = {
  onSwitchToLogin: () => void;
};

type FieldErrors = Partial<Record<'email' | 'password' | 'confirm' | 'form', string>>;

function validate(email: string, password: string, confirm: string): FieldErrors {
  const errs: FieldErrors = {};
  if (!email.trim()) errs.email = '이메일을 입력해 주세요.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
    errs.email = '이메일 형식이 올바르지 않습니다.';

  if (!password) errs.password = '비밀번호를 입력해 주세요.';
  else if (password.length < 8) errs.password = '비밀번호는 8자 이상이어야 합니다.';

  if (confirm !== password) errs.confirm = '비밀번호가 일치하지 않습니다.';
  return errs;
}

export function SignupPage({ onSwitchToLogin }: Props) {
  const { signup } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const liveErrors = useMemo(
    () => (touched ? validate(email, password, confirm) : {}),
    [touched, email, password, confirm],
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setTouched(true);
    const localErrs = validate(email, password, confirm);
    if (Object.keys(localErrs).length > 0) {
      setErrors(localErrs);
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      await signup(email.trim(), password);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : '회원가입에 실패했습니다.';
      // 서버 에러는 적절한 필드에 매핑
      if (msg.includes('이메일')) setErrors({ email: msg });
      else setErrors({ form: msg });
    } finally {
      setSubmitting(false);
    }
  }

  const merged: FieldErrors = { ...liveErrors, ...errors };

  return (
    <div className="ds-auth-shell">
      <div className="ds-auth-card">
        <Eyebrow>Modena × Cupertino</Eyebrow>
        <h1 className="ds-display mt-2 mb-2">회원가입</h1>
        <p className="ds-caption mb-8">새 계정을 만들면 바로 게임을 시작할 수 있어요.</p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <FormField
            label="이메일"
            type="email"
            value={email}
            onChange={setEmail}
            placeholder="you@example.com"
            autoComplete="email"
            required
            autoFocus
            disabled={submitting}
            error={merged.email}
          />
          <FormField
            label="비밀번호"
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            required
            disabled={submitting}
            error={merged.password}
            hint="8자 이상"
          />
          <FormField
            label="비밀번호 확인"
            type="password"
            value={confirm}
            onChange={setConfirm}
            autoComplete="new-password"
            required
            disabled={submitting}
            error={merged.confirm}
          />

          {merged.form && (
            <div className="ds-field-error" role="alert">
              {merged.form}
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            disabled={submitting}
            className="w-full"
          >
            {submitting ? '계정 만드는 중…' : '계정 만들기'}
          </Button>
        </form>

        <div className="mt-8 pt-6 border-t border-[color:var(--color-hairline)] flex items-center justify-between">
          <span className="ds-caption">이미 계정이 있나요?</span>
          <button
            type="button"
            onClick={onSwitchToLogin}
            className="ds-eyebrow underline-offset-4 hover:underline"
            style={{ color: 'var(--color-ink-on-canvas)' }}
          >
            로그인 →
          </button>
        </div>
      </div>
    </div>
  );
}
