import { pick, type Rng, rng } from "../../shared/math.ts";
import type { StrangerId } from "../../shared/strangers.ts";
import type { Lead } from "./band.ts";

/**
 * What gets played. Written in the old church scale on D, where the sixth note is bright
 * and everything else is dark, so it can turn either way depending on how supper is going.
 */
const CHORDS = { Dm: [2, 5, 9], C: [0, 4, 7], F: [5, 9, 0], G: [7, 11, 2], Am: [9, 0, 4], Em: [4, 7, 11], D: [2, 6, 9], A: [9, 1, 4], Bm: [11, 2, 6], open: [2, 9, 2] } as const;
export type Chord = keyof typeof CHORDS;
export type Scene = "supper" | "door" | "dawn" | "grey" | "waiting" | StrangerId;

export interface Style {
  chords: Chord[];
  /** Seconds per step. Twelve steps to a chord. */
  beat: number;
  /** How busy the strings are, 0 to 1. */
  busy: number;
  /** Drum strokes, 0 to 1, one for each step. */
  drums: number[];
  lead: Lead;
  /** How much of the tune to play, 0 to 1. The small notes go first. */
  tune: number;
  /** How loudly the guests sing along. */
  choir: number;
}
const NONE: number[] = [], WALK = [0.8, 0, 0, 0.35, 0, 0, 0.6, 0, 0, 0.35, 0, 0.2], TAP = [0.5, 0, 0, 0, 0, 0, 0.3, 0, 0, 0, 0, 0];
const HUNT = [1, 0, 0.5, 0.7, 0, 0.5, 1, 0.3, 0.5, 0.7, 0.4, 0.6], MARCH = [1, 0, 0, 0.6, 0.4, 0.6, 1, 0, 0, 0.6, 0.4, 0.6], FEAST = [1, 0.2, 0.55, 0.8, 0.2, 0.55, 1, 0.2, 0.55, 0.8, 0.5, 0.7];

export const STYLES: Record<Scene, Style> = {
  door: { chords: ["Dm", "G", "Dm", "C"], beat: 0.34, busy: 0.4, drums: NONE, lead: "lute", tune: 0.6, choir: 0.7 },
  supper: { chords: ["Dm", "C", "Dm", "G", "F", "C", "Am", "Dm"], beat: 0.27, busy: 0.7, drums: WALK, lead: "lute", tune: 0.8, choir: 1 },
  moon: { chords: ["Dm", "G", "Dm", "G", "F", "G", "Am", "G"], beat: 0.29, busy: 0.6, drums: WALK, lead: "glass", tune: 0.75, choir: 1 },
  wolf: { chords: ["Dm", "Dm", "C", "Dm", "F", "C", "Dm", "Dm"], beat: 0.235, busy: 0.8, drums: HUNT, lead: "fiddle", tune: 0.8, choir: 0.9 },
  ghost: { chords: ["Am", "Em", "Am", "Dm"], beat: 0.33, busy: 0.3, drums: NONE, lead: "glass", tune: 0.5, choir: 0.9 },
  king: { chords: ["Dm", "C", "F", "C", "Dm", "G", "C", "Dm"], beat: 0.27, busy: 0.7, drums: MARCH, lead: "pipe", tune: 0.9, choir: 0.9 },
  waiting: { chords: ["open"], beat: 0.27, busy: 0, drums: TAP, lead: "lute", tune: 0, choir: 0.3 },
  wind: { chords: ["G", "Dm", "G", "Am"], beat: 0.225, busy: 1, drums: WALK, lead: "pipe", tune: 0.7, choir: 0.9 },
  death: { chords: ["Dm", "Am", "Dm", "Am", "F", "C", "Dm", "Am"], beat: 0.36, busy: 0.35, drums: TAP, lead: "lute", tune: 0.55, choir: 1 },
  baby: { chords: ["F", "C", "F", "C", "G", "C", "F", "F"], beat: 0.3, busy: 0.3, drums: NONE, lead: "glass", tune: 1, choir: 0.6 },
  mouse: { chords: ["F", "C", "G", "C", "F", "C", "Dm", "G"], beat: 0.2, busy: 0.95, drums: TAP, lead: "lute", tune: 1, choir: 0.8 },
  sun: { chords: ["Dm", "F", "G", "Am", "Dm", "F", "G", "A"], beat: 0.215, busy: 1, drums: FEAST, lead: "pipe", tune: 1, choir: 1.1 },
  dawn: { chords: ["D", "G", "D", "A", "Bm", "G", "D", "D"], beat: 0.33, busy: 0.7, drums: NONE, lead: "pipe", tune: 0.8, choir: 1.1 },
  grey: { chords: ["Dm", "Am", "Dm", "C"], beat: 0.38, busy: 0.35, drums: NONE, lead: "lute", tune: 0.55, choir: 0.7 },
};

