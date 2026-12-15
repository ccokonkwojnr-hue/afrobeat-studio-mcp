import { createServer, IncomingMessage, ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { generateGroove } from "./groove/generate.js";
import { evaluatePattern } from "./groove/evaluate.js";
import { GENRES, GENRE_IDS } from "./groove/genres.js";
import { Genre, NOTE_NAMES } from "./groove/types.js";
import { writeMidi } from "./midi/write.js";
import { toOptions } from "./tools/grooveTools.js";
import { analyzeTrack, critiqueMix } from "./tools/audioTools.js";
import { decodeWav } from "./audio/wav.js";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, here.endsWith("dist") ? ".." : "..");
const MAX_UPLOAD = 200 * 1024 * 1024;

function params(u: URL) {
  const genre = (u.searchParams.get("genre") ?? "afrobeats") as Genre;
  if (!GENRE_IDS.includes(genre)) throw new Error(`Unknown genre "${genre}"`);
  const num = (k: string) => (u.searchParams.get(k) ? Number(u.searchParams.get(k)) : undefined);
  const tonic = u.searchParams.get("key") || undefined;
  return toOptions({
    genre,
    bars: num("bars") ? Math.min(32, Math.max(1, num("bars")!)) : undefined,
    bpm: num("bpm"),
    seed: num("seed"),
    swing: num("swing"),
    key_tonic: tonic,
    key_mode: (u.searchParams.get("mode") as "major" | "minor") || undefined,
    busy: u.searchParams.get("busy") === "1",
  });
}

function json(res: ServerResponse, code: number, body: unknown) {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let n = 0;
  for await (const c of req) {
    n += (c as Buffer).length;
    if (n > MAX_UPLOAD) throw new Error("File too large (200 MB max).");
    chunks.push(c as Buffer);
  }
  return Buffer.concat(chunks);
}

export function createWebServer() {
  return createServer(async (req, res) => {
    try {
      const u = new URL(req.url ?? "/", "http://localhost");
      if (u.pathname === "/" || u.pathname === "/index.html") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        return res.end(await readFile(join(root, "web", "index.html")));
      }
      if (u.pathname === "/app.js") {
        res.writeHead(200, { "content-type": "text/javascript" });
        return res.end(await readFile(join(root, "web", "app.js")));
      }
      if (u.pathname === "/api/rules") {
        return json(res, 200, GENRE_IDS.map((g) => ({
          genre: g, label: GENRES[g].label, bpm: GENRES[g].bpm,
          rules: GENRES[g].rules.map((r) => ({ id: r.id, why: r.why })),
        })));
      }
      if (u.pathname === "/api/groove") {
        const pat = generateGroove(params(u));
        const ev = evaluatePattern(pat);
        return json(res, 200, {
          genre: pat.genre, bpm: pat.bpm, bars: pat.bars, swing: pat.swing, seed: pat.seed,
          key: `${NOTE_NAMES[pat.key.tonic]} ${pat.key.mode}`,
          tracks: Object.fromEntries(Object.entries(pat.tracks).map(([k, v]) => [k, v!.map((h) => ({ step: h.step, vel: h.vel, note: h.note }))])),
          score: { passed: ev.passed, total: ev.total },
          checks: ev.checks.map((c) => ({ id: c.id, pass: c.pass, detail: c.detail, why: c.why })),
        });
      }
      if (u.pathname === "/api/midi") {
        const pat = generateGroove(params(u));
        res.writeHead(200, {
          "content-type": "audio/midi",
          "content-disposition": `attachment; filename="afrobeat-${pat.genre}-${pat.seed}.mid"`,
        });
        return res.end(Buffer.from(writeMidi(pat)));
      }
      if (u.pathname === "/api/analyze" && req.method === "POST") {
        let buf;
        try { buf = decodeWav(new Uint8Array(await readBody(req))); }
        catch (e) { return json(res, 400, { error: `${(e as Error).message} (WAV files only for now.)` }); }
        return json(res, 200, { analysis: analyzeTrack(buf), critique: critiqueMix(buf) });
      }
      json(res, 404, { error: "Not found" });
    } catch (e) {
      json(res, 400, { error: (e as Error).message });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const port = Number(process.env.PORT ?? 4173);
  createWebServer().listen(port, "127.0.0.1", () => console.log(`Afrobeat Studio UI: http://localhost:${port}`));
}
