/** Photographs the hall, one window's page and the picture people share, using made-up nights. Usage: tsx scripts/hall.ts */
import { mkdirSync } from "node:fs";
import { launch } from "./robot.ts";
import { simulate } from "./night.ts";
mkdirSync("shots", { recursive: true });
const nights = Array.from({ length: 14 }, (_, i) => simulate(40 + i, (i % 6) + 1)).reverse();
const browser = await launch(), say = (n: string) => (m: { type(): string; text(): string }) => { if (["error", "warning"].includes(m.type())) console.log(n, m.text().slice(0, 300)); };
const visit = async (name: string, path: string, size: [number, number], dpr: number, then: (p: import("playwright-core").Page) => Promise<void>) => {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: dpr, acceptDownloads: true }), page = await ctx.newPage();
  page.on("console", say(name));
  page.on("pageerror", (e) => console.log(name, "ERROR", e.stack?.slice(0, 600)));
  await page.route("**/api/hall*", (r) => r.fulfill({ json: new URL(r.request().url()).searchParams.get("before") ? [] : nights }));
  await page.route("**/api/window/*", (r) => r.fulfill({ json: nights.find((n) => r.request().url().endsWith(n.id)) ?? nights[3] }));
  await page.goto(`http://localhost:5173${path}`);
  await then(page);
  await page.screenshot({ path: `shots/${name}.png` });
  await ctx.close();
};
await Promise.all([
  visit("hall", "/hall", [1280, 800], 1, async (p) => { await p.waitForFunction(() => document.querySelectorAll("#hall canvas.lit").length >= 12, undefined, { timeout: 20000 }); await p.waitForTimeout(1000); }),
  visit("hall-phone", "/hall", [390, 844], 2, async (p) => { await p.waitForFunction(() => document.querySelectorAll("#hall canvas.lit").length >= 8, undefined, { timeout: 20000 }); await p.waitForTimeout(1000); }),
  visit("page", `/w/${nights[5].id}`, [1440, 900], 1, async (p) => {
    await p.waitForSelector("#story");
    const [d] = await Promise.all([p.waitForEvent("download", { timeout: 20000 }), p.waitForTimeout(1200).then(() => p.getByRole("button", { name: /Keep/ }).click())]);
    await d.saveAs("shots/keep.png");
    console.log("saved as", d.suggestedFilename());
    await p.waitForTimeout(7500);
  }),
]);
await browser.close();
