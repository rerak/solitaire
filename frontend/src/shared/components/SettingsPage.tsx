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
} from '../cards/designs';
import { useAuth } from '../auth/AuthContext';
import { useCharacter } from '../character/CharacterContext';
import { isBgmEnabled, isHapticEnabled, isSfxEnabled, playBgm, playSfx, setBgmEnabled, setHapticEnabled, setSfxEnabled, stopBgm } from '../fx/sound';
import { ChoiceCard } from './ChoiceCard';
import { PageHeader } from './PageHeader';
import { replayOnboarding } from './OnboardingModal';
import { useEffect, useState } from 'react';
import { lockLabel } from '../shop/itemCosts';

const FACE_LABEL: Record<FaceVariant, string> = {
  classic: '클래식',
  racing: '레이싱',
  minimal: '미니멀',
  starship: '우주선',
};

type Props = {
  themeId: string;
  onThemeChange: (id: string) => void;
  cardDesignId: string;
  onCardDesignChange: (id: string) => void;
  customBack: CustomCardBack;
  onCustomBackChange: (next: CustomCardBack) => void;
  /** "상점 가기" — 사이드바 'shop' 으로 네비 */
  onGoToShop?: () => void;
};

export function SettingsPage({
  themeId,
  onThemeChange,
  cardDesignId,
  onCardDesignChange,
  customBack,
  onCustomBackChange,
  onGoToShop,
}: Props) {
  const customDesign = buildCustomDesign(customBack);
  const customSelected = cardDesignId === CUSTOM_DESIGN_ID;
  const { user } = useAuth();
  const unlocked = new Set(user?.unlocked_items ?? []);
  const isUnlocked = (id?: string) => !id || unlocked.has(id);

  return (
    <div className="ds-page">
      <div className="ds-page__inner">
        <PageHeader eyebrow="설정" title="사용자 맞춤" />

        <Section
          eyebrow="프로필"
          title="닉네임"
          tagline="리더보드 · 친구 목록 · 방명록에 표시될 이름입니다. 2~20자."
        >
          <NicknameEditor />
        </Section>

        <Section
          eyebrow="테마"
          title="동적 우주 정거장"
          tagline="사이트 전체에 행성·오로라·플라즈마가 천천히 일렁이는 배경. 사이드바·페이지 모든 곳에 적용됩니다."
        >
          <div className="ds-grid">
            {THEMES.map((theme) => {
              const locked = !isUnlocked(theme.unlock_id);
              return (
                <ChoiceCard
                  key={theme.id}
                  selected={theme.id === themeId}
                  onSelect={() => onThemeChange(theme.id)}
                  preview={<SpaceThemePreview theme={theme} />}
                  eyebrow={theme.light ? '밝은 우주' : '어두운 우주'}
                  title={theme.name}
                  tagline={theme.tagline}
                  accent={theme.preview.primary}
                  locked={locked}
                  lockedLabel={lockLabel(theme.unlock_id)}
                  onLockedClick={onGoToShop}
                />
              );
            })}
          </div>
        </Section>

        <Section
          eyebrow="사운드"
          title="효과음"
          tagline="카드를 두거나 벽돌을 깰 때 짧은 효과음이 함께 나옵니다."
        >
          <SfxToggle />
        </Section>

        <Section
          eyebrow="도움말"
          title="환영 가이드 다시 보기"
          tagline="처음 가입 때 보았던 5단계 안내를 다시 띄웁니다."
        >
          <OnboardingReplayButton />
        </Section>

        <Section
          eyebrow="내 캐릭터"
          title="3D 허브 아바타"
          tagline="메인 화면 3D 공간에서 걸어다니는 캐릭터의 외형을 골라보세요."
        >
          <CharacterEditor onGoToShop={onGoToShop} />
        </Section>

        <Section
          eyebrow="키 바인딩"
          title="게임별 단축키"
          tagline="원하는 키로 바꿔서 더 편하게 플레이하세요. 변경 시 자동 저장."
        >
          <KeyBindingsEditor />
        </Section>

        <Section
          eyebrow="카드 디자인"
          title="앞면과 뒷면"
          tagline="덱을 고르세요. 앞면 스타일과 뒷면 패턴이 한 세트로 적용됩니다."
        >
          <div className="ds-grid">
            {CARD_DESIGNS.map((design) => {
              const locked = !isUnlocked(design.unlock_id);
              return (
                <ChoiceCard
                  key={design.id}
                  selected={design.id === cardDesignId}
                  onSelect={() => onCardDesignChange(design.id)}
                  preview={<CardDesignPreview design={design} />}
                  eyebrow={`앞면 — ${FACE_LABEL[design.face]}`}
                  title={design.name}
                  tagline={design.tagline}
                  accent={design.accent}
                  locked={locked}
                  lockedLabel={lockLabel(design.unlock_id)}
                  onLockedClick={onGoToShop}
                />
              );
            })}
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

function NicknameEditor() {
  const { user, refreshMe } = useAuth();
  const [value, setValue] = useState(user?.display_name ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setValue(user?.display_name ?? '');
  }, [user?.display_name]);

  const fallback = user?.email?.split('@')[0] ?? '';
  const trimmed = value.trim();
  const wouldClear = trimmed.length === 0;
  const isValid = wouldClear || (trimmed.length >= 2 && trimmed.length <= 20);
  const noChange = (user?.display_name ?? '') === (wouldClear ? '' : trimmed);

  async function save() {
    if (!isValid || saving) return;
    setSaving(true);
    setError(null);
    try {
      const { updateProfile } = await import('../api/auth');
      await updateProfile({ display_name: wouldClear ? null : trimmed });
      await refreshMe();
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '닉네임 저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="p-5"
      style={{
        background: 'var(--color-canvas-elevated)',
        border: '1px solid var(--color-hairline)',
        borderRadius: 10,
      }}
    >
      <div className="ds-eyebrow mb-2">현재 표시명</div>
      <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 12 }}>
        {user?.display_name?.trim() ? user.display_name : fallback}
      </div>
      <div className="flex gap-2 items-center" style={{ flexWrap: 'wrap' }}>
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={`예: ${fallback || '플레이어'}`}
          maxLength={20}
          className="ds-input"
          style={{
            padding: '8px 12px',
            border: '1px solid var(--color-hairline)',
            borderRadius: 6,
            background: 'var(--color-canvas)',
            color: 'var(--color-ink-on-canvas)',
            fontSize: 14,
            minWidth: 200,
          }}
        />
        <button
          type="button"
          onClick={save}
          disabled={!isValid || saving || noChange}
          className="ds-btn ds-btn--primary"
          style={{ padding: '8px 16px' }}
        >
          {saving ? '저장 중…' : wouldClear ? '닉네임 제거' : '저장'}
        </button>
      </div>
      {!isValid && trimmed.length > 0 && (
        <p className="ds-field-error" style={{ marginTop: 8 }}>
          닉네임은 2~20자여야 합니다.
        </p>
      )}
      {saved && (
        <p
          className="ds-eyebrow"
          style={{ color: 'var(--color-primary)', marginTop: 8 }}
        >
          ✓ 저장됨
        </p>
      )}
      {error && (
        <p className="ds-field-error" style={{ marginTop: 8 }}>
          {error}
        </p>
      )}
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
              {(['classic', 'racing', 'minimal', 'starship'] as FaceVariant[]).map((f) => (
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

// =====================================================================
// 키 바인딩 편집기 — 게임별 단축키 변경
// =====================================================================

import {
  ACTION_CATALOG,
  DEFAULT_BINDINGS,
  GAME_LABELS,
  displayKey,
  getAllBindings,
  resetBindings,
  setBinding,
  subscribeBindings,
  type GameAction,
} from '../keybindings';

function KeyBindingsEditor() {
  // 외부 store 가 listeners 통지 — useState + subscribe 로 리렌더 유도
  const [bindings, setBindings] = useState(() => getAllBindings());
  useEffect(() => {
    const unsub = subscribeBindings(() => setBindings(getAllBindings()));
    return unsub;
  }, []);

  // 그룹화
  const byGame: Record<string, typeof ACTION_CATALOG> = {};
  for (const a of ACTION_CATALOG) {
    if (!byGame[a.game]) byGame[a.game] = [];
    byGame[a.game].push(a);
  }

  return (
    <div
      className="p-5"
      style={{
        background: 'var(--color-canvas-elevated)',
        border: '1px solid var(--color-hairline)',
        display: 'flex',
        flexDirection: 'column',
        gap: 18,
      }}
    >
      {(Object.entries(byGame) as [keyof typeof GAME_LABELS, typeof ACTION_CATALOG][]).map(
        ([game, actions]) => (
          <div key={game}>
            <div className="ds-eyebrow" style={{ marginBottom: 8 }}>
              {GAME_LABELS[game]}
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: 6,
              }}
            >
              {actions.map((a) => (
                <KeyBindingRow key={a.key} action={a} current={bindings[a.key]} />
              ))}
            </div>
          </div>
        ),
      )}
      <div className="flex items-center justify-between" style={{ marginTop: 4 }}>
        <p className="ds-caption" style={{ fontSize: 11 }}>
          한 키를 두 액션에 동시 사용해도 됩니다 — 같은 게임 안에서만 충돌 주의.
        </p>
        <button
          type="button"
          onClick={() => resetBindings()}
          className="ds-btn ds-btn--secondary"
          style={{ padding: '6px 14px', fontSize: 12 }}
        >
          기본값으로 복원
        </button>
      </div>
    </div>
  );
}

function KeyBindingRow({
  action,
  current,
}: {
  action: (typeof ACTION_CATALOG)[number];
  current: string;
}) {
  const [editing, setEditing] = useState(false);

  // 편집 모드: 다음 keydown 을 캡쳐해서 바인딩 저장
  useEffect(() => {
    if (!editing) return;
    function onKey(e: KeyboardEvent) {
      e.preventDefault();
      e.stopPropagation();
      // Esc 는 취소
      if (e.key === 'Escape') {
        setEditing(false);
        return;
      }
      // 빈 키 무시
      if (!e.key) return;
      setBinding(action.key, e.key);
      setEditing(false);
    }
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [editing, action.key]);

  const isDefault = current === DEFAULT_BINDINGS[action.key as GameAction];

  return (
    <div
      className="flex items-center justify-between"
      style={{
        padding: '6px 10px',
        background: 'rgba(168, 85, 247, 0.04)',
        border: '1px solid var(--color-hairline)',
        borderRadius: 6,
      }}
    >
      <span style={{ fontSize: 12, color: 'var(--color-body-muted)' }}>{action.label}</span>
      <button
        type="button"
        onClick={() => setEditing(true)}
        style={{
          minWidth: 64,
          padding: '4px 10px',
          background: editing
            ? 'rgba(253, 224, 71, 0.18)'
            : isDefault
              ? 'rgba(168, 85, 247, 0.12)'
              : 'rgba(34, 211, 238, 0.18)',
          border: `1px solid ${
            editing
              ? 'rgba(253, 224, 71, 0.6)'
              : isDefault
                ? 'rgba(168, 85, 247, 0.4)'
                : 'rgba(34, 211, 238, 0.5)'
          }`,
          borderRadius: 4,
          fontFamily: 'var(--font-mono, monospace)',
          fontSize: 12,
          fontWeight: 700,
          color: editing
            ? '#fde047'
            : isDefault
              ? '#fbeeff'
              : '#67e8f9',
          cursor: 'pointer',
        }}
      >
        {editing ? '키 누르기...' : displayKey(current)}
      </button>
    </div>
  );
}

// =====================================================================
// 온보딩 다시 보기
// =====================================================================

function OnboardingReplayButton() {
  return (
    <div
      className="p-5"
      style={{
        background: 'var(--color-canvas-elevated)',
        border: '1px solid var(--color-hairline)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
      }}
    >
      <div>
        <div className="ds-eyebrow">5단계 가이드</div>
        <p className="ds-caption" style={{ marginTop: 4 }}>
          허브 사용법 · 일일 미션 · 친구 · 리더보드 안내를 다시 봅니다.
        </p>
      </div>
      <button
        type="button"
        onClick={replayOnboarding}
        className="ds-btn ds-btn--primary"
      >
        다시 보기
      </button>
    </div>
  );
}

// =====================================================================
// 사운드 토글
// =====================================================================

function SfxToggle() {
  const [sfx, setSfx] = useState(isSfxEnabled());
  const [bgm, setBgm] = useState(isBgmEnabled());
  const [haptic, setHaptic] = useState(isHapticEnabled());
  /** navigator.vibrate 미지원 환경 (대부분의 데스크탑 + iOS Safari) — 토글 숨김. */
  const hapticSupported =
    typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  function toggleSfx() {
    const next = !sfx;
    setSfxEnabled(next);
    setSfx(next);
    if (next) playSfx('click');
  }
  function toggleBgm() {
    const next = !bgm;
    setBgmEnabled(next);
    setBgm(next);
    if (next) playBgm('hub');
    else stopBgm();
  }
  function toggleHaptic() {
    const next = !haptic;
    setHapticEnabled(next);
    setHaptic(next);
    if (next) {
      // 미리보기 진동 — '이렇게 느껴집니다' 신호
      try {
        navigator.vibrate?.([20, 30, 40]);
      } catch {
        // ignore
      }
    }
  }
  return (
    <div
      className="p-5"
      style={{
        background: 'var(--color-canvas-elevated)',
        border: '1px solid var(--color-hairline)',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <div className="flex items-center justify-between">
        <div>
          <div className="ds-eyebrow">효과음</div>
          <p className="ds-caption" style={{ marginTop: 4 }}>
            {sfx ? '켜져 있음 — 게임 액션 시 짧은 사운드' : '꺼져 있음'}
          </p>
        </div>
        <button
          type="button"
          onClick={toggleSfx}
          className="ds-btn ds-btn--secondary"
          style={{
            minWidth: 80,
            borderColor: sfx ? 'var(--color-primary)' : undefined,
            borderWidth: sfx ? 2 : 1,
          }}
        >
          {sfx ? 'ON' : 'OFF'}
        </button>
      </div>
      <div className="flex items-center justify-between">
        <div>
          <div className="ds-eyebrow">BGM (배경음악)</div>
          <p className="ds-caption" style={{ marginTop: 4 }}>
            {bgm ? '켜져 있음 — 페이지마다 다른 합성 음악 루프' : '꺼져 있음'}
          </p>
        </div>
        <button
          type="button"
          onClick={toggleBgm}
          className="ds-btn ds-btn--secondary"
          style={{
            minWidth: 80,
            borderColor: bgm ? 'var(--color-primary)' : undefined,
            borderWidth: bgm ? 2 : 1,
          }}
        >
          {bgm ? 'ON' : 'OFF'}
        </button>
      </div>
      {hapticSupported && (
        <div className="flex items-center justify-between">
          <div>
            <div className="ds-eyebrow">햅틱 (진동)</div>
            <p className="ds-caption" style={{ marginTop: 4 }}>
              {haptic
                ? '켜져 있음 — 라인 클리어/잡기/우승 등 큰 액션 시 진동'
                : '꺼져 있음'}
            </p>
          </div>
          <button
            type="button"
            onClick={toggleHaptic}
            className="ds-btn ds-btn--secondary"
            style={{
              minWidth: 80,
              borderColor: haptic ? 'var(--color-primary)' : undefined,
              borderWidth: haptic ? 2 : 1,
            }}
          >
            {haptic ? 'ON' : 'OFF'}
          </button>
        </div>
      )}
    </div>
  );
}

// =====================================================================
// 캐릭터 편집기 — 색 슬롯 + 머리/액세서리 토글
// =====================================================================

const SKIN_PALETTE = ['#fcd5b5', '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#fff1e6'];
const HAIR_PALETTE = [
  '#3a2a1a',
  '#1f1410',
  '#7b3f00',
  '#a16207',
  '#facc15',
  '#dc2626',
  '#a855f7',
  '#06b6d4',
  '#f1f5f9',
];
const TOP_PALETTE = [
  '#3b82f6',
  '#06b6d4',
  '#22c55e',
  '#facc15',
  '#f97316',
  '#dc2626',
  '#a855f7',
  '#f472b6',
  '#1f2937',
  '#ffffff',
];
const BOTTOM_PALETTE = ['#1f2937', '#475569', '#7c2d12', '#0f172a', '#3b82f6', '#a16207'];

const HAIR_STYLES: { id: string; label: string }[] = [
  { id: 'short', label: '짧은 머리' },
  { id: 'long', label: '긴 머리' },
  { id: 'cap', label: '모자' },
];

const ACCESSORIES: { id: string; label: string; unlock_id?: string }[] = [
  { id: 'none', label: '없음' },
  { id: 'sunglasses', label: '🕶️ 선글라스', unlock_id: 'acc_sunglasses' },
  { id: 'wizard', label: '🧙 마법사 모자', unlock_id: 'acc_wizard' },
  { id: 'crown', label: '👑 왕관', unlock_id: 'acc_crown' },
];

function CharacterEditor({ onGoToShop }: { onGoToShop?: () => void }) {
  const { appearance, update } = useCharacter();
  const { user } = useAuth();
  const unlocked = new Set(user?.unlocked_items ?? []);

  return (
    <div
      className="p-5"
      style={{
        background: 'var(--color-canvas-elevated)',
        border: '1px solid var(--color-hairline)',
      }}
    >
      <div className="grid gap-6 sm:grid-cols-[1fr_auto] items-start">
        <div className="flex flex-col gap-5">
          <PaletteRow
            label="피부"
            current={appearance.skin_color}
            palette={SKIN_PALETTE}
            onPick={(c) => update({ skin_color: c })}
          />
          <PaletteRow
            label="머리 색"
            current={appearance.hair_color}
            palette={HAIR_PALETTE}
            onPick={(c) => update({ hair_color: c })}
          />
          <PaletteRow
            label="상의"
            current={appearance.top_color}
            palette={TOP_PALETTE}
            onPick={(c) => update({ top_color: c })}
          />
          <PaletteRow
            label="하의"
            current={appearance.bottom_color}
            palette={BOTTOM_PALETTE}
            onPick={(c) => update({ bottom_color: c })}
          />

          <div>
            <div className="ds-eyebrow mb-2">머리 스타일</div>
            <div className="flex flex-wrap gap-2">
              {HAIR_STYLES.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => update({ hair_style: h.id })}
                  className="ds-btn ds-btn--secondary"
                  style={{
                    height: 32,
                    padding: '6px 12px',
                    borderColor:
                      appearance.hair_style === h.id ? 'var(--color-primary)' : undefined,
                    borderWidth: appearance.hair_style === h.id ? 2 : 1,
                  }}
                >
                  {h.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="ds-eyebrow mb-2">액세서리</div>
            <div className="flex flex-wrap gap-2">
              {ACCESSORIES.map((a) => {
                const locked = !!a.unlock_id && !unlocked.has(a.unlock_id);
                const selected = appearance.accessory === a.id;
                const label = locked ? `${a.label} · ${lockLabel(a.unlock_id)}` : a.label;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      if (locked) onGoToShop?.();
                      else update({ accessory: a.id });
                    }}
                    className="ds-btn ds-btn--secondary"
                    style={{
                      height: 32,
                      padding: '6px 12px',
                      borderColor: selected ? 'var(--color-primary)' : undefined,
                      borderWidth: selected ? 2 : 1,
                      opacity: locked ? 0.55 : 1,
                      cursor: 'pointer',
                    }}
                    title={locked ? '상점에서 구매하세요' : undefined}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="self-start">
          <div className="ds-eyebrow mb-2">미리보기</div>
          <CharacterPreviewSvg appearance={appearance} />
        </div>
      </div>
    </div>
  );
}

function PaletteRow({
  label,
  current,
  palette,
  onPick,
}: {
  label: string;
  current: string;
  palette: string[];
  onPick: (c: string) => void;
}) {
  return (
    <div>
      <div className="ds-eyebrow mb-2">{label}</div>
      <div className="flex flex-wrap gap-2 items-center">
        {palette.map((c) => {
          const selected = c.toLowerCase() === current.toLowerCase();
          return (
            <button
              key={c}
              type="button"
              onClick={() => onPick(c)}
              aria-label={c}
              style={{
                width: 28,
                height: 28,
                borderRadius: '50%',
                background: c,
                border: selected ? '3px solid var(--color-primary)' : '1px solid var(--color-hairline)',
                cursor: 'pointer',
                padding: 0,
              }}
            />
          );
        })}
        <input
          type="color"
          value={current}
          onChange={(e) => onPick(e.target.value)}
          style={{
            width: 28,
            height: 28,
            border: '1px solid var(--color-hairline)',
            background: 'transparent',
            padding: 2,
            cursor: 'pointer',
            borderRadius: 4,
          }}
          aria-label={`${label} 직접 선택`}
        />
      </div>
    </div>
  );
}

/**
 * 캐릭터 2D 정면 미리보기 — VoxelCharacter 의 SVG 버전.
 * 3D 캔버스를 작은 미리보기로 띄우는 것보다 가볍고 명확함.
 */
function CharacterPreviewSvg({ appearance }: { appearance: { skin_color: string; hair_color: string; top_color: string; bottom_color: string; hair_style: string; accessory: string } }) {
  return (
    <svg viewBox="0 0 80 110" width="120" height="160" style={{ display: 'block' }}>
      {/* 다리 */}
      <rect x="30" y="78" width="9" height="22" fill={appearance.bottom_color} />
      <rect x="41" y="78" width="9" height="22" fill={appearance.bottom_color} />
      {/* 신발 */}
      <rect x="29" y="98" width="11" height="6" fill="#1a1a1a" />
      <rect x="40" y="98" width="11" height="6" fill="#1a1a1a" />
      {/* 몸통 */}
      <rect x="26" y="50" width="28" height="30" fill={appearance.top_color} />
      {/* 팔 */}
      <rect x="17" y="50" width="9" height="26" fill={appearance.top_color} />
      <rect x="54" y="50" width="9" height="26" fill={appearance.top_color} />
      {/* 손 (피부) */}
      <rect x="17" y="74" width="9" height="6" fill={appearance.skin_color} />
      <rect x="54" y="74" width="9" height="6" fill={appearance.skin_color} />
      {/* 머리 */}
      <rect x="26" y="22" width="28" height="28" fill={appearance.skin_color} />
      {/* 머리카락 */}
      {appearance.hair_style === 'short' && (
        <rect x="25" y="19" width="30" height="8" fill={appearance.hair_color} />
      )}
      {appearance.hair_style === 'long' && (
        <>
          <rect x="25" y="19" width="30" height="8" fill={appearance.hair_color} />
          <rect x="22" y="22" width="36" height="22" fill={appearance.hair_color} />
          <rect x="26" y="22" width="28" height="22" fill={appearance.skin_color} />
        </>
      )}
      {appearance.hair_style === 'cap' && (
        <rect x="23" y="17" width="34" height="10" fill={appearance.hair_color} />
      )}
      {/* 액세서리 */}
      {appearance.accessory === 'wizard' && (
        <polygon points="40,3 27,22 53,22" fill="#a855f7" stroke="#5b21b6" strokeWidth="1" />
      )}
      {appearance.accessory === 'crown' && (
        <>
          <polygon points="25,18 30,8 35,16 40,4 45,16 50,8 55,18" fill="#fbbf24" stroke="#92400e" strokeWidth="0.7" />
          <rect x="25" y="18" width="30" height="4" fill="#fbbf24" stroke="#92400e" strokeWidth="0.7" />
        </>
      )}
      {/* 눈 — 선글라스가 있으면 가려짐 */}
      {appearance.accessory !== 'sunglasses' && (
        <>
          <rect x="32" y="34" width="4" height="4" fill="#0c0a1a" />
          <rect x="44" y="34" width="4" height="4" fill="#0c0a1a" />
        </>
      )}
      {appearance.accessory === 'sunglasses' && (
        <>
          <rect x="29" y="32" width="9" height="6" rx="1" fill="#0c0a1a" />
          <rect x="42" y="32" width="9" height="6" rx="1" fill="#0c0a1a" />
          <rect x="38" y="34" width="4" height="1.5" fill="#0c0a1a" />
        </>
      )}
    </svg>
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