/** How much each of the twelve steps matters. The first beat is the last to be dropped. */
export const WEIGHT = [1, 0.18, 0.4, 0.62, 0.22, 0.45, 0.82, 0.2, 0.42, 0.66, 0.3, 0.5];

/** The note of this chord closest to `near`. With `part`, the choir spreads itself over all of the chord. */
export function fit(chord: Chord, near: number, part = -1): number {
  const all = CHORDS[chord] as readonly number[], want = part < 0 ? all : [all[part % 3]];
  let best = near, gap = 99;
  for (let m = Math.round(near) - 6; m <= near + 6; m++) if (want.includes(((m % 12) + 12) % 12) && Math.abs(m - near) < gap) [best, gap] = [m, Math.abs(m - near)];
  return best;
}

const DARK = [0, 2, 3, 5, 7, 9, 10], BRIGHT = [0, 2, 4, 5, 7, 9, 11];
/** The n-th note of the scale, counted from the D above middle C. */
export const scale = (n: number, bright = false) => 62 + 12 * Math.floor(n / 7) + (bright ? BRIGHT : DARK)[((n % 7) + 7) % 7];

export interface Note { step: number; /** In steps of the beat. */ long: number }
/** Notes of one tune by the beat. `null` is where nothing starts. */
export type Tune = (Note | null)[];

const FEET = [[2, 1, 2, 1], [3, 2, 1], [2, 1, 3], [1, 1, 1, 3], [3, 1, 1, 1], [2, 1, 1, 1, 1]];
/**
 * A tune in the old dance shape: a question, an answer, a climb, and the answer again.
 * It moves mostly by step, turns round after a leap, and lands on long notes, because that is what people can hum.
 */
export function tune(seed: number): Tune {
  const r = rng(seed), main = pick(r, FEET), other = pick(r, FEET.filter((f) => f !== main));
  const phrase = (from: number, to: number, top: number): Tune => {
    const out: Tune = Array(24).fill(null);
    let at = from, was = 0;
    for (let foot = 0; foot < 3; foot++) {
      let i = foot * 6;
      for (const long of foot === 1 ? other : main) {
        out[i] = { step: at, long };
        // Late in the phrase, start walking to where it has to end.
        const left = 18 - i, pull = foot === 2 ? Math.sign(to - at) : 0;
        let move = pull && r() < 0.75 ? pull : leap(r, was);
        if (at + move > top) move = -Math.abs(move);
        if (at + move < 0) move = Math.abs(move);
        if (left <= long + 1) move = Math.max(-2, Math.min(2, to - at));
        was = move;
        at += move;
        i += long;
      }
    }
    out[18] = { step: to, long: 6 };
    return out;
  };
  const start = pick(r, [4, 4, 5, 7]), a = phrase(start, pick(r, [1, 4]), 9), b = [...a.slice(0, 12), ...phrase(pick(r, [4, 3, 5]), 0, 8).slice(12)];
  const c = phrase(pick(r, [7, 7, 8, 9]), 4, 11);
  return [...a, ...b, ...c, ...b];
}
const leap = (r: Rng, was: number) => (Math.abs(was) > 1 ? -Math.sign(was) : pick(r, [1, -1, 1, -1, 1, -1, 2, -2, was || 1, was || -1]));
