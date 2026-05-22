import { DIFFICULTIES, type Difficulty } from '../difficulty';
import { Eyebrow } from '../../../shared/components/Badge';

type Props = {
  value: Difficulty;
  onChange: (d: Difficulty) => void;
};

/**
 * 4개 난이도 카드를 그리드로 표시. 클릭하면 즉시 선택.
 */
export function DifficultyPicker({ value, onChange }: Props) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 w-full">
      {DIFFICULTIES.map((d) => {
        const selected = d.id === value;
        return (
          <button
            key={d.id}
            type="button"
            onClick={() => onChange(d.id)}
            className={`ds-choice-card ${selected ? 'ds-choice-card--selected' : ''}`}
          >
            {selected && <span className="ds-choice-card__badge">선택됨</span>}
            <Eyebrow>
              {d.id === 'expert'
                ? '엑스퍼트'
                : d.id === 'hard'
                  ? '하드'
                  : d.id === 'normal'
                    ? '노멀'
                    : '이지'}
            </Eyebrow>
            <div className="ds-choice-card__title">{d.name}</div>
            <div className="ds-caption">{d.description}</div>
            <div className="mt-3 flex gap-4 text-xs" style={{ color: 'var(--color-body-muted)' }}>
              <span>Draw {d.drawCount}</span>
              <span>순환 {d.recycleLimit === Infinity ? '∞' : `${d.recycleLimit}회`}</span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
