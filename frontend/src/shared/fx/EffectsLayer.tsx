/**
 * 전역 효과 오버레이 — 모든 게임/페이지 위에서 항상 떠 있음.
 *
 * petEvents 와 같은 CustomEvent 구독 패턴. `triggerFx(type, opts)` 호출이
 * 들어오면 짧은 수명의 effect 객체를 상태에 push, 일정 시간 후 자동 제거.
 *
 * 효과 종류 (은은하게):
 *  - burst:    6개 정도의 작은 입자가 방사형으로 흩어짐. 위치 (x, y).
 *  - sparkle:  같은 모양이지만 더 빛나는 별 모양 — 솔리테어 foundation drop.
 *  - floatText: 텍스트가 위로 살짝 떠오르며 페이드.
 *  - glow:     화면 모서리에서 살짝 빛이 새어들어옴 (테트리스 4줄 등 큰 순간).
 *
 * pointer-events: none — 게임 입력 절대 방해 X.
 */
import { useEffect, useState } from 'react';
import type { FxOpts, FxType } from './effectsBus';

type Effect = {
  id: number;
  type: FxType;
  opts: FxOpts;
};

const DURATIONS: Record<FxType, number> = {
  burst: 700,
  sparkle: 900,
  floatText: 1100,
  glow: 600,
};

let nextId = 1;

export function EffectsLayer() {
  const [effects, setEffects] = useState<Effect[]>([]);

  useEffect(() => {
    function add(type: FxType) {
      return (e: Event) => {
        const opts = (e as CustomEvent<FxOpts>).detail ?? {};
        const id = nextId++;
        setEffects((cur) => [...cur, { id, type, opts }]);
        window.setTimeout(() => {
          setEffects((cur) => cur.filter((fx) => fx.id !== id));
        }, DURATIONS[type] + 50);
      };
    }
    const handlers: Array<[string, EventListener]> = [
      ['fx:burst', add('burst')],
      ['fx:sparkle', add('sparkle')],
      ['fx:floatText', add('floatText')],
      ['fx:glow', add('glow')],
    ];
    handlers.forEach(([k, fn]) => window.addEventListener(k, fn));
    return () => handlers.forEach(([k, fn]) => window.removeEventListener(k, fn));
  }, []);

  return (
    <div className="ds-fx-layer" aria-hidden="true">
      {effects.map((fx) => renderEffect(fx))}
    </div>
  );
}

function renderEffect(fx: Effect) {
  if (fx.type === 'burst' || fx.type === 'sparkle') {
    return <BurstFx key={fx.id} type={fx.type} opts={fx.opts} />;
  }
  if (fx.type === 'floatText') {
    return <FloatTextFx key={fx.id} opts={fx.opts} />;
  }
  if (fx.type === 'glow') {
    return <GlowFx key={fx.id} opts={fx.opts} />;
  }
  return null;
}

function BurstFx({ type, opts }: { type: 'burst' | 'sparkle'; opts: FxOpts }) {
  const x = opts.x ?? window.innerWidth / 2;
  const y = opts.y ?? window.innerHeight / 2;
  const count = opts.count ?? 6;
  const color = opts.color ?? (type === 'sparkle' ? '#fde047' : '#a855f7');
  const particles = [];
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const dist = 28 + Math.random() * 18;
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist;
    particles.push(
      <span
        key={i}
        className={`ds-fx__particle ds-fx__particle--${type}`}
        style={
          {
            '--fx-dx': `${dx}px`,
            '--fx-dy': `${dy}px`,
            '--fx-color': color,
            '--fx-delay': `${i * 12}ms`,
          } as React.CSSProperties
        }
      />,
    );
  }
  return (
    <div className="ds-fx__burst" style={{ left: x, top: y }}>
      {particles}
    </div>
  );
}

function FloatTextFx({ opts }: { opts: FxOpts }) {
  const x = opts.x ?? window.innerWidth / 2;
  const y = opts.y ?? window.innerHeight / 2;
  const color = opts.color ?? '#fde047';
  return (
    <div
      className="ds-fx__float-text"
      style={{ left: x, top: y, color }}
    >
      {opts.text ?? ''}
    </div>
  );
}

function GlowFx({ opts }: { opts: FxOpts }) {
  const color = opts.color ?? 'rgba(253, 224, 71, 0.25)';
  return (
    <div
      className="ds-fx__glow"
      style={{ ['--fx-color' as never]: color } as React.CSSProperties}
    />
  );
}
