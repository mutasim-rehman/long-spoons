import { epithets } from "./epithets.ts";
import { FOODS, foodIndex, NONE } from "./foods.ts";
import { clamp, pick, range, type Rng, rng, shuffle, TAU } from "./math.ts";
import { type Hour, type Msg, type NightRecord, type Phase, type TableState, type Tick, Who } from "./protocol.ts";
import { STRANGERS, type StrangerId, WANDERERS } from "./strangers.ts";

/** Six chairs for people, and one kept empty for a stranger. */
export const SEATS = 7;
export const STRANGER = 6;
export const DISHES = 8;
/** The table's rim is 1 unit from the middle. Mouths and dishes sit on these rings. */
export const MOUTH_R = 1.5;
export const DISH_R = 0.66;

const HUNGRY = 0.2;
export const STUFFED = 0.94;
/** What a mouthful is worth: the thing you wanted, or anything else. */
const GOOD = 0.34;
const PLAIN = 0.13;
/** Two spoons count as together if they land this close, in seconds. */
export const TOGETHER = 1.7;
/** Long enough to read the story twice. Skipped once everybody is ready. */
const WINDOW_TIME = 40;
/** A spoon has to travel this far to prove that its owner is awake. */
const STIR = 0.15;
/** This many taps make a toast. */
const TAPS = 2;
/** How often the Mouse finds the courage to come without being asked. */
const BRAVE = 0.12;

export const seatAngle = (seat: number) => (seat / SEATS) * TAU;
export const mouthOf = (seat: number) => ({ x: Math.sin(seatAngle(seat)) * MOUTH_R, y: Math.cos(seatAngle(seat)) * MOUTH_R });
export const dishAt = (i: number, spin: number) => {
  const a = (i / DISHES) * TAU + spin;
  return { x: Math.sin(a) * DISH_R, y: Math.cos(a) * DISH_R };
};
/** The wind's push on every spoon. The same everywhere, so everyone sways together. */
export const gust = (clock: number, strength: number) => {
  const swell = Math.max(0, Math.sin(clock * 0.9) + 0.45 * Math.sin(clock * 2.3 + 1)) ** 1.5;
  const a = Math.sin(clock * 0.31) * 2.2 + clock * 0.2;
  return { x: Math.cos(a) * swell * strength, y: Math.sin(a) * swell * strength };
};

interface Brain {
  state: "rest" | "reach" | "carry" | "wiggle" | "hover";
  wait: number; to: number; dish: number;
  vx: number; vy: number; pace: number; idle: number; shake: number;
  thanks: number[];
}
export interface Seat {
  who: Who; id: string; name: string; epithet: string; guest: string;
  full: number; want: number; x: number; y: number; food: number;
  /** Where the spoon was when it last really went somewhere, and how long ago that is. */
  hx: number; hy: number; idle: number; fresh: boolean; ready: boolean; sat: number; beg: number;
  /** When they last fed, thanked and spilled, so nobody can do it a hundred times a second. */
  last: number; bowed: number; slipped: number;
  gave: number[]; got: number[]; wrong: number; spilled: number; thanked: number; starved: number;
  brain: Brain | null;
}

const VILLAGERS: [string, string][] = [
  ["Odo", "goat"], ["Maud", "goose"], ["Wilf", "hare"], ["Agnes", "cat"], ["Bram", "bear"], ["Hilda", "owl"], ["Tibb", "frog"],
  ["Etta", "fox"], ["Idris", "lion"], ["Zaynab", "cat"], ["Kofi", "bear"], ["Mei", "hare"], ["Ines", "fox"], ["Ravi", "goat"],
  ["Pip", "frog"], ["Nan", "owl"], ["Osbert", "goose"], ["Ysolde", "lion"], ["Gil", "hedgehog"], ["Runa", "hedgehog"],
];

/** Every animal a person can be. */
export const ANIMALS: ReadonlySet<string> = new Set(VILLAGERS.map(([, animal]) => animal));

export class Table {
  phase: Phase = "idle";
  /** What was going on when the last person left. */
  private paused: Phase | null = null;
  clock = 0;
  spin = 0;
  light = 0.4;
  seats: Seat[];
  dishes: number[] = Array(DISHES).fill(0);
  hours: Hour[] = [];
  hour = 0;
  hourAt = 0;
  until = 0;
  mouthfuls = 0;
  spilled = 0;
  record: NightRecord | null = null;
  /** Nudges hunger up for a strong table and down for a struggling one. */
  appetite = 1;
  /** Messages waiting to be sent. The host empties this after every step. */
  out: Msg[] = [];

