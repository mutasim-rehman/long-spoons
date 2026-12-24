/** Photographs the end of a night on several screens at once. Usage: tsx scripts/window.ts [seconds,seconds] [WxH[@dpr],...] [seed] */
import { launch, Robot } from "./robot.ts";
const [when = "0.9,3,6.5,12", sizes = "1280x720,390x844@2", seed = "5"] = process.argv.slice(2);
const browser = await launch(), times = when.split(",").map(Number);
await Promise.all(sizes.split(",").map(async (size) => {
  const [, w, h, d] = size.match(/(\d+)x(\d+)(?:@([\d.]+))?/)!, r = new Robot({ name: "Robin", size: [+w, +h], dpr: Number(d ?? 1), log: true });
  await r.open(browser, `http://localhost:5173/?rehearse=window&seed=${seed}`);
  await r.sit();
  await r.page.waitForSelector("#story", { timeout: 15000 });
  const t0 = Date.now();
  for (const t of times) {
    await new Promise((ok) => setTimeout(ok, Math.max(0, t0 + t * 1000 - Date.now())));
    await r.shot(`w-${w}-${t}`);
  }
  if (r.errors.length) console.log(size, r.errors.join(" | "));
}));
await browser.close();
