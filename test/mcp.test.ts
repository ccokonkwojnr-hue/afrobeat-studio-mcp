import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { encodeWav16 } from "../src/audio/wav.js";
import { clickTrack } from "./synth.js";

async function connect() {
  const transport = new StdioClientTransport({ command: process.execPath, args: ["--import", "tsx", "src/server.ts"] });
  const client = new Client({ name: "test", version: "0.0.0" });
  await client.connect(transport);
  return client;
}
const text = (r: any) => r.content[0].text as string;

test("MCP: lists tools and runs analyze_track + critique_mix over stdio", async () => {
  const client = await connect();
  try {
    const names = (await client.listTools()).tools.map((t) => t.name);
    assert.ok(names.includes("analyze_track") && names.includes("critique_mix"));

    const dir = mkdtempSync(join(tmpdir(), "abmcp-"));
    const file = join(dir, "click.wav");
    writeFileSync(file, encodeWav16(clickTrack(108, 20)));

    const a = JSON.parse(text(await client.callTool({ name: "analyze_track", arguments: { path: file } })));
    assert.ok(Math.abs(a.tempo.bpm - 108) <= 1.5, `tempo ${a.tempo.bpm}`);
    assert.equal(a.channels, 2);

    const c = JSON.parse(text(await client.callTool({ name: "critique_mix", arguments: { path: file } })));
    assert.equal(Object.keys(c.findings).length, 6);
    assert.equal(c.topActions.length, 3);

    const bad = await client.callTool({ name: "analyze_track", arguments: { path: join(dir, "missing.wav") } });
    assert.equal(bad.isError, true);
  } finally {
    await client.close();
  }
});

test("MCP: generate_groove, export_midi, evaluate_pattern and list_genre_rules work end to end", async () => {
  const client = await connect();
  try {
    const names = (await client.listTools()).tools.map((t) => t.name).sort();
    assert.deepEqual(names, ["analyze_track", "critique_mix", "evaluate_pattern", "export_midi", "generate_groove", "list_genre_rules"]);

    const g = JSON.parse(text(await client.callTool({ name: "generate_groove", arguments: { genre: "amapiano", seed: 7, key_tonic: "A" } })));
    assert.equal(g.params.seed, 7);
    assert.match(g.bar1, /logdrum/);

    const out = join(mkdtempSync(join(tmpdir(), "abmcp-")), "groove.mid");
    const x = JSON.parse(text(await client.callTool({ name: "export_midi", arguments: { genre: "amapiano", seed: 7, key_tonic: "A", output_path: out } })));
    assert.equal(x.file, out);

    const e = JSON.parse(text(await client.callTool({ name: "evaluate_pattern", arguments: { midi_path: out, genre: "amapiano", key_tonic: "A" } })));
    assert.equal(e.score, `${e.checks.length}/${e.checks.length}`);
    const wrong = JSON.parse(text(await client.callTool({ name: "evaluate_pattern", arguments: { midi_path: out, genre: "afrohouse", key_tonic: "A" } })));
    assert.notEqual(wrong.score, `${wrong.checks.length}/${wrong.checks.length}`);

    const rules = JSON.parse(text(await client.callTool({ name: "list_genre_rules", arguments: {} })));
    assert.equal(rules.length, 3);

    const bad = await client.callTool({ name: "export_midi", arguments: { genre: "afrobeats", key_tonic: "H" } });
    assert.equal(bad.isError, true);
  } finally {
    await client.close();
  }
});
