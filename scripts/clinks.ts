/**
 * A toast should happen when people mean it and never when they don't.
 * First, whole nights with people who only eat and feed: how often does the table say "Cheers!" by accident?
 * Then two people who do mean it, over a slow connection: does the table notice within two seconds?
 * Usage: tsx scripts/clinks.ts [nights]
 */
import { NONE } from "../src/shared/foods.ts";
import { rng } from "../src/shared/math.ts";
import { Who } from "../src/shared/protocol.ts";
import { dishAt, mouthOf, STRANGER, STUFFED, Table } from "../src/shared/table.ts";

const N = Number(process.argv[2] ?? 30), dt = 1 / 12;
for (const n of [1, 2, 4, 6]) {
  let friends = 0, villagers = 0;
  for (let k = 0; k < N; k++) {
    const t = new Table(k * 13 + 5, () => 0), r = rng(k + 900);
    const who = Array.from({ length: n }, (_, i) => ({ i: t.sit(`p${i}`, `P${i}`, "", "cat", false), x: 0, y: 0, fx: 0, fy: 0, food: NONE, at: 0, takes: 1, dish: -1, seat: -1 }));
    while (t.phase === "supper") {
      for (const p of who) {
        if (p.dish < 0 && p.seat < 0) {
          const open = t.seats.map((s, i) => [s, i] as const).filter(([s, i]) => i !== p.i && s.who && s.full < STUFFED && (i !== STRANGER || t.stranger));
          if (!open.length) continue;
          const [s, i] = open.sort((a, b) => a[0].full - b[0].full + (r() - 0.5) * 0.3)[0];
          if (p.food === NONE) p.dish = Math.max(0, t.dishes.indexOf(s.want)); else p.seat = i;
          Object.assign(p, { fx: p.x, fy: p.y, at: t.clock, takes: 0.5 + r() * 0.7 });
        }
        const to = p.dish >= 0 ? dishAt(p.dish, t.spin) : mouthOf(p.seat), u = Math.min(1, (t.clock - p.at) / p.takes), e = u ** 3 * (10 - 15 * u + 6 * u * u);
        p.x = p.fx + (to.x - p.fx) * e;
        p.y = p.fy + (to.y - p.fy) * e;
        t.move(p.i, p.x, p.y, p.food);
        if (t.clock - p.at < p.takes + 0.15) continue;
        if (p.dish >= 0) p.food = t.dishes[p.dish];
        else { t.feed(p.i, p.seat, p.food, true); p.food = NONE; }
        p.dish = p.seat = -1;
      }
      t.step(dt);
      for (const m of t.out.splice(0)) if (m.t === "cheers") {
        if (t.seats[m.a].who === Who.PERSON && t.seats[m.b].who === Who.PERSON) friends++; else villagers++;
      }
    }
  }
  console.log(`${n} people: ${(friends / N).toFixed(2)} a night between people, ${(villagers / N).toFixed(2)} with villagers`);
}

const r = rng(5);
/** `apart` is how wide each swing is, `miss` how close the spoons get. Updates arrive 11 times a second and late, like the real ones. */
const mean = (period: number, apart: number, miss: number, both: boolean) => {
  const t = new Table(Math.floor(r() * 1e6), () => 0), late = [0.03 + r() * 0.09, 0.03 + r() * 0.09], off = both ? r() * 0.2 : 0;
  const seats = [t.sit("a", "A", "", "cat", false), t.sit("b", "B", "", "cat", false)];
  const swing = (time: number) => (1 + Math.cos((Math.max(0, time) / period) * Math.PI * 2)) / 2;
  const at = (k: number, time: number) => (k ? miss / 2 + (both ? (apart / 2) * swing(time - off) : 0) : -(miss / 2 + apart * (both ? 0.5 : 1) * swing(time))) + (r() - 0.5) * 0.02;
  const next = [r() / 11, r() / 11], post: { at: number; run: () => void }[] = [];
  let step = r() / 12;
  t.out.length = 0;
  for (let time = 0; time < 2; time += 0.004) {
    next.forEach((n, k) => {
      if (time < n) return;
      next[k] += 1 / 11;
      const x = at(k, time);
      post.push({ at: time + late[k] + r() * 0.03, run: () => t.move(seats[k], x, 0.2, NONE) });
    });
    while (post.length && post[0].at <= time) post.shift()!.run();
    post.sort((p, q) => p.at - q.at);
    if (time >= step) { step += dt; t.step(dt); }
  }
  return t.out.some((m) => m.t === "cheers");
};
for (const both of [false, true]) {
  console.log(both ? "both tap, a little out of time:" : "one taps, the other holds still:");
  for (const period of [0.25, 0.35, 0.5, 0.8]) {
    const all = [0.35, 0.5, 0.8].flatMap((apart) => [0, 0.08, 0.14].map((miss) => Array.from({ length: 60 }, () => mean(period, apart, miss, both)).filter(Boolean).length / 60));
    console.log(`  a tap every ${period} s works ${Math.round((all.reduce((a, b) => a + b, 0) / all.length) * 100)}% of the time, ${Math.round(Math.min(...all) * 100)}% at worst`);
  }
}
