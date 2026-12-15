import { readFile } from "node:fs/promises";
import { AudioBuffer, decodeWav } from "../audio/wav.js";
export { analyzeTrack, critiqueMix } from "./analysis.js";

export async function loadAudio(input: { path?: string; audio_base64?: string }): Promise<AudioBuffer> {
  if (input.audio_base64) return decodeWav(Buffer.from(input.audio_base64, "base64"));
  if (input.path) return decodeWav(new Uint8Array(await readFile(input.path)));
  throw new Error("Provide either `path` (absolute path to a WAV file) or `audio_base64`.");
}