  private r: Rng;
  private knocked = false;
  private arrived = false;
  private sated = false;
  private rage = 0;
  private royal = 0;
  private half: { from: number; food: number; at: number } | null = null;
  private lit = 0;
  private litFor = 0;
  /** Somebody asked the mouse to supper tonight. If there was no chair left, he comes tomorrow. */
  private asked = false;
  private invited = false;
  /** For each pair of chairs: how, where and when their spoons last touched, and how often they have drunk to each other. */
  private readonly pairs = Array.from({ length: SEATS * SEATS }, () => ({ apart: false, taps: 0, at: -9, x: 0, y: 0, food: 0, toast: -9, times: 0 }));

  constructor(seed: number, private readonly now: () => number = Date.now) {
    this.r = rng(seed);
    this.seats = Array.from({ length: SEATS }, (_, i) => this.blank(i));
    this.fillWithVillagers();
  }

  /* ------------------------------------------------------------------ people */

  private blank(i: number): Seat {
    const m = mouthOf(i);
    return {
      who: Who.EMPTY, id: "", name: "", epithet: "", guest: "cat", full: 0.6, want: NONE, x: m.x * 0.45, y: m.y * 0.45, food: NONE,
      hx: 9, hy: 9, idle: 0, fresh: false, ready: false, sat: 0, beg: 0, last: -9, bowed: -9, slipped: -9, gave: Array(SEATS).fill(0), got: Array(SEATS).fill(0),
      wrong: 0, spilled: 0, thanked: 0, starved: 0, brain: null,
    };
  }

  private villager(i: number) {
    const used = new Set(this.seats.map((s) => s.name));
    const animals = new Set(this.seats.filter((s) => s.who).map((s) => s.guest));
    const free = VILLAGERS.filter(([n]) => !used.has(n));
    const fresh = free.filter(([, g]) => !animals.has(g));
    const [name, guest] = pick(this.r, fresh.length ? fresh : free);
    const old = this.seats[i];
    this.seats[i] = {
      ...this.blank(i), who: Who.VILLAGER, name, guest, full: old.who ? old.full : range(this.r, 0.45, 0.75),
      gave: old.gave, got: old.got, x: old.x, y: old.y,
      brain: { state: "rest", wait: range(this.r, 0.4, 2), to: -1, dish: 0, vx: 0, vy: 0, pace: range(this.r, 1.05, 1.4), idle: range(this.r, 2, 3.4), shake: 0, thanks: Array(SEATS).fill(0) },
    };
    this.seats[i].want = this.crave(i);
    this.tell(i);
  }
  /** Nobody should have to look twice to find themselves. A villager who looks or is called like this guest makes way for another. */
  makeWay(i: number) {
    const { guest, name } = this.seats[i];
    this.seats.forEach((s, j) => {
      if (j !== i && s.who === Who.VILLAGER && (s.guest === guest || s.name === name)) this.villager(j);
    });
  }
  private fillWithVillagers() {
    for (let i = 0; i < STRANGER; i++) if (!this.seats[i].who) this.villager(i);
  }
  private tell(i: number) {
    const { who, name, epithet, guest } = this.seats[i];
    this.out.push({ t: "seat", i, seat: { who, name, epithet, guest } });
  }

  /** Someone new who has not fed anyone yet. */
  private untaught(s: Seat) {
    return s.who === Who.PERSON && s.fresh && !s.gave.some((n) => n > 0);
  }
  get people() {
    return this.seats.filter((s) => s.who === Who.PERSON).length;
  }
  seatOf(id: string) {
    return this.seats.findIndex((s) => s.who === Who.PERSON && s.id === id);
  }

