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

export function WinOverlay({
  onPlayAgain,
  durationSeconds,
  moves,
  newlyUnlocked = [],
  error,
}: Props) {
  return (
    <div className="ds-win-overlay">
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
