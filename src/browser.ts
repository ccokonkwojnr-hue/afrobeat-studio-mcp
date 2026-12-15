// Browser entry: runs the same engine as the MCP server, fully client-side.
import { generateGroove } from "./groove/generate.js";
import { evaluatePattern } from "./groove/evaluate.js";
import { GENRE_IDS } from "./groove/genres.js";
import { Genre, NOTE_NAMES } from "./groove/types.js";
import { toOptions } from "./groove/options.js";
import { writeMidi } from "./midi/write.js";
import { decodeWav } from "./audio/wav.js";
import { analyzeTrack, critiqueMix } from "./tools/analysis.js";

function opts(q: URLSearchParams) {
  const genre = (q.get("genre") ?? "afrobeats") as Genre;
  if (!GENRE_IDS.includes(genre)) throw new Error(`Unknown genre "${genre}"`);
  const num = (k: string) => (q.get(k) ? Number(q.get(k)) : undefined);
  return toOptions({
    genre, bars: num("bars") ? Math.min(32, Math.max(1, num("bars")!)) : undefined, bpm: num("bpm"), seed: num("seed"),
    swing: num("swing"), key_tonic: q.get("key") || undefined, key_mode: (q.get("mode") as "major" | "minor") || undefined, busy: q.get("busy") === "1",
  });
}

function groove(q: URLSearchParams) {
  const pat = generateGroove(opts(q));
  const ev = evaluatePattern(pat);
  return {
    genre: pat.genre, bpm: pat.bpm, bars: pat.bars, swing: pat.swing, seed: pat.seed,
    key: `${NOTE_NAMES[pat.key.tonic]} ${pat.key.mode}`,
    tracks: Object.fromEntries(Object.entries(pat.tracks).map(([k, v]) => [k, v!.map((h) => ({ step: h.step, vel: h.vel, note: h.note }))])),
    score: { passed: ev.passed, total: ev.total },
    checks: ev.checks.map((c) => ({ id: c.id, pass: c.pass, detail: c.detail, why: c.why })),
  };
}

function midi(q: URLSearchParams) {
  const pat = generateGroove(opts(q));
  return { name: `afrobeat-${pat.genre}-${pat.seed}.mid`, bytes: writeMidi(pat) };
}

function analyze(wav: ArrayBuffer) {
  const buf = decodeWav(new Uint8Array(wav));
  return { analysis: analyzeTrack(buf), critique: critiqueMix(buf) };
}

(globalThis as any).AfrobeatStudio = { groove, midi, analyze };
