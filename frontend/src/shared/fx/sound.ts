/**
 * Web Audio 합성으로 만든 가벼운 SFX — 외부 mp3 없이 모든 게임 효과음 처리.
 *
 * 호출은 `playSfx('cardDrop')` 처럼 한 줄. 너무 자주 트리거되면 자동 throttle.
 * 사용자가 끄고 싶으면 localStorage 의 sfxEnabled 키로 토글.
 */

const LS_KEY = 'rerak-sfx-enabled';

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
const lastPlayedAt: Record<string, number> = {};

function ensureAudio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (audioCtx) return audioCtx;
  try {
    const Ctor =
      (window as unknown as { AudioContext?: typeof AudioContext }).AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.18; // 전체 볼륨
    masterGain.connect(audioCtx.destination);
    return audioCtx;
  } catch {
    return null;
  }
}

export function isSfxEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  const v = localStorage.getItem(LS_KEY);
  return v !== 'off';
}

export function setSfxEnabled(on: boolean): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(LS_KEY, on ? 'on' : 'off');
}

type SfxKey =
  | 'click'
  | 'cardDrop'
  | 'foundation'
  | 'lineClear'
  | 'tetrisLine'
  | 'brickBreak'
  | 'itemGet'
  | 'yutThrow'
  | 'yutLucky'
  | 'portalEnter'
  | 'emote'
  | 'levelUp'
  | 'gameWin'
  | 'gameLose';

const RECENT_MS: Partial<Record<SfxKey, number>> = {
  cardDrop: 60,
  brickBreak: 30,
  lineClear: 40,
  foundation: 80,
  click: 50,
  emote: 200,
};

export function playSfx(key: SfxKey): void {
  if (!isSfxEnabled()) return;
  const ctx = ensureAudio();
  if (!ctx || !masterGain) return;

  // 너무 잦은 동일 SFX 는 throttle
  const minGap = RECENT_MS[key] ?? 0;
  const now = ctx.currentTime * 1000;
  if (lastPlayedAt[key] && now - lastPlayedAt[key] < minGap) return;
  lastPlayedAt[key] = now;

  // 일부 브라우저는 사용자 제스처 전엔 ctx 가 suspended — 한 번 resume.
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  switch (key) {
    case 'click':
      tone(ctx, masterGain, 820, 0.06, 'triangle', 0.5);
      break;
    case 'cardDrop':
      tone(ctx, masterGain, 480, 0.08, 'triangle', 0.6, 320);
      break;
    case 'foundation':
      // 위로 올라가는 차임 (2음)
      arpeggio(ctx, masterGain, [660, 990], 0.12);
      break;
    case 'lineClear':
      arpeggio(ctx, masterGain, [620, 880], 0.1);
      break;
    case 'tetrisLine':
      // 4음 화려한 차임
      arpeggio(ctx, masterGain, [660, 880, 990, 1320], 0.16);
      break;
    case 'brickBreak':
      // 짧고 거친 노이즈 + 톤
      noiseBurst(ctx, masterGain, 0.06, 0.7);
      tone(ctx, masterGain, 200 + Math.random() * 80, 0.05, 'square', 0.4);
      break;
    case 'itemGet':
      arpeggio(ctx, masterGain, [880, 1320], 0.12);
      break;
    case 'yutThrow':
      // 던지는 굴림 — 짧은 노이즈
      noiseBurst(ctx, masterGain, 0.15, 0.5);
      break;
    case 'yutLucky':
      arpeggio(ctx, masterGain, [660, 880, 1100, 1320, 1760], 0.16);
      break;
    case 'portalEnter':
      arpeggio(ctx, masterGain, [220, 440, 660, 880], 0.18);
      break;
    case 'emote':
      tone(ctx, masterGain, 540 + Math.random() * 120, 0.1, 'sine', 0.5);
      break;
    case 'levelUp':
      arpeggio(ctx, masterGain, [523, 659, 784, 1047], 0.2);
      break;
    case 'gameWin':
      arpeggio(ctx, masterGain, [523, 659, 784, 1047, 1319], 0.25);
      break;
    case 'gameLose':
      arpeggio(ctx, masterGain, [440, 330, 247], 0.2);
      break;
  }
}

/**
 * 단음 — start freq → end freq 까지 슬라이드 후 페이드 아웃.
 */
function tone(
  ctx: AudioContext,
  out: GainNode,
  freq: number,
  dur: number,
  type: OscillatorType,
  gain: number,
  endFreq?: number,
): void {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  const now = ctx.currentTime;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
  }
  g.gain.setValueAtTime(gain, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(g);
  g.connect(out);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

/**
 * 여러 음을 순차로 — 화려한 효과 (foundation/levelUp 등).
 */
function arpeggio(ctx: AudioContext, out: GainNode, freqs: number[], totalDur: number): void {
  const per = totalDur / freqs.length;
  freqs.forEach((f, i) => {
    setTimeout(() => tone(ctx, out, f, per * 1.4, 'triangle', 0.45), i * per * 1000);
  });
}

/**
 * 노이즈 한 발 — brickBreak / yutThrow 같은 충돌·물체 음.
 */
function noiseBurst(ctx: AudioContext, out: GainNode, dur: number, gain: number): void {
  const buf = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * dur)), ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length); // 페이드 아웃
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const g = ctx.createGain();
  g.gain.value = gain;
  // 고역 컷
  const filt = ctx.createBiquadFilter();
  filt.type = 'lowpass';
  filt.frequency.value = 1800;
  src.connect(filt);
  filt.connect(g);
  g.connect(out);
  src.start();
}
