/**
 * 게임 공통 시각 효과 버스 — petEvents 와 같은 CustomEvent 패턴.
 *
 * 게임 코드는 `triggerFx('burst', { x, y })` 처럼 호출만 하고, 화면 한구석에
 * 떠 있는 EffectsLayer 가 알아서 그려준다.
 *
 * 좌표는 viewport (clientX/Y) 기준. 게임 보드 내부 위치를 알고 싶으면
 * `el.getBoundingClientRect()` 로 변환 후 넘긴다.
 */

export type FxType = 'burst' | 'floatText' | 'sparkle' | 'glow';

export type FxOpts = {
  /** viewport x — 없으면 화면 중앙 */
  x?: number;
  /** viewport y — 없으면 화면 중앙 */
  y?: number;
  /** floatText 전용 */
  text?: string;
  /** 강조 색상 (CSS). burst/sparkle 입자 색, floatText 글자 색 */
  color?: string;
  /** burst/sparkle 의 입자 개수 (기본 6) */
  count?: number;
};

export function triggerFx(type: FxType, opts: FxOpts = {}): void {
  window.dispatchEvent(new CustomEvent(`fx:${type}`, { detail: opts }));
}
