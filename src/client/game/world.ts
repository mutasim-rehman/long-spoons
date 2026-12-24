import { NONE } from "../../shared/foods.ts";
import { ease, lerp, TAU, wrap } from "../../shared/math.ts";
import { type Hour, type Msg, type NightRecord, type Phase, type SeatInfo, type TableState, type Tick, Who } from "../../shared/protocol.ts";
import type { StrangerId } from "../../shared/strangers.ts";
import { DISHES, SEATS, seatAngle, STRANGER, STUFFED } from "../../shared/table.ts";

/** Everything known about one chair. Positions are in the table's own space, the same for everyone. */
export interface Face extends SeatInfo {
  x: number; y: number; food: number; full: number; want: number; dozing: boolean; begging: boolean;
}
export type Refusal = "stuffed" | "king" | "shut" | "wrong" | "absent";

/** This browser's picture of the table, smoothed out between messages. */
export class World {
  faces: Face[] = Array.from({ length: SEATS }, () => ({ who: Who.EMPTY, name: "", epithet: "", guest: "cat", x: 0, y: 0, food: NONE, full: 0.5, want: NONE, dozing: false, begging: false }));
  you = -1;
  code = "";
  phase: Phase = "idle";
  dishes: number[] = Array(DISHES).fill(0);
  hours: Hour[] = [];
  hour = 0;
  hourAt = 0;
  until = 0;
  clock = 0;
  spin = 0;
  light = 0.4;
  mouthfuls = 0;
  spilled = 0;
  sated = false;
  record: NightRecord | null = null;
  private buf: Tick[] = [];
  private skew = Number.NaN;
  private lastTick = 0;

  /** `delay` is how far behind the table we draw, so there is always a next position to move toward. */
  constructor(private readonly delay: number) {}

  /** Seconds since the table last said anything. */
  silence(now: number) {
    return this.lastTick ? now - this.lastTick : 0;
  }

  tick(t: Tick, now: number) {
    this.lastTick = now;
    const late = now - t.clock;
    // Trust the quickest messages: they show the true difference between the two clocks.
    this.skew = Number.isNaN(this.skew) || Math.abs(late - this.skew) > 1.5 ? late : late < this.skew ? lerp(this.skew, late, 0.3) : this.skew + 0.0006;
    this.buf.push(t);
    if (this.buf.length > 30) this.buf.shift();
    t.seats.forEach((s, i) => {
      const f = this.faces[i];
      f.want = s.want;
      f.dozing = s.dozing;
      f.begging = s.begging;
      if (s.who !== Who.STRANGER || f.who === Who.STRANGER) f.who = s.who;
    });
  }

  step(now: number, dt: number) {
    if (Number.isNaN(this.skew)) return;
    const c = now - this.skew - this.delay;
    this.clock = Math.max(this.clock, c);
    const b = this.buf;
    while (b.length > 2 && b[1].clock <= c) b.shift();
    const p = b[0], q = b[1] ?? p;
    const t = q.clock > p.clock ? Math.min(1.25, Math.max(0, (c - p.clock) / (q.clock - p.clock))) : 1;
    this.spin = p.spin + wrap(q.spin - p.spin) * t;
    this.light = ease(this.light, q.light, 4, dt);
    this.faces.forEach((f, i) => {
      const u = p.seats[i], v = q.seats[i];
      f.x = ease(f.x, lerp(u.x, v.x, t), 30, dt);
      f.y = ease(f.y, lerp(u.y, v.y, t), 30, dt);
      f.food = t < 0.5 ? u.food : v.food;
      f.full = ease(f.full, v.full, 7, dt);
    });
  }

  load(s: TableState) {
    const { phase, dishes, hours, hour, hourAt, until, mouthfuls, spilled, record } = s;
    Object.assign(this, { phase, dishes, hours, hour, hourAt, until, mouthfuls, spilled, record, sated: false });
    s.seats.forEach((seat, i) => Object.assign(this.faces[i], seat));
  }

