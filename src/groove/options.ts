import { GenerateOptions } from "./generate.js";
import { Genre, NOTE_NAMES } from "./types.js";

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

