/**
 * Comings and goings, in a real browser: a table for friends, a line that drops, a line that goes silent, a long tunnel,
 * a seventh guest, somebody who leaves and somebody who falls asleep. Her friends are played without browsers.
 * Needs both servers: tsx scripts/stage.ts --server comings
 */
import { connect, createServer, type Socket } from "node:net";
import { World } from "../src/client/game/world.ts";
import { type Act, decodeTick, encodeMove, type Msg, Who } from "../src/shared/protocol.ts";
import { launch, Robot } from "./robot.ts";

const bad: string[] = [], t0 = Date.now(), clock = () => (Date.now() - t0) / 1000, pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const check = (ok: boolean, what: string) => { console.log(`${clock().toFixed(0).padStart(4)} s ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) bad.push(what); };

/** Somebody who sits, stirs now and then, and remembers what the table said about each chair. */
class Friend {
  readonly world = new World(0.1);
  chairs: number[] = [];
  private readonly ws: WebSocket;
  private readonly alive = setInterval(() => { if (this.ws.readyState === WebSocket.OPEN) this.ws.send(encodeMove(Math.sin(clock()) * 0.4, 0.9, 255)); }, 1000);
  constructor(code: string, readonly name: string) {
    this.ws = new WebSocket(`ws://127.0.0.1:8787/api/table/${code}`);
    this.ws.binaryType = "arraybuffer";
    this.ws.onopen = () => this.ws.send(JSON.stringify({ t: "sit", name, guest: "frog", fresh: false, key: `k-${name}` } satisfies Act));
    this.ws.onmessage = (e) => {
      if (typeof e.data !== "string") return void this.world.tick(decodeTick(e.data as ArrayBuffer)!, clock());
      const m = JSON.parse(e.data) as Msg;
      if (m.t === "seat") this.chairs.push(m.i);
      this.world.hear(m);
    };
  }
  look() { this.world.step(clock(), 0.02); return this.world.faces; }
  people() { return this.look().filter((f) => f.who === Who.PERSON).length; }
  leave() { clearInterval(this.alive); this.ws.close(1000); }
}

// The browser comes in through a line that we can cut, or hold shut without cutting.
const lines = new Set<{ browser: Socket; site: Socket }>();
let tunnel = false;
const cable = createServer((browser) => {
  const site = connect(5173, "127.0.0.1"), line = { browser, site };
  browser.once("data", (d) => { if (/^GET \/api\/(sit|table)/.test(d.toString("latin1", 0, 40))) { if (tunnel) browser.destroy(); else lines.add(line); } });
  browser.pipe(site);
  site.pipe(browser);
  for (const [a, b] of [[browser, site], [site, browser]]) a.on("error", () => {}).on("close", () => { b.destroy(); lines.delete(line); });
}).listen(5199, "127.0.0.1");

const browser = await launch(), near = "http://127.0.0.1:5173";
const ada = new Robot({ name: "Ada", size: [900, 560] });
const note = (r: Robot, words: RegExp, seconds: number) => r.page.waitForFunction((w) => new RegExp(w).test(document.getElementById("note")?.textContent ?? ""), words.source, { timeout: seconds * 1000 }).then(() => true, () => false);
const said = (r: Robot) => r.page.evaluate(() => document.getElementById("note")?.textContent ?? "");

// Eve sits down at a table of her own, puts her spoon down between the plates and a neighbour, and falls asleep while the rest goes on.
const eve = new Robot({ name: "Eve", size: [900, 560] });
await eve.open(browser, near);
await eve.sit();
await eve.page.mouse.move(700, 390, { steps: 5 });
const dozed = clock();
const asleep = note(eve, /nodded off/, 190).then(async (ok) => ({ ok, after: clock() - dozed, door: (await eve.peek()).door }));

// A table for friends.
await ada.open(browser, "http://127.0.0.1:5199/");
await ada.sit(1);
const path = new URL(ada.page.url()).pathname, a = await ada.peek(), hers = a.you;
check(/^\/t\/[a-z0-9]{5}$/.test(path) && path.endsWith(a.code), `"Set a table for friends" gives a link (${path})`);
const bo = new Friend(a.code, "Bo");
await pause(700);
check(bo.people() === 2 && bo.world.faces[hers].name === "Ada" && (await ada.peek()).faces[bo.world.you].name === "Bo", `a friend finds her there, chairs ${hers} and ${bo.world.you}`);

