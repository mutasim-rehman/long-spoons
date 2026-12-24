/**
 * The front door on a phone: people flip quickly through the animals, type names in other alphabets, and send the link
 * from inside other apps. Needs the game server. Usage: tsx scripts/door.ts [url]
 */
import { launch, Robot } from "./robot.ts";
type Rig = { copied?: string; asked?: string; old: boolean };
const url = process.argv[2] ?? "http://127.0.0.1:5173/", browser = await launch(), wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
let bad = 0;
const say = (ok: boolean, what: string) => { console.log(ok ? "ok  " : "FAIL", what); if (!ok) bad++; };
const r = new Robot({ name: "Pip", touch: true, size: [390, 780] });
await r.open(browser, url);

const style = (q: string) => r.page.evaluate((s) => getComputedStyle(document.querySelector(s)!).touchAction, q);
say((await style("#door .pick button")) === "manipulation" && (await style("#glass")) === "none", "two quick taps never zoom the page");
const kind = () => r.page.locator("#door .pick b").textContent(), first = await kind(), seen = new Set<string | null>();
for (let i = 0; i < 10; i++) { await r.page.locator("#door .pick button").nth(1).tap(); seen.add(await kind()); }
say((await kind()) === first && seen.size === 10, `ten quick taps go once round all ten animals, back to ${first}`);

// Somebody typing a Japanese name. Enter confirms the word first.
await r.page.locator("#door input").fill("さくら");
const enter = (o: object) => r.page.evaluate((x) => { document.querySelector("#door input")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, ...x })); }, o);
for (const [how, o] of [["", { isComposing: true }], [" in Safari", { keyCode: 229 }]] as const) {
  await enter(o);
  await wait(600);
  say((await r.page.locator("#door").count()) === 1, `Enter that only confirms a word does not sit you down${how}`);
}

// Inside another app: no share sheet, and the clipboard is locked.
await r.page.evaluate(() => {
  const w = window as unknown as Rig;
  Object.defineProperty(navigator, "share", { value: undefined });
  Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("forbidden")) } });
  w.old = true;
  document.execCommand = () => {
    const box = document.activeElement as HTMLTextAreaElement;
    if (w.old) w.copied = box.value.slice(box.selectionStart, box.selectionEnd);
    return w.old;
  };
  window.prompt = (_, v) => { w.asked = v; return null; };
});
await r.page.locator("#door .pane.blue").tap();
await r.page.waitForSelector('#tools [aria-label="Invite somebody"]', { timeout: 15000 });
const invite = async (old: boolean) => {
  await r.page.evaluate((o) => { (window as unknown as Rig).old = o; }, old);
  await r.page.locator('#tools [aria-label="Invite somebody"]').tap();
  await wait(400);
  return r.page.evaluate(() => { const w = window as unknown as Rig; return { copied: w.copied ?? "", asked: w.asked ?? "", note: document.querySelector("#note")?.textContent ?? "", left: document.querySelectorAll("textarea").length }; });
};
const link = `${new URL(url).origin}${new URL(r.page.url()).pathname}`;
let g = await invite(true);
say(g.copied === link && !g.asked && !g.left && /copied/.test(g.note), `inside another app the link is still copied: ${g.copied}`);
g = await invite(false);
say(g.asked === link, `if even that is forbidden, it comes in a box to copy from: ${g.asked}`);
say((await r.peek()).faces.some((f) => f.name === "さくら"), "and she sits at the table under her own name");
say(!r.errors.length, `no errors ${r.errors.slice(0, 3).join(" | ")}`);
await browser.close();
console.log(bad ? `${bad} problems` : "all good");
process.exit(bad ? 1 : 0);
