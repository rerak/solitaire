/**
 * Web Audio 합성으로 만든 가벼운 SFX — 외부 mp3 없이 모든 게임 효과음 처리.
 *
 * 호출은 `playSfx('cardDrop')` 처럼 한 줄. 너무 자주 트리거되면 자동 throttle.
 * 사용자가 끄고 싶으면 localStorage 의 sfxEnabled 키로 토글.
 */

const LS_KEY = 'rerak-sfx-enabled';
const LS_BGM_KEY = 'rerak-bgm-enabled';
const LS_HAPTIC_KEY = 'rerak-haptic-enabled';

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
const lastPlayedAt: Record<string, number> = {};

// === BGM 상태 ===
let bgmGain: GainNode | null = null;
let bgmCurrentTrack: BgmTrack | null = null;
let bgmStopFn: (() => void) | null = null;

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
    masterGain.gain.value = 0.18; // SFX 전체 볼륨
    masterGain.connect(audioCtx.destination);
    bgmGain = audioCtx.createGain();
    bgmGain.gain.value = 0.08; // BGM 은 더 작게
    bgmGain.connect(audioCtx.destination);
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

// === 햅틱 (Vibration API) ===
// SFX 와 같이 트리거 — 모바일에서 행동 피드백 강화.
// 패턴: 단일 ms 또는 [진동, 정지, 진동...] 배열.
const HAPTIC_PATTERN: Partial<Record<SfxKey, number | number[]>> = {
  click: 8,
  cardDrop: 12,
  foundation: [10, 20, 18],
  lineClear: [15, 30, 25],
  tetrisLine: [25, 40, 25, 40, 50],
  brickBreak: 6,
  itemGet: [10, 20, 18],
  yutThrow: [40, 30, 50, 30, 70],
  yutLucky: [30, 25, 30, 25, 60],
  portalEnter: [25, 20, 35],
  levelUp: [40, 60, 40, 60, 80],
  gameWin: [60, 50, 60, 50, 120],
  gameLose: [180, 80, 80],
  // emote 는 진동 X (소셜 효과음)
};

export function isHapticEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
  // 기본 ON (사용자가 명시적으로 끄지 않은 한). 데스크탑은 navigator.vibrate 가 no-op.
  return localStorage.getItem(LS_HAPTIC_KEY) !== 'off';
}

export function setHapticEnabled(on: boolean): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(LS_HAPTIC_KEY, on ? 'on' : 'off');
}

function vibrate(pattern: number | number[]): void {
  if (!isHapticEnabled()) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // ignore — 일부 환경 (iOS Safari) 은 vibrate 미지원
  }
}

export function playSfx(key: SfxKey): void {
  // 햅틱은 SFX 비활성 상태에서도 트리거 (별도 토글). 단 throttle 은 같이 적용.
  const ctx = ensureAudio();

  // 너무 잦은 동일 SFX 는 throttle — 햅틱도 같이 throttle (Date.now 로 — ctx 없어도 동작)
  const minGap = RECENT_MS[key] ?? 0;
  const now = Date.now();
  if (lastPlayedAt[key] && now - lastPlayedAt[key] < minGap) return;
  lastPlayedAt[key] = now;

  // 햅틱 — SFX 토글과 별개로 항상 시도 (isHapticEnabled 내부에서 결정).
  const pat = HAPTIC_PATTERN[key];
  if (pat !== undefined) vibrate(pat);

  // 이하 오디오 출력.
  if (!isSfxEnabled()) return;
  if (!ctx || !masterGain) return;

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

// =====================================================================
// BGM — 짧은 배경음악 루프. 합성으로만 만들기 (오디오 파일 불필요).
// 각 페이지/게임에 다른 분위기. 외부 코드는 playBgm('hub'|'solitaire'|...) 호출만.
// =====================================================================

export type BgmTrack =
  | 'hub'
  | 'solitaire'
  | 'tetris'
  | 'breakout'
  | 'yutnori'
  | 'myroom'
  | 'freecell'
  | 'g2048'
  | 'match3'
  | 'minesweeper'
  | 'sudoku';

export function isBgmEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  // 사용자가 명시적으로 off 설정 안 했으면 on (BGM 의 존재를 알리기 위함).
  // 이전엔 default off 라서 처음 사용자는 BGM 이 아예 없는 줄 알았다.
  return localStorage.getItem(LS_BGM_KEY) !== 'off';
}

