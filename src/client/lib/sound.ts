import { load, save } from './storage';

// Tiny synthesized chimes — no audio assets to load.
let ctx: AudioContext | null = null;
let muted = load('trodden:muted') === '1';

const audio = (): AudioContext | null => {
  if (muted) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
};

const tone = (freq: number, at: number, length: number, gain: number, type: OscillatorType = 'sine') => {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + at;
  const osc = a.createOscillator();
  const amp = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(gain, t + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(amp).connect(a.destination);
  osc.start(t);
  osc.stop(t + length + 0.05);
};

// A major pentatonic, so any run of lanterns sounds like a little tune.
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];

export const sound = {
  isMuted: () => muted,
  setMuted: (value: boolean) => {
    muted = value;
    save('trodden:muted', value ? '1' : null);
  },
  step: () => tone(220, 0, 0.06, 0.025, 'triangle'),
  lantern: (index: number) => {
    const f = SCALE[index % SCALE.length] ?? 660;
    tone(f, 0, 0.9, 0.08);
    tone(f * 2, 0.02, 0.5, 0.025);
  },
  bump: () => tone(110, 0, 0.12, 0.05, 'triangle'),
  finish: (onPar: boolean) => {
    const notes = onPar ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25, 783.99];
    notes.forEach((f, i) => tone(f, i * 0.11, 1.1, 0.07));
  },
};
