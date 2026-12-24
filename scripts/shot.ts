/** Take screenshots of the running dev server. Usage: tsx scripts/shot.ts name url WxH[@dpr] [waitMs] ... (repeat groups of 4) */
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const args = process.argv.slice(2);
mkdirSync("shots", { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu"] });
const jobs: Promise<void>[] = [];
for (let i = 0; i < args.length; i += 4) {
  const [name, url, size, wait] = args.slice(i, i + 4);
  const [, w, h, d] = size.match(/(\d+)x(\d+)(?:@([\d.]+))?/)!;
  jobs.push((async () => {
    const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +(d ?? 1) });
    const page = await ctx.newPage();
    page.on("console", (m) => console.log(`[${name}] ${m.type()}: ${m.text().slice(0, 300)}`));
    page.on("pageerror", (e) => console.log(`[${name}] ERROR ${e.message.slice(0, 500)}`));
    await page.goto(url.startsWith("http") ? url : `http://localhost:5173/${url}`);
    await page.waitForTimeout(+(wait ?? 1200));
    const jpg = name.endsWith(".jpg");
    await page.screenshot(jpg ? { path: name, type: "jpeg", quality: 82 } : { path: `shots/${name}.png` });
    await ctx.close();
  })());
}
await Promise.all(jobs);
await browser.close();
