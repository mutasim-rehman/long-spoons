/**
 * Phones sometimes take the picture away from a page. Does it come back?
 * Takes it away on purpose: at the door, at the table and at the finished window. At the table somebody new, who
 * has to be painted, sits down in the dark. Then once more, at a shared table,
 * without ever giving it back, to see that the page starts again in the same chair. Needs both servers.
 */
import { launch, Robot } from "./robot.ts";
const browser = await launch(), base = process.argv[2] ?? "http://localhost:5173/";
type W = Window & { longspoons: { peek(): { you: number; code: string; clock: number } }; ext?: WEBGL_lose_context };
let bad = 0;
const say = (ok: boolean, what: string) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) bad++; };
/** A lost picture is one flat colour, which squeezes to almost nothing. */
const size = async (r: Robot, name: string) => (await r.page.screenshot({ path: `shots/${name}.png` })).length / 1000;
const lose = (r: Robot, back: number) => r.page.evaluate((ms) => {
  const e = document.querySelector<HTMLCanvasElement>("#glass")!.getContext("webgl2")!.getExtension("WEBGL_lose_context")!;
  e.loseContext();
  if (ms) setTimeout(() => e.restoreContext(), ms);
}, back);

await Promise.all([
  ...(["door", "table", "window"] as const).map(async (place) => {
    const r = new Robot({ size: [900, 600] });
    await r.open(browser, `${base}?rehearse=${place === "window" ? "window" : "moon"}`);
    if (place !== "door") await r.sit();
    await r.page.waitForTimeout(place === "window" ? 8500 : 3500);
    const before = await size(r, `dark-${place}-1`);
    await lose(r, 1500);
    await r.page.waitForTimeout(700);
    const during = await size(r, `dark-${place}-2`);
    if (place === "table") await r.page.evaluate(() => {
      const { host } = (window as unknown as { longspoons: { supper: { link: { host: { join(id: string, o: object): void; act(id: string, a: object): void } } } } }).longspoons.supper.link;
      host.join("friend", { say: () => {}, show: () => {} });
      host.act("friend", { t: "sit", name: "Ada", guest: "lion", fresh: false, key: "ada", epithet: "" });
    });
    await r.page.waitForTimeout(2800);
    const after = await size(r, `dark-${place}-3`), going = await r.page.evaluate(() => new Promise<boolean>((ok) => {
      const at = (window as unknown as W).longspoons.peek().clock;
      setTimeout(() => ok((window as unknown as W).longspoons.peek().clock !== at), 600);
    }));
    say(during < before * 0.4 && after > before * 0.8 && (going || place === "window"), `${place}: ${before.toFixed(0)} kB, dark ${during.toFixed(0)} kB, back to ${after.toFixed(0)} kB ${r.errors.filter((e) => !e.includes("loseContext")).slice(0, 2).join(" | ")}`);
  }),
  (async () => {
    const r = new Robot({ size: [900, 600], name: "Lost" });
    await r.open(browser, base);
    await r.sit();
    await r.page.waitForTimeout(1500);
    const was = await r.peek();
    await lose(r, 0);
    await r.page.waitForTimeout(4200);
    await r.page.waitForFunction(() => (window as unknown as W).longspoons?.peek().you >= 0, undefined, { timeout: 12000 });
    await r.page.waitForTimeout(1500);
    const now = await r.peek(), after = await size(r, "dark-reload");
    say(now.code === was.code && now.you === was.you && after > 300, `started again at table ${was.code}, chair ${was.you} -> table ${now.code}, chair ${now.you}, picture ${after.toFixed(0)} kB`);
  })(),
]);
await browser.close();
process.exit(bad ? 1 : 0);
