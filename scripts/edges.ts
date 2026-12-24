/**
 * Does anything stick out of the screen? Measures every button and every line of words, on every page, on nine phones.
 * 320 pixels is not only an old phone. It is also a new iPhone with large text. And a phone held sideways loses up to
 * eighty pixels to the browser's own bars.
 * Needs the game server. Usage: tsx scripts/edges.ts [url] [WxH,WxH]
 */
import { launch, Robot } from "./robot.ts";
const home = process.argv[2] ?? "http://127.0.0.1:5173/", browser = await launch(), wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const sizes = process.argv[3]?.split(",").map((s) => s.split("x").map(Number) as [number, number]) ?? [[320, 568], [360, 640], [390, 780], [568, 232], [640, 280], [640, 360], [667, 331], [740, 290], [780, 360]] as [number, number][];
const list = (await fetch(new URL("/api/hall", home)).then((r) => r.json()).catch(() => null)) as { windows?: { id: string }[] } | { id: string }[] | null;
const id = (Array.isArray(list) ? list : list?.windows)?.[0]?.id;
let bad = 0;
const measure = async (size: [number, number], n: number) => {
  const out: string[] = [], r = new Robot({ name: "Wilhelmina B", touch: true, size });
  const look = async (page: string) => {
    const wrong = await r.page.evaluate(() => {
      const seen = [...document.querySelectorAll<HTMLElement>("button, a, input, h1, h2, h3, p, li, .card, #note")].filter((e) => { const s = getComputedStyle(e), b = e.getBoundingClientRect(); return b.width > 1 && b.height > 1 && s.visibility !== "hidden" && !e.closest(".sr, [hidden]"); });
      return seen.flatMap((e) => {
        // Inside something that scrolls, its edges count too. What crosses them is cut off.
        const b = e.getBoundingClientRect(), box = e.closest("#story, #hall")?.getBoundingClientRect(), side = Math.max((box?.left ?? 0) - b.left, b.right - (box?.right ?? innerWidth), -b.left, b.right - innerWidth), end = box ? 0 : Math.max(-b.top, b.bottom - innerHeight);
        return Math.max(side, end) > 1 ? [`"${(e.textContent || e.tagName).trim().slice(0, 24)}" by ${Math.round(Math.max(side, end))} px`] : [];
      }).concat(document.documentElement.scrollWidth > innerWidth + 1 ? ["the page is wider than the screen"] : []).slice(0, 4);
    });
    if (wrong.length) bad++;
    if (wrong.length || page === "story" || page === "window") await r.shot(`edge-${page}-${size.join("x")}`);
    out.push(wrong.length ? `FAIL ${page}: ${wrong.join(", ")}` : page);
  };
  await r.open(browser, new URL("/?rehearse=window&seed=11", home).href);
  // Somebody who has been here before has a row of friends on the door as well.
  await r.page.evaluate(() => localStorage.setItem("fed", JSON.stringify({ moon: 2, wolf: 1, sun: 3 })));
  // And on a good evening the last line is long.
  await r.page.route("**/api/door", (q) => q.fulfill({ json: { eating: 128, windows: 12345 } }));
  await r.page.reload();
  await r.page.waitForSelector("#door .pane");
  await wait(700);
  await look("door");
  const p = (await r.page.locator("#door .pane").first().boundingBox())!;
  await r.page.touchscreen.tap(p.x + p.width / 2, p.y + p.height / 2);
  await r.page.waitForSelector("#story .go .pane", { timeout: 20000 });
  await wait(5000);
  await look("story");
  if (id) { await r.page.goto(new URL(`/w/${id}`, home).href); await wait(3000); await look("window"); }
  await r.page.goto(new URL("/hall", home).href);
  await wait(1500);
  await look("hall");
  await r.page.goto(new URL(`/t/edge${n}`, home).href);
  await wait(900);
  await look("invitation");
  await r.page.locator("#door .pane").first().tap();
  await wait(2500);
  await r.page.locator('#tools [aria-label="Invite somebody"]').count().then((c) => c || (bad++, out.push("FAIL no invite button")));
  await look("supper");
  console.log(`${out.some((o) => o.startsWith("FAIL")) ? "FAIL" : "ok  "} ${size.join("x").padEnd(8)} ${out.join(", ")}`);
  if (r.errors.length) { bad++; console.log("     errors:", r.errors.slice(0, 3).join(" | ")); }
  await r.page.context().close();
};
// Two groups, so that this measures the phones and not my computer.
await Promise.all(sizes.slice(0, 5).map(measure));
await Promise.all(sizes.slice(5).map((s, i) => measure(s, i + 5)));
await browser.close();
console.log(bad ? `${bad} problems` : "all good");
process.exit(bad ? 1 : 0);
