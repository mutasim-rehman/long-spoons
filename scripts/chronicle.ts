/** Prints the mouse's account of a few simulated nights, to read for jokes that fall flat. Usage: tsx scripts/chronicle.ts [nights] [seed] */
import { chronicle } from "../src/shared/chronicle.ts";
import type { NightRecord } from "../src/shared/protocol.ts";
import { simulate } from "./night.ts";

const [nights = "8", seed = "1"] = process.argv.slice(2);
for (let i = 0; i < Number(nights); i++) {
  const n: NightRecord = simulate(Number(seed) + i, (i % 6) + 1), c = chronicle(n);
  console.log(`\n## ${c.title}\n${c.lines.join("\n")}\n   [${n.seats.map((s, k) => `${s.name}${s.person ? "*" : ""} gave ${n.gave[k].reduce((a, b) => a + b, 0)} dropped ${s.dropped}`).join(", ")}; ${n.strangers.map((s) => `${s.id} ${s.fed}`).join(", ")}; light ${n.light}]`);
}
