/**
 * Five kinds of hands, each a first-time visitor on their own page: a mouse, a finger that taps, a finger that drags,
 * the same finger on a phone held sideways, and a keyboard. Each has to pick up food, fail to feed themselves,
 * feed somebody, be fed, beg, and say thanks.
 * Usage: tsx scripts/hands.ts [url] [mouse,tap,drag,side,keys]
 */
import type { CDPSession } from "playwright-core";
import { launch, type Peek, Robot } from "./robot.ts";
const url = process.argv[2] ?? "http://localhost:5173/?rehearse=moon,moon", kinds = (process.argv[3] ?? "mouse,tap,drag,side,keys").split(",") as Kind[];
type Kind = "mouse" | "tap" | "drag" | "side" | "keys";
type XY = { x: number; y: number };
type App = { longspoons: { sound: Record<string, (...a: unknown[]) => unknown>; view: { L: { pane: number } } }; done: Record<string, number> };
const browser = await launch(), wait = (ms: number) => new Promise((r) => setTimeout(r, ms)), off = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y);
let bad = 0;

await Promise.all(kinds.map(async (kind) => {
  const drags = kind === "drag" || kind === "side", touch = kind === "tap" || drags, size: [number, number] = kind === "side" ? [780, 360] : touch ? [390, 780] : [1000, 640];
  const r = new Robot({ name: kind, fresh: true, touch, size }), log: string[] = [], t0 = Date.now();
  const say = (ok: boolean, what: string) => { log.push(`${ok ? "ok  " : "FAIL"} ${kind.padEnd(5)} ${((Date.now() - t0) / 1000).toFixed(1).padStart(5)} s  ${what}`); if (!ok) bad++; };
  const until = async (what: string, test: (p: Peek) => boolean, seconds = 9) => {
    const end = Date.now() + seconds * 1000;
    let ok = false;
    while (!(ok = test(await r.peek())) && Date.now() < end) await wait(60);
    say(ok, what);
    return ok;
  };
  let line!: CDPSession, finger: XY = { x: 0, y: 0 }, down = false, held = new Set<string>();
  const put = async (type: "touchStart" | "touchMove" | "touchEnd") => { await line.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [finger] }); };
  const lift = async () => { if (down) await put("touchEnd"); down = false; };
  const press = async (want: string[]) => {
    for (const k of held) if (!want.includes(k)) { await r.page.keyboard.up(k); held.delete(k); }
    for (const k of want) if (!held.has(k)) { await r.page.keyboard.down(k); held.add(k); }
  };
  /** Bring the spoon to a moving goal and stay there until something happens. With `rest`, a finger stops once it is there itself. */
  const go = async (goal: (p: Peek) => XY, done: (p: Peek) => boolean, seconds = 9, rest = false) => {
    const end = Date.now() + seconds * 1000;
    if (kind === "tap") {
      const g = goal(await r.peek());
      await r.page.touchscreen.tap(g.x, g.y);
      while (!done(await r.peek()) && Date.now() < end) await wait(80);
      return;
    }
    if (drags && !down) {
      finger = { ...(await r.peek()).spoon };
      down = true;
      await put("touchStart");
    }
    while (Date.now() < end) {
      const p = await r.peek();
      if (done(p)) break;
      const g = goal(p), dx = g.x - p.spoon.x, dy = g.y - p.spoon.y, d = Math.hypot(dx, dy) || 1;
      if (kind === "mouse") await r.page.mouse.move(r.hand.x += Math.max(-34, Math.min(34, (g.x - r.hand.x) * 0.3)), r.hand.y += Math.max(-34, Math.min(34, (g.y - r.hand.y) * 0.3)));
      else if (drags) {
        // A person watches the spoon, not their finger.
        const step = rest && off(finger, g) < 20 ? 0 : Math.min(16, d * 0.22);
        finger = { x: Math.max(3, Math.min(size[0] - 3, finger.x + (dx / d) * step)), y: Math.max(3, Math.min(size[1] - 3, finger.y + (dy / d) * step)) };
        await put("touchMove");
      } else await press([...(Math.abs(dx) > 14 ? [dx > 0 ? "ArrowRight" : "ArrowLeft"] : []), ...(Math.abs(dy) > 14 ? [dy > 0 ? "ArrowDown" : "ArrowUp"] : [])]);
      await wait(24);
    }
    await press([]);
  };
  await r.open(browser, url);
  if (touch) line = await r.page.context().newCDPSession(r.page);
  // The page's own noises say what it thinks has just happened.
  await r.page.evaluate(() => {
    const w = window as unknown as App, s = w.longspoons.sound;
    w.done = {};
    for (const k of ["heart", "beg", "tooLong", "spill"]) {
      const f = s[k];
      s[k] = (...a) => { w.done[k] = (w.done[k] ?? 0) + 1; return f.apply(s, a); };
    }
  });
  const did = (k: string) => r.page.evaluate((n) => (window as unknown as App).done[n] ?? 0, k);
  if (touch) {
    const b = (await r.page.locator("#door .pane").first().boundingBox())!;
    await r.page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  } else if (kind === "keys") {
    // Reach the button the way a keyboard does.
    for (let i = 0; i < 12 && !(await r.page.evaluate(() => document.activeElement?.tagName === "BUTTON" && /sit down/i.test(document.activeElement.textContent ?? ""))); i++) await r.page.keyboard.press("Tab");
    await r.page.keyboard.press("Enter");
  } else await r.sit();
  if (!(await until("sits down", (p) => p.you >= 0 && p.phase === "supper", 12))) return void console.log(log.join("\n"));
  await wait(500);
  await r.shot(`hand-${kind}-0`);
  const nearest = (p: Peek) => [...p.dishes].sort((a, b) => off(a, p.spoon) - off(b, p.spoon))[0];
  const target = nearest(await r.peek()), which = (await r.peek()).dishes.findIndex((d) => d.x === target.x && d.y === target.y);
  await go((p) => p.dishes[Math.max(0, which)], (p) => p.food !== 255);
  await until("picks up food", (p) => p.food !== 255 || p.lesson > 0, 2);
  await wait(300);
  await go((p) => p.faces[p.you], (p) => p.lesson >= 2, 7, true);
  await until("cannot feed themselves", (p) => p.lesson >= 2, 1);
  say((await did("tooLong")) > 0, "is told the spoon is too long");
  await r.shot(`hand-${kind}-1`);
  await wait(300);
  for (let i = 0; i < 4 && (await r.peek()).lesson < 3; i++) {
    if ((await r.peek()).food === 255) await go((p) => p.dishes[(which + i) % 8], (p) => p.food !== 255);
    const p = await r.peek(), seat = p.faces.filter((f) => f.seat !== p.you && f.seat !== 6 && f.who && f.full < 0.85).sort((a, b) => off(a, p.spoon) - off(b, p.spoon))[0]?.seat ?? 1;
    await go((q) => q.faces[seat], (q) => q.lesson >= 3 || q.food === 255);
    await wait(150);
  }
  await until("feeds somebody", (p) => p.lesson >= 3, 1);
  await lift();
  await until("is fed in return", (p) => p.lesson >= 4, 25);
  await r.shot(`hand-${kind}-2`);
  // Beg, by pressing yourself or the space bar. Say thanks, by pressing whoever fed you or with T.
  while ((await r.peek()).food !== 255 && touch) {
    const p = await r.peek(), f = p.faces.filter((x) => x.seat !== p.you && x.seat !== 6 && x.full < 0.9)[0];
    if (!f) break;
    await go((q) => q.faces[f.seat], (q) => q.food === 255, 5);
    await lift();
  }
  const me = (await r.peek()).faces.find((f) => f.seat === (r as unknown as { you?: number }).you) ?? (await r.peek()).faces[(await r.peek()).you], begs = await did("beg"), hearts = await did("heart");
  if (kind === "keys") await r.page.keyboard.press("Space");
  else if (touch) await r.page.touchscreen.tap(me.x, me.y);
  else await r.page.mouse.click(me.x, me.y);
  await wait(500);
  say((await did("beg")) > begs, "can ask for food");
  const friend = (await r.peek()).faces.find((f) => f.seat !== me.seat && f.seat !== 6)!;
  if (kind === "keys") await r.page.keyboard.press("KeyT");
  else if (touch) await r.page.touchscreen.tap(friend.x, friend.y);
  else await r.page.mouse.click(friend.x, friend.y);
  await wait(1300);
  say((await did("heart")) > hearts, "can say thanks");
  say(!r.errors.length, `no errors, ${await did("spill")} spills on screen ${r.errors.slice(0, 3).join(" | ")}`);
  console.log(log.join("\n"));
}));
await browser.close();
console.log(bad ? `${bad} problems` : "all good");
process.exit(bad ? 1 : 0);