  /** Someone takes a villager's chair. Returns the chair, or -1 if people fill them all. */
  sit(id: string, name: string, epithet: string, guest: string, fresh: boolean, prefer = -1): number {
    const had = this.seatOf(id);
    if (had >= 0) return had;
    const first = this.people === 0;
    const free = this.seats.map((s, i) => [s, i] as const).filter(([s, i]) => i !== STRANGER && s.who === Who.VILLAGER).map(([, i]) => i);
    if (!free.length) return -1;
    // Sit across from company when there is some, so the first face you see is a real one. Otherwise take your twin's chair.
    const others = this.seats.map((s, i) => (s.who === Who.PERSON ? i : -1)).filter((i) => i >= 0);
    const gap = (i: number) => Math.min(...others.map((o) => Math.min((i - o + SEATS) % SEATS, (o - i + SEATS) % SEATS)));
    const i = free.includes(prefer) ? prefer : others.length ? free.sort((a, b) => gap(b) - gap(a))[0] : free.find((j) => this.seats[j].guest === guest) ?? pick(this.r, free);
    const old = this.seats[i];
    this.seats[i] = { ...this.blank(i), who: Who.PERSON, id, name, epithet, guest, fresh, sat: this.clock, full: fresh ? 0.34 : 0.55, x: old.x, y: old.y };
    if (i === prefer) Object.assign(this.seats[i], { gave: old.gave, got: old.got, full: old.full });
    else for (let j = 0; j < SEATS; j++) this.pair(i, j).times = 0;
    // Nobody's first sight of the game should be somebody else's results for long. But let the others finish the story first.
    if (fresh && this.phase === "window") this.until = Math.min(this.until, Math.max(this.clock + 6, this.until - WINDOW_TIME + 22));
    // Somebody who was alone and dropped out comes back to the same night, exactly where it stopped.
    if (i === prefer && this.paused) this.phase = this.paused;
    if (first && this.phase === "idle") this.begin();
    else this.seats[i].want = this.crave(i);
    this.paused = null;
    this.tell(i);
    this.makeWay(i);
    return i;
  }

  /** The same person, on a new line. */
  handOver(from: string, to: string) {
    const i = this.seatOf(from);
    if (i >= 0) this.seats[i].id = to;
  }
  leave(id: string) {
    const i = this.seatOf(id);
    if (i < 0) return;
    this.villager(i);
    if (this.people) return;
    this.paused = this.phase;
    this.phase = "idle";
  }

  move(i: number, x: number, y: number, food: number) {
    const s = this.seats[i];
    if (!s || s.who !== Who.PERSON || !Number.isFinite(x + y)) return;
    // Awake means the spoon goes somewhere. A hungry hand trembles by itself, and a spoon left resting between a plate and a mouth
    // fills itself and feeds by itself, for as long as you let it.
    if (Math.abs(x - s.hx) + Math.abs(y - s.hy) > STIR) Object.assign(s, { idle: 0, hx: x, hy: y });
    s.x = clamp(x, -2.4, 2.4);
    s.y = clamp(y, -2.4, 2.4);
    s.food = food < FOODS.length ? food : NONE;
  }

  thank(i: number, to: number) {
    const s = this.seats[i];
    if (!s?.who || !this.seats[to]?.who || i === to || this.clock - s.bowed < 0.2) return;
    s.bowed = this.clock;
    s.thanked++;
    s.idle = 0;
    this.out.push({ t: "thank", from: i, to });
  }
  beg(i: number) {
    const s = this.seats[i];
    if (!s?.who || s.beg > 0) return;
    s.beg = 2.2;
    s.idle = 0;
    this.out.push({ t: "beg", from: i });
  }
  spill(i: number, food: number, x: number, y: number) {
    const s = this.seats[i];
    if (this.phase !== "supper" || !s?.who || food >= FOODS.length || !Number.isFinite(x + y) || this.clock - s.slipped < 0.3) return;
    s.slipped = this.clock;
    if (this.stranger === "mouse" && !this.sated) {
      // For once, somebody was hoping for that.
      this.out.push({ t: "spill", from: i, food, x: clamp(x, -2, 2), y: clamp(y, -2, 2), count: this.spilled });
      return this.serve(i, food, 1);
    }
    s.spilled++;
    this.spilled++;
    this.out.push({ t: "spill", from: i, food, x: clamp(x, -2, 2), y: clamp(y, -2, 2), count: this.spilled });
  }

