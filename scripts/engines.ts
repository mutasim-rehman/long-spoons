/**
 * Does it work outside Chrome? Opens the game in the engines behind Safari and Firefox, sits down and plays.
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
  } catch (e) {
    bad++;
    console.log(`${name} FAILED: ${(e as Error).message.slice(0, 700)}`);
  }
  await browser.close();
}
process.exit(bad ? 1 : 0);
