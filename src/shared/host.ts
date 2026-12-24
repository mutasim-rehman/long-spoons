import { FOODS } from "./foods.ts";
import { earned } from "./epithets.ts";
import { clean } from "./names.ts";
import { type Act, decodeMove, encodeTick, type Msg, type NightRecord, Who } from "./protocol.ts";
import { ANIMALS, mouthOf, SEATS, STRANGER, Table } from "./table.ts";

/** Steps per second. Everything between steps is drawn by the browser. */
export const RATE = 12;
/** Seconds without moving before someone nods off, and before a villager takes the chair. */
export const ASLEEP = 70;
/** Seconds a line may stay open without a chair. Lids get closed and tabs get forgotten, and a table with nobody at it should sleep. */
export const STANDING = 20;
/** Seconds a chair stays warm after a line drops. Phones lose their line in every tunnel and are back before the soup is cold. */
export const WARM = 9;
/** People can send whatever they like. This lets through whole numbers from 0 up to `n`, and nothing else. */
const within = (v: unknown, n: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v < n;

export interface Guest {
  say(m: Msg): void;
  show(tick: ArrayBuffer): void;
}
interface Seated { guest: Guest; tokens: number; key: string; standing: number; /** Seconds since the line dropped, or -1. */ lost: number }
const NOBODY: Guest = { say: () => {}, show: () => {} };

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
  /** They nodded off, or never sat down. Time to hang up. */
  onLeave: (id: string) => void = () => {};

  constructor(seed: number, readonly code: string, now: () => number = Date.now) {
    this.table = new Table(seed, now);
  }

  join(id: string, guest: Guest) {
    this.guests.set(id, { guest, tokens: 30, key: "", standing: 0, lost: -1 });
  }

  /** The line went dead, which is not the same as leaving. Keep the chair for a moment, and don't tell anybody. */
  lost(id: string) {
    const g = this.guests.get(id);
    if (!g) return;
    if (!g.key || this.table.seatOf(id) < 0) return this.onLeave(id);
    g.guest = NOBODY;
    g.lost = 0;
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
        // The old line may not know it is dead yet. The new one takes over the chair, and nobody else notices.
        if (g.key) for (const [other, o] of [...this.guests]) if (other !== id && o.key === g.key) {
          t.handOver(other, id);
          this.guests.delete(other);
        }
        const seat = t.sit(id, clean(a.name), earned(a.epithet), ANIMALS.has(a.guest) ? a.guest : "cat", !!a.fresh, this.chairs.get(g.key) ?? -1);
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
    else if (a.t === "feed" && within(a.to, SEATS) && within(a.food, FOODS.length) && this.near(me, a.to)) t.feed(me, a.to, a.food, !!a.wiggle);
    else if (a.t === "spill" && within(a.food, FOODS.length)) t.spill(me, a.food, a.x, a.y);
    else if (a.t === "thank" && within(a.to, SEATS)) t.thank(me, a.to);
    else if (a.t === "beg") t.beg(me);
    else if (a.t === "invite") t.invite(me);
    else if (a.t === "ready") t.ready(me);
    this.flush();
  }

  /** A spoon has to be at a mouth to feed it. Generous, because the network is late. */
  private near(from: number, to: number) {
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
    for (const [id, g] of [...this.guests]) {
      g.standing = t.seatOf(id) < 0 ? g.standing + dt : 0;
      if (g.lost >= 0) g.lost += dt;
      if (g.standing > STANDING || g.lost > WARM) {
        g.standing = g.lost = -Infinity;
        this.onLeave(id);
      }
    }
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
