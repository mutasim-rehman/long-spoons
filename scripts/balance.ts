/** Plays many nights with pretend people to check the difficulty. Usage: tsx scripts/balance.ts [nights] */
import { NONE } from "../src/shared/foods.ts";
import { rng } from "../src/shared/math.ts";
import { Who } from "../src/shared/protocol.ts";
import { STRANGER, STUFFED, Table } from "../src/shared/table.ts";

interface Skill { cycle: number; wrong: number; spill: number }
const NOVICE: Skill = { cycle: 5.2, wrong: 0.25, spill: 0.15 };
const CASUAL: Skill = { cycle: 3.8, wrong: 0.12, spill: 0.08 };
const EXPERT: Skill = { cycle: 2.5, wrong: 0.03, spill: 0.02 };
const IDLE: Skill = { cycle: 1e9, wrong: 0, spill: 0 };

function night(seed: number, people: Skill[]) {
  const t = new Table(seed, () => 0), r = rng(seed + 99), dt = 1 / 12;
  const wait = people.map((p) => p.cycle * (0.5 + r()));
  people.forEach((_, i) => t.sit(`p${i}`, `P${i}`, "", "cat", false));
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
      const want = t.seats[to].want;
      t.feed(me, to, want === NONE || r() < p.wrong ? t.dishes[Math.floor(r() * 8)] : want, true);
    });
  }
  for (const s of t.record!.strangers) strangers[s.id] = s.fed;
  const bots = t.seats.filter((s) => s.who === Who.VILLAGER);
  return { light: t.record!.light, bites: t.record!.mouthfuls, strangers, ownDark, time, howls, appetite: t.appetite, bots: bots.reduce((a, s) => a + s.gave.reduce((x, y) => x + y, 0), 0) / Math.max(1, bots.length) };
}

const N = Number(process.argv[2] ?? 60);
const cases: [string, Skill[]][] = [
  ["1 idle", [IDLE]], ["1 novice", [NOVICE]], ["1 casual", [CASUAL]], ["1 expert", [EXPERT]],
  ["2 novices", [NOVICE, NOVICE]], ["2 experts", [EXPERT, EXPERT]], ["3 casual", Array(3).fill(CASUAL)],
  ["6 novices", Array(6).fill(NOVICE)], ["6 casual", Array(6).fill(CASUAL)], ["6 experts", Array(6).fill(EXPERT)],
];
console.log("table        light  bites  dark(s)  appetite  bot-gives  length | how full each stranger leaves");
for (const [name, people] of cases) {
  const all = Array.from({ length: N }, (_, i) => night(i * 7 + 1, people));
  const avg = (f: (x: (typeof all)[0]) => number) => all.reduce((a, x) => a + f(x), 0) / N;
  const who: Record<string, number[]> = {};
  for (const x of all) for (const [k, v] of Object.entries(x.strangers)) (who[k] ??= []).push(v);
  const s = Object.entries(who).map(([k, v]) => `${k} ${((v.reduce((a, b) => a + b, 0) / v.length) * 100).toFixed(0)}% (${((v.filter((y) => y >= 0.995).length / v.length) * 100).toFixed(0)})`).join("  ");
  console.log(`${name.padEnd(12)} ${avg((x) => x.light).toFixed(0).padStart(4)}  ${avg((x) => x.bites).toFixed(0).padStart(5)}  ${avg((x) => x.ownDark).toFixed(0).padStart(6)}  ${avg((x) => x.appetite).toFixed(2).padStart(7)}  ${avg((x) => x.bots).toFixed(0).padStart(8)}  ${avg((x) => x.time).toFixed(0).padStart(6)} | ${s}`);
}
