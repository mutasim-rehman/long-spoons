import { FOODS } from "./foods.ts";
import { clean } from "./names.ts";
import { type Act, decodeMove, encodeTick, type Msg, type NightRecord, Who } from "./protocol.ts";
import { mouthOf, SEATS, STRANGER, Table } from "./table.ts";

/** Steps per second. Everything between steps is drawn by the browser. */
export const RATE = 12;
/** Seconds without moving before someone nods off, and before a villager takes the chair. */
export const ASLEEP = 70;

export interface Guest {
  say(m: Msg): void;
  show(tick: ArrayBuffer): void;
}
interface Seated { guest: Guest; tokens: number; key: string }

/**
 * Runs one table for the people at it. The server and the browser both use this class,
 * so supper alone and supper with strangers follow exactly the same rules.
 */
export class Host {
  readonly table: Table;
  readonly guests = new Map<string, Seated>();
  /** Which chair each person had, in case they come back. */
  private readonly chairs = new Map<string, number>();
  onNight: (r: NightRecord) => void = () => {};
  onLeave: (id: string) => void = () => {};

  constructor(seed: number, readonly code: string, now: () => number = Date.now) {
    this.table = new Table(seed, now);
  }

  join(id: string, guest: Guest) {
    this.guests.set(id, { guest, tokens: 30, key: "" });
  }

  leave(id: string) {
    const g = this.guests.get(id), seat = this.table.seatOf(id);
    if (!g) return;
    this.guests.delete(id);
    if (g.key && seat >= 0) this.chairs.set(g.key, seat);
    if (this.chairs.size > 60) this.chairs.clear();
    this.table.leave(id);
    this.flush();
  }

  act(id: string, a: Act) {
    const g = this.guests.get(id), t = this.table;
    if (!g || --g.tokens < 0 || !a) return;
    const me = t.seatOf(id);
    switch (a.t) {
      case "sit": {
        g.key = String(a.key ?? "").slice(0, 24);
        // The old line may not know it is dead yet. The new one wins.
        if (g.key) for (const [other, o] of [...this.guests]) if (other !== id && o.key === g.key) this.leave(other);
        const seat = t.sit(id, clean(a.name), clean(a.epithet ?? "", 32), String(a.guest).slice(0, 12), !!a.fresh, this.chairs.get(g.key) ?? -1);
        if (seat < 0) g.guest.say({ t: "full" });
        else {
          this.flush(id);
          g.guest.say({ t: "welcome", you: seat, code: this.code, table: t.state() });
        }
        return;
      }
      case "ping": return g.guest.say({ t: "pong", at: a.at, clock: t.clock });
    }
    if (me < 0) return;
    if (a.t === "stand") t.leave(id);
    else if (a.t === "feed" && this.near(me, a.to)) t.feed(me, a.to, a.food, !!a.wiggle);
    else if (a.t === "spill" && a.food < FOODS.length) t.spill(me, a.food, a.x, a.y);
    else if (a.t === "thank") t.thank(me, a.to);
    else if (a.t === "beg") t.beg(me);
    else if (a.t === "ready") t.ready(me);
    this.flush();
  }

  /** A spoon has to be at a mouth to feed it. Generous, because the network is late. */
  private near(from: number, to: number) {
    if (!(to >= 0 && to < SEATS)) return false;
    const s = this.table.seats[from], m = mouthOf(to);
    return Math.hypot(s.x - m.x, s.y - m.y) < 0.75;
  }

  bytes(id: string, buf: ArrayBuffer) {
    const g = this.guests.get(id), m = decodeMove(buf);
    if (!g || !m || --g.tokens < 0) return;
    const me = this.table.seatOf(id);
    if (me >= 0) this.table.move(me, m.x, m.y, m.food);
  }

  step(dt: number) {
    const t = this.table;
    for (const g of this.guests.values()) g.tokens = Math.min(60, g.tokens + dt * 40);
    t.step(dt);
    this.flush();
    for (let i = 0; i < STRANGER; i++) {
      const s = t.seats[i];
      if (s.who !== Who.PERSON || s.idle < ASLEEP) continue;
      const { id } = s;
      this.guests.get(id)?.guest.say({ t: "bye", why: "asleep" });
      t.leave(id);
      this.flush();
      this.onLeave(id);
    }
    const tick = encodeTick(t.tick());
    for (const g of this.guests.values()) g.guest.show(tick);
  }

  private flush(except?: string) {
    const out = this.table.out;
    if (!out.length) return;
    const all = out.splice(0);
    for (const m of all) if (m.t === "window") this.onNight(m.record);
    for (const [id, g] of this.guests) if (id !== except) for (const m of all) g.guest.say(m);
  }
}
