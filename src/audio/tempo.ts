/** Tempo estimation: multi-band onset envelope + comb-filtered autocorrelation. */
import { AudioBuffer } from "./wav.js";
import { filter, highpass, lowpass } from "./biquad.js";

export interface TempoEstimate {
  bpm: number;
  /** 0..1, how much the winning tempo stands out from the average candidate score. */
  confidence: number;
  /** Octave alternatives (half/double) inside the search range. */
  alternatives: number[];
}

const HOP_SEC = 0.01;

function onsetEnvelope(buf: AudioBuffer, maxSeconds: number): Float64Array {
  const sr = buf.sampleRate;
  const mono = buf.channels[0];
  const len = Math.min(mono.length, Math.floor(maxSeconds * sr));
  const x = mono.subarray(0, len);
  const bands = [
    filter(x, [lowpass(200, sr)]),
    filter(x, [highpass(200, sr), lowpass(2000, sr)]),
    filter(x, [highpass(2000, sr)]),
  ];
  const hop = Math.max(1, Math.round(sr * HOP_SEC));
  const frames = Math.floor(len / hop);
  const env = new Float64Array(frames);
  for (const b of bands) {
    let prev = 0;
    for (let f = 0; f < frames; f++) {
      let s = 0;
      for (let i = f * hop; i < (f + 1) * hop; i++) s += b[i] * b[i];
      const level = Math.log1p(1000 * Math.sqrt(s / hop));
      env[f] += Math.max(0, level - prev);
      prev = level;
    }
  }
  return env;
}

function acf(env: Float64Array, lag: number): number {
  const l0 = Math.floor(lag), frac = lag - l0;
  const at = (l: number) => {
    let s = 0;
    for (let i = 0; i + l < env.length; i++) s += env[i] * env[i + l];
    return s / (env.length - l);
  };
  return at(l0) * (1 - frac) + at(l0 + 1) * frac;
}

export function estimateTempo(buf: AudioBuffer, opts: { minBpm?: number; maxBpm?: number; maxSeconds?: number } = {}): TempoEstimate | null {
  const minBpm = opts.minBpm ?? 70, maxBpm = opts.maxBpm ?? 160; // Afrobeats-family music sits well below 160 BPM; wider ranges invite double-tempo errors
  const env = onsetEnvelope(buf, opts.maxSeconds ?? 60);
  if (env.length < 300) return null;
  const mean = env.reduce((a, b) => a + b, 0) / env.length;
  for (let i = 0; i < env.length; i++) env[i] -= mean;
  const energy = env.reduce((a, b) => a + b * b, 0);
  if (energy < 1e-9) return null;

  const score = (bpm: number) => {
    const T = 60 / bpm / HOP_SEC;
    let s = 0;
    for (let k = 1; k <= 4; k++) if (k * T < env.length - 2) s += acf(env, k * T) / k;
    return s;
  };
  const grid: Array<{ bpm: number; s: number }> = [];
  for (let b = minBpm; b <= maxBpm; b += 0.5) grid.push({ bpm: b, s: score(b) });
  // weak log-normal prior around 110 BPM to break octave ties without overriding clear evidence
  const prior = (b: number) => Math.exp(-0.5 * (Math.log2(b / 110) / 0.8) ** 2);
  const weighted = grid.map((g) => ({ ...g, w: g.s * (0.6 + 0.4 * prior(g.bpm)) }));
  let best = weighted[0];
  for (const g of weighted) if (g.w > best.w) best = g;
  if (best.s <= 0) return null;

  const avg = grid.reduce((a, g) => a + Math.max(0, g.s), 0) / grid.length;
  const confidence = Math.max(0, Math.min(1, 1 - avg / best.s));
  const alts = [best.bpm / 2, best.bpm * 2].filter((b) => b >= minBpm && b <= maxBpm).map((b) => Math.round(b * 10) / 10);
  return { bpm: Math.round(best.bpm * 10) / 10, confidence: Math.round(confidence * 100) / 100, alternatives: alts };
}
