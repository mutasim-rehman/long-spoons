/** Photographs the front door for somebody who has fed a few visitors, on several screens. Usage: tsx scripts/shelf.ts [WxH[@dpr],...] [who:times,...] */
import { launch, Robot } from "./robot.ts";
const [sizes = "1280x720,390x844@2,360x640@2,844x390@2", fed = "moon:7,wolf:2,king:1,baby:3,sun:6"] = process.argv.slice(2);
const browser = await launch();
await Promise.all(sizes.split(",").map(async (size) => {
  const [, w, h, d] = size.match(/(\d+)x(\d+)(?:@([\d.]+))?/)!, r = new Robot({ name: "Robin", size: [+w, +h], dpr: Number(d ?? 1), log: true });
  await r.open(browser, "http://localhost:5173/");
  await r.page.evaluate((f) => { localStorage.setItem("fed", JSON.stringify(Object.fromEntries(f.split(",").map((x) => x.split(":"))))); localStorage.setItem("guest", "owl"); }, fed);
  await r.page.reload();
  await r.page.waitForSelector("#door .shelf");
  await r.page.waitForTimeout(1800);
  await r.shot(`shelf-${w}`);
}));
await browser.close();
