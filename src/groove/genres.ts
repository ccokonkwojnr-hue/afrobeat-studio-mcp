/**
 * Genre rule specs. These are an explicit, editable ENCODING of commonly described conventions,
 * not ground truth. They are meant to be reviewed and tuned by a domain expert; every rule is data.
 *
 * Steps are 16th-note positions inside a bar: 0 = beat 1, 4 = beat 2, 8 = beat 3, 12 = beat 4;
 * 2, 6, 10, 14 are the off-beat 8ths ("and" of each beat).
 */
import type { Genre, Instrument } from "./types.js";

export type Rule =
  | { id: string; type: "tempo_range"; min: number; max: number; why: string }
  | { id: string; type: "required_steps"; track: Instrument; steps: number[]; why: string }
  | { id: string; type: "forbidden_steps"; track: Instrument; steps: number[]; why: string }
  | { id: string; type: "density"; track: Instrument; min: number; max: number; why: string }
  | { id: string; type: "offbeat_ratio"; track: Instrument; min: number; why: string }
  | { id: string; type: "swing_range"; min: number; max: number; why: string }
  | { id: string; type: "in_key"; track: Instrument; why: string }
  | { id: string; type: "root_on_downbeat"; track: Instrument; why: string }
  | { id: string; type: "velocity_variation"; track: Instrument; minStd: number; why: string };

export interface GenreSpec {
  genre: Genre;
  label: string;
  bpm: { min: number; max: number; default: number };
  rules: Rule[];
}

export const GENRES: Record<Genre, GenreSpec> = {
  afrobeats: {
    genre: "afrobeats",
    label: "Afrobeats (contemporary, mid-tempo)",
    bpm: { min: 96, max: 112, default: 102 },
    rules: [
      { id: "tempo", type: "tempo_range", min: 90, max: 115, why: "Mid-tempo pocket typical of contemporary Afrobeats." },
      { id: "kick_downbeat", type: "required_steps", track: "kick", steps: [0], why: "Kick anchors beat 1 of every bar." },
      { id: "kick_syncopation", type: "offbeat_ratio", track: "kick", min: 0.3, why: "Syncopated kicks off the quarter-note grid give the bounce." },
      { id: "backbeat", type: "required_steps", track: "snare", steps: [4, 12], why: "Snare/clap backbeat on beats 2 and 4." },
      { id: "kick_clear_of_backbeat", type: "forbidden_steps", track: "kick", steps: [4, 12], why: "Keep kick off the backbeat so the snare lands clean." },
      { id: "hat_density", type: "density", track: "hat", min: 8, max: 16, why: "Steady 8th or 16th hat pulse." },
      { id: "shaker_density", type: "density", track: "shaker", min: 8, max: 16, why: "Shaker carries the continuous 16th feel." },
      { id: "perc_present", type: "density", track: "perc", min: 1, max: 6, why: "Syncopated percussion layer (congas/rim) per bar." },
      { id: "swing", type: "swing_range", min: 0, max: 0.2, why: "Mostly straight 16ths with a light push." },
      { id: "bass_root", type: "root_on_downbeat", track: "bass", why: "Bass lands on the tonic at the top of the bar." },
      { id: "bass_in_key", type: "in_key", track: "bass", why: "Bass notes stay inside the chosen scale." },
      { id: "hat_dynamics", type: "velocity_variation", track: "hat", minStd: 4, why: "Hat velocities vary so it does not sound mechanical." },
    ],
  },
  amapiano: {
    genre: "amapiano",
    label: "Amapiano (log-drum driven house)",
    bpm: { min: 108, max: 115, default: 112 },
    rules: [
      { id: "tempo", type: "tempo_range", min: 105, max: 118, why: "Amapiano sits in a narrow ~108–115 BPM band." },
      { id: "kick_downbeat", type: "required_steps", track: "kick", steps: [0, 8], why: "Kick on beats 1 and 3 at minimum." },
      { id: "backbeat", type: "required_steps", track: "clap", steps: [4, 12], why: "Clap/snare on beats 2 and 4." },
      { id: "logdrum_present", type: "density", track: "logdrum", min: 3, max: 8, why: "The log drum is the lead rhythmic/bass voice." },
      { id: "logdrum_syncopated", type: "offbeat_ratio", track: "logdrum", min: 0.5, why: "Log-drum phrases lean on off-beat positions." },
      { id: "logdrum_in_key", type: "in_key", track: "logdrum", why: "Log-drum pitches stay inside the scale." },
      { id: "logdrum_root", type: "root_on_downbeat", track: "logdrum", why: "Phrase resolves to the tonic on the downbeat." },
      { id: "shaker_density", type: "density", track: "shaker", min: 12, max: 16, why: "Near-continuous shaker 16ths." },
      { id: "swing", type: "swing_range", min: 0.1, max: 0.4, why: "Shuffled, swung 16ths." },
      { id: "shaker_dynamics", type: "velocity_variation", track: "shaker", minStd: 5, why: "Accent pattern in the shaker, not flat." },
    ],
  },
  afrohouse: {
    genre: "afrohouse",
    label: "Afro house (four-on-the-floor)",
    bpm: { min: 118, max: 126, default: 122 },
    rules: [
      { id: "tempo", type: "tempo_range", min: 116, max: 128, why: "House tempo band." },
      { id: "kick_four", type: "required_steps", track: "kick", steps: [0, 4, 8, 12], why: "Four-on-the-floor kick." },
      { id: "backbeat", type: "required_steps", track: "clap", steps: [4, 12], why: "Clap on beats 2 and 4." },
      { id: "offbeat_openhat", type: "required_steps", track: "openhat", steps: [2, 6, 10, 14], why: "Open hat on every off-beat 8th." },
      { id: "hat_density", type: "density", track: "hat", min: 8, max: 16, why: "Closed hat drives the 16ths." },
      { id: "perc_present", type: "density", track: "perc", min: 2, max: 8, why: "Layered percussion over the house pulse." },
      { id: "swing", type: "swing_range", min: 0, max: 0.2, why: "Mostly straight grid." },
      { id: "bass_root", type: "root_on_downbeat", track: "bass", why: "Bass anchors the tonic." },
      { id: "bass_in_key", type: "in_key", track: "bass", why: "Bass stays in key." },
    ],
  },
};

export const GENRE_IDS = Object.keys(GENRES) as Genre[];
