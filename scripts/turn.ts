/** Somebody turns their phone in the middle of supper, with food on the spoon. Usage: tsx scripts/turn.ts [url] */
import { launch, Robot } from "./robot.ts";
const browser = await launch(), wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const r = new Robot({ name: "Pip", touch: true, size: [390, 780] });
await r.open(browser, process.argv[2] ?? "http://127.0.0.1:5173/?rehearse=moon,moon&seed=11");
const b = (await r.page.locator("#door .pane").first().boundingBox())!;
await r.page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
let p = await r.peek(), bad = 0;
while (p.phase !== "supper" || p.you < 0) { await wait(80); p = await r.peek(); }
await wait(700);
for (const [w, h] of [[780, 360], [390, 780], [820, 1100], [390, 780]]) {
  // Empty the spoon, then fetch what somebody hungry would like.
  for (let i = 0; i < 6 && (p = await r.peek()).food !== 255; i++) { const f = p.faces.filter((x) => x.seat !== p.you && x.seat !== 6 && x.full < 0.9)[i % 3] ?? p.faces[(p.you + 1) % 6]; await r.page.touchscreen.tap(f.x, f.y); await wait(900); }
  p = await r.peek();
  const friend = p.faces.filter((f) => f.seat !== p.you && f.seat !== 6).sort((a, c) => a.full - c.full)[0], plate = p.dishes.find((d) => d.food === friend.want) ?? p.dishes[0];
  await r.page.touchscreen.tap(plate.x, plate.y);
  for (let i = 0; i < 50 && (await r.peek()).food === 255; i++) await wait(50);
  await wait(350);
  const before = await r.peek();
  await r.page.setViewportSize({ width: w, height: h });
  await wait(450);
  const after = await r.peek(), moved = Math.hypot(after.tip.x - before.tip.x, after.tip.y - before.tip.y), inside = after.spoon.x > 0 && after.spoon.x < w && after.spoon.y > 0 && after.spoon.y < h, f = after.faces[friend.seat], fed = after.mouthfuls;
  await r.page.touchscreen.tap(f.x, f.y);
  for (let i = 0; i < 50 && (await r.peek()).mouthfuls === fed; i++) await wait(60);
  await wait(1200);
  const end = await r.peek(), ok = before.food !== 255 && after.food === before.food && moved < 0.12 && inside && end.food !== before.food;
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} turned to ${w}x${h}: food ${before.food} stayed on the spoon${after.food === before.food ? "" : " NOT"}, the spoon moved ${moved.toFixed(2)} at the table and is ${inside ? "on" : "OFF"} the screen, ${friend.name} was ${end.food !== before.food ? "" : "NOT "}fed`);
  if (w === 780) await r.shot("turned");
}
if (r.errors.length) bad++;
console.log(bad ? `${bad} problems ${r.errors.slice(0, 3).join(" | ")}` : "all good");
await browser.close();
process.exit(bad ? 1 : 0);
