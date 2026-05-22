import { THEMES, type Theme } from '../themes';
import {
  CARD_DESIGNS,
  type CardDesign,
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
};

export function SettingsPage({
  themeId,
  onThemeChange,
  cardDesignId,
  onCardDesignChange,
}: Props) {
  return (
    <div className="ds-page">
      <div className="ds-page__inner">
        <PageHeader eyebrow="설정" title="사용자 맞춤" />

        <Section
          eyebrow="테마"
          title="테이블과 타이포그래피"
          tagline="테마를 고르면 인터페이스 전체의 색상과 글꼴이 한 번에 바뀝니다."
        >
          <div className="ds-grid">
            {THEMES.map((theme) => (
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
          </div>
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
  const { canvas, elevated, primary, ink } = theme.preview;
  return (
    <div className="ds-theme-preview" style={{ background: canvas }}>
      <div className="ds-theme-preview__card" style={{ background: '#ffffff' }} />
      <div
        className="ds-theme-preview__card"
        style={{ background: elevated, marginRight: 10 }}
      />
      <div
        className="ds-theme-preview__pill"
        style={{ background: primary, color: ink === '#ffffff' ? '#fff' : '#fff' }}
      >
        버튼
      </div>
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
