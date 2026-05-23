/**
 * 글로벌 에러 바운더리 — 자식에서 렌더 에러가 발생하면 친절한 화면 + 새로고침 버튼.
 *
 * React 의 ErrorBoundary 는 hook 으로 구현 불가 → 클래스 컴포넌트로.
 * 실제 에러 데이터는 콘솔에 남기고 UI 에는 사용자 친화적인 메시지만.
 */
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from './Button';

type Props = {
  children: ReactNode;
  /** 에러 화면의 상단 제목. 기본값은 일반적인 메시지. */
  title?: string;
};

type State = {
  hasError: boolean;
  error: Error | null;
};

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // 콘솔에 자세히. 외부 로깅 서비스가 있다면 여기에 보냄.
    console.error('[ErrorBoundary]', error, info);
  }

  reset = () => {
    this.setState({ hasError: false, error: null });
  };

  reload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="ds-page">
        <div className="ds-page__inner" style={{ maxWidth: 520, textAlign: 'center' }}>
          <div
            style={{
              fontSize: 56,
              marginBottom: 12,
              filter: 'grayscale(0.3)',
            }}
            aria-hidden
          >
            🛰️
          </div>
          <h1 className="ds-display" style={{ fontSize: 26 }}>
            {this.props.title ?? '예상치 못한 오류가 발생했어요'}
          </h1>
          <p className="ds-caption" style={{ marginTop: 12 }}>
            잠시 후 다시 시도해 주세요. 문제가 계속되면 새로고침을 눌러보세요.
          </p>
          {this.state.error?.message && (
            <details
              style={{
                marginTop: 16,
                textAlign: 'left',
                background: 'var(--color-canvas-elevated)',
                border: '1px solid var(--color-hairline)',
                borderRadius: 8,
                padding: 12,
                fontSize: 12,
                color: 'var(--color-body-muted)',
              }}
            >
              <summary style={{ cursor: 'pointer' }}>기술 정보</summary>
              <pre
                style={{
                  whiteSpace: 'pre-wrap',
                  marginTop: 8,
                  fontFamily: 'monospace',
                  fontSize: 11,
                }}
              >
                {this.state.error.message}
              </pre>
            </details>
          )}
          <div
            style={{
              display: 'flex',
              gap: 8,
              justifyContent: 'center',
              marginTop: 20,
            }}
          >
            <Button variant="secondary" onClick={this.reset}>
              다시 시도
            </Button>
            <Button variant="primary" onClick={this.reload}>
              새로고침
            </Button>
          </div>
        </div>
      </div>
    );
  }
}