  /** Somebody offers the mouse a chair. He takes the next one going. */
  invite(i: number) {
    if (this.phase !== "supper" || this.seats[i]?.who !== Who.PERSON || this.asked) return;
    this.asked = true;
    // Perhaps he was coming anyway. If not, the Moon and the Sun keep their chairs, but the two in between can wait.
    const next = (free: (h: Hour, n: number) => boolean) => this.hours.findIndex((h, n) => n > this.hour && free(h, n));
    let hour = next((h) => h.stranger === "mouse");
    if (hour < 0) hour = next((_, n) => n > 1 && n < this.hours.length - 1);
    if (hour < 0) this.invited = true;
    else this.hours = this.hours.map((h, n) => (n === hour ? { ...h, stranger: "mouse" } : h));
    this.out.push({ t: "invited", from: i, hour });
  }

  private pair(i: number, j: number) {
    return this.pairs[Math.max(i, j) * SEATS + Math.min(i, j)];
  }
  /**
   * Spoons brush past each other all night long, over the same plates and at the same mouths. That is not a toast.
   * A toast is somebody tapping: again and again, quickly, in one place, and with nothing picked up in between.
   */
  private toasts() {
    for (let i = 1; i < STRANGER; i++) for (let j = 0; j < i; j++) {
      const a = this.seats[i], b = this.seats[j], p = this.pair(i, j);
      if (a.who !== Who.PERSON && b.who !== Who.PERSON) continue;
      // Villagers never start a toast. If one keeps bumping into a spoon that is only resting there, that is just clumsy.
      if ([a, b].every((s) => s.who !== Who.PERSON || s.idle > 1)) continue;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d > 0.28) p.apart = true;
      if (d > 0.2 || !p.apart) continue;
      const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, food = a.food * 256 + b.food;
      const again = this.clock - p.at < 1.1 && Math.hypot(x - p.x, y - p.y) < 0.3 && food === p.food;
      Object.assign(p, { apart: false, taps: again ? p.taps + 1 : 1, at: this.clock, x, y, food });
      if (p.taps < TAPS || this.clock - p.toast < 2.5) continue;
      p.toast = this.clock;
      p.taps = 0;
      p.times++;
      this.out.push({ t: "cheers", a: i, b: j });
    }
  }

  /** Seen enough of the window. Once every person has, the next night begins. */
  ready(i: number) {
    const s = this.seats[i];
    if (this.phase !== "window" || s?.who !== Who.PERSON || s.ready) return;
    s.ready = true;
    s.idle = 0;
    if (this.seats.every((o) => o.who !== Who.PERSON || o.ready)) this.until = Math.min(this.until, this.clock + 0.6);
    this.out.push({ t: "ready", from: i, until: this.until });
  }

  /* ---------------------------------------------------------------- the night */

  begin() {
    this.phase = "supper";
    const middle: StrangerId[] = shuffle(this.r, WANDERERS).slice(0, 2);
    // Never on anybody's first night. He is a better surprise once you have read what he writes.
    if (this.invited) middle[0] = "mouse";
    else if (this.r() < BRAVE && !this.seats.some((s) => s.fresh)) middle[1] = "mouse";
    this.asked = this.invited = false;
    for (const p of this.pairs) p.times = 0;
    this.hours = [
      { stranger: null, length: 30 },
      { stranger: "moon", length: 40 },
      { stranger: middle[0], length: 44 },
      { stranger: middle[1], length: 44 },
      { stranger: "sun", length: 50 },
    ];
    this.mouthfuls = this.spilled = this.lit = this.litFor = 0;
    this.appetite = 1;
    this.record = null;
    this.seats.forEach((s, i) => {
      Object.assign(s, { gave: Array(SEATS).fill(0), got: Array(SEATS).fill(0), wrong: 0, spilled: 0, thanked: 0, starved: 0, food: NONE, idle: 0, ready: false });
      s.full = s.fresh ? 0.34 : range(this.r, 0.5, 0.72);
      if (s.brain) Object.assign(s.brain, { state: "rest", wait: range(this.r, 1.4, 3.4), thanks: Array(SEATS).fill(0) });
      if (i === STRANGER) this.seats[i] = this.blank(i);
    });
    this.startHour(0);
    this.out.push({ t: "begin", table: this.state() });
  }

  /** A strong table gets hungrier strangers, a struggling one gets gentler ones. Fixed when they sit down. */
  private bites = 10;

  private startHour(n: number) {
    this.hour = n;
    this.hourAt = this.clock;
    this.knocked = this.arrived = this.sated = false;
    this.half = null;
    this.rage = this.royal = 0;
    this.seats[STRANGER] = this.blank(STRANGER);
    // A small menu at first, then wider. Whatever the stranger likes is always on the table.
    const who = this.hours[n].stranger;
    const likes = who ? STRANGERS[who].likes.map(foodIndex) : [];
    const kinds = n === 0 ? 4 : n === 1 ? 6 : 7;
    const rest = shuffle(this.r, FOODS.map((_, i) => i).filter((i) => !likes.includes(i) && !(n === 0 && FOODS[i].slip > 0.6)));
    const menu = [...shuffle(this.r, likes).slice(0, 3), ...rest].slice(0, kinds);
    this.dishes = shuffle(this.r, Array.from({ length: DISHES }, (_, i) => menu[i % menu.length]));
    this.out.push({ t: "dishes", dishes: this.dishes });
    for (let i = 0; i < STRANGER; i++) if (!this.dishes.includes(this.seats[i].want)) this.seats[i].want = this.crave(i);
    for (const s of this.seats) if (s.brain) s.brain.state = "rest";
  }

  private finish() {
    this.phase = "window";
    this.until = this.clock + WINDOW_TIME;
    const names = epithets(this.seats.slice(0, STRANGER), this.r);
    const closest = this.pairs.map((p, k) => [Math.floor(k / SEATS), k % SEATS, p.times] as [number, number, number]).sort((a, b) => b[2] - a[2])[0];
    for (let i = 0; i < STRANGER; i++) this.seats[i].epithet = names[i];
    this.record = {
      id: Math.floor(this.r() * 2 ** 40).toString(36).padStart(8, "0"),
      at: this.now(),
      seed: Math.floor(this.r() * 2 ** 31),
      seats: this.seats.slice(0, STRANGER).map((s) => ({ name: s.name, epithet: s.epithet, guest: s.guest, person: s.who === Who.PERSON, dropped: s.spilled })),
      gave: this.seats.slice(0, STRANGER).map((s) => s.gave.slice()),
      strangers: this.fedStrangers.slice(),
      mouthfuls: this.mouthfuls,
      spilled: this.spilled,
      light: Math.round((100 * this.lit) / Math.max(1, this.litFor)),
      ...(closest[2] > 1 && { toast: closest }),
    };
    for (const s of this.seats) s.fresh = false;
    this.seats[STRANGER] = this.blank(STRANGER);
    this.out.push({ t: "window", record: this.record, until: this.until });
  }
  private fedStrangers: NightRecord["strangers"] = [];

  get stranger(): StrangerId | null {
    return this.phase === "supper" && this.arrived ? this.hours[this.hour].stranger : null;
  }
  /** True while the King is waiting for a bite, when nobody else may eat. */
  get kingWaits() {
    return this.stranger === "king" && !this.sated && this.seats[STRANGER].want !== NONE;
  }

  step(dt: number) {
    // An empty table waits. The night picks up where it stopped if somebody comes back.
    if (this.phase === "idle") return;
    this.clock += dt;
    if (this.phase === "window") {
      if (this.clock >= this.until) this.begin();
      return;
    }
    const hour = this.hours[this.hour], t = this.clock - this.hourAt;
    this.spin += dt * (this.hour % 2 ? -1 : 1) * (0.045 + this.hour * 0.012);
    if (this.hour === 0 && t < dt * 1.5) this.fedStrangers = [];
    this.visit(hour, t, dt);

    let sum = 0;
    const rate = ([0.03, 0.037, 0.045, 0.05][this.hour] ?? 0.046) * this.appetite;
    for (let i = 0; i < STRANGER; i++) {
      const s = this.seats[i];
      const beside = this.stranger === "death" && !this.sated && (i === 0 || i === STRANGER - 1) ? 2 : 1;
      s.full = Math.max(this.untaught(s) ? Math.min(s.full, 0.16) : 0, s.full - rate * beside * dt);
      if (s.full < HUNGRY) s.starved += dt;
      s.beg = Math.max(0, s.beg - dt);
      s.idle += dt;
      sum += s.full;
      if (s.brain) this.think(i, s, s.brain, dt);
    }
    this.toasts();
    const mean = sum / STRANGER;
    this.light += (mean - this.light) * Math.min(1, dt * 0.9);
    this.lit += mean * dt;
    this.litFor += dt;
    if (t > 8) this.appetite = clamp(this.appetite + (mean > 0.68 ? 0.013 : mean < 0.46 ? -0.02 : 0) * dt, 0.7, 2.1);

    if (t >= hour.length || (hour.stranger === "sun" && this.sated && t > 6)) {
      if (this.sated && hour.stranger === "sun" && this.clock < this.dawnAt + 5) return;
      if (hour.stranger) {
        this.fedStrangers.push({ id: hour.stranger, fed: Math.round(this.seats[STRANGER].full * 100) / 100 });
        if (!this.sated) this.out.push({ t: "leave", happy: false });
      }
      if (this.hour === this.hours.length - 1) this.finish();
      else {
        this.startHour(this.hour + 1);
        this.out.push({ t: "hour", n: this.hour, at: this.hourAt });
      }
    }
  }
  private dawnAt = 0;

  private visit(hour: Hour, t: number, dt: number) {
    if (!hour.stranger) return;
    if (!this.knocked && t > 0.6) {
      this.knocked = true;
      this.out.push({ t: "knock", stranger: hour.stranger });
    }
    const s = this.seats[STRANGER];
    if (!this.arrived && t > 3) {
      this.arrived = true;
      Object.assign(s, { who: Who.STRANGER, name: STRANGERS[hour.stranger].name, guest: hour.stranger, full: 0 });
      s.want = this.crave(STRANGER);
      this.bites = STRANGERS[hour.stranger].bites * clamp(0.35 + 0.65 * this.appetite, 0.75, 1.5);
      this.tell(STRANGER);
      this.out.push({ t: "arrive", stranger: hour.stranger });
    }
    if (!this.arrived || this.sated) return;
    if (hour.stranger === "wolf") {
      this.rage += dt;
      if (this.rage > 4.6) {
        this.rage = 0;
        for (let i = 0; i < STRANGER; i++) this.seats[i].full = Math.max(0, this.seats[i].full - 0.07);
        this.out.push({ t: "howl" });
      }
    } else if (hour.stranger === "king" && s.want === NONE) {
      this.royal -= dt;
      if (this.royal <= 0) s.want = this.crave(STRANGER);
    } else if (hour.stranger === "ghost" && this.half && this.clock - this.half.at > TOGETHER) {
      this.out.push({ t: "fell", food: this.half.food });
      this.half = null;
    }
  }

  /** Pick something this guest fancies from what is on the table. */
  private crave(i: number): number {
    const last = this.seats[i].want;
    let from = this.dishes;
    if (i === STRANGER) {
      const who = this.hours[this.hour]?.stranger;
      if (!who || who === "wolf" || who === "ghost" || who === "baby" || who === "mouse" || who === "sun") return NONE;
      const likes = STRANGERS[who].likes.map(foodIndex);
      if (likes.length) from = this.dishes.filter((d) => likes.includes(d));
    }
    const fresh = from.filter((d) => d !== last);
    return pick(this.r, fresh.length ? fresh : from);
  }

  /** Someone puts a spoonful in someone else's mouth. */
  feed(from: number, to: number, food: number, wiggle: boolean) {
    const s = this.seats[from], m = this.seats[to];
    if (this.phase !== "supper" || from === to || !s?.who || !m?.who || from === STRANGER || food >= FOODS.length) return;
    if (this.clock - s.last < 0.2) return;
    s.last = this.clock;
    const no = (why: "stuffed" | "king" | "shut" | "wrong") => void this.out.push({ t: "refuse", from, to, food, why });
    if (to === STRANGER) {
      const who = this.stranger;
      if (!who) return;
      if (this.sated) return no("stuffed");
      let worth = 1;
      if (who === "king") {
        if (m.want === NONE) return no("shut");
        if (food !== m.want) return no("wrong");
        m.want = NONE;
        this.royal = 3.6;
      } else if (who === "baby") {
        if (!wiggle) return no("shut");
      } else if (who === "mouse") {
        // He has never been fed by hand and is not going to start now.
        return no("shut");
      } else if (who === "ghost") {
        if (!this.half || this.half.from === from) {
          this.half = { from, food, at: this.clock };
          this.out.push({ t: "half", from, food });
          return;
        }
        this.count(this.half.from, to, this.half.food, true, 0);
        this.half = null;
        worth = 2;
      } else if (m.want !== NONE) {
        if (food === m.want) m.want = this.crave(STRANGER);
        else worth = 0.4;
      }
      return this.serve(from, food, worth);
    }
    if (this.kingWaits) return no("king");
    if (m.full > STUFFED) return no("stuffed");
    const good = food === m.want;
    m.full = Math.min(1, m.full + (good ? GOOD : PLAIN));
    if (good) m.want = this.crave(to);
    else s.wrong++;
    if (m.brain) m.brain.thanks[from] = 1;
    // A newcomer's first kindness is always repaid at once, so the point of the game lands early.
    if (this.untaught(s)) this.repay = { to: from, by: to };
    if (m.fresh && m.who === Who.PERSON) this.repay = null;
    this.count(from, to, food, good, m.full);
  }
  private repay: { to: number; by: number } | null = null;

  /** The stranger swallows something. A full stranger cheers up the whole table. */
  private serve(from: number, food: number, worth: number) {
    const m = this.seats[STRANGER];
    this.rage = 0;
    m.full = Math.min(1, m.full + worth / this.bites);
    this.count(from, STRANGER, food, worth >= 1, m.full);
    if (m.full < 0.995) return;
    m.full = 1;
    m.want = NONE;
    this.sated = true;
    this.dawnAt = this.clock;
    for (let i = 0; i < STRANGER; i++) this.seats[i].full = Math.min(1, this.seats[i].full + 0.3);
    this.out.push({ t: "sated" });
  }

  private count(from: number, to: number, food: number, good: boolean, full: number) {
    this.mouthfuls++;
    this.seats[from].gave[to]++;
    this.seats[to].got[from]++;
    this.out.push({ t: "fed", from, to, food, good, full, count: this.mouthfuls });
  }

  /* --------------------------------------------------------------- villagers */

  private think(i: number, s: Seat, b: Brain, dt: number) {
    for (let k = 0; k < SEATS; k++) b.thanks[k] = Math.max(0, b.thanks[k] - dt * 0.07);
    const weak = s.full < 0.12 ? 0.55 : 1;
    const go = (tx: number, ty: number) => {
      const dx = tx - s.x, dy = ty - s.y, d = Math.hypot(dx, dy) || 1e-6;
      const v = Math.min(b.pace * weak, d * 4.2);
      const k = Math.min(1, dt * 7);
      b.vx += ((dx / d) * v - b.vx) * k;
      b.vy += ((dy / d) * v - b.vy) * k;
      s.x += b.vx * dt;
      s.y += b.vy * dt;
      return d;
    };
    const m = mouthOf(i);
    if (this.repay?.by === i && b.to !== this.repay.to) {
      // Whatever they were doing can wait. A debt comes first.
      b.to = this.repay.to;
      b.dish = this.dishFor(b.to, s, true);
      b.state = "reach";
      s.food = NONE;
    }
    if (b.state === "rest") {
      b.wait -= dt;
      go(m.x * 0.42 + Math.sin(this.clock * 0.7 + i) * 0.05, m.y * 0.42 + Math.cos(this.clock * 0.6 + i * 2) * 0.05);
      if (b.wait > 0) return;
      const debt = this.repay?.by === i ? this.repay.to : -1, to = debt >= 0 ? debt : this.choose(i, b);
      if (to < 0) {
        b.wait = 0.5;
        return;
      }
      b.to = to;
      b.dish = this.dishFor(to, s, debt >= 0);
      b.state = "reach";
    } else if (b.state === "reach") {
      const d = dishAt(b.dish, this.spin);
      if (go(d.x, d.y) < 0.09) {
        s.food = this.dishes[b.dish];
        b.state = "carry";
      }
    } else {
      const t = this.seats[b.to], p = mouthOf(b.to), mouse = b.to === STRANGER && this.stranger === "mouse";
      const gone = !t.who || (b.to === STRANGER ? this.sated || !this.stranger : t.full > STUFFED);
      if (gone || (this.kingWaits && b.to !== STRANGER) || (b.to === STRANGER && this.stranger === "king" && t.want !== s.food)) {
        s.food = NONE;
        b.state = "rest";
        b.wait = 0.25;
        return;
      }
      if (b.state === "carry") {
        if (go(p.x * (mouse ? 0.58 : 0.93), p.y * (mouse ? 0.58 : 0.93)) > 0.11) return;
        if (mouse) {
          b.state = "wiggle";
          b.shake = 0.7;
          return;
        }
        if (b.to === STRANGER && this.stranger === "ghost") {
          b.state = "hover";
          b.shake = 0;
          return;
        }
        if (b.to === STRANGER && this.stranger === "baby") {
          b.state = "wiggle";
          b.shake = 1.1;
          return;
        }
      } else if (b.state === "hover") {
        // Wait by the ghost with a full spoon until someone else brings the second one.
        go(p.x * 0.88, p.y * 0.88 + Math.sin(this.clock * 3 + i) * 0.03);
        b.shake += dt;
        const company = this.seats.some((o, j) => j !== i && o.brain?.state === "hover");
        if (!(this.half && this.half.from !== i) && !(company && b.shake > 3.2) && b.shake < 7) return;
      } else {
        b.shake -= dt;
        const side = Math.sin(this.clock * 17) * 0.16, far = mouse ? 0.58 : 0.88;
        go(p.x * far + p.y * side, p.y * far - p.x * side);
        if (b.shake > 0) return;
      }
      if (mouse) this.spill(i, s.food, s.x, s.y);
      else this.feed(i, b.to, s.food, true);
      if (this.repay?.by === i && this.repay.to === b.to) this.repay = null;
      s.food = NONE;
      b.state = "rest";
      b.wait = b.idle * range(this.r, 0.6, 1.5);
    }
  }

  /** Villagers feed whoever looks hungriest, but they remember who has been kind to them. */
  private choose(i: number, b: Brain): number {
    let best = -1, top = 0.12;
    for (let k = 0; k < SEATS; k++) {
      const t = this.seats[k];
      if (k === i || !t.who) continue;
      let need: number;
      if (k === STRANGER) {
        if (!this.stranger || this.sated) continue;
        need = this.stranger === "king" ? (t.want === NONE ? 0 : 1.4) : 0.36;
        if (this.stranger === "ghost" && this.half) need = this.half.from === i ? 0 : 1.6;
      } else {
        if (this.kingWaits || t.full > 0.88) continue;
        // Give first, then you eat. The lesson only works if nobody spoils it.
        if (this.untaught(t) && this.clock - t.sat < 16) continue;
        need = (1 - t.full) ** 1.6 + b.thanks[k] * 0.3 + (t.who === Who.PERSON ? 0.06 : 0) + (t.beg > 0 ? 0.35 : 0);
      }
      const crowd = this.seats.filter((o, j) => j !== i && o.brain && o.brain.state !== "rest" && o.brain.to === k).length;
      const score = need * 0.5 ** crowd + this.r() * 0.16;
      if (score > top) [best, top] = [k, score];
    }
    return best;
  }
  private dishFor(to: number, s: Seat, careful = false): number {
    const want = this.seats[to].want;
    const near = (list: number[]) => list.sort((a, b) => {
      const p = dishAt(a, this.spin), q = dishAt(b, this.spin);
      return Math.hypot(p.x - s.x, p.y - s.y) - Math.hypot(q.x - s.x, q.y - s.y);
    })[0];
    const all = this.dishes.map((_, i) => i);
    const right = all.filter((i) => this.dishes[i] === want);
    // Now and then a villager gets the order wrong. Nobody is perfect.
    return right.length && (careful || this.r() > 0.08) ? near(right) : near(all);
  }

  /* ------------------------------------------------------------------ report */

  state(): TableState {
    return {
      phase: this.phase, clock: this.clock,
      seats: this.seats.map(({ who, name, epithet, guest }) => ({ who, name, epithet, guest })),
      dishes: this.dishes, hours: this.hours, hour: this.hour, hourAt: this.hourAt, until: this.until,
      mouthfuls: this.mouthfuls, spilled: this.spilled, record: this.record,
    };
  }
  tick(): Tick {
    return {
      clock: this.clock, spin: this.spin, light: this.light,
      seats: this.seats.map((s) => ({ x: s.x, y: s.y, food: s.food, full: s.full, want: s.want, who: s.who, dozing: s.who === Who.PERSON && s.idle > 25, begging: s.beg > 0 })),
    };
  }
}
