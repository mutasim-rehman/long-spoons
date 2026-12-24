/**
 * Can somebody who only ever watches their own finger please every visitor? One phone per visitor. The finger goes to
 * some food, slides to the visitor's face and lets go. For the Baby it stays there and wiggles.
 * Usage: tsx scripts/fingers.ts [seconds] [WxH,WxH] [who,who]
 */
import { launch, type Peek, Robot } from "./robot.ts";
const [seconds = "32", sizes = "390x780", who = "moon,wolf,ghost,king,wind,death,baby,mouse,sun"] = process.argv.slice(2);
type XY = { x: number; y: number };
type App = { longspoons: { supper: { link: { send(m: { t: string; to: number }): void } } }; gave: number; other: number; dropped: number };
const browser = await launch(), wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
let bad = 0;
await Promise.all(sizes.split(",").flatMap((size) => who.split(",").map((guest) => [size, guest] as const)).map(async ([size, guest]) => {
  const r = new Robot({ name: "Pip", touch: true, size: size.split("x").map(Number) as [number, number] });
  await r.open(browser, `http://127.0.0.1:5173/?rehearse=${guest}&seed=11`);
  const line = await r.page.context().newCDPSession(r.page), b = (await r.page.locator("#door .pane").first().boundingBox())!;
  await r.page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  let p: Peek = await r.peek();
  while (p.phase !== "supper" || p.you < 0 || !p.stranger) { await wait(80); p = await r.peek(); }
  await r.page.evaluate(() => {
    const w = window as unknown as App, l = w.longspoons.supper.link, f = l.send;
    w.gave = w.other = w.dropped = 0;
    l.send = (m) => { if (m.t === "feed") m.to === 6 ? w.gave++ : w.other++; if (m.t === "spill") w.dropped++; f.call(l, m); };
  });
  let finger: XY = { x: 0, y: 0 }, tries = 0, beaten = 0;
  const put = (type: "touchStart" | "touchMove" | "touchEnd") => line.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [finger] });
  const given = () => r.page.evaluate(() => { const w = window as unknown as App; return { gave: w.gave, other: w.other, dropped: w.dropped }; }), end = Date.now() + Number(seconds) * 1000;
  while (Date.now() < end) {
    p = await r.peek();
    const v = p.faces[6], plates = p.dishes.map((d, i) => ({ ...d, i })).filter((d) => v.want === 255 || d.food === v.want);
    if (p.sated || p.phase !== "supper") break;
    if ((guest === "king" && v.want === 255) || !plates.length) { await wait(200); continue; }
    tries++;
    const before = (await given()).gave;
    // The nearest food they like. If something is already on the spoon, that.
    const plate = plates.sort((a, c) => Math.hypot(a.x - v.x, a.y - v.y) - Math.hypot(c.x - v.x, c.y - v.y))[0], from = p.food === 255 || (v.want !== 255 && p.food !== v.want) ? { x: plate.x, y: plate.y } : { ...p.spoon };
    finger = from;
    await put("touchStart");
    await wait(60);
    for (let i = 1; i <= 14; i++) {
      const k = (i / 14) ** 2 * (3 - i / 7), g = (await r.peek()).faces[6];
      finger = { x: from.x + (g.x - from.x) * k, y: from.y + (g.y - from.y) * k };
      await put("touchMove");
      await wait(18);
    }
    if (guest === "baby") {
      const at = { ...finger }, t = Date.now();
      while (Date.now() - t < 3000 && (await r.peek()).food !== 255 || Date.now() - t < 900) {
        finger = { x: at.x + Math.sin((Date.now() - t) / 55) * 20, y: at.y };
        await put("touchMove");
        await wait(24);
      }
    }
    await put("touchEnd");
    for (let i = 0; i < 60 && (await r.peek()).food !== 255 || i < 6; i++) await wait(60);
    // The villagers are quick. If one of them was there first, that is their good luck and not our mistake.
    if (v.want !== 255 && (await given()).gave === before && (await r.peek()).faces[6].want !== v.want) beaten++;
  }
  p = await r.peek();
  const { gave, other, dropped } = await given(), got = guest === "mouse" ? dropped : gave, ok = got >= Math.max(beaten === tries ? 0 : 1, (tries - beaten) * 0.6);
  if (!ok || r.errors.length) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${size} ${guest.padEnd(5)} ${String(tries).padStart(2)} tries, ${got} arrived${beaten ? `, beaten to it ${beaten} times` : ""}${other ? `, ${other} went to somebody else` : ""}${dropped && guest !== "mouse" ? `, ${dropped} spilled` : ""}, visitor ${Math.round(p.faces[6].full * 100)}% full${p.sated ? " and happy" : ""} ${r.errors.slice(0, 2).join(" | ")}`);
}));
await browser.close();
console.log(bad ? `${bad} problems` : "all good");
process.exit(bad ? 1 : 0);
