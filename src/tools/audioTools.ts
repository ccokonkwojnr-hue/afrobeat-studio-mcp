import { readFile } from "node:fs/promises";
import { AudioBuffer, decodeWav, durationSec } from "../audio/wav.js";
import { analyzeMix, MAX_ANALYSIS_SECONDS } from "../audio/analysis.js";
import { CATEGORY_LABEL, deriveWarnings, rankTopActions } from "../audio/warnings.js";
import { integratedLoudness } from "../audio/loudness.js";
import { estimateTempo } from "../audio/tempo.js";
import { estimateKey } from "../audio/key.js";

export async function loadAudio(input: { path?: string; audio_base64?: string }): Promise<AudioBuffer> {
  if (input.audio_base64) return decodeWav(Buffer.from(input.audio_base64, "base64"));
  if (input.path) return decodeWav(new Uint8Array(await readFile(input.path)));
  throw new Error("Provide either `path` (absolute path to a WAV file) or `audio_base64`.");
}

const db = (x: number) => (x > 0 ? Math.round(20 * Math.log10(x) * 10) / 10 : -Infinity);
const r = (x: number, p = 3) => Math.round(x * 10 ** p) / 10 ** p;

export function analyzeTrack(buf: AudioBuffer) {
  const a = analyzeMix(buf);
  const loud = integratedLoudness(buf);
  const tempo = estimateTempo(buf);
  const key = estimateKey(buf);
  return {
    durationSec: r(durationSec(buf), 2),
    sampleRate: buf.sampleRate,
    channels: buf.channels.length,
    tempo: tempo ?? { note: "No steady pulse found (try a longer excerpt with drums)." },
    key: key
      ? { key: key.key, relative: key.relative, confidence: r(key.correlation, 2), ambiguous: key.margin < 0.05 }
      : { note: "No tonal content found." },
    loudness: { integratedLUFS: loud.integratedLUFS === null ? null : r(loud.integratedLUFS, 1), note: loud.loudnessRangeNote },
    levels: { samplePeakDbFS: db(a.peak), crestFactor: r(a.crest, 2), monoCorrelation: r(a.correlation, 2), sideToMid: r(a.sideMid, 2) },
    analyzedSeconds: Math.min(r(durationSec(buf), 1), MAX_ANALYSIS_SECONDS),
  };
}

export function critiqueMix(buf: AudioBuffer) {
  const a = analyzeMix(buf);
  const w = deriveWarnings(a);
  const bands = Object.fromEntries(Object.entries(a.bandRMS).map(([k, v]) => [k, db(v)]));
  return {
    bandLevelsDbFS: bands,
    findings: Object.fromEntries(
      (Object.keys(w) as Array<keyof typeof w>).map((k) => [CATEGORY_LABEL[k], { status: w[k].status, diagnosis: w[k].diag, suggestion: w[k].reco }]),
    ),
    topActions: rankTopActions(w).map((x) => ({ category: x.label, status: x.status, suggestion: x.reco })),
    note: "Heuristic translation check ported from CX Mix Translator; it flags risks, it does not replace listening.",
  };
}
