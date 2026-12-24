/** Somebody turns their phone in the middle of supper, with food on the spoon. Four times, at three tables. Usage: tsx scripts/turn.ts [url] */
import { launch, Robot } from "./robot.ts";
const browser = await launch(), wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), home = process.argv[2] ?? "http://127.0.0.1:5173/";
let bad = 0;
await Promise.all([11, 23, 42].map(async (seed) => {
  const r = new Robot({ name: "Pip", touch: true, size: [390, 780] }), out: string[] = [];
  await r.open(browser, new URL(`/?rehearse=moon,moon&seed=${seed}`, home).href);
  const b = (await r.page.locator("#door .pane").first().boundingBox())!;
  await r.page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  let p = await r.peek();
  while (p.phase !== "supper" || p.you < 0) { await wait(80); p = await r.peek(); }
  await wait(700);
  const hungriest = () => p.faces.filter((f) => f.seat !== p.you && f.seat !== 6).sort((a, c) => a.full - c.full);
  /** Wait for my own spoon to be empty. Says how many seconds that took, or null. */
  const emptied = async (food: number) => { const t = Date.now(); while (Date.now() - t < 4000) { if ((await r.peek()).food !== food) return (Date.now() - t) / 1000; await wait(50); } return null; };
  for (const [w, h] of [[780, 360], [390, 780], [820, 1100], [390, 780]]) {
    // Empty the spoon, then fetch what somebody hungry would like.
    for (let i = 0; i < 6 && (p = await r.peek()).food !== 255; i++) { const f = hungriest()[i % 3]; await r.page.touchscreen.tap(f.x, f.y); await emptied(p.food); }
    p = await r.peek();
    const friend = hungriest()[0], plate = p.dishes.find((d) => d.food === friend.want) ?? p.dishes[0];
    await r.page.touchscreen.tap(plate.x, plate.y);
    for (let i = 0; i < 50 && (await r.peek()).food === 255; i++) await wait(50);
    await wait(350);
    const before = await r.peek();
    await r.page.setViewportSize({ width: w, height: h });
    await wait(450);
    const after = await r.peek(), moved = Math.hypot(after.tip.x - before.tip.x, after.tip.y - before.tip.y), inside = after.spoon.x > 0 && after.spoon.x < w && after.spoon.y > 0 && after.spoon.y < h, f = after.faces[friend.seat];
    await r.page.touchscreen.tap(f.x, f.y);
    const took = await emptied(before.food), ok = before.food !== 255 && after.food === before.food && moved < 0.12 && inside && took !== null;
    if (!ok) bad++;
    out.push(`  ${ok ? "ok  " : "FAIL"} turned to ${w}x${h}: food ${before.food} stayed on the spoon${after.food === before.food ? "" : " NOT"}, the spoon moved ${moved.toFixed(2)} at the table and is ${inside ? "on" : "OFF"} the screen, ${friend.name} was ${took === null ? "NOT fed" : `fed after ${took.toFixed(1)} s`}`);
    if (took === null) { const e = await r.peek(), g = e.faces[friend.seat]; out.push(`       spoon ${JSON.stringify(e.spoon)} food ${e.food}, ${JSON.stringify(g)}`); await r.shot(`turned-stuck-${seed}`); }
    if (seed === 11 && w === 780) await r.shot("turned");
  }
  if (r.errors.length) { bad++; out.push(`  errors: ${r.errors.slice(0, 3).join(" | ")}`); }
  console.log(`table ${seed}\n${out.join("\n")}`);
}));
console.log(bad ? `${bad} problems` : "all good");
await browser.close();
process.exit(bad ? 1 : 0);