  hear(m: Msg) {
    switch (m.t) {
      case "welcome":
        this.you = m.you;
        this.code = m.code;
        this.load(m.table);
        break;
      case "begin": this.load(m.table); break;
      case "seat": Object.assign(this.faces[m.i], m.seat); break;
      case "dishes": this.dishes = m.dishes; break;
      case "hour":
        this.hour = m.n;
        this.hourAt = m.at;
        this.sated = false;
        this.faces[STRANGER].who = Who.EMPTY;
        this.faces[STRANGER].full = 0;
        break;
      case "arrive": this.sated = false; break;
      case "sated": this.sated = true; break;
      case "invited":
        if (m.hour > 0) this.hours = this.hours.map((h, i) => (i === m.hour ? { ...h, stranger: "mouse" } : h));
        break;
      case "fed": this.mouthfuls = m.count; break;
      case "spill": this.spilled = m.count; break;
      case "ready": this.until = m.until; break;
      case "window":
        this.phase = "window";
        this.record = m.record;
        this.until = m.until;
        this.faces[STRANGER].who = Who.EMPTY;
        break;
    }
  }

  get stranger(): StrangerId | null {
    const f = this.faces[STRANGER];
    return f.who === Who.STRANGER ? (f.guest as StrangerId) : null;
  }
  /** The Mouse is at the table, and somebody ought to spill something. */
  get mouseWaits() {
    return this.stranger === "mouse" && !this.sated;
  }
  get kingWaits() {
    return this.stranger === "king" && !this.sated && this.faces[STRANGER].want !== NONE;
  }
  /** 0 at dusk, 1 at dawn. */
  get night(): number {
    if (this.phase === "window") return 1;
    let past = 0, all = 0;
    this.hours.forEach((h, i) => {
      if (i < this.hour) past += h.length;
      all += h.length;
    });
    const now = Math.min(this.hours[this.hour]?.length ?? 0, Math.max(0, this.clock - this.hourAt));
    return all ? (past + now) / all : 0;
  }

  /** Why someone would keep their mouth shut, or null if they would eat this. */
  refusal(to: number, food: number, wiggling: boolean): Refusal | null {
    const f = this.faces[to];
    if (!f.who || this.phase !== "supper") return "absent";
    if (f.who !== Who.STRANGER) return this.kingWaits ? "king" : f.full > STUFFED ? "stuffed" : null;
    if (this.sated) return "stuffed";
    if (f.guest === "king") return f.want === NONE ? "shut" : f.want === food ? null : "wrong";
    if (f.guest === "mouse" || (f.guest === "baby" && !wiggling)) return "shut";
    return null;
  }
}

/** Turn table space so that a given chair sits at the bottom of the screen. */
export class Turn {
  private c = 1; private s = 0;
  constructor(readonly seat: number) {
    this.c = Math.cos(seatAngle(seat));
    this.s = Math.sin(seatAngle(seat));
  }
  slot(seat: number) { return (seat - this.seat + SEATS) % SEATS; }
  seatAt(slot: number) { return (slot + this.seat) % SEATS; }
  toView(x: number, y: number) { return { x: x * this.c - y * this.s, y: y * this.c + x * this.s }; }
  toTable(x: number, y: number) { return { x: x * this.c + y * this.s, y: y * this.c - x * this.s }; }
  angle(a: number) { return (a - seatAngle(this.seat) + TAU) % TAU; }
}

/** Notices a spoon being waved about, which is the only way to a baby's heart. */
export class Wiggle {
  private x = 0; private y = 0; private dx = 0; private dy = 0; private turns: number[] = [];
  /** Positions in table units, `t` in seconds. */
  see(x: number, y: number, t: number): boolean {
    const dx = x - this.x, dy = y - this.y, d = Math.hypot(dx, dy);
    if (d > 0.035) {
      if (dx * this.dx + dy * this.dy < -0.2 * d * Math.hypot(this.dx, this.dy)) this.turns.push(t);
      this.dx = dx; this.dy = dy; this.x = x; this.y = y;
    }
    while (this.turns.length && this.turns[0] < t - 1.3) this.turns.shift();
    return this.turns.length >= 3;
  }
}
