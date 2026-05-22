import { Button } from '../../../shared/components/Button';
import { Eyebrow } from '../../../shared/components/Badge';

type Props = {
  onPlayAgain: () => void;
  durationSeconds?: number;
  moves?: number;
  newlyUnlocked?: string[];
  error?: string | null;
};

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}분 ${String(s).padStart(2, '0')}초`;
}

// 색상 팔레트는 themes 의 primary 와 잘 어울리도록 — 흰색/노랑/파랑/녹색 위주.
const CONFETTI_COLORS = ['#ffffff', '#facc15', '#2997ff', '#22c55e', '#f97316'];
const CONFETTI_COUNT = 36;

export function WinOverlay({
  onPlayAgain,
  durationSeconds,
  moves,
  newlyUnlocked = [],
  error,
}: Props) {
  return (
    <div className="ds-win-overlay">
      <div className="ds-win-confetti" aria-hidden="true">
        {Array.from({ length: CONFETTI_COUNT }).map((_, i) => {
          const left = (i / CONFETTI_COUNT) * 100;
          // 결정론적 의사난수 — 매 렌더마다 같은 패턴이 나오도록 i 만 사용
          const delay = ((i * 137) % 100) / 100;
          const dur = 1.6 + ((i * 53) % 100) / 100;
          const drift = (((i * 71) % 100) - 50) / 1.2;
          const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
          return (
            <span
              key={i}
              className="ds-win-confetti__piece"
              style={{
                left: `${left}%`,
                background: color,
                animationDelay: `${delay}s`,
                animationDuration: `${dur}s`,
                ['--drift' as string]: `${drift}px`,
              }}
            />
          );
        })}
      </div>
      <div className="ds-win-overlay__panel">
        <Eyebrow>레이스 우승</Eyebrow>
        <div className="ds-display-md" style={{ marginTop: 8 }}>
          승리
        </div>

        {(durationSeconds !== undefined || moves !== undefined) && (
          <div
            className="mt-4 flex gap-6 text-white"
            style={{ fontSize: 14, opacity: 0.92 }}
          >
            {durationSeconds !== undefined && <span>{formatDuration(durationSeconds)}</span>}
            {moves !== undefined && <span>{moves}수</span>}
          </div>
        )}

        {newlyUnlocked.length > 0 && (
          <div className="mt-5 flex flex-col items-center gap-2">
            <Eyebrow>새 도전과제</Eyebrow>
            <div className="flex flex-wrap gap-2 justify-center">
              {newlyUnlocked.map((n) => (
                <span
                  key={n}
                  className="ds-badge"
                  style={{ background: '#fff', color: 'var(--color-primary)' }}
                >
                  {n}
                </span>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 text-sm" style={{ color: '#ffd6d2' }}>
            {error}
          </div>
        )}

        <Button
          variant="ghost-light"
          onClick={onPlayAgain}
          style={{ marginTop: 24 }}
        >
          다시 시작
        </Button>
      </div>
    </div>
  );
}
