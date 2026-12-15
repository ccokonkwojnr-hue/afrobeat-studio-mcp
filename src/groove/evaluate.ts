import { GENRES, Rule } from "./genres.js";
import { Genre, Hit, Pattern, STEPS_PER_BAR, scalePitchClasses } from "./types.js";

export interface RuleResult { id: string; pass: boolean; detail: string; why: string }
export interface Evaluation { genre: Genre; score: number; passed: number; total: number; allPass: boolean; checks: RuleResult[] }

const std = (xs: number[]) => {
  if (xs.length < 2) return 0;
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length);
};

function barHits(hits: Hit[] | undefined, bar: number): Hit[] {
  return (hits ?? []).filter((h) => Math.floor(h.step / STEPS_PER_BAR) === bar);
}

export function checkRule(p: Pattern, r: Rule): RuleResult {
  const mk = (pass: boolean, detail: string): RuleResult => ({ id: r.id, pass, detail, why: r.why });
  if (r.type === "tempo_range") return mk(p.bpm >= r.min && p.bpm <= r.max, `${p.bpm} BPM (allowed ${r.min}–${r.max})`);
  if (r.type === "swing_range") return mk(p.swing >= r.min && p.swing <= r.max, `swing ${p.swing.toFixed(2)} (allowed ${r.min}–${r.max})`);

  const hits = p.tracks[r.track];
  const present = !!hits && hits.length > 0;

  if (r.type === "required_steps") {
    const missing: string[] = [];
    for (let b = 0; b < p.bars; b++) {
      const have = new Set(barHits(hits, b).map((h) => h.step % STEPS_PER_BAR));
      for (const s of r.steps) if (!have.has(s)) missing.push(`bar${b + 1}:${s}`);
    }
    return mk(missing.length === 0, missing.length ? `${r.track} missing steps ${missing.slice(0, 4).join(", ")}${missing.length > 4 ? "…" : ""}` : `${r.track} hits ${r.steps.join(",")} every bar`);
  }
  if (r.type === "forbidden_steps") {
    const bad = (hits ?? []).filter((h) => r.steps.includes(h.step % STEPS_PER_BAR));
    return mk(bad.length === 0, bad.length ? `${r.track} hits forbidden step(s) ${[...new Set(bad.map((h) => h.step % 16))].join(",")}` : `${r.track} avoids ${r.steps.join(",")}`);
  }
  if (r.type === "density") {
    const counts = Array.from({ length: p.bars }, (_, b) => barHits(hits, b).length);
    const bad = counts.filter((c) => c < r.min || c > r.max).length;
    const avg = counts.reduce((a, b) => a + b, 0) / counts.length;
    return mk(bad === 0, `${r.track}: ${avg.toFixed(1)} hits/bar avg (allowed ${r.min}–${r.max})${bad ? `, ${bad} bar(s) outside` : ""}`);
  }
  if (r.type === "offbeat_ratio") {
    if (!present) return mk(false, `${r.track} track absent`);
    const off = hits!.filter((h) => h.step % 4 !== 0).length / hits!.length;
    return mk(off >= r.min, `${(off * 100).toFixed(0)}% of ${r.track} hits off the quarter grid (need ≥ ${(r.min * 100).toFixed(0)}%)`);
  }
  if (r.type === "in_key") {
    if (!present) return mk(false, `${r.track} track absent`);
    const scale = new Set(scalePitchClasses(p.key.tonic, p.key.mode));
    const out = hits!.filter((h) => !scale.has(h.note % 12));
    return mk(out.length === 0, out.length ? `${out.length} ${r.track} note(s) outside the scale` : `all ${r.track} notes in ${p.key.mode} scale`);
  }
  if (r.type === "root_on_downbeat") {
    if (!present) return mk(false, `${r.track} track absent`);
    const bad: number[] = [];
    for (let b = 0; b < p.bars; b++) {
      const h = barHits(hits, b).find((x) => x.step % STEPS_PER_BAR === 0);
      if (!h || h.note % 12 !== p.key.tonic) bad.push(b + 1);
    }
    return mk(bad.length === 0, bad.length ? `${r.track} not on tonic at downbeat in bar(s) ${bad.join(",")}` : `${r.track} on tonic every downbeat`);
  }
  if (r.type === "velocity_variation") {
    if (!present) return mk(false, `${r.track} track absent`);
    const s = std(hits!.map((h) => h.vel));
    return mk(s >= r.minStd, `velocity std ${s.toFixed(1)} (need ≥ ${r.minStd})`);
  }
  return mk(false, "unknown rule type");
}

export function evaluatePattern(p: Pattern, genre: Genre = p.genre): Evaluation {
  const spec = GENRES[genre];
  const checks = spec.rules.map((r) => checkRule(p, r));
  const passed = checks.filter((c) => c.pass).length;
  return { genre, score: passed / checks.length, passed, total: checks.length, allPass: passed === checks.length, checks };
}