// The line drops, or dies without a word.
for (const kind of ["drops", "goes silent"] as const) {
  const before = bo.chairs.filter((i) => i === hers).length, at = clock();
  for (const l of [...lines]) if (kind === "drops") l.browser.destroy(); else { l.browser.unpipe(); l.site.unpipe(); l.browser.pause(); l.site.pause(); }
  const noticed = (await note(ada, /Finding your chair/, 9)) && clock() - at, back = (await note(ada, /There you are/, 9)) && clock() - at;
  await pause(900);
  const now = await ada.peek(), told = bo.chairs.filter((i) => i === hers).length - before;
  check(!!noticed && !!back && now.code === a.code && now.you === hers && now.people === 2, `a line that ${kind}: noticed after ${Number(noticed).toFixed(1)} s, same chair after ${Number(back).toFixed(1)} s`);
  check(told === 0 && bo.people() === 2, `and her friend never noticed (${told} messages about her chair)`);
  const { x, y } = bo.look()[hers];
  await ada.page.mouse.move(250 + Math.random() * 300, kind === "drops" ? 200 : 330, { steps: 6 });
  await pause(700);
  const f = bo.look()[hers];
  check(Math.hypot(f.x - x, f.y - y) > 0.05, "her spoon still moves for him");
}

// A tunnel longer than a chair stays warm.
tunnel = true;
for (const l of [...lines]) l.browser.destroy();
await pause(12500);
check(bo.people() === 1, "after twelve seconds in a tunnel a villager keeps her chair");
tunnel = false;
const out = await note(ada, /There you are/, 12);
await pause(600);
const after = await ada.peek();
check(out && after.you === hers && after.people === 2, `and gives it back when she comes out (chair ${after.you})`);

// Four more friends, and then one too many.
const more = ["Cy", "Di", "Ed", "Flo"].map((name) => new Friend(a.code, name));
await pause(1200);
check(bo.people() === 6, `six friends at one table (${bo.people()})`);
const late = new Robot({ name: "Late", size: [500, 480] });
await late.open(browser, near + path);
check((await late.page.locator("#door .pane").allTextContents()).join() === "Join the table", "somebody who opens the link is asked to join");
await late.page.waitForTimeout(300);
await late.page.locator("#door .pane").first().click();
await note(late, /full/, 8);
await pause(500);
check(/full/.test(await said(late)) && (await late.peek()).door, `a seventh is told: "${await said(late)}"`);
await late.shot("comings-full");
for (const f of more) f.leave();
await pause(700);

// Now there is room. In, and out again.
await late.page.goto(near + path);
await late.page.waitForSelector("#door .pane");
await late.sit();
await pause(700);
check(bo.people() === 3, "with a chair free, the late one sits down");
await late.page.getByRole("button", { name: "Leave the table" }).click();
await pause(900);
check((await late.peek()).door && new URL(late.page.url()).pathname === "/" && bo.people() === 2, "leaving goes back to the door and frees the chair at once");
await late.page.close();

// The Wind can shake a sleeper awake, so this may take up to three minutes. Mostly it takes seventy seconds.
bo.leave();
const { ok, after: slept, door } = await asleep;
check(ok && door, `after ${slept.toFixed(0)} s without moving: "${await said(eve)}"`);
await pause(5000);
const waited = /nodded off/.test(await said(eve));
await eve.shot("comings-asleep");
await eve.page.mouse.move(200, 200);
await pause(4600);
check(waited && !(await said(eve)), "and the message waits until she is back to read it");
const errors = [ada, late, eve].flatMap((r) => r.errors).filter((e) => !/WebSocket|ERR_|502/.test(e));
check(!errors.length, `no unexpected errors ${errors.join(" | ")}`);
await browser.close();
cable.close();
console.log(bad.length ? `${bad.length} problems` : "all good");
process.exit(bad.length ? 1 : 0);
