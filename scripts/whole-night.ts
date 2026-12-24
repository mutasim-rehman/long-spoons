/**
 * One real night on a real server, from sitting down to the finished window and into the next night.
 * Takes as long as a night does, about four minutes, so run it after putting something live, not after every change.
 * Usage: tsx scripts/whole-night.ts [url] [people]
 */
import { launch, type Peek, Robot } from "./robot.ts";

const url = process.argv[2] ?? "http://localhost:5173/", n = Number(process.argv[3] ?? 3), browser = await launch(), bad: string[] = [], t0 = Date.now();
const clock = () => `${((Date.now() - t0) / 1000).toFixed(0).padStart(4)} s`;
const check = (ok: boolean, what: string) => { console.log(`${clock()} ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) bad.push(what); };
type App = { longspoons: { supper: { world: { record: { id: string; mouthfuls: number; strangers: { id: string; fed: number }[] } | null } } } };
const names = ["Ada", "Bo", "Cy", "Di"], party = names.slice(0, n).map((name, i) => new Robot({ name, size: i % 2 ? [390, 780] : [1100, 660], pace: 0.8 + i * 0.12 }));
await Promise.all(party.map((r) => r.open(browser, url)));
for (const r of party) await r.sit();
const code = (await party[0].peek()).code, story = (r: Robot) => r.page.locator("#story").count();
console.log(`${clock()} sat down at ${code}`);

let last = "", frames: number[] = [];
const log = (async () => {
  while (!(await story(party[0])) && Date.now() - t0 < 330_000) {
    const p: Peek = await party[0].peek(), now = `${p.hour} ${p.stranger ?? "nobody"}`;
    frames.push(p.late);
    if (now !== last) console.log(`${clock()}      hour ${now}, ${p.mouthfuls} mouthfuls, ${p.people} people`);
    last = now;
    await party[0].page.waitForTimeout(1000);
  }
})();
await Promise.all([log, ...party.map(async (r) => { while (!(await story(r)) && Date.now() - t0 < 330_000) await r.turn(); })]);
await party[0].page.waitForTimeout(2500);
check((await Promise.all(party.map(story))).every(Boolean), "everyone is looking at the window");
await party[0].page.waitForTimeout(5000);
await Promise.all(party.map((r, i) => r.shot(`night-${i}`)));
const records = await Promise.all(party.map((r) => r.page.evaluate(() => (window as unknown as App).longspoons.supper.world.record)));
const id = records[0]?.id ?? "";
check(!!id && records.every((x) => x?.id === id), `it is the same window for everybody (${id})`);
console.log(`${clock()}      ${records[0]?.mouthfuls} mouthfuls, ${records[0]?.strangers.map((s) => `${s.id} ${Math.round(s.fed * 100)}%`).join(", ")}`);

const got = await party[0].page.request.get(new URL(`/api/window/${id}`, url).href), hall = await party[0].page.request.get(new URL("/api/hall?n=8", url).href);
check(got.ok() && (await got.json()).id === id, "the window is kept");
check(((await hall.json()) as { id: string }[]).some((w) => w.id === id), "and it hangs in the hall");
const visitor = new Robot({ size: [1280, 800] }), page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
visitor.page = page;
await Promise.all([page.goto(new URL(`/w/${id}`, url).href)]);
await page.waitForSelector("#story", { timeout: 15000 });
await page.waitForTimeout(8500);
await visitor.shot("night-link");
check((await page.title()).includes("Long Spoons"), `somebody with the link sees it: "${await page.title()}"`);

const button = (r: Robot) => r.page.locator("#story button", { hasText: "Another night" }).first();
await button(party[0]).click();
await party[0].page.waitForTimeout(900);
const waiting = await party[0].page.locator("#story").innerText();
check(/waiting for/i.test(waiting) || n === 1, `the first one ready is told who they are waiting for: "${waiting.match(/waiting for[^\n]*/i)?.[0] ?? ""}"`);
for (const r of party.slice(1)) await button(r).click();
await party[0].page.waitForTimeout(3200);
const next = await Promise.all(party.map((r) => r.peek()));
check(next.every((p) => p.phase === "supper" && p.night < 0.1 && Math.abs(p.night - next[0].night) < 0.02 && p.code === code), `the next night starts as soon as everyone is ready (${next.map((p) => p.phase)})`);
await Promise.all(party.map((r, i) => r.shot(`night-next-${i}`)));
frames = frames.filter((f) => f >= 0);
console.log(`${clock()}      late frames: ${(100 * frames.reduce((a, b) => a + b, 0) / (frames.length || 1)).toFixed(1)}%`);
check(party.every((r) => !r.errors.length), `no errors in any browser ${[...new Set(party.flatMap((r) => r.errors))].join(" | ")}`);
await browser.close();
console.log(bad.length ? `${bad.length} problems` : "all good");
process.exit(bad.length ? 1 : 0);
