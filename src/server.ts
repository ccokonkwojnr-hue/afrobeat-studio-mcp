#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { analyzeTrack, critiqueMix, loadAudio } from "./tools/audioTools.js";
import { evaluateMidiFile, exportMidi, listGenreRules, previewGroove } from "./tools/grooveTools.js";

export function buildServer(): McpServer {
  const server = new McpServer({ name: "afrobeat-studio-mcp", version: "0.1.0" });

  const audioInput = {
    path: z.string().optional().describe("Absolute path to a WAV file on this machine."),
    audio_base64: z.string().optional().describe("Base64-encoded WAV bytes (alternative to path)."),
  };
  const json = (v: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(v, null, 2) }] });
  const fail = (e: unknown) => ({ isError: true, content: [{ type: "text" as const, text: `Error: ${e instanceof Error ? e.message : String(e)}` }] });

  server.registerTool(
    "analyze_track",
    {
      title: "Analyze track",
      description: "Measure a WAV file: tempo (BPM), musical key, integrated loudness (LUFS), peak, crest factor, mono correlation and stereo width.",
      inputSchema: audioInput,
    },
    async (args) => { try { return json(analyzeTrack(await loadAudio(args))); } catch (e) { return fail(e); } },
  );

  server.registerTool(
    "critique_mix",
    {
      title: "Critique mix translation",
      description: "Check how a mix will translate across systems: six findings (mono compatibility, vocal presence, low-end, harshness, stereo width, limiter) plus the top ranked actions.",
      inputSchema: audioInput,
    },
    async (args) => { try { return json(critiqueMix(await loadAudio(args))); } catch (e) { return fail(e); } },
  );

  const grooveShape = {
    genre: z.enum(["afrobeats", "amapiano", "afrohouse"]).describe("Style to generate."),
    bars: z.number().int().min(1).max(32).optional().describe("Length in bars (default 4)."),
    bpm: z.number().min(60).max(180).optional().describe("Tempo; defaults to the genre's usual tempo."),
    key_tonic: z.string().optional().describe("Key tonic, e.g. A, C#, Bb. Random if omitted."),
    key_mode: z.enum(["major", "minor"]).optional(),
    seed: z.number().int().optional().describe("Same seed + params = same groove. Reuse it with export_midi."),
    swing: z.number().min(0).max(0.45).optional().describe("Off-beat 16th delay, 0 straight to ~0.33 triplet feel."),
    humanize: z.number().min(0).max(1).optional().describe("Velocity variation 0-1 (default 0.3)."),
    busy: z.boolean().optional().describe("More hats and percussion."),
  };

  server.registerTool(
    "generate_groove",
    { title: "Preview a groove", description: "Generate an Afrobeats, amapiano or afro-house drum + bass/log-drum groove and preview bar 1 as a step grid with its rule check. Does not write a file.", inputSchema: grooveShape },
    async (args) => { try { return json(previewGroove(args)); } catch (e) { return fail(e); } },
  );

  server.registerTool(
    "export_midi",
    { title: "Export groove to MIDI", description: "Write a groove (same params and seed as generate_groove) to a .mid file you can drag into FL Studio.", inputSchema: { ...grooveShape, output_path: z.string().optional().describe("Where to write the .mid file (default: temp folder).") } },
    async (args) => { try { return json(await exportMidi(args)); } catch (e) { return fail(e); } },
  );

  server.registerTool(
    "evaluate_pattern",
    {
      title: "Score a MIDI file against genre rules",
      description: "Read any .mid file and score it against a genre's rules (tempo, backbeat, density, syncopation, swing, key, dynamics). Returns pass/fail per rule with reasons.",
      inputSchema: {
        midi_path: z.string().describe("Absolute path to a .mid file."),
        genre: z.enum(["afrobeats", "amapiano", "afrohouse"]),
        key_tonic: z.string().optional().describe("Key of the MIDI, e.g. A. Needed for the pitched rules; default C."),
        key_mode: z.enum(["major", "minor"]).optional(),
      },
    },
    async (args) => { try { return json(await evaluateMidiFile(args)); } catch (e) { return fail(e); } },
  );

  server.registerTool(
    "list_genre_rules",
    { title: "List genre rules", description: "Show the rules each genre is scored on, with the reason for each. Rules are editable data in src/groove/genres.ts.", inputSchema: { genre: z.enum(["afrobeats", "amapiano", "afrohouse"]).optional() } },
    async (args) => { try { return json(listGenreRules(args.genre)); } catch (e) { return fail(e); } },
  );

  return server;
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop()!);
if (isMain) {
  await buildServer().connect(new StdioServerTransport());
}
