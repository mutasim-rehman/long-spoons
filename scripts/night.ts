/** A whole night with pretend people, played in a few milliseconds. */
import { NONE } from "../src/shared/foods.ts";
import { rng } from "../src/shared/math.ts";
import { type NightRecord, Who } from "../src/shared/protocol.ts";
import { STRANGER, STUFFED, Table } from "../src/shared/table.ts";

export interface Skill { cycle: number; wrong: number; spill: number }
export const NOVICE: Skill = { cycle: 5.2, wrong: 0.25, spill: 0.15 };
export const CASUAL: Skill = { cycle: 3.8, wrong: 0.12, spill: 0.08 };
export const EXPERT: Skill = { cycle: 2.5, wrong: 0.03, spill: 0.02 };
export const IDLE: Skill = { cycle: 1e9, wrong: 0, spill: 0 };
const PEOPLE = [["Ada", "cat"], ["Bo", "frog"], ["Cy", "owl"], ["Di", "fox"], ["Ed", "bear"], ["Flo", "hare"]];

export function night(seed: number, people: Skill[]) {
  const t = new Table(seed, () => 1.8e12 + seed * 1e6), r = rng(seed + 99), dt = 1 / 12;
  const wait = people.map((p) => p.cycle * (0.5 + r()));
  people.forEach((_, i) => t.sit(`p${i}`, PEOPLE[i][0], "", PEOPLE[i][1], false));
  let ownDark = 0, time = 0, howls = 0;
  const seats = people.map((_, i) => t.seatOf(`p${i}`));
  const strangers: Record<string, number> = {};
  while (t.phase === "supper" && time < 400) {
    t.step(dt);
    time += dt;
    howls += t.out.filter((m) => m.t === "howl").length;
    t.out.length = 0;
    people.forEach((p, k) => {
      const me = seats[k], s = t.seats[me];
      s.idle = 0;
      if (s.full < 0.12) ownDark += dt / people.length;
      if ((wait[k] -= dt) > 0) return;
      wait[k] = p.cycle * (0.7 + 0.6 * r()) * (s.full < 0.1 ? 1.25 : 1);
      if (r() < p.spill) return t.spill(me, 0, 0, 0);
      let to = -1, best = -1;
      t.seats.forEach((o, i) => {
        if (i === me || !o.who || (i !== STRANGER && (o.full > STUFFED || t.kingWaits))) return;
        if (i === STRANGER && (!t.stranger || o.full >= 1 || (t.stranger === "king" && o.want === NONE))) return;
        const need = (i === STRANGER ? 0.75 : 1 - o.full) + r() * 0.3;
        if (need > best) [best, to] = [need, i];
      });
      if (to < 0) return;
      if (to === STRANGER && t.stranger === "mouse") return t.spill(me, 0, 0, 0);
      const want = t.seats[to].want;
      t.feed(me, to, want === NONE || r() < p.wrong ? t.dishes[Math.floor(r() * 8)] : want, true);
    });
  }
  for (const s of t.record!.strangers) strangers[s.id] = s.fed;
  const bots = t.seats.filter((s) => s.who === Who.VILLAGER);
  return { record: t.record!, light: t.record!.light, bites: t.record!.mouthfuls, strangers, ownDark, time, howls, appetite: t.appetite, bots: bots.reduce((a, s) => a + s.gave.reduce((x, y) => x + y, 0), 0) / Math.max(1, bots.length) };
}

/** Just the record, with people of mixed skill. */
export const simulate = (seed: number, people: number): NightRecord => night(seed, Array.from({ length: people }, (_, i) => [CASUAL, NOVICE, EXPERT, CASUAL, IDLE, NOVICE][(i + seed) % 6])).record;
