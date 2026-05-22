import { THEMES, type Theme } from '../themes';
import {
  CARD_DESIGNS,
  CUSTOM_DESIGN_ID,
  CUSTOM_PATTERNS,
  buildCustomDesign,
  patternUsesAccent,
  patternUsesRotation,
  type CardDesign,
  type CustomBackPattern,
  type CustomCardBack,
  type FaceVariant,
} from '../../games/solitaire/cardDesigns';
import { ChoiceCard } from './ChoiceCard';
import { PageHeader } from './PageHeader';

const FACE_LABEL: Record<FaceVariant, string> = {
  classic: '클래식',
  racing: '레이싱',
  minimal: '미니멀',
};

type Props = {
  themeId: string;
  onThemeChange: (id: string) => void;
  cardDesignId: string;
  onCardDesignChange: (id: string) => void;
  customBack: CustomCardBack;
  onCustomBackChange: (next: CustomCardBack) => void;
};

export function SettingsPage({
  themeId,
  onThemeChange,
  cardDesignId,
  onCardDesignChange,
  customBack,
  onCustomBackChange,
}: Props) {
  const customDesign = buildCustomDesign(customBack);
  const customSelected = cardDesignId === CUSTOM_DESIGN_ID;

  return (
    <div className="ds-page">
      <div className="ds-page__inner">
        <PageHeader eyebrow="설정" title="사용자 맞춤" />

        <Section
          eyebrow="클래식 테마"
          title="테이블과 타이포그래피"
          tagline="기본 4종 테마 — 인터페이스 전체의 색상과 글꼴이 한 번에 바뀝니다."
        >
          <div className="ds-grid">
            {THEMES.filter((t) => t.category === 'classic').map((theme) => (
              <ChoiceCard
                key={theme.id}
                selected={theme.id === themeId}
                onSelect={() => onThemeChange(theme.id)}
                preview={<ThemePreview theme={theme} />}
                eyebrow="테마"
                title={theme.name}
                tagline={theme.tagline}
                accent={theme.preview.primary}
              />
            ))}
          </div>
        </Section>

        <Section
          eyebrow="우주 테마"
          title="동적 우주 정거장"
          tagline="게임 허브에서 행성·오로라·플라즈마가 천천히 일렁이는 배경. 사이드바도 색깔에 맞춰 발광합니다."
        >
          <div className="ds-grid">
            {THEMES.filter((t) => t.category === 'space').map((theme) => (
              <ChoiceCard
                key={theme.id}
                selected={theme.id === themeId}
                onSelect={() => onThemeChange(theme.id)}
                preview={<SpaceThemePreview theme={theme} />}
                eyebrow="우주"
                title={theme.name}
                tagline={theme.tagline}
                accent={theme.preview.primary}
              />
            ))}
          </div>
        </Section>

        <Section
          eyebrow="카드 디자인"
          title="앞면과 뒷면"
          tagline="덱을 고르세요. 앞면 스타일과 뒷면 패턴이 한 세트로 적용됩니다."
        >
          <div className="ds-grid">
            {CARD_DESIGNS.map((design) => (
              <ChoiceCard
                key={design.id}
                selected={design.id === cardDesignId}
                onSelect={() => onCardDesignChange(design.id)}
                preview={<CardDesignPreview design={design} />}
                eyebrow={`앞면 — ${FACE_LABEL[design.face]}`}
                title={design.name}
                tagline={design.tagline}
                accent={design.accent}
              />
            ))}
            <ChoiceCard
              key={CUSTOM_DESIGN_ID}
              selected={customSelected}
              onSelect={() => onCardDesignChange(CUSTOM_DESIGN_ID)}
              preview={<CardDesignPreview design={customDesign} />}
              eyebrow={`앞면 — ${FACE_LABEL[customDesign.face]}`}
              title="내 디자인"
              tagline="색과 패턴을 직접 골라 뒷면을 만듭니다"
              accent={customDesign.accent}
            />
          </div>

          {customSelected && (
            <CustomBackEditor value={customBack} onChange={onCustomBackChange} />
          )}
        </Section>
      </div>
    </div>
  );
}

function Section({
  eyebrow,
  title,
  tagline,
  children,
}: {
  eyebrow: string;
  title: string;
  tagline: string;
  children: React.ReactNode;
}) {
  return (
    <section className="ds-section">
      <div className="ds-section__header">
        <div className="ds-eyebrow">{eyebrow}</div>
        <h2 className="ds-display-sm" style={{ marginTop: 6 }}>
          {title}
        </h2>
        <p className="ds-caption" style={{ marginTop: 6 }}>
          {tagline}
        </p>
      </div>
      {children}
    </section>
  );
}

function ThemePreview({ theme }: { theme: Theme }) {
  // 클래식 테마도 이제 허브에서 동적 배경을 가지므로, 미리보기에 자체 팔레트
  // orb 두 개와 별을 살짝 깔아 어떤 분위기인지 한눈에 보이게 한다.
  const { canvas, elevated, primary, ink } = theme.preview;
  const orbs = theme.hubOrbs;
  return (
    <div className="ds-theme-preview" style={{ background: canvas, position: 'relative' }}>
      {orbs && (
        <>
          <span
            className="ds-theme-preview__orb"
            style={{ background: orbs[0], top: -16, left: -16 }}
          />
          <span
            className="ds-theme-preview__orb ds-theme-preview__orb--sm"
            style={{ background: orbs[1], bottom: -10, right: 24 }}
          />
        </>
      )}
      <div className="ds-theme-preview__card" style={{ background: '#ffffff' }} />
      <div className="ds-theme-preview__card" style={{ background: elevated, marginRight: 10 }} />
      <div
        className="ds-theme-preview__pill"
        style={{ background: primary, color: ink === '#ffffff' ? '#fff' : '#fff' }}
      >
        버튼
      </div>
    </div>
  );
}

