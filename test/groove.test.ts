import test from "node:test";
import assert from "node:assert/strict";
import { generateGroove } from "../src/groove/generate.js";
import { evaluatePattern } from "../src/groove/evaluate.js";
import { GENRE_IDS } from "../src/groove/genres.js";
import { Pattern } from "../src/groove/types.js";
import { writeMidi } from "../src/midi/write.js";
import { readMidi } from "../src/midi/read.js";

const clone = (p: Pattern): Pattern => JSON.parse(JSON.stringify(p));
const failed = (p: Pattern, id: string) => !evaluatePattern(p).checks.find((c) => c.id === id)!.pass;

test("same seed + params gives the identical groove; different seeds differ", () => {
  const a = generateGroove({ genre: "afrobeats", seed: 5 }), b = generateGroove({ genre: "afrobeats", seed: 5 });
  assert.deepEqual(a, b);
  assert.notDeepEqual(generateGroove({ genre: "afrobeats", seed: 6 }).tracks, a.tracks);
});

test("every genre satisfies its own rules across 50 seeds", () => {
  for (const g of GENRE_IDS) for (let s = 1; s <= 50; s++) {
    const e = evaluatePattern(generateGroove({ genre: g, seed: s }));
    assert.ok(e.allPass, `${g} seed ${s}: ${e.checks.filter((c) => !c.pass).map((c) => c.id + ": " + c.detail).join("; ")}`);
  }
});

test("a pattern from one genre fails the other genres' rules (evaluator discriminates)", () => {
  for (const a of GENRE_IDS) for (const b of GENRE_IDS) {
    if (a === b) continue;
    for (let s = 1; s <= 20; s++) assert.equal(evaluatePattern(generateGroove({ genre: a, seed: s }), b).allPass, false, `${a} passed as ${b} (seed ${s})`);
  }
});

test("mutations are caught by the specific rule they break", () => {
  const base = generateGroove({ genre: "afrobeats", seed: 11 });
  const noBackbeat = clone(base); noBackbeat.tracks.snare = noBackbeat.tracks.snare!.filter((h) => h.step % 16 !== 4);
  assert.ok(failed(noBackbeat, "backbeat"));
  const fast = clone(base); fast.bpm = 140;
  assert.ok(failed(fast, "tempo"));
  const strictOff = clone(base); strictOff.tracks.bass!.push({ step: 6, note: (base.key.tonic + 1) % 12 + 36, vel: 90, len: 1 }); // minor 2nd above tonic: never in natural minor
  assert.ok(failed(strictOff, "bass_in_key"));
  const flat = clone(base); flat.tracks.hat!.forEach((h) => (h.vel = 90));
  assert.ok(failed(flat, "hat_dynamics"));
  const kickOnBackbeat = clone(base); kickOnBackbeat.tracks.kick!.push({ step: 4, note: 36, vel: 100, len: 1 });
  assert.ok(failed(kickOnBackbeat, "kick_clear_of_backbeat"));
  const four = generateGroove({ genre: "afrohouse", seed: 2 }); four.tracks.kick = four.tracks.kick!.filter((h) => h.step % 16 !== 8);
  assert.ok(failed(four, "kick_four"));
});

test("MIDI round-trip preserves tempo, bars, drum steps, swing and the rule score", () => {
  for (const g of GENRE_IDS) for (const s of [1, 2, 3]) {
    const p = generateGroove({ genre: g, seed: s, bars: 4, bpm: undefined });
    const bytes = writeMidi(p);
    assert.equal(String.fromCharCode(...bytes.subarray(0, 4)), "MThd");
    const back = readMidi(bytes, { genre: g, tonic: p.key.tonic, mode: p.key.mode });
    assert.ok(Math.abs(back.bpm - p.bpm) < 0.2, `${g} bpm ${back.bpm} vs ${p.bpm}`);
    assert.equal(back.bars, p.bars);
    assert.ok(Math.abs(back.swing - p.swing) < 0.03, `${g} swing ${back.swing} vs ${p.swing}`);
    for (const inst of ["kick", "clap", "snare", "hat", "shaker"] as const) {
      const a = (p.tracks[inst] ?? []).map((h) => h.step).sort((x, y) => x - y), b = (back.tracks[inst] ?? []).map((h) => h.step).sort((x, y) => x - y);
      assert.deepEqual(b, a, `${g} seed ${s} ${inst}`);
    }
    assert.equal(evaluatePattern(back).score, evaluatePattern(p).score, `${g} score changed after round-trip`);
  }
});
