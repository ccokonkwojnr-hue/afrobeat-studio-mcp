/** Standard MIDI File (format 1) writer. 480 PPQ, one track per instrument, drums on channel 10. */
import { Hit, Instrument, Pattern } from "../groove/types.js";

export const PPQ = 480;
const TICKS_PER_16TH = PPQ / 4;

const vlq = (n: number): number[] => {
  const out = [n & 0x7f];
  while ((n >>= 7) > 0) out.unshift((n & 0x7f) | 0x80);
  return out;
};
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n: number) => [(n >>> 8) & 255, n & 255];
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0) & 0x7f);

function chunk(id: string, body: number[]): number[] {
  return [...ascii(id), ...u32(body.length), ...body];
}

interface Ev { tick: number; order: number; bytes: number[] }

function trackBytes(name: string, events: Ev[]): number[] {
  const body: number[] = [0, 0xff, 0x03, ...vlq(name.length), ...ascii(name)];
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  let last = 0;
  for (const e of events) {
    body.push(...vlq(e.tick - last), ...e.bytes);
    last = e.tick;
  }
  body.push(0, 0xff, 0x2f, 0);
  return chunk("MTrk", body);
}

function noteEvents(hits: Hit[], channel: number, swing: number): Ev[] {
  const evs: Ev[] = [];
  for (const h of hits) {
    const off = h.step % 2 === 1 ? Math.round(swing * TICKS_PER_16TH) : 0;
    const on = h.step * TICKS_PER_16TH + off;
    const len = Math.max(1, Math.round(h.len * TICKS_PER_16TH * 0.95));
    evs.push({ tick: on, order: 1, bytes: [0x90 | channel, h.note & 0x7f, h.vel & 0x7f] });
    evs.push({ tick: on + len, order: 0, bytes: [0x80 | channel, h.note & 0x7f, 0] });
  }
  return evs;
}

const PITCHED: Instrument[] = ["bass", "logdrum"];

export function writeMidi(p: Pattern): Uint8Array {
  const us = Math.round(60_000_000 / p.bpm);
  const tempoTrack = trackBytes("Tempo", [
    { tick: 0, order: 0, bytes: [0xff, 0x51, 0x03, (us >> 16) & 255, (us >> 8) & 255, us & 255] },
    { tick: 0, order: 0, bytes: [0xff, 0x58, 0x04, 4, 2, 24, 8] },
    { tick: p.bars * 16 * TICKS_PER_16TH, order: 2, bytes: [0xff, 0x06, 0x00] },
  ]);
  const tracks: number[][] = [tempoTrack];
  let pitchedChannel = 0;
  for (const [inst, hits] of Object.entries(p.tracks) as Array<[Instrument, Hit[]]>) {
    if (!hits?.length) continue;
    const pitched = PITCHED.includes(inst);
    const channel = pitched ? pitchedChannel++ : 9;
    tracks.push(trackBytes(inst, noteEvents(hits, channel, p.swing)));
  }
  const header = chunk("MThd", [...u16(1), ...u16(tracks.length), ...u16(PPQ)]);
  return new Uint8Array([...header, ...tracks.flat()]);
}
