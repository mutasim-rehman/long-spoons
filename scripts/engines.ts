/**
 * Does it work outside Chrome? Opens the game in the engines behind Safari and Firefox, sits down and plays.
 * In Safari's it plays a second time with a finger, tapping food and then a friend.
 * First: PLAYWRIGHT_BROWSERS_PATH=.browsers npx playwright-core install webkit firefox
 * Usage: tsx scripts/engines.ts [url] [seconds] [safari,firefox]. One after the other, because each needs a lot of memory.
 */
import { resolve } from "node:path";
process.env.PLAYWRIGHT_BROWSERS_PATH ??= resolve(".browsers");
const { firefox, webkit } = await import("playwright-core");
const { Robot } = await import("./robot.ts");
const url = process.argv[2] ?? "http://127.0.0.1:5173/?rehearse=wolf", seconds = Number(process.argv[3] ?? 14), which = (process.argv[4] ?? "safari,firefox").split(",");
let bad = 0;
for (const [name, engine] of [["safari", webkit], ["firefox", firefox]] as const) {
  if (!which.includes(name)) continue;
  const browser = await engine.launch({ headless: true, ...(name === "firefox" && { firefoxUserPrefs: { "webgl.force-enabled": true } }) });
  try {
    const page = await browser.newPage();
    const can = await page.evaluate(() => ({ webgl2: !!document.createElement("canvas").getContext("webgl2"), float: !!document.createElement("canvas").getContext("webgl2")?.getExtension("EXT_color_buffer_float"), audio: "AudioContext" in window, card: ((g) => (g ? String(g.getParameter(g.RENDERER)) : ""))(document.createElement("canvas").getContext("webgl2")) }));
    console.log(name, engine.name(), browser.version(), JSON.stringify(can));
    await page.close();
    const r = new Robot({ size: [900, 600], name });
    await r.open(browser, url);
    await r.page.waitForTimeout(1500);
    await r.shot(`engine-${name}-door`);
    await r.sit();
    await r.playUntil(Date.now() + seconds * 1000);
    await r.shot(`engine-${name}`);
    const p = await r.peek(), sound = await r.page.evaluate(() => (window as unknown as { longspoons: { sound: { ctx: AudioContext | null } } }).longspoons.sound.ctx?.state);
    console.log(`${name}: ${p.mouthfuls} mouthfuls, sound ${sound}, late frames ${(p.late * 100).toFixed(0)}%, errors: ${[...new Set(r.errors)].slice(0, 6).join(" | ") || "none"}`);
    // Firefox likes to remark on how pictures are uploaded. It is advice, not trouble.
    if (r.errors.some((e) => !/lazy initialization|initialized prior|502/.test(e)) || !p.mouthfuls) bad++;
    if (name === "safari") {
      await r.page.context().close();
      const f = new Robot({ size: [390, 780], name: "finger", touch: true });
      await f.open(browser, url);
      const b = (await f.page.locator("#door .pane").first().boundingBox())!;
      await f.page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
      await f.page.waitForFunction(() => (window as unknown as { longspoons: { peek(): { you: number } } }).longspoons.peek().you >= 0, undefined, { timeout: 15000 });
      await f.page.evaluate(() => {
        const w = window as unknown as { gifts: string[]; longspoons: { supper: { link: { send(m: { t: string; to: number; food: number }): void } } } }, l = w.longspoons.supper.link, send = l.send;
        w.gifts = [];
        l.send = (m) => { if (m.t === "feed") w.gifts.push(`${m.food} to ${m.to}`); send.call(l, m); };
      });
      let tries = 0, right = 0;
      const gifts = () => f.page.evaluate(() => (window as unknown as { gifts: string[] }).gifts);
      for (const end = Date.now() + seconds * 1000; Date.now() < end; ) {
        const q = await f.peek(), to = q.faces.filter((x) => x.seat !== q.you && x.who && (x.seat !== 6 || !q.sated)).sort((a, c) => a.full - c.full)[0], plate = q.dishes.find((d) => d.food === to.want) ?? q.dishes[0], before = (await gifts()).length;
        tries++;
        await f.page.touchscreen.tap(plate.x, plate.y);
        await f.page.waitForTimeout(250);
        await f.page.touchscreen.tap(to.x, to.y);
        for (let i = 0; i < 40 && (await gifts()).length === before; i++) await f.page.waitForTimeout(80);
        if ((await gifts())[before] === `${plate.food} to ${to.seat}`) right++;
      }
      await f.shot("engine-safari-finger");
      console.log(`safari with a finger: ${right} of ${tries} gifts were the right food for the right guest, errors: ${[...new Set(f.errors)].slice(0, 4).join(" | ") || "none"}`);
      if (right < tries * 0.6 || !right || f.errors.length) bad++;
    }
  } catch (e) {
    bad++;
    console.log(`${name} FAILED: ${(e as Error).message.slice(0, 700)}`);
  }
  await browser.close();
}
process.exit(bad ? 1 : 0);
