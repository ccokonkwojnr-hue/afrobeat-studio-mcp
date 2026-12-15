/**
 * Evaluation harness. Run: npm run eval  -> writes eval/RESULTS.md and eval/results.json
 *
 * What this measures (and what it does not):
 *  - Self-consistency: does the generator satisfy its own rules? (expected ~100%: rules and generator are co-designed)
 *  - Discrimination: do the rules tell genres apart? (cross-genre confusion matrix)
 *  - Sensitivity: when a groove is deliberately broken, does the matching rule catch it?
 *  - Fidelity: does MIDI export -> import preserve the groove and its score?
 *  - Audio tools: tempo and key accuracy on SYNTHETIC audio with known ground truth.
 * It does NOT measure musical quality or authenticity. That needs expert listening/labelled data.
 */
import { writeFileSync } from "node:fs";
import { generateGroove } from "../src/groove/generate.js";
import { evaluatePattern } from "../src/groove/evaluate.js";
import { GENRE_IDS } from "../src/groove/genres.js";
import { Genre, Pattern } from "../src/groove/types.js";
import { writeMidi } from "../src/midi/write.js";
import { readMidi } from "../src/midi/read.js";
import { estimateTempo } from "../src/audio/tempo.js";
import { estimateKey } from "../src/audio/key.js";
import { clickTrack, chords } from "../test/synth.js";

const N = 100;
const clone = (p: Pattern): Pattern => JSON.parse(JSON.stringify(p));
const pct = (x: number, d = 0) => `${(x * 100).toFixed(d)}%`;

function samples(genre: Genre): Pattern[] {
  return Array.from({ length: N }, (_, i) => generateGroove({
    genre, seed: 1000 + i, bars: [2, 4, 8][i % 3], busy: i % 4 === 0,
    key: { tonic: i % 12, mode: "minor" },
  }));
}
const data = Object.fromEntries(GENRE_IDS.map((g) => [g, samples(g)])) as Record<Genre, Pattern[]>;
const out: string[] = [];
const results: Record<string, unknown> = {};

// 1. Self-consistency
const self = GENRE_IDS.map((g) => {
  const ev = data[g].map((p) => evaluatePattern(p));
  return { genre: g, allPass: ev.filter((e) => e.allPass).length / N, meanScore: ev.reduce((a, e) => a + e.score, 0) / N };
});
results.selfConsistency = self;

// 2. Discrimination
const confusion = GENRE_IDS.map((src) => ({
  source: src,
  scored_as: Object.fromEntries(GENRE_IDS.map((tgt) => {
    const ev = data[src].map((p) => evaluatePattern(p, tgt));
    return [tgt, { allPass: ev.filter((e) => e.allPass).length / N, meanScore: ev.reduce((a, e) => a + e.score, 0) / N }];
  })),
}));
results.confusion = confusion;

// 3. Sensitivity (does the targeted rule flip pass -> fail?)
type Mut = { name: string; rule: string; genres: Genre[]; apply: (p: Pattern) => void };
const MUTS: Mut[] = [
  { name: "remove backbeat on beat 2", rule: "backbeat", genres: ["afrobeats", "amapiano", "afrohouse"], apply: (p) => {
    const t = p.genre === "afrobeats" ? "snare" : "clap"; p.tracks[t] = p.tracks[t]!.filter((h) => h.step % 16 !== 4); } },
  { name: "tempo +30 BPM", rule: "tempo", genres: ["afrobeats", "amapiano", "afrohouse"], apply: (p) => { p.bpm += 30; } },
  { name: "insert out-of-key pitch", rule: "in_key", genres: ["afrobeats", "afrohouse", "amapiano"], apply: (p) => {
    const t = p.genre === "amapiano" ? "logdrum" : "bass"; p.tracks[t]!.push({ step: 6, note: 36 + ((p.key.tonic + 1) % 12), vel: 90, len: 1 }); } },
  { name: "flatten velocities (machine-gun)", rule: "dynamics", genres: ["afrobeats", "amapiano"], apply: (p) => {
    const t = p.genre === "afrobeats" ? "hat" : "shaker"; p.tracks[t]!.forEach((h) => (h.vel = 90)); } },
  { name: "kick lands on backbeat", rule: "kick_clear_of_backbeat", genres: ["afrobeats"], apply: (p) => { p.tracks.kick!.push({ step: 4, note: 36, vel: 100, len: 1 }); } },
  { name: "drop kick on beat 3", rule: "kick_four", genres: ["afrohouse"], apply: (p) => { p.tracks.kick = p.tracks.kick!.filter((h) => h.step % 16 !== 8); } },
  { name: "remove all percussion", rule: "perc_present", genres: ["afrobeats", "afrohouse"], apply: (p) => { delete p.tracks.perc; } },
  { name: "straighten swing to 0", rule: "swing", genres: ["amapiano"], apply: (p) => { p.swing = 0; } },
  { name: "log drum off the downbeat root", rule: "logdrum_root", genres: ["amapiano"], apply: (p) => { p.tracks.logdrum = p.tracks.logdrum!.filter((h) => h.step % 16 !== 0); } },
];
const ruleIdFor = (m: Mut, g: Genre) => (m.rule === "dynamics" ? (g === "afrobeats" ? "hat_dynamics" : "shaker_dynamics") : m.rule === "in_key" ? (g === "amapiano" ? "logdrum_in_key" : "bass_in_key") : m.rule);
const sens = MUTS.flatMap((m) => m.genres.map((g) => {
  let caught = 0;
  for (const p of data[g]) {
    const q = clone(p); m.apply(q);
    const id = ruleIdFor(m, g);
    const before = evaluatePattern(p, g).checks.find((c) => c.id === id)!;
    const after = evaluatePattern(q, g).checks.find((c) => c.id === id)!;
    if (before.pass && !after.pass) caught++;
  }
  return { mutation: m.name, genre: g, rule: ruleIdFor(m, g), detected: caught / N };
}));
results.sensitivity = sens;

