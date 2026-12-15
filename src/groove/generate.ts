import { GENRES } from "./genres.js";
import { Rng } from "./rng.js";
import { DRUM_NOTES, Genre, Hit, Instrument, Pattern, STEPS_PER_BAR } from "./types.js";

export interface GenerateOptions {
  genre: Genre;
  bars?: number;
  bpm?: number;
  key?: { tonic: number; mode: "major" | "minor" };
  seed?: number;
  swing?: number;
  /** 0..1, random velocity variation. */
  humanize?: number;
  /** Adds extra percussion and hat 16ths. */
  busy?: boolean;
}

/** Bass/log-drum register: tonic placed in MIDI 30..41 (F#1..F2). */
export function rootNote(tonic: number): number {
  return 24 + tonic + (tonic < 6 ? 12 : 0);
}

const clampVel = (v: number) => Math.max(1, Math.min(127, Math.round(v)));

export function generateGroove(opts: GenerateOptions): Pattern {
  const spec = GENRES[opts.genre];
  const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
  const rng = new Rng(seed);
  const bars = Math.max(1, Math.min(32, opts.bars ?? 4));
  const bpm = Math.max(spec.bpm.min - 6, Math.min(spec.bpm.max + 6, opts.bpm ?? spec.bpm.default));
  const key = opts.key ?? { tonic: rng.pick([0, 2, 4, 5, 7, 9, 11]), mode: "minor" as const };
  const hum = opts.humanize ?? 0.3;
  const busy = opts.busy ?? false;
  const swing = opts.swing ?? (opts.genre === "amapiano" ? 0.25 : opts.genre === "afrohouse" ? 0.05 : 0.1);
  const root = rootNote(key.tonic);
  const v = (base: number, spread = 6) => clampVel(base + (rng.next() * 2 - 1) * spread * (0.5 + hum));

  const tracks: Partial<Record<Instrument, Hit[]>> = {};
  const add = (inst: Instrument, bar: number, step: number, note: number, vel: number, len = 1) => {
    (tracks[inst] ??= []).push({ step: bar * STEPS_PER_BAR + step, note, vel: clampVel(vel), len });
  };

  // ---- per-genre bar templates (chosen once per pattern, varied per bar) ----
  const syncoKicks = rng.sample([3, 6, 7, 10, 11, 14, 15], rng.int(2, 3)).sort((a, b) => a - b);
  const percSteps = rng.sample([3, 6, 9, 11, 14], rng.int(2, busy ? 5 : 3)).sort((a, b) => a - b);
  const logSteps = rng.sample([3, 6, 7, 10, 11, 14, 15], rng.int(3, 5)).sort((a, b) => a - b);
  const pentatonic = [0, 3, 5, 7, 10].map((s) => (key.tonic + s) % 12); // minor pentatonic, in scale for natural minor
  const logPitch = (pc: number) => 33 + ((pc - 33 + 1200) % 12); // A1..G#2 range
  const logNotes = logSteps.map(() => logPitch(rng.pick(pentatonic)));

  for (let bar = 0; bar < bars; bar++) {
    const fillBar = bars >= 4 && bar % 4 === 3;

    if (opts.genre === "afrobeats") {
      add("kick", bar, 0, DRUM_NOTES.kick, v(115));
      if (rng.chance(0.4)) add("kick", bar, 8, DRUM_NOTES.kick, v(105));
      const ks = syncoKicks.filter(() => !rng.chance(0.15));
      for (const s of (ks.length ? ks : [syncoKicks[0]])) add("kick", bar, s, DRUM_NOTES.kick, v(100));
      for (const s of [4, 12]) add("snare", bar, s, DRUM_NOTES.snare, v(108));
      if (rng.chance(0.4)) add("snare", bar, 15, DRUM_NOTES.snare, v(48, 6));
      if (fillBar) for (const s of [13, 14, 15]) add("snare", bar, s, DRUM_NOTES.snare, v(70 + (s - 13) * 12));
      for (let s = 0; s < 16; s += 2) add("hat", bar, s, DRUM_NOTES.hat, v(s % 4 === 0 ? 96 : 74));
      if (busy || rng.chance(0.5)) for (let s = 1; s < 16; s += 2) if (rng.chance(0.35)) add("hat", bar, s, DRUM_NOTES.hat, v(52));
      for (let s = 0; s < 16; s++) if (!(rng.chance(0.12) && s % 4 !== 0)) add("shaker", bar, s, DRUM_NOTES.shaker, v(s % 4 === 0 ? 70 : s % 2 === 0 ? 90 : 55, 8));
      for (const s of percSteps) add("perc", bar, s, DRUM_NOTES.perc, v(88));
      const kickSteps = (tracks.kick ?? []).filter((h) => h.step >= bar * 16 && h.step < (bar + 1) * 16).map((h) => h.step % 16).sort((a, b) => a - b);
      kickSteps.forEach((s, i) => {
        const next = kickSteps[i + 1] ?? 16;
        const n = s === 0 ? root : rng.chance(0.25) ? root + rng.pick([7, 12]) : root;
        add("bass", bar, s, n, v(104), Math.max(1, Math.min(4, next - s)));
      });
    }

    if (opts.genre === "amapiano") {
      for (const s of [0, 8]) add("kick", bar, s, DRUM_NOTES.kick, v(112));
      for (const s of [4, 12]) if (rng.chance(0.5)) add("kick", bar, s, DRUM_NOTES.kick, v(96));
      for (const s of [4, 12]) add("clap", bar, s, DRUM_NOTES.clap, v(104));
      if (rng.chance(0.3)) add("clap", bar, 15, DRUM_NOTES.clap, v(44, 6));
      let dropped = 0;
      for (let s = 0; s < 16; s++) {
        if (s % 4 !== 0 && dropped < 3 && rng.chance(0.1)) { dropped++; continue; }
        add("shaker", bar, s, DRUM_NOTES.shaker, v(s % 4 === 0 ? 60 : s % 2 === 0 ? 92 : 48, 8));
      }
      if (rng.chance(0.6)) for (const s of [2, 6, 10, 14]) add("hat", bar, s, DRUM_NOTES.hat, v(72));
      // log drum phrase: root on the downbeat, answer phrase varies every other bar
      add("logdrum", bar, 0, root, v(108), 3);
      logSteps.forEach((s, i) => {
        let n = logNotes[i];
        if (bar % 2 === 1 && rng.chance(0.4)) n = logPitch(rng.pick(pentatonic));
        add("logdrum", bar, s, n, v(96), rng.int(1, 3));
      });
    }

    if (opts.genre === "afrohouse") {
      for (const s of [0, 4, 8, 12]) add("kick", bar, s, DRUM_NOTES.kick, v(118, 4));
      for (const s of [4, 12]) add("clap", bar, s, DRUM_NOTES.clap, v(100));
      for (const s of [2, 6, 10, 14]) add("openhat", bar, s, DRUM_NOTES.openhat, v(88));
      const hatSteps: number[] = [];
      for (let s = 0; s < 16; s++) if (rng.chance(0.6)) hatSteps.push(s);
      for (let s = 0; hatSteps.length < 8; s += 2) if (!hatSteps.includes(s)) hatSteps.push(s);
      for (const s of hatSteps) add("hat", bar, s, DRUM_NOTES.hat, v(s % 2 ? 56 : 78));
      for (const s of rng.sample([1, 3, 5, 7, 9, 11, 13, 15, 6, 10], rng.int(2, busy ? 6 : 4))) add("perc", bar, s, DRUM_NOTES.perc, v(84));
      add("bass", bar, 0, root, v(106), 2);
      for (const s of [2, 6, 10, 14]) if (rng.chance(0.75)) add("bass", bar, s, rng.chance(0.3) ? root + rng.pick([7, 12]) : root, v(98), 2);
      if (fillBar) for (const s of [14, 15]) add("clap", bar, s, DRUM_NOTES.clap, v(72));
    }
  }

  return { genre: opts.genre, bpm, bars, swing, key, seed, tracks };
}

/** Compact ASCII view of one bar per instrument ("x" = hit, "." = rest) for chat output. */
export function asciiGrid(p: Pattern, bar = 0): string {
  const rows: string[] = [`bar ${bar + 1}  | 1   .   2   .   3   .   4   .`];
  for (const [inst, hits] of Object.entries(p.tracks)) {
    const cells = Array.from({ length: 16 }, (_, s) => ((hits ?? []).some((h) => h.step === bar * 16 + s) ? "x" : "."));
    rows.push(`${inst.padEnd(8)}| ${cells.join(" ")}`);
  }
  return rows.join("\n");
}
