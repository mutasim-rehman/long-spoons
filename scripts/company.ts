/**
 * A friend comes to supper: arrives, clinks spoons, drinks a toast, sees the mouse get a chair, and goes home.
 * One browser, with the friend played from inside the page. Usage: tsx scripts/company.ts [WxH[@dpr]]
 */
import { launch, Robot } from "./robot.ts";

const [, w, h, dpr] = (process.argv[2] ?? "1100x660").match(/(\d+)x(\d+)(?:@([\d.]+))?/)!;
const browser = await launch(), r = new Robot({ name: "Robin", size: [+w, +h], dpr: Number(dpr ?? 1), log: true });
await r.open(browser, "http://localhost:5173/?rehearse=moon,wolf,ghost,sun");
await r.sit();
const page = r.page, tag = `c-${w}`, pause = (ms: number) => page.waitForTimeout(ms);
type Host = { join(id: string, o: object): void; leave(id: string): void; act(id: string, a: object): void; table: { seatOf(id: string): number; move(i: number, x: number, y: number, f: number): void; seats: { x: number; y: number }[]; hours: { stranger: string | null }[] } };
type Page = { longspoons: { supper: { link: { host: Host }; fx: { mouse: { x: number; y: number; out: number } }; view: { place(x: number, y: number): { x: number; y: number } } } } };

await pause(600);
await page.evaluate(() => {
  const { host } = (window as unknown as Page).longspoons.supper.link;
  host.join("friend", { say: () => {}, show: () => {} });
  host.act("friend", { t: "sit", name: "Ada", guest: "fox", fresh: false, key: "ada", epithet: "" });
});
await pause(520);
await r.shot(`${tag}-1-hello`);

// Hold still and let her tap.
await page.mouse.move(+w * 0.5, +h * 0.5, { steps: 8 });
await pause(700);
await page.evaluate(() => {
  const { host } = (window as unknown as Page).longspoons.supper.link, t = host.table, me = t.seats[t.seatOf("me")], ada = t.seatOf("friend"), t0 = performance.now();
  const tap = setInterval(() => {
    const s = (performance.now() - t0) / 1000, far = 0.02 + 0.55 * (1 + Math.cos((s / 0.5) * Math.PI * 2)) / 2;
    t.move(ada, me.x + far, me.y - 0.03, 255);
    if (s > 1.6) clearInterval(tap);
  }, 60);
});
await pause(420);
await r.shot(`${tag}-2-clink`);
await pause(700);
await r.shot(`${tag}-3-cheers`);
console.log("cheers heard:", await page.evaluate(() => (window as unknown as { longspoons: { supper: { world: { clock: number } } } }).longspoons.supper.world.clock.toFixed(1)));

// Drop something, wait for the mouse, and offer him a chair.
await page.evaluate(() => { const { host } = (window as unknown as Page).longspoons.supper.link; host.act("friend", { t: "spill", food: 4, x: 0.35, y: 0.3 }); });
let at = { x: 0, y: 0, out: 0 };
for (let i = 0; i < 60 && at.out < 0.9; i++) {
  await pause(100);
  at = await page.evaluate(() => { const s = (window as unknown as Page).longspoons.supper, m = s.fx.mouse, p = s.view.place(m.x, m.y); return { x: p.x, y: p.y, out: m.out }; });
}
console.log("the mouse is out:", at.out.toFixed(2));
await page.mouse.click(at.x, at.y);
await pause(450);
await r.shot(`${tag}-4-me`);
await pause(1500);
await r.shot(`${tag}-5-invited`);
console.log("tonight:", await page.evaluate(() => (window as unknown as Page).longspoons.supper.link.host.table.hours.map((h) => h.stranger).join(" ")));
await page.evaluate(() => (window as unknown as Page).longspoons.supper.link.host.leave("friend"));
await pause(500);
await r.shot(`${tag}-6-goodbye`);
console.log(r.errors.length ? r.errors.join(" | ") : "no errors");
await browser.close();
