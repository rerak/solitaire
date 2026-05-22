import { useState } from 'react';
import { LoginPage } from './LoginPage';
import { SignupPage } from './SignupPage';

type Mode = 'login' | 'signup';

/**
 * 미인증 상태에서 로그인 / 회원가입 화면을 전환.
 */
export function AuthGate() {
  const [mode, setMode] = useState<Mode>('login');

  if (mode === 'login') {
    return <LoginPage onSwitchToSignup={() => setMode('signup')} />;
  }
  return <SignupPage onSwitchToLogin={() => setMode('login')} />;
}
