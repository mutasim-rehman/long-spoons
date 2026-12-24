/**
 * Plays the game in a real browser, moving the mouse the way a person would.
 * Usage: tsx scripts/play.ts [url] [seconds] [WxH] [--fresh] [--shots=2,10,30] [--name=x] [--touch] [--idle]
 */
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const args = process.argv.slice(2), flags = Object.fromEntries(args.filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")).map(([k, v]) => [k, v ?? "1"]));
const [url = "http://localhost:5173/", seconds = "30", size = "1280x720"] = args.filter((a) => !a.startsWith("--"));
const [W, H] = size.split("x").map(Number), name = flags.name ?? "play";
mkdirSync("shots", { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu"] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: Number(flags.dpr ?? 1), hasTouch: !!flags.touch, isMobile: !!flags.touch });
const page = await ctx.newPage();
page.on("console", (m) => m.type() !== "debug" && console.log(`${m.type()}: ${m.text().slice(0, 300)}`));
page.on("pageerror", (e) => console.log("ERROR", e.stack?.slice(0, 700)));
await page.goto(url);
if (!flags.fresh) await page.evaluate(() => localStorage.setItem("taught", "1"));
await page.waitForSelector("#door .pane", { timeout: 15000 });
await page.waitForTimeout(700);
await page.locator("#door .pane").first().click();

interface Peek {
  you: number; phase: string; stranger: string | null; sated: boolean; food: number; lesson: number; kingWaits: boolean; hour: number; mouthfuls: number; spilled: number; quality: number; fps: number;
  spoon: { x: number; y: number }; dishes: { food: number; x: number; y: number }[]; faces: { seat: number; who: number; guest: string; full: number; want: number; x: number; y: number }[];
}
const peek = () => page.evaluate(() => (window as unknown as { longspoons: { peek(): unknown } }).longspoons.peek()) as Promise<Peek>;
const shots = (flags.shots ?? "").split(",").filter(Boolean).map(Number), t0 = Date.now(), at = () => (Date.now() - t0) / 1000;
let hand = { x: W / 2, y: H * 0.7 };
const tally: Record<string, number> = {};
const snap = async () => {
  while (shots.length && at() >= shots[0]) await page.screenshot({ path: `shots/${name}-${shots.shift()}.png` });
};
/** Move along a smooth curve, slow at both ends, like an arm. */
async function reach(to: () => Promise<{ x: number; y: number } | null>, ms: number) {
  const from = { ...hand }, n = Math.max(6, Math.round(ms / 28));
  let goal = await to();
  for (let i = 1; i <= n && goal; i++) {
    const u = i / n, k = u ** 3 * (10 - 15 * u + 6 * u * u);
    if (i % 8 === 0) goal = (await to()) ?? goal;
    hand = { x: from.x + (goal.x - from.x) * k + (Math.random() - 0.5) * 2, y: from.y + (goal.y - from.y) * k + (Math.random() - 0.5) * 2 };
    await page.mouse.move(hand.x, hand.y);
    await page.waitForTimeout(16);
    await snap();
  }
}
await page.waitForFunction(() => (window as unknown as { longspoons: { peek(): { you: number } } }).longspoons.peek().you >= 0, undefined, { timeout: 15000 });
while (at() < Number(seconds)) {
  await snap();
  const p = await peek();
  if (flags.idle || p.phase !== "supper") {
    await page.waitForTimeout(250);
    continue;
  }
  const me = p.faces[p.you];
  const others = p.faces.filter((f) => f.seat !== p.you && f.who && (f.seat === 6 ? !p.sated && !(f.guest === "king" && f.want === 255) : f.full < 0.9 && !p.kingWaits));
  const target = others.sort((a, b) => (a.seat === 6 ? 0.45 : a.full) - (b.seat === 6 ? 0.45 : b.full))[0];
  if (!target) { await page.waitForTimeout(200); continue; }
  const self = p.lesson === 1;
  if (p.food === 255) {
    const want = target.want === 255 ? p.dishes[0].food : target.want;
    const near = p.dishes.map((d, i) => ({ ...d, i })).filter((d) => d.food === want).sort((a, b) => Math.hypot(a.x - hand.x, a.y - hand.y) - Math.hypot(b.x - hand.x, b.y - hand.y))[0] ?? { i: 0 };
    await reach(async () => (await peek()).dishes[near.i], 650);
    await page.waitForTimeout(220);
  } else {
    const seat = self ? p.you : target.seat;
    await reach(async () => (await peek()).faces[seat], 950);
    if (target.guest === "baby" && !self) for (let i = 0; i < 6; i++) { await page.mouse.move(hand.x + (i % 2 ? 45 : -45), hand.y, { steps: 4 }); await page.waitForTimeout(50); }
    await page.waitForTimeout(self ? 1100 : 260);
    tally[target.guest] = (tally[target.guest] ?? 0) + 1;
  }
  if (me.full < 0.05) tally.starving = (tally.starving ?? 0) + 1;
}
await snap();
const end = await peek();
console.log(JSON.stringify({ hour: end.hour, phase: end.phase, lesson: end.lesson, mouthfuls: end.mouthfuls, spilled: end.spilled, quality: end.quality, late: Number(end.fps.toFixed(2)), full: end.faces.map((f) => `${f.guest} ${f.full}`), tried: tally }));
await browser.close();
