import { test } from "node:test";
import assert from "node:assert/strict";
import { AddressInfo } from "node:net";
import { createWebServer } from "../src/web.js";
import { encodeWav16 } from "../src/audio/wav.js";
import { clickTrack } from "./synth.js";

async function withServer(fn: (base: string) => Promise<void>) {
  const s = createWebServer();
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  try { await fn(`http://127.0.0.1:${(s.address() as AddressInfo).port}`); } finally { s.close(); }
}

test("serves the UI and a rule-checked groove", async () => {
  await withServer(async (base) => {
    assert.match(await (await fetch(base + "/")).text(), /AFROBEAT/);
    const d = await (await fetch(`${base}/api/groove?genre=amapiano&bars=4&seed=7&key=A&mode=minor`)).json() as any;
    assert.equal(d.bars, 4); assert.equal(d.seed, 7); assert.ok(d.tracks.logdrum.length > 0);
    assert.equal(d.score.passed, d.score.total);
  });
});

test("midi download is a valid MIDI file and deterministic", async () => {
  await withServer(async (base) => {
    const a = Buffer.from(await (await fetch(`${base}/api/midi?genre=afrohouse&seed=4`)).arrayBuffer());
    const b = Buffer.from(await (await fetch(`${base}/api/midi?genre=afrohouse&seed=4`)).arrayBuffer());
    assert.equal(a.subarray(0, 4).toString(), "MThd"); assert.deepEqual(a, b);
  });
});

test("analyze accepts a WAV and rejects garbage", async () => {
  await withServer(async (base) => {
    const wav = encodeWav16(clickTrack(100, 12));
    const ok = await (await fetch(base + "/api/analyze", { method: "POST", body: Buffer.from(wav) })).json() as any;
    assert.ok(Math.abs(ok.analysis.tempo.bpm - 100) < 2); assert.ok(ok.critique.findings);
    const bad = await fetch(base + "/api/analyze", { method: "POST", body: "nope" });
    assert.equal(bad.status, 400);
  });
});

test("bad genre returns a 400, not a crash", async () => {
  await withServer(async (base) => {
    assert.equal((await fetch(`${base}/api/groove?genre=polka`)).status, 400);
  });
});