/** 우주 테마 미리보기 — 미니어처 허브 배경 (orb 3개 + 별). */
function SpaceThemePreview({ theme }: { theme: Theme }) {
  const orbs = theme.hubOrbs ?? ['#a855f7', '#06b6d4', '#ec4899'];
  return (
    <div
      className="ds-space-preview"
      style={{ background: theme.preview.canvas }}
      aria-hidden="true"
    >
      <span
        className="ds-space-preview__orb"
        style={{ background: orbs[0], top: -10, left: -10 }}
      />
      <span
        className="ds-space-preview__orb"
        style={{ background: orbs[1], bottom: -14, right: -10 }}
      />
      <span
        className="ds-space-preview__orb ds-space-preview__orb--small"
        style={{ background: orbs[2], top: '35%', left: '55%' }}
      />
      {[
        { x: 18, y: 22, d: 0 },
        { x: 70, y: 16, d: 0.6 },
        { x: 35, y: 60, d: 1.2 },
        { x: 85, y: 50, d: 1.8 },
        { x: 50, y: 38, d: 0.3 },
      ].map((s, i) => (
        <span
          key={i}
          className="ds-space-preview__star"
          style={{ left: `${s.x}%`, top: `${s.y}%`, animationDelay: `${s.d}s` }}
        />
      ))}
    </div>
  );
}

function CardDesignPreview({ design }: { design: CardDesign }) {
  return (
    <div className="ds-design-preview">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="ds-design-preview__card"
          style={{
            background: design.back,
            transform: `translateY(${(i - 1) * 2}px) rotate(${(i - 1) * 4}deg)`,
          }}
        />
      ))}
    </div>
  );
}

function CustomBackEditor({
  value,
  onChange,
}: {
  value: CustomCardBack;
  onChange: (next: CustomCardBack) => void;
}) {
  function update<K extends keyof CustomCardBack>(key: K, v: CustomCardBack[K]) {
    onChange({ ...value, [key]: v });
  }
  return (
    <div
      className="mt-6 p-5"
      style={{
        background: 'var(--color-canvas-elevated)',
        border: '1px solid var(--color-hairline)',
      }}
    >
      <div className="ds-eyebrow mb-3">내 디자인 편집</div>

      <div className="grid gap-6 sm:grid-cols-[1fr_auto] items-start">
        <div className="flex flex-col gap-4">
          <ColorRow label="배경색" value={value.color1} onChange={(c) => update('color1', c)} />
          <ColorRow label="패턴색" value={value.color2} onChange={(c) => update('color2', c)} />
          {patternUsesAccent(value.pattern) && (
            <ColorRow
              label="액센트"
              value={value.color3}
              onChange={(c) => update('color3', c)}
            />
          )}

          <div>
            <div className="ds-eyebrow mb-2">패턴</div>
            <div className="flex flex-wrap gap-2">
              {CUSTOM_PATTERNS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => update('pattern', p.id as CustomBackPattern)}
                  className="ds-btn ds-btn--secondary"
                  style={{
                    height: 32,
                    padding: '6px 12px',
                    borderColor: value.pattern === p.id ? 'var(--color-primary)' : undefined,
                    borderWidth: value.pattern === p.id ? 2 : 1,
                  }}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          <SliderRow
            label="격자 밀도"
            min={0.5}
            max={2}
            step={0.1}
            value={value.scale}
            display={`${value.scale.toFixed(1)}×`}
            onChange={(v) => update('scale', v)}
          />

          {patternUsesRotation(value.pattern) && (
            <SliderRow
              label="회전"
              min={0}
              max={180}
              step={5}
              value={value.rotation}
              display={`${value.rotation}°`}
              onChange={(v) => update('rotation', v)}
            />
          )}

          <div>
            <div className="ds-eyebrow mb-2">앞면 변형</div>
            <div className="flex flex-wrap gap-2">
              {(['classic', 'racing', 'minimal'] as FaceVariant[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => update('face', f)}
                  className="ds-btn ds-btn--secondary"
                  style={{
                    height: 32,
                    padding: '6px 12px',
                    borderColor: value.face === f ? 'var(--color-primary)' : undefined,
                    borderWidth: value.face === f ? 2 : 1,
                  }}
                >
                  {FACE_LABEL[f]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="self-start">
          <div className="ds-eyebrow mb-2">미리보기</div>
          <CardDesignPreview design={buildCustomDesign(value)} />
        </div>
      </div>
    </div>
  );
}

function SliderRow({
  label,
  min,
  max,
  step,
  value,
  display,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  display: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="flex items-center gap-3">
      <span className="ds-eyebrow" style={{ minWidth: 64 }}>
        {label}
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ flex: 1, minWidth: 120, maxWidth: 220 }}
      />
      <span
        style={{
          fontFamily: 'var(--font-mono, monospace)',
          fontSize: 13,
          color: 'var(--color-body-muted)',
          minWidth: 40,
          textAlign: 'right',
        }}
      >
        {display}
      </span>
    </label>
  );
}

function ColorRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex items-center gap-3">
      <span className="ds-eyebrow" style={{ minWidth: 64 }}>
        {label}
      </span>
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{
          width: 44,
          height: 32,
          border: '1px solid var(--color-hairline)',
          background: 'transparent',
          padding: 2,
          cursor: 'pointer',
        }}
      />
      <code
        style={{
          fontFamily: 'var(--font-mono, monospace)',
          fontSize: 13,
          color: 'var(--color-body-muted)',
        }}
      >
        {value.toUpperCase()}
      </code>
    </label>
  );
}