export function setBgmEnabled(on: boolean): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(LS_BGM_KEY, on ? 'on' : 'off');
  if (!on) stopBgm();
}

export function stopBgm(): void {
  if (bgmStopFn) {
    bgmStopFn();
    bgmStopFn = null;
  }
  bgmCurrentTrack = null;
}

/** iOS/Safari: AudioContext 가 'suspended' 면 BGM 이 안 들림 (사용자 제스처 필요).
 *  playBgm 호출 시 보류해 두었다가 첫 사용자 입력(tap/click/key)에서 자동 시작. */
let pendingBgm: BgmTrack | null = null;
let pendingUnlockBound = false;
function bindUserGestureUnlock(): void {
  if (pendingUnlockBound || typeof window === 'undefined') return;
  pendingUnlockBound = true;
  const unlock = () => {
    const ctx = ensureAudio();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (pendingBgm && ctx.state === 'running') {
      const t = pendingBgm;
      pendingBgm = null;
      // 다음 tick — resume 이 완전히 끝난 후.
      window.setTimeout(() => playBgm(t), 0);
    }
    // 한 번 unlock 되면 더 이상 청취 안 함.
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
    window.removeEventListener('touchstart', unlock);
  };
  window.addEventListener('pointerdown', unlock, { once: false });
  window.addEventListener('keydown', unlock, { once: false });
  window.addEventListener('touchstart', unlock, { once: false });
}

export function playBgm(track: BgmTrack): void {
  if (!isBgmEnabled()) return;
  if (bgmCurrentTrack === track) return; // 이미 같은 트랙 재생 중
  const ctx = ensureAudio();
  if (!ctx || !bgmGain) return;
  if (ctx.state === 'suspended') {
    // 사용자 제스처 전 — resume 시도 후, 여전히 suspended 면 보류.
    ctx.resume().catch(() => {});
    if (ctx.state === 'suspended') {
      pendingBgm = track;
      bindUserGestureUnlock();
      return;
    }
  }
  stopBgm();
  bgmCurrentTrack = track;
  bgmStopFn = startTrack(ctx, bgmGain, track);
}

