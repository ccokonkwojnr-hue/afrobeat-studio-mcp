import type { AudioBuffer } from "../src/audio/wav.js";

export const SR = 44100;

export function sine(freq: number, amp: number, sec: number, sr = SR): Float32Array {
  const n = Math.floor(sec * sr);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = amp * Math.sin((2 * Math.PI * freq * i) / sr);
  return x;
}

export function stereo(l: Float32Array, r: Float32Array = l, sr = SR): AudioBuffer {
  return { sampleRate: sr, channels: [l, r] };
}

/** Deterministic pseudo-random noise (mulberry32). */
export function noise(n: number, amp: number, seed = 1): Float32Array {
  let a = seed >>> 0;
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    x[i] = amp * ((((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1);
  }
  return x;
}

/** Kick-like bursts (decaying 60 Hz sine) on every beat, plus hat-like noise on off-beats. */
export function clickTrack(bpm: number, sec: number, sr = SR): AudioBuffer {
  const n = Math.floor(sec * sr);
  const x = new Float32Array(n);
  const beat = (60 / bpm) * sr;
  const hat = noise(n, 0.15, 7);
  for (let b = 0; b * beat < n; b++) {
    const s = Math.round(b * beat);
    for (let i = 0; i < 0.12 * sr && s + i < n; i++) x[s + i] += 0.8 * Math.exp(-i / (0.03 * sr)) * Math.sin((2 * Math.PI * 60 * i) / sr);
    const h = Math.round((b + 0.5) * beat);
    for (let i = 0; i < 0.03 * sr && h + i < n; i++) x[h + i] += hat[h + i] * Math.exp(-i / (0.008 * sr));
  }
  return stereo(x);
}

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** Chord progression with 3 harmonics per note: each chord lasts `chordSec`. */
export function chords(progression: number[][], chordSec: number, sr = SR): AudioBuffer {
  const parts = progression.map((notes) => {
    const x = new Float32Array(Math.floor(chordSec * sr));
    for (const m of notes)
      for (let h = 1; h <= 3; h++) {
        const s = sine(midiHz(m) * h, 0.2 / h, chordSec, sr);
        for (let i = 0; i < x.length; i++) x[i] += s[i];
      }
    return x;
  });
  const out = new Float32Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return stereo(out);
}
