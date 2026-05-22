import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Button } from './Button';
import { Eyebrow } from './Badge';
import { FormField } from './FormField';

type Props = {
  onSwitchToSignup: () => void;
};

export function LoginPage({ onSwitchToSignup }: Props) {
  const { login, loginAsGuest } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : '로그인에 실패했습니다.';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="ds-auth-shell">
      <div className="ds-auth-card">
        <Eyebrow>Modena × Cupertino</Eyebrow>
        <h1 className="ds-display mt-2 mb-2">로그인</h1>
        <p className="ds-caption mb-8">계정이 있다면 이메일과 비밀번호를 입력하세요.</p>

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
          />
          <FormField
            label="비밀번호"
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
            required
            disabled={submitting}
            error={error}
          />
          <Button
            type="submit"
            variant="primary"
            disabled={submitting || !email || !password}
            className="w-full"
          >
            {submitting ? '확인 중…' : '로그인'}
          </Button>
        </form>

        <div className="mt-6">
          <Button
            type="button"
            variant="secondary"
            className="w-full"
            onClick={loginAsGuest}
          >
            게스트로 입장 (저장 없이 플레이)
          </Button>
          <p className="ds-caption mt-2" style={{ fontSize: 11, opacity: 0.7 }}>
            게스트는 통계 · XP · 도전과제 · 윷놀이 멀티가 비활성화됩니다.
          </p>
        </div>

        <div className="mt-8 pt-6 border-t border-[color:var(--color-hairline)] flex items-center justify-between">
          <span className="ds-caption">처음 오셨나요?</span>
          <button
            type="button"
            onClick={onSwitchToSignup}
            className="ds-eyebrow underline-offset-4 hover:underline"
            style={{ color: 'var(--color-ink-on-canvas)' }}
          >
            회원가입 →
          </button>
        </div>
      </div>
    </div>
  );
}
