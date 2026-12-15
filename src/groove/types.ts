/** A groove is a grid of 16th-note steps (4/4, 16 steps per bar) per instrument. */

export const STEPS_PER_BAR = 16;

export type Instrument = "kick" | "snare" | "clap" | "hat" | "openhat" | "shaker" | "perc" | "logdrum" | "bass";
export type Genre = "afrobeats" | "amapiano" | "afrohouse";

export interface Hit {
  /** Global 16th-note index from the start of the pattern (bar * 16 + stepInBar). */
  step: number;
  /** MIDI note number. */
  note: number;
  /** MIDI velocity 1-127. */
  vel: number;
  /** Length in 16th notes. */
  len: number;
}

export interface Pattern {
  genre: Genre;
  bpm: number;
  bars: number;
  /** Delay applied to off-beat 16ths as a fraction of a 16th (0 = straight, ~0.33 = triplet feel). */
  swing: number;
  key: { tonic: number; mode: "major" | "minor" };
  seed?: number;
  tracks: Partial<Record<Instrument, Hit[]>>;
}

/** General MIDI drum-map notes used by the generator and reader. */
export const DRUM_NOTES: Record<Exclude<Instrument, "logdrum" | "bass">, number> = {
  kick: 36, snare: 38, clap: 39, hat: 42, openhat: 46, shaker: 70, perc: 64,
};

export const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export function scalePitchClasses(tonic: number, mode: "major" | "minor"): number[] {
  const steps = mode === "major" ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10];
  return steps.map((s) => (tonic + s) % 12);
}