/** 트랙별 멜로디 — 짧은 시퀀스를 무한 루프. */
function startTrack(ctx: AudioContext, out: GainNode, track: BgmTrack): () => void {
  // 음역/패턴: 각 트랙별로 다른 시퀀스 + 다른 음색 (sine/triangle/sawtooth).
  const NOTES = noteFreqs();
  let melody: { n: string; d: number }[];
  let wave: OscillatorType = 'triangle';
  let bpm = 96;
  switch (track) {
    case 'hub':
      // 우주 정거장 — 잔잔한 신비
      melody = [
        { n: 'C5', d: 0.5 }, { n: 'E5', d: 0.5 }, { n: 'G5', d: 0.5 }, { n: 'E5', d: 0.5 },
        { n: 'A4', d: 0.5 }, { n: 'C5', d: 0.5 }, { n: 'E5', d: 0.5 }, { n: 'C5', d: 0.5 },
        { n: 'F4', d: 0.5 }, { n: 'A4', d: 0.5 }, { n: 'C5', d: 0.5 }, { n: 'A4', d: 0.5 },
        { n: 'G4', d: 0.5 }, { n: 'B4', d: 0.5 }, { n: 'D5', d: 0.5 }, { n: 'B4', d: 0.5 },
      ];
      wave = 'sine';
      bpm = 84;
      break;
    case 'solitaire':
      // 잔잔한 카페 느낌
      melody = [
        { n: 'D4', d: 0.5 }, { n: 'F4', d: 0.5 }, { n: 'A4', d: 0.5 }, { n: 'D5', d: 0.5 },
        { n: 'C5', d: 0.5 }, { n: 'A4', d: 0.5 }, { n: 'F4', d: 0.5 }, { n: 'D4', d: 0.5 },
        { n: 'E4', d: 0.5 }, { n: 'G4', d: 0.5 }, { n: 'B4', d: 0.5 }, { n: 'E5', d: 0.5 },
        { n: 'D5', d: 0.5 }, { n: 'B4', d: 0.5 }, { n: 'G4', d: 0.5 }, { n: 'E4', d: 0.5 },
      ];
      wave = 'triangle';
      bpm = 92;
      break;
    case 'tetris':
      // 클래식 Korobeiniki 모티프 (저작권 free) — 신나는 chiptune.
      // 멜로디 + 베이스라인은 startTrack 안에서 분리해서 동시 재생.
      melody = [
        { n: 'E5', d: 0.5 }, { n: 'B4', d: 0.25 }, { n: 'C5', d: 0.25 },
        { n: 'D5', d: 0.5 }, { n: 'C5', d: 0.25 }, { n: 'B4', d: 0.25 },
        { n: 'A4', d: 0.5 }, { n: 'A4', d: 0.25 }, { n: 'C5', d: 0.25 },
        { n: 'E5', d: 0.5 }, { n: 'D5', d: 0.25 }, { n: 'C5', d: 0.25 },
        { n: 'B4', d: 0.75 }, { n: 'C5', d: 0.25 },
        { n: 'D5', d: 0.5 }, { n: 'E5', d: 0.5 },
        { n: 'C5', d: 0.5 }, { n: 'A4', d: 0.5 },
        { n: 'A4', d: 1.0 },
      ];
      wave = 'square';
      bpm = 144;
      break;
    case 'breakout':
      melody = [
        { n: 'C5', d: 0.25 }, { n: 'E5', d: 0.25 }, { n: 'G5', d: 0.25 }, { n: 'E5', d: 0.25 },
        { n: 'F5', d: 0.25 }, { n: 'A5', d: 0.25 }, { n: 'C6', d: 0.25 }, { n: 'A5', d: 0.25 },
        { n: 'G5', d: 0.25 }, { n: 'E5', d: 0.25 }, { n: 'C5', d: 0.25 }, { n: 'E5', d: 0.25 },
        { n: 'D5', d: 0.5 }, { n: 'B4', d: 0.5 },
      ];
      wave = 'sawtooth';
      bpm = 120;
      break;
    case 'yutnori':
      // 한국 전통 5음계 (대략 도-레-미-솔-라)
      melody = [
        { n: 'C5', d: 0.5 }, { n: 'D5', d: 0.5 }, { n: 'E5', d: 1 },
        { n: 'G5', d: 0.5 }, { n: 'A5', d: 0.5 }, { n: 'G5', d: 1 },
        { n: 'E5', d: 0.5 }, { n: 'D5', d: 0.5 }, { n: 'C5', d: 1 },
      ];
      wave = 'sine';
      bpm = 88;
      break;
    case 'myroom':
      // lo-fi 느낌
      melody = [
        { n: 'A4', d: 0.75 }, { n: 'C5', d: 0.25 }, { n: 'E5', d: 0.5 }, { n: 'D5', d: 0.5 },
        { n: 'F4', d: 0.75 }, { n: 'A4', d: 0.25 }, { n: 'C5', d: 0.5 }, { n: 'B4', d: 0.5 },
        { n: 'G4', d: 0.75 }, { n: 'B4', d: 0.25 }, { n: 'D5', d: 0.5 }, { n: 'C5', d: 0.5 },
        { n: 'E4', d: 0.75 }, { n: 'G4', d: 0.25 }, { n: 'B4', d: 0.5 }, { n: 'A4', d: 0.5 },
      ];
      wave = 'triangle';
      bpm = 76;
      break;
    case 'freecell':
      // 살롱 피아노 분위기 — 솔리테어보다 조금 더 빠르고 가벼움
      melody = [
        { n: 'G4', d: 0.5 }, { n: 'B4', d: 0.5 }, { n: 'D5', d: 0.5 }, { n: 'G5', d: 0.5 },
        { n: 'F5', d: 0.5 }, { n: 'D5', d: 0.5 }, { n: 'B4', d: 0.5 }, { n: 'G4', d: 0.5 },
        { n: 'C5', d: 0.5 }, { n: 'E5', d: 0.5 }, { n: 'G5', d: 0.5 }, { n: 'C6', d: 0.5 },
        { n: 'A5', d: 0.5 }, { n: 'F5', d: 0.5 }, { n: 'C5', d: 0.5 }, { n: 'A4', d: 0.5 },
      ];
      wave = 'triangle';
      bpm = 104;
      break;
    case 'g2048':
      // 정돈된 8-bit 멜로디 — 끊임 없이 합치는 리듬감
      melody = [
        { n: 'C5', d: 0.25 }, { n: 'E5', d: 0.25 }, { n: 'G5', d: 0.5 },
        { n: 'C5', d: 0.25 }, { n: 'E5', d: 0.25 }, { n: 'G5', d: 0.5 },
        { n: 'A4', d: 0.25 }, { n: 'C5', d: 0.25 }, { n: 'F5', d: 0.5 },
        { n: 'A4', d: 0.25 }, { n: 'C5', d: 0.25 }, { n: 'F5', d: 0.5 },
        { n: 'G4', d: 0.25 }, { n: 'B4', d: 0.25 }, { n: 'D5', d: 0.5 },
        { n: 'G4', d: 0.25 }, { n: 'B4', d: 0.25 }, { n: 'D5', d: 0.5 },
      ];
      wave = 'square';
      bpm = 132;
      break;
    case 'match3':
      // 정원의 화려한 왈츠 — 3/4 분위기
      melody = [
        { n: 'F5', d: 0.5 }, { n: 'A5', d: 0.25 }, { n: 'C6', d: 0.25 },
        { n: 'A5', d: 0.5 }, { n: 'F5', d: 0.25 }, { n: 'D5', d: 0.25 },
        { n: 'E5', d: 0.5 }, { n: 'G5', d: 0.25 }, { n: 'B5', d: 0.25 },
        { n: 'G5', d: 0.5 }, { n: 'E5', d: 0.25 }, { n: 'C5', d: 0.25 },
        { n: 'D5', d: 0.5 }, { n: 'F5', d: 0.25 }, { n: 'A5', d: 0.25 },
        { n: 'F5', d: 1 },
      ];
      wave = 'triangle';
      bpm = 116;
      break;
    case 'minesweeper':
      // 미스터리/탐험 분위기 — 단조 + 느린 박자, 긴장감
      melody = [
        { n: 'A4', d: 0.75 }, { n: 'C5', d: 0.25 }, { n: 'E5', d: 1 },
        { n: 'D5', d: 0.5 }, { n: 'C5', d: 0.5 }, { n: 'A4', d: 1 },
        { n: 'F4', d: 0.75 }, { n: 'A4', d: 0.25 }, { n: 'C5', d: 1 },
        { n: 'B4', d: 0.5 }, { n: 'A4', d: 0.5 }, { n: 'G4', d: 1 },
      ];
      wave = 'sawtooth';
      bpm = 88;
      break;
    case 'sudoku':
      // 차분한 사색 — 느린 미니멀 신스
      melody = [
        { n: 'D4', d: 1 }, { n: 'F4', d: 1 }, { n: 'A4', d: 1 }, { n: 'F4', d: 1 },
        { n: 'C4', d: 1 }, { n: 'E4', d: 1 }, { n: 'G4', d: 1 }, { n: 'E4', d: 1 },
        { n: 'B3', d: 1 }, { n: 'D4', d: 1 }, { n: 'F4', d: 1 }, { n: 'D4', d: 1 },
      ];
      wave = 'sine';
      bpm = 72;
      break;
  }

  const beatSec = 60 / bpm;
  const totalSec = melody.reduce((s, n) => s + n.d * beatSec, 0);
  let stopped = false;

  // 신나는 게임은 bass + kick drum 추가.
  // 차분한 게임 (solitaire/yutnori/myroom/sudoku/minesweeper) 은 melody 만.
  const withBassDrums = track === 'tetris' || track === 'g2048' || track === 'match3' || track === 'breakout';

  function loop() {
    if (stopped) return;
    const startTime = ctx.currentTime + 0.05;
    let t = startTime;

    // 1) 메인 멜로디
    for (const note of melody) {
      const freq = NOTES[note.n];
      if (freq) {
        const dur = note.d * beatSec;
        const osc = ctx.createOscillator();
        osc.type = wave;
        osc.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.5, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(g);
        g.connect(out);
        osc.start(t);
        osc.stop(t + dur + 0.05);
        t += dur;
      } else {
        t += note.d * beatSec;
      }
    }

    // 2) Tetris 전용 — bassline (한 옥타브 아래 sawtooth) + kick drum (매 박마다)
    if (withBassDrums) {
      // 베이스 패턴 — 멜로디와 같은 길이로 깔린다. 단순 i-V-vi-IV 진행.
      const bass: { n: string; d: number }[] = [
        { n: 'A3', d: 1 }, { n: 'A3', d: 1 },
        { n: 'E3', d: 1 }, { n: 'E3', d: 1 },
        { n: 'F3', d: 1 }, { n: 'F3', d: 1 },
        { n: 'G3', d: 1 }, { n: 'G3', d: 1 },
      ];
      let bt = startTime;
      const bassEnd = startTime + totalSec;
      while (bt < bassEnd) {
        for (const note of bass) {
          if (bt >= bassEnd) break;
          const freq = NOTES[note.n];
          if (freq) {
            const dur = Math.min(note.d * beatSec, bassEnd - bt);
            const osc = ctx.createOscillator();
            osc.type = 'sawtooth';
            osc.frequency.value = freq;
            const g = ctx.createGain();
            g.gain.setValueAtTime(0, bt);
            g.gain.linearRampToValueAtTime(0.35, bt + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, bt + dur);
            // 저음 필터
            const filt = ctx.createBiquadFilter();
            filt.type = 'lowpass';
            filt.frequency.value = 700;
            osc.connect(filt);
            filt.connect(g);
            g.connect(out);
            osc.start(bt);
            osc.stop(bt + dur + 0.05);
            bt += dur;
          } else {
            bt += note.d * beatSec;
          }
        }
      }

      // Kick drum — 매 박 (4 분음표) 마다 짧은 노이즈
      const kickCount = Math.floor(totalSec / beatSec);
      for (let i = 0; i < kickCount; i++) {
        const kt = startTime + i * beatSec;
        const dur = 0.08;
        // 짧은 sine + noise — kick 느낌
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(120, kt);
        osc.frequency.exponentialRampToValueAtTime(40, kt + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.55, kt);
        g.gain.exponentialRampToValueAtTime(0.0001, kt + dur);
        osc.connect(g);
        g.connect(out);
        osc.start(kt);
        osc.stop(kt + dur + 0.02);
      }
    }

    // 다음 루프 예약 — 끝나기 0.3초 전에 다시 호출
    const id = window.setTimeout(loop, (totalSec - 0.3) * 1000);
    stopFns.push(() => window.clearTimeout(id));
  }

  const stopFns: Array<() => void> = [];
  loop();
  return () => {
    stopped = true;
    for (const f of stopFns) f();
  };
}

// 음 이름 → 주파수 (Hz). C4 = 261.63
function noteFreqs(): Record<string, number> {
  const A4 = 440;
  const semis: Record<string, number> = {
    C: -9, 'C#': -8, D: -7, 'D#': -6, E: -5, F: -4,
    'F#': -3, G: -2, 'G#': -1, A: 0, 'A#': 1, B: 2,
  };
  const out: Record<string, number> = {};
  for (const [name, semi] of Object.entries(semis)) {
    for (let oct = 2; oct <= 6; oct++) {
      const dist = semi + (oct - 4) * 12;
      out[`${name}${oct}`] = A4 * Math.pow(2, dist / 12);
    }
  }
  return out;
}
