/**
 * Networks that let web pages through but no live connection: offices, hotels, schools, and the day the free plan runs out.
 * What does somebody get who sits down there? Needs the game server. Takes a minute, because that is how long the game
 * looks for a lost chair. Usage: tsx scripts/nets.ts [url] [refuse,cut,mute,hang,leave,break]
 */
import { launch, Robot } from "./robot.ts";
const browser = await launch(), wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), home = process.argv[2] ?? "http://127.0.0.1:5173/";
const want = process.argv[3]?.split(","), wanted = (kind: string) => !want || want.includes(kind);
let bad = 0;
/** `refuse`: says no at once. `hang`: never answers. `mute`: opens, and then not a word. `cut`: opens and hangs up. `break`: gives you a chair, and breaks right after. */
type Kind = "refuse" | "hang" | "mute" | "cut" | "break";
const patience = { refuse: 2, cut: 2, mute: 6.5, hang: 8 };
const ways = {
  stranger: { path: "/", button: 0, words: /^We can't reach the other tables right now\. The villagers will eat with you\.$/ },
  host: { path: "/", button: 1, words: /^We can't open a table for friends right now\. The villagers will eat with you\.$/ },
  guest: { path: "/t/abcde", button: 0, words: /^We can't reach your friend's table\. The villagers will eat with you\. To try again, reload the page\.$/ },
};
const open = async (kind: Kind, path: string) => {
  const r = new Robot({ name: "Pip", size: [560, 400] });
  const page = (r.page = await browser.newContext({ viewport: { width: 560, height: 400 } }).then((c) => c.newPage()));
  page.on("pageerror", (e) => r.errors.push(e.message));
  await page.addInitScript((kind) => {
    localStorage.setItem("taught", "1");
    const w = window as unknown as { __name: unknown; WebSocket: unknown; lines: number; said: [number, string][] }, Real = WebSocket;
    // The tool that runs these scripts labels functions with this helper, so it has to come first.
    w.__name = (f: unknown) => f;
    Object.assign(w, { lines: 0, said: [] });
    // Everything the page says, however briefly.
    new MutationObserver((all) => { for (const m of all) for (const n of m.addedNodes) if ((n as Element).id === "note") w.said.push([performance.now(), n.textContent ?? ""]); }).observe(document, { childList: true, subtree: true });
    w.WebSocket = class {
      static OPEN = 1;
      readyState = 0; binaryType = "";
      onopen?: () => void; onclose?: () => void; onerror?: () => void; onmessage?: () => void;
      constructor(url: string, protocol?: string) {
        // The development server has a line of its own.
        if (!url.includes("/api/")) return new Real(url, protocol) as never;
        w.lines++;
        if (kind === "break") {
          const real = new Real(url);
          // The first word from the server is the one that gives you a chair.
          real.addEventListener("message", () => setTimeout(() => real.close(), 600), { once: true });
          return real as never;
        }
        if (kind === "refuse") setTimeout(() => { this.readyState = 3; this.onerror?.(); this.onclose?.(); }, 60);
        if (kind === "mute" || kind === "cut") setTimeout(() => { this.readyState = 1; this.onopen?.(); }, 60);
        if (kind === "cut") setTimeout(() => this.close(), 200);
      }
      send() {}
      close() { if (this.readyState === 3) return; this.readyState = 3; setTimeout(() => this.onclose?.(), 0); }
    };
  }, kind);
  await page.goto(new URL(path, home).href);
  await page.waitForSelector("#door .pane");
  await wait(400);
  return { r, page, news: () => page.evaluate(() => { const w = window as unknown as { lines: number; said: [number, string][] }; return { lines: w.lines, said: w.said.map(([, s]) => s) }; }) };
};
const tell = (ok: boolean, text: string) => { if (!ok) bad++; console.log(`${ok ? "ok  " : "FAIL"} ${text}`); };

const sitDown = async (kind: keyof typeof patience, way: keyof typeof ways) => {
  const { path, button, words } = ways[way], { r, page, news } = await open(kind, path), t = Date.now(), late = () => (Date.now() - t) / 1000;
  await page.locator("#door .pane").nth(button).click();
  if (kind === "hang") { await wait(3000); await r.shot(`nets-waiting-${way}`); }
  let sat = 0;
  while (!sat && late() < 14) { const p = await r.peek(); if (p.you >= 0 && !p.door) sat = late(); else await wait(60); }
  await wait(1500);
  if (kind === "mute") await r.shot(`nets-${way}`);
  const { said, lines } = await news(), invite = await page.locator('#tools [aria-label="Invite somebody"]').count(), at = new URL(page.url()).pathname, p = await r.peek();
  const last = said.at(-1) ?? "", false_ = said.filter((s) => /ready|There you are|Finding/.test(s)), told = said.includes("Looking for a free chair…") === (kind === "hang" || kind === "mute"), ok = told && sat > 0 && sat < patience[kind] && words.test(last) && !false_.length && !invite && at === path && p.phase === "supper" && lines === 1 && !r.errors.length;
  tell(ok, `${kind.padEnd(6)} ${way.padEnd(8)} ${sat ? `eats after ${sat.toFixed(1)} s` : "NEVER EATS"}${told ? "" : ", NOT TOLD TO WAIT"}: "${last}"${false_.length ? `, but also ${false_.length} times "${false_[0]}"` : ""}${invite ? ", INVITE BUTTON" : ""}${at === path ? "" : `, at ${at}`}${lines > 1 ? `, knocked ${lines} times` : ""}${r.errors.length ? `, errors ${r.errors[0]}` : ""}`);
  await page.context().close();
};
const breaks = wanted("break") && (async () => {
  const { r, page, news } = await open("break", `/t/nets${Date.now() % 1000}`), t = Date.now(), late = () => (Date.now() - t) / 1000;
  await page.locator("#door .pane").first().click();
  await wait(8000);
  const early = (await news()).lines;
  while (late() < 75 && !(await r.peek()).door) await wait(300);
  const gaveUp = late(), { lines, said } = await news();
  tell(early <= 6 && lines <= 20 && gaveUp < 72 && /lost the table/.test(said.at(-1) ?? "") && !r.errors.length, `break  ${early} knocks in the first 8 s, ${lines} in all, gives up after ${gaveUp.toFixed(0)} s: "${said.at(-1)}"${r.errors.length ? `, errors ${r.errors[0]}` : ""}`);
})();
/** Leaving while the game still looks for your chair: nothing may hang over the front door. */
const leaves = async () => {
  const { r, page } = await open("break", `/t/nets${Date.now() % 1000}x`), note = () => page.evaluate(() => document.querySelector("#note")?.textContent ?? "");
  await page.locator("#door .pane").first().click();
  for (let i = 0; i < 80 && !/Finding/.test(await note()); i++) await wait(50);
  await wait(2500);
  while (!/Finding/.test(await note())) await wait(30);
  await page.locator('#tools [aria-label="Leave the table"]').click();
  await wait(700);
  const left = await note(), { door } = await r.peek();
  tell(door && !left && !r.errors.length, `leave  in the middle of the search leads to the door, ${left ? `and "${left}" HANGS OVER IT` : "with nothing hanging over it"}`);
  await page.context().close();
};
// The first page is slow to load, and that is nobody's network.
await wait(3000);
// Three at a time. All of them at once would measure this computer and not the game.
for (const kind of (["refuse", "cut", "mute", "hang"] as const).filter(wanted)) await Promise.all((["stranger", "host", "guest"] as const).map((way) => sitDown(kind, way)));
if (wanted("leave")) await leaves();
await breaks;
await browser.close();
console.log(bad ? `${bad} problems` : "all good");
process.exit(bad ? 1 : 0);
