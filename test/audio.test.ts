import test from "node:test";
import assert from "node:assert/strict";
import { decodeWav, encodeWav16 } from "../src/audio/wav.js";
import { analyzeMix } from "../src/audio/analysis.js";
import { deriveWarnings } from "../src/audio/warnings.js";
import { integratedLoudness } from "../src/audio/loudness.js";
import { estimateTempo } from "../src/audio/tempo.js";
import { estimateKey } from "../src/audio/key.js";
import { SR, sine, stereo, noise, clickTrack, chords } from "./synth.js";

test("WAV encode/decode round-trips", () => {
  const src = stereo(sine(440, 0.5, 0.2));
  const back = decodeWav(encodeWav16(src));
  assert.equal(back.sampleRate, SR);
  assert.equal(back.channels.length, 2);
  assert.equal(back.channels[0].length, src.channels[0].length);
  for (let i = 0; i < 100; i++) assert.ok(Math.abs(back.channels[0][i] - src.channels[0][i]) < 1e-4);
});

test("rejects non-WAV input with a clear message", () => {
  assert.throws(() => decodeWav(new Uint8Array(100)), /Not a WAV/);
});

test("loudness: -23 dBFS stereo 997 Hz sine reads about -23 LUFS (EBU reference)", () => {
  const amp = Math.pow(10, -23 / 20);
  const { integratedLUFS } = integratedLoudness(stereo(sine(997, amp, 6)));
  assert.ok(integratedLUFS !== null && Math.abs(integratedLUFS + 23) < 0.35, `got ${integratedLUFS}`);
});

test("loudness: halving amplitude lowers LUFS by 6 dB", () => {
  const a = integratedLoudness(stereo(sine(1000, 0.4, 5))).integratedLUFS!;
  const b = integratedLoudness(stereo(sine(1000, 0.2, 5))).integratedLUFS!;
  assert.ok(Math.abs(a - b - 6.02) < 0.05);
});

test("band energies land in the right band", () => {
  const low = analyzeMix(stereo(sine(100, 0.5, 3))).bandRMS;
  assert.ok(low.low > 5 * low.presence, "100 Hz should be mostly in the low band");
  const pres = analyzeMix(stereo(sine(3000, 0.5, 3))).bandRMS;
  assert.ok(pres.presence > 5 * pres.low, "3 kHz should be mostly in the presence band");
});

test("mono-compatibility: identical L/R is stable, inverted L/R warns", () => {
  const s = sine(220, 0.5, 2);
  const inv = s.map((v) => -v);
  const mono = analyzeMix(stereo(s, s));
  assert.ok(Math.abs(mono.correlation - 1) < 1e-6);
  assert.equal(deriveWarnings(mono).mono.status, "ok");
  const out = analyzeMix(stereo(s, inv));
  assert.ok(out.correlation < -0.99);
  assert.equal(deriveWarnings(out).mono.status, "warn");
});

test("limiter warning fires on pinned, squashed peaks", () => {
  const sq = sine(200, 1, 2).map((v) => (v >= 0 ? 0.999 : -0.999));
  const w = deriveWarnings(analyzeMix(stereo(sq)));
  assert.equal(w.limiter.status, "warn");
});

test("harshness warning fires on bright noise", () => {
  const n = noise(SR * 2, 0.4, 3);
  // crude high-pass by first difference makes the spectrum bright
  const bright = n.map((v, i) => (i ? v - n[i - 1] : v) * 0.5);
  const w = deriveWarnings(analyzeMix(stereo(bright)));
  assert.notEqual(w.harsh.status, "ok");
});

for (const bpm of [92, 100, 118, 124]) {
  test(`tempo: ${bpm} BPM click track`, () => {
    const t = estimateTempo(clickTrack(bpm, 30));
    assert.ok(t, "tempo detected");
    assert.ok(Math.abs(t!.bpm - bpm) <= 1.5, `expected ${bpm}, got ${t!.bpm}`);
  });
}

test("key: C major progression", () => {
  const prog = [[48, 52, 55], [53, 57, 60], [55, 59, 62], [48, 52, 55]];
  const k = estimateKey(chords(prog, 4));
  assert.equal(k?.key, "C major");
});

test("key: A minor progression", () => {
  const prog = [[57, 60, 64], [62, 65, 69], [64, 68, 71], [57, 60, 64]]; // Am Dm E Am
  const k = estimateKey(chords(prog, 4));
  assert.equal(k?.key, "A minor");
});
