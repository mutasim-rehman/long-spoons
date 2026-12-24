/**
 * How smoothly does it run? Plays on a screen of each size and times every frame.
 * Usage: tsx scripts/pace.ts [WxH@dpr,...] [seconds] [who] [best|weak|none] [times slower]
 * The last two choose the graphics card (none means the processor draws) and slow the processor down, like a cheap phone.
 */
import { launch, Robot } from "./robot.ts";
const [sizes = "1440x900@2,1920x1080@1,2560x1440@1.5,390x844@3", seconds = "8", who = "wind", card = "best", slower = "1"] = process.argv.slice(2);
console.log("screen            pixels drawn   frames/s   typical   slowest 1%   late   quality   sheet used   script time per frame");
for (const size of sizes.split(",")) {
  const browser = await launch(card as "best"), [, w, h, d] = size.match(/(\d+)x(\d+)(?:@([\d.]+))?/)!, r = new Robot({ size: [+w, +h], dpr: Number(d ?? 1) });
  let full = 0;
  await r.open(browser, `http://127.0.0.1:5173/?rehearse=${who}`);
  r.page.on("console", (m) => { if (/sheet of pictures/.test(m.text())) full++; });
  if (slower !== "1") await (await r.page.context().newCDPSession(r.page)).send("Emulation.setCPUThrottlingRate", { rate: Number(slower) });
  if (size === sizes.split(",")[0]) console.log(await r.page.evaluate(() => { const gl = document.createElement("canvas").getContext("webgl2")!, x = gl.getExtension("WEBGL_debug_renderer_info"); return String(x && gl.getParameter(x.UNMASKED_RENDERER_WEBGL)); }), slower !== "1" ? `and a processor ${slower} times slower` : "");
  await r.sit();
  await r.page.waitForTimeout(3500);
  const play = r.playUntil(Date.now() + Number(seconds) * 1000);
  const f = await r.page.evaluate((ms) => new Promise<{ gaps: number[]; work: number[]; w: number; h: number }>((ok) => {
    const app = (window as unknown as { longspoons: { frame(t: number): void } }).longspoons, gaps: number[] = [], work: number[] = [], real = app.frame;
    let last = performance.now();
    const end = last + ms, c = document.querySelector("canvas")!;
    app.frame = function (t: number) { const a = performance.now(); real.call(this, t); work.push(performance.now() - a); };
    const tick = (t: number) => { gaps.push(t - last); last = t; if (t < end) requestAnimationFrame(tick); else { app.frame = real; ok({ gaps: gaps.slice(1), work, w: c.width, h: c.height }); } };
    requestAnimationFrame(tick);
  }), Number(seconds) * 1000 - 500);
  await play;
  const used = await r.page.evaluate(() => (window as unknown as { longspoons: { view: { R: { used: number } } } }).longspoons.view.R.used);
  const p = await r.peek(), sort = (a: number[]) => [...a].sort((x, y) => x - y), g = sort(f.gaps), k = sort(f.work), at = (a: number[], q: number) => a[Math.min(a.length - 1, Math.floor(a.length * q))] ?? 0;
  console.log(`${size.padEnd(17)} ${`${f.w}x${f.h}`.padEnd(14)} ${(1000 / (f.gaps.reduce((a, b) => a + b, 0) / f.gaps.length)).toFixed(0).padStart(8)}   ${at(g, 0.5).toFixed(1).padStart(5)} ms   ${at(g, 0.99).toFixed(1).padStart(7)} ms   ${((100 * g.filter((x) => x > 22).length) / g.length).toFixed(1).padStart(4)}%   ${p.quality.toFixed(2).padStart(6)}   ${`${Math.round(used * 100)}%`.padStart(9)}${full ? `, full ${full} times` : ""}   ${at(k, 0.5).toFixed(1)} ms, ${at(k, 0.99).toFixed(1)} at worst  ${r.errors.filter((e) => !/502/.test(e)).join(" | ")}`);
  await browser.close();
}
