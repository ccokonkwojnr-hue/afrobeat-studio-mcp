import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { asciiGrid, generateGroove, GenerateOptions } from "../groove/generate.js";
import { evaluatePattern } from "../groove/evaluate.js";
import { GENRES, GENRE_IDS } from "../groove/genres.js";
import { Genre, NOTE_NAMES } from "../groove/types.js";
import { writeMidi } from "../midi/write.js";
import { readMidi } from "../midi/read.js";

export interface GrooveParams {
  genre: Genre;
  bars?: number;
  bpm?: number;
  key_tonic?: string;
  key_mode?: "major" | "minor";
  seed?: number;
  swing?: number;
  humanize?: number;
  busy?: boolean;
}

export function parseTonic(s: string | undefined): number | undefined {
  if (!s) return undefined;
  const t = s.trim().replace("♯", "#").replace("♭", "b");
  const sharp = NOTE_NAMES.indexOf(t.charAt(0).toUpperCase() + t.slice(1));
  if (sharp >= 0) return sharp;
  const flats: Record<string, number> = { Db: 1, Eb: 3, Gb: 6, Ab: 8, Bb: 10 };
  const f = flats[t.charAt(0).toUpperCase() + t.slice(1)];
  if (f !== undefined) return f;
  throw new Error(`Unrecognised key "${s}". Use a note name like A, C#, Bb.`);
}

export function toOptions(p: GrooveParams): GenerateOptions {
  const tonic = parseTonic(p.key_tonic);
  return {
    genre: p.genre, bars: p.bars, bpm: p.bpm, seed: p.seed ?? Math.floor(Math.random() * 2 ** 31),
    swing: p.swing, humanize: p.humanize, busy: p.busy,
    key: tonic === undefined ? undefined : { tonic, mode: p.key_mode ?? "minor" },
  };
}

function summarise(e: ReturnType<typeof evaluatePattern>) {
  return {
    score: `${e.passed}/${e.total}`,
    failed: e.checks.filter((c) => !c.pass).map((c) => ({ rule: c.id, detail: c.detail })),
  };
}

export function previewGroove(p: GrooveParams) {
  const pat = generateGroove(toOptions(p));
  return {
    params: { genre: pat.genre, bars: pat.bars, bpm: pat.bpm, key: `${NOTE_NAMES[pat.key.tonic]} ${pat.key.mode}`, seed: pat.seed, swing: pat.swing },
    tip: "Pass the same params (including seed) to export_midi to write this exact groove to a file.",
    bar1: asciiGrid(pat, 0),
    ruleCheck: summarise(evaluatePattern(pat)),
  };
}

export async function exportMidi(p: GrooveParams & { output_path?: string }) {
  const opts = toOptions(p);
  const pat = generateGroove(opts);
  const out = p.output_path ?? join(tmpdir(), `afrobeat-${pat.genre}-${pat.seed}.mid`);
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, writeMidi(pat));
  return {
    file: out,
    params: { genre: pat.genre, bars: pat.bars, bpm: pat.bpm, key: `${NOTE_NAMES[pat.key.tonic]} ${pat.key.mode}`, seed: pat.seed, swing: pat.swing },
    tracks: Object.fromEntries(Object.entries(pat.tracks).map(([k, v]) => [k, v!.length])),
    ruleCheck: summarise(evaluatePattern(pat)),
    note: "Drag the file into FL Studio (or any DAW). Drums are on MIDI channel 10 (General MIDI map); bass/log drum are on their own tracks.",
  };
}

export async function evaluateMidiFile(a: { midi_path: string; genre: Genre; key_tonic?: string; key_mode?: "major" | "minor" }) {
  const pat = readMidi(new Uint8Array(await readFile(a.midi_path)), { genre: a.genre, tonic: parseTonic(a.key_tonic), mode: a.key_mode });
  const e = evaluatePattern(pat, a.genre);
  return {
    detected: { bpm: pat.bpm, bars: pat.bars, swing: pat.swing, instruments: Object.keys(pat.tracks) },
    score: `${e.passed}/${e.total}`,
    checks: e.checks.map((c) => ({ rule: c.id, pass: c.pass, detail: c.detail, why: c.why })),
    caveat: "Pitched rules (in_key, root_on_downbeat) assume the key you pass in; default is C minor.",
  };
}

export function listGenreRules(genre?: Genre) {
  const ids = genre ? [genre] : GENRE_IDS;
  return ids.map((g) => ({
    genre: g, label: GENRES[g].label, bpm: GENRES[g].bpm,
    rules: GENRES[g].rules.map((r) => ({ id: r.id, type: r.type, why: r.why })),
    caveat: "Rules are an editable encoding of commonly described conventions, not ground truth.",
  }));
}