// 4. MIDI round-trip fidelity
const trip = GENRE_IDS.map((g) => {
  let exact = 0;
  for (const p of data[g]) {
    const back = readMidi(writeMidi(p), { genre: g, tonic: p.key.tonic, mode: p.key.mode });
    const same = ["kick", "clap", "snare", "hat", "openhat", "shaker", "perc"].every((i) => {
      const a = ((p.tracks as any)[i] ?? []).map((h: any) => h.step).sort((x: number, y: number) => x - y).join();
      const b = ((back.tracks as any)[i] ?? []).map((h: any) => h.step).sort((x: number, y: number) => x - y).join();
      return a === b;
    });
    if (same && back.bars === p.bars && Math.abs(back.bpm - p.bpm) < 0.2 && evaluatePattern(back).score === evaluatePattern(p).score) exact++;
  }
  return { genre: g, preserved: exact / N };
});
results.midiRoundTrip = trip;

// 5. Diversity
const div = GENRE_IDS.map((g) => ({
  genre: g,
  // rhythm + pitch only (velocities are random, so including them would inflate diversity)
  distinct: new Set(data[g].map((p) => JSON.stringify(Object.entries(p.tracks).map(([k, v]) => [k, v!.map((h) => [h.step, h.note])])))).size / N,
  distinctKickPatterns: new Set(data[g].map((p) => (p.tracks.kick ?? []).filter((h) => h.step < 16).map((h) => h.step).join())).size,
}));
results.diversity = div;

// 6. Audio tools on synthetic ground truth
const tempoRows: Array<{ truth: number; got: number | null }> = [];
for (let bpm = 80; bpm <= 130; bpm += 2) tempoRows.push({ truth: bpm, got: estimateTempo(clickTrack(bpm, 24))?.bpm ?? null });
const tempoErr = tempoRows.map((r) => (r.got === null ? Infinity : Math.abs(r.got - r.truth)));
const tempoOk = tempoErr.filter((e) => e <= 1.5).length / tempoRows.length;
const tempoMiss = tempoRows.filter((r) => r.got === null || Math.abs(r.got - r.truth) > 1.5).map((r) => `${r.truth}→${r.got}`);
const octave = tempoRows.filter((r) => r.got && (Math.abs(r.got - r.truth * 2) <= 2 || Math.abs(r.got - r.truth / 2) <= 2)).length;
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
let keyExact = 0, keyRel = 0, keyFifth = 0, keyTot = 0;
const keyMiss: string[] = [];
for (let t = 0; t < 12; t++) for (const mode of ["major", "minor"] as const) {
  const root = 48 + t;
  const tri = (r: number, minor: boolean) => [r, r + (minor ? 3 : 4), r + 7];
  const prog = mode === "major"
    ? [tri(root, false), tri(root + 5, false), tri(root + 7, false), tri(root, false)]
    : [tri(root, true), tri(root + 5, true), tri(root + 7, false), tri(root, true)];
  const k = estimateKey(chords(prog, 3));
  keyTot++;
  const truth = `${NAMES[t]} ${mode}`;
  if (k?.key === truth) keyExact++;
  else {
    keyMiss.push(`${truth}→${k?.key}`);
    if (k?.relative === truth) keyRel++;
    else if (k && k.mode === mode && [5, 7].includes((NAMES.indexOf(k.tonic) - t + 12) % 12)) keyFifth++;
  }
}
results.audio = { tempo: { cases: tempoRows.length, within1_5BPM: tempoOk, octaveErrors: octave, misses: tempoMiss, maxError: Math.max(...tempoErr.filter(isFinite)) }, key: { cases: keyTot, exact: keyExact / keyTot, relativeMajorMinor: keyRel, fifthErrors: keyFifth, misses: keyMiss } };

