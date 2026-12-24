/** Photographs every stranger at the table, all at once. Usage: tsx scripts/visitors.ts [WxH] [seconds,seconds] [who,who] */
import { launch, Robot } from "./robot.ts";
const [size = "1000x600", when = "7,22", who = "moon,wolf,ghost,king,wind,death,baby,mouse,sun"] = process.argv.slice(2);
const browser = await launch(), times = when.split(",").map(Number);
await Promise.all(who.split(",").map(async (w) => {
  const r = new Robot({ size: size.split("x").map(Number) as [number, number], pace: 0.8 });
  await r.open(browser, `http://localhost:5173/?rehearse=${w}`);
  await r.sit();
  const t0 = Date.now(), play = r.playUntil(t0 + times.at(-1)! * 1000);
  for (const t of times) {
    await new Promise((ok) => setTimeout(ok, t0 + t * 1000 - Date.now()));
    await r.shot(`v-${w}-${t}`);
  }
  await play;
  const p = await r.peek();
  console.log(w.padEnd(6), `fed ${p.faces[6].full}${p.sated ? " (full)" : ""}`, r.errors.join(" | "));
}));
await browser.close();
