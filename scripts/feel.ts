/** Moves the spoon the way real hands move, to see what spills. Usage: tsx scripts/feel.ts */
import { Spoon } from "../src/client/game/spoon.ts";
import { FOODS } from "../src/shared/foods.ts";
import { rng } from "../src/shared/math.ts";

const r = rng(3), still = { x: 0, y: 0 };
/** People reach along a smooth bell-shaped speed curve, with a little wobble and one correction at the end. */
function carry(distance: number, seconds: number, slip: number) {
  const s = new Spoon(), miss = (r() - 0.5) * 0.12, side = (r() - 0.5) * 0.3;
  let worst = 0, t = 0, settle = 0;
  for (; t < seconds + 1.4; t += 1 / 60) {
    const u = Math.min(1, t / seconds), m = u ** 3 * (10 - 15 * u + 6 * u * u);
    const fix = Math.min(1, Math.max(0, (t - seconds) / 0.25));
    s.aim(m * distance * (1 + miss * (1 - fix)) + (r() - 0.5) * 0.006, Math.sin(u * Math.PI) * side + (r() - 0.5) * 0.006);
    const out = s.step(1 / 60, m * 0.8, slip, 0, still, t);
    worst = Math.max(worst, s.risk);
    if (out) return { spilled: true, worst, settle: 9 };
    if (Math.abs(s.x - distance) > 0.12) settle = t;
  }
  return { spilled: false, worst, settle };
}
const times = [0.35, 0.5, 0.7, 0.9, 1.2, 1.6];
console.log("chance of a spill, by how fast you carry it 1.8 units (about across the table)\n");
console.log("food".padEnd(12), "slip", ...times.map((t) => `${t}s`.padStart(6)));
for (const f of [...FOODS].sort((a, b) => a.slip - b.slip)) {
  const row = times.map((t) => {
    let n = 0;
    for (let i = 0; i < 150; i++) if (carry(1.8, t, f.slip).spilled) n++;
    return `${Math.round((n / 150) * 100)}%`.padStart(6);
  });
  console.log(f.id.padEnd(12), f.slip.toFixed(2), ...row);
}
const lag = Array.from({ length: 50 }, () => carry(1.8, 0.7, 0).settle - 0.7);
console.log(`\nthe tip arrives ${(1000 * lag.reduce((a, b) => a + b, 0) / 50).toFixed(0)} ms after a 0.7 s reach`);
const w = new Spoon();
let t = 0, spilt = false;
w.walk(1.8, 0);
for (; t < 6 && Math.abs(w.x - 1.8) > 0.12; t += 1 / 60) spilt ||= w.step(1 / 60, w.x / 2, 0.95, 0, still, t);
console.log(`a tap carries an egg across in ${t.toFixed(1)} s, ${spilt ? "and drops it" : "safely"}`);
