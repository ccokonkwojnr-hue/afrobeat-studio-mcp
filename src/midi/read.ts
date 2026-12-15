/**
 * Minimal SMF reader that turns a MIDI file back into a Pattern (16th-note grid) so any .mid
 * file, not only ones this server wrote, can be scored against the genre rules.
 */
import { Genre, Hit, Instrument, Pattern, STEPS_PER_BAR } from "../groove/types.js";

const DRUM_BY_NOTE = new Map<number, Instrument>([
  [36, "kick"], [35, "kick"], [38, "snare"], [40, "snare"], [39, "clap"], [42, "hat"], [44, "hat"], [46, "openhat"],
  [70, "shaker"], [69, "shaker"], [64, "perc"], [63, "perc"], [62, "perc"], [37, "perc"], [56, "perc"],
]);

export interface ReadOptions { genre: Genre; tonic?: number; mode?: "major" | "minor" }

export function readMidi(data: Uint8Array, opts: ReadOptions): Pattern {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const tag = (o: number) => String.fromCharCode(...data.subarray(o, o + 4));
  if (tag(0) !== "MThd") throw new Error("Not a MIDI file.");
  const ntrks = v.getUint16(10), ppq = v.getUint16(12);
  if (ppq & 0x8000) throw new Error("SMPTE-timed MIDI files are not supported.");
  let pos = 8 + v.getUint32(4);
  let bpm = 120;
  let endMarkerTick = 0;
  const notes: Array<{ tick: number; channel: number; note: number; vel: number; endTick: number; trackName: string }> = [];

  for (let t = 0; t < ntrks && pos + 8 <= data.length; t++) {
    const len = v.getUint32(pos + 4);
    let p = pos + 8;
    const end = p + len;
    let tick = 0, running = 0, name = "";
    const open = new Map<string, (typeof notes)[number]>();
    const readVlq = () => { let n = 0, b; do { b = data[p++]; n = (n << 7) | (b & 0x7f); } while (b & 0x80); return n; };
    while (p < end) {
      tick += readVlq();
      let st = data[p];
      if (st & 0x80) { p++; if (st < 0xf0) running = st; } else st = running;
      if (st === 0xff) {
        const type = data[p++], l = readVlq();
        if (type === 0x51 && l === 3) bpm = 60_000_000 / ((data[p] << 16) | (data[p + 1] << 8) | data[p + 2]);
        if (type === 0x06) endMarkerTick = Math.max(endMarkerTick, tick);
        if (type === 0x03) name = String.fromCharCode(...data.subarray(p, p + l));
        p += l;
      } else if (st === 0xf0 || st === 0xf7) { p += readVlq(); }
      else {
        const hi = st & 0xf0, ch = st & 0x0f;
        const two = hi === 0xc0 || hi === 0xd0;
        const d1 = data[p++], d2 = two ? 0 : data[p++];
        if (hi === 0x90 && d2 > 0) {
          const n = { tick, channel: ch, note: d1, vel: d2, endTick: tick + 1, trackName: name };
          notes.push(n); open.set(`${ch}:${d1}`, n);
        } else if (hi === 0x80 || (hi === 0x90 && d2 === 0)) {
          const n = open.get(`${ch}:${d1}`);
          if (n) { n.endTick = tick; open.delete(`${ch}:${d1}`); }
        }
      }
    }
    pos = end;
  }

  const tpS = ppq / 4;
  const lastTick = notes.reduce((m, n) => Math.max(m, n.tick), 0);
  const bars = Math.max(1, Math.ceil(Math.max(endMarkerTick, lastTick + 1) / (tpS * STEPS_PER_BAR)));
  const tracks: Partial<Record<Instrument, Hit[]>> = {};
  const pitchedNames: Instrument[] = ["bass", "logdrum"];

  for (const n of notes) {
    const step = Math.round(n.tick / tpS);
    let inst: Instrument | undefined;
    if (n.channel === 9) inst = DRUM_BY_NOTE.get(n.note);
    else if (pitchedNames.includes(n.trackName as Instrument)) inst = n.trackName as Instrument;
    else inst = n.note < 48 ? "bass" : undefined;
    if (!inst) continue;
    (tracks[inst] ??= []).push({ step, note: n.note, vel: n.vel, len: Math.max(1, Math.round((n.endTick - n.tick) / tpS)) });
  }
  // swing = average fractional delay of odd 16ths (notes written late sit between grid points)
  const swung = notes.filter((n) => Math.round(n.tick / tpS) % 2 === 1).map((n) => n.tick / tpS - Math.round(n.tick / tpS));
  const swing = swung.length ? Math.max(0, swung.reduce((a, b) => a + b, 0) / swung.length) : 0;

  return {
    genre: opts.genre,
    bpm: Math.round(bpm * 10) / 10,
    bars,
    swing: Math.round(swing * 100) / 100,
    key: { tonic: opts.tonic ?? 0, mode: opts.mode ?? "minor" },
    tracks,
  };
}