// ---------- report ----------
out.push("# Evaluation results", "", `Generated by \`npm run eval\`. ${N} grooves per genre (varied seeds, bar counts, keys, density). All numbers are reproducible.`, "");
out.push("> **Read this first.** The groove rules are an editable *encoding* of commonly described conventions, and the generator was co-designed with them, so a high self-consistency score proves the pieces agree with each other, not that the grooves are authentic. Authenticity needs expert listening or labelled examples; the rule files are built so a domain expert can change them and rerun.", "");
out.push("## 1. Self-consistency (generator vs its own rules)", "", "| Genre | All rules pass | Mean rule score |", "|---|---|---|");
for (const r of self) out.push(`| ${r.genre} | ${pct(r.allPass)} | ${pct(r.meanScore)} |`);
out.push("", "## 2. Discrimination (do the rules tell genres apart?)", "", "Rows = genre that generated the groove; columns = rules it is scored against. Cell = mean rule score (all-rules-pass rate).", "", "| Generated as ↓ / Scored as → | " + GENRE_IDS.join(" | ") + " |", "|---|" + GENRE_IDS.map(() => "---").join("|") + "|");
for (const c of confusion) out.push(`| **${c.source}** | ` + GENRE_IDS.map((t) => `${pct((c.scored_as as any)[t].meanScore)} (${pct((c.scored_as as any)[t].allPass)})`).join(" | ") + " |");
out.push("", "## 3. Sensitivity (deliberately broken grooves)", "", "Share of grooves where the targeted rule went from pass to fail after the mutation. These are unit-style checks (each mutation is built to break one rule), so 100% shows the rules are wired correctly, not that they are musically complete.", "", "| Mutation | Genre | Rule | Caught |", "|---|---|---|---|");
for (const s of sens) out.push(`| ${s.mutation} | ${s.genre} | \`${s.rule}\` | ${pct(s.detected)} |`);
out.push("", "## 4. MIDI export → import fidelity", "", "Share of grooves whose drum steps, bar count, tempo and rule score survive a write→read round trip.", "", "| Genre | Preserved |", "|---|---|");
for (const t of trip) out.push(`| ${t.genre} | ${pct(t.preserved)} |`);
out.push("", "## 5. Diversity", "", "| Genre | Distinct grooves by rhythm + pitch (of " + N + ") | Distinct bar-1 kick patterns |", "|---|---|---|");
for (const d of div) out.push(`| ${d.genre} | ${pct(d.distinct)} | ${d.distinctKickPatterns} |`);
const A = results.audio as any;
out.push("", "## 6. Audio analysis on synthetic ground truth", "", "Synthetic signals only (click tracks, sine-based chord progressions), so the true answer is known. Real-world mixes will be harder; this checks the maths, not real-world accuracy.", "",
  `- **Tempo** (${A.tempo.cases} click tracks, 80–130 BPM, 24 s each): ${pct(A.tempo.within1_5BPM)} within ±1.5 BPM; octave (half/double) errors: ${A.tempo.octaveErrors}; worst error: ${A.tempo.maxError} BPM. Misses (true→detected): ${A.tempo.misses.join(", ") || "none"}.`,
  `- **Key** (${A.key.cases} progressions: 12 tonics × major/minor): exact ${pct(A.key.exact)}; relative major/minor confusions: ${A.key.relativeMajorMinor}; fifth-related confusions: ${A.key.fifthErrors}.` + (A.key.misses.length ? ` Misses: ${A.key.misses.join(", ")}.` : ""), "");
writeFileSync(new URL("./RESULTS.md", import.meta.url), out.join("\n"));
writeFileSync(new URL("./results.json", import.meta.url), JSON.stringify(results, null, 2));
console.log(out.join("\n"));
