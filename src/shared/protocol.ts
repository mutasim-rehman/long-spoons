import type { StrangerId } from "./strangers.ts";

export const Who = { EMPTY: 0, PERSON: 1, VILLAGER: 2, STRANGER: 3 } as const;
export type Who = (typeof Who)[keyof typeof Who];
export type Phase = "idle" | "supper" | "window";

export interface SeatInfo { who: Who; name: string; epithet: string; guest: string }

/** One finished night. Small enough to keep forever: the window is redrawn from it. */
export interface NightRecord {
  id: string;
  /** Milliseconds since 1970. */
  at: number;
  /** Seed for the parts of the window that are pure decoration. */
  seed: number;
  seats: { name: string; epithet: string; guest: string; person: boolean; /** Spoonfuls they lost to the floor. */ dropped: number }[];
  /** gave[a][b] is how many times a fed b. The last column is the strangers' chair. */
  gave: number[][];
  strangers: { id: StrangerId; fed: number }[];
  mouthfuls: number;
  spilled: number;
  /** Average brightness of the table over the night, 0 to 100. */
  light: number;
  /** The two chairs that knocked their spoons together most, and how often. */
  toast?: [a: number, b: number, times: number];
}

export interface TableState {
  phase: Phase;
  clock: number;
  seats: SeatInfo[];
  dishes: number[];
  hours: Hour[];
  hour: number;
  hourAt: number;
  until: number;
  mouthfuls: number;
  spilled: number;
  record: NightRecord | null;
}
export interface Hour { stranger: StrangerId | null; length: number }

/** From the table to everyone at it. */
export type Msg =
  | { t: "welcome"; you: number; code: string; table: TableState }
  | { t: "seat"; i: number; seat: SeatInfo }
  | { t: "hour"; n: number; at: number }
  | { t: "knock"; stranger: StrangerId }
  | { t: "arrive"; stranger: StrangerId }
  | { t: "sated" }
  | { t: "leave"; happy: boolean }
  | { t: "dishes"; dishes: number[] }
  | { t: "fed"; from: number; to: number; food: number; good: boolean; full: number; count: number }
  | { t: "refuse"; from: number; to: number; food: number; why: "stuffed" | "king" | "shut" | "wrong" }
  | { t: "half"; from: number; food: number }
  | { t: "fell"; food: number }
  | { t: "howl" }
  | { t: "spill"; from: number; food: number; x: number; y: number; count: number }
  | { t: "thank"; from: number; to: number }
  | { t: "beg"; from: number }
  /** Two spoons met twice in a row. That is no accident. */
  | { t: "cheers"; a: number; b: number }
  /** Somebody offered the mouse a chair. `hour` is when he will come, or -1 if tonight is full. */
  | { t: "invited"; from: number; hour: number }
  | { t: "begin"; table: TableState }
  | { t: "window"; record: NightRecord; until: number }
  | { t: "ready"; from: number; until: number }
  | { t: "pong"; at: number; clock: number }
  | { t: "full" }
  | { t: "bye"; why: "asleep" | "old" };

/** From one guest to the table. */
export type Act =
  | { t: "sit"; name: string; epithet?: string; guest: string; fresh: boolean; /** Lets you back into your own chair if the line drops. */ key?: string }
  | { t: "stand" }
  | { t: "feed"; to: number; food: number; wiggle: boolean }
  | { t: "spill"; food: number; x: number; y: number }
  | { t: "thank"; to: number }
  | { t: "beg" }
  | { t: "invite" }
  /** Had a good look at the window. The next night starts early once everybody has. */
  | { t: "ready" }
  | { t: "ping"; at: number };

/* The parts that change many times a second travel as bytes, not text. */

export interface SeatTick { x: number; y: number; food: number; full: number; want: number; who: Who; dozing: boolean; begging: boolean }
export interface Tick { clock: number; spin: number; light: number; seats: SeatTick[] }

const UNIT = 8000;
const TICK = 1;
const MOVE = 2;
const HEAD = 9;
const EACH = 8;

export function encodeTick(t: Tick): ArrayBuffer {
  const buf = new ArrayBuffer(HEAD + t.seats.length * EACH);
  const v = new DataView(buf);
  v.setUint8(0, TICK);
  v.setUint32(1, Math.round(t.clock * 1000));
  v.setUint16(5, Math.round((((t.spin / (Math.PI * 2)) % 1) + 1) * 65535) % 65535);
  v.setUint8(7, Math.round(t.light * 255));
  v.setUint8(8, t.seats.length);
  t.seats.forEach((s, i) => {
    const o = HEAD + i * EACH;
    v.setInt16(o, Math.round(s.x * UNIT));
    v.setInt16(o + 2, Math.round(s.y * UNIT));
    v.setUint8(o + 4, s.food);
    v.setUint8(o + 5, Math.round(s.full * 255));
    v.setUint8(o + 6, s.want);
    v.setUint8(o + 7, s.who | (s.dozing ? 8 : 0) | (s.begging ? 16 : 0));
  });
  return buf;
}

export function decodeTick(buf: ArrayBuffer): Tick | null {
  const v = new DataView(buf);
  if (v.byteLength < HEAD || v.getUint8(0) !== TICK) return null;
  const n = v.getUint8(8);
  if (v.byteLength < HEAD + n * EACH) return null;
  return {
    clock: v.getUint32(1) / 1000,
    spin: (v.getUint16(5) / 65535) * Math.PI * 2,
    light: v.getUint8(7) / 255,
    seats: Array.from({ length: n }, (_, i) => {
      const o = HEAD + i * EACH, flags = v.getUint8(o + 7);
      return {
        x: v.getInt16(o) / UNIT, y: v.getInt16(o + 2) / UNIT,
        food: v.getUint8(o + 4), full: v.getUint8(o + 5) / 255, want: v.getUint8(o + 6),
        who: (flags & 7) as Who, dozing: !!(flags & 8), begging: !!(flags & 16),
      };
    }),
  };
}

export function encodeMove(x: number, y: number, food: number): ArrayBuffer {
  const v = new DataView(new ArrayBuffer(6));
  v.setUint8(0, MOVE);
  v.setInt16(1, Math.round(x * UNIT));
  v.setInt16(3, Math.round(y * UNIT));
  v.setUint8(5, food);
  return v.buffer as ArrayBuffer;
}
export function decodeMove(buf: ArrayBuffer): { x: number; y: number; food: number } | null {
  if (!(buf instanceof ArrayBuffer)) return null;
  const v = new DataView(buf);
  if (v.byteLength !== 6 || v.getUint8(0) !== MOVE) return null;
  return { x: v.getInt16(1) / UNIT, y: v.getInt16(3) / UNIT, food: v.getUint8(5) };
}
