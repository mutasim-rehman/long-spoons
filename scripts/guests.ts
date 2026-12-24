/**
 * Real connections, no browsers. A few made-up people sit down, move their spoons, feed each other by the rules,
 * drink a toast, and check that the server passes all of it on. Over a whole night they also give the mouse a chair.
 * Needs hardly any memory, so it can run anywhere.
 * Usage: tsx scripts/guests.ts [url] [people] [seconds, or "night" for one whole night and the start of the next]
 */
import { World } from "../src/client/game/world.ts";
import { NONE } from "../src/shared/foods.ts";
import { type Act, decodeTick, encodeMove, type Msg, type NightRecord, Who } from "../src/shared/protocol.ts";
import { dishAt, mouthOf, SEATS, STRANGER } from "../src/shared/table.ts";

const url = new URL(process.argv[2] ?? "http://[::1]:8787/"), n = Number(process.argv[3] ?? 3), whole = process.argv[4] === "night", seconds = whole ? 300 : Number(process.argv[4] ?? 20);
const code = `test-${Math.random().toString(36).slice(2, 7)}`, t0 = Date.now(), bad: string[] = [];
const clock = () => (Date.now() - t0) / 1000, wait = (s: number) => new Promise((ok) => setTimeout(ok, s * 1000));
const check = (ok: boolean, what: string) => { console.log(`${clock().toFixed(0).padStart(4)} s ${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) bad.push(what); };

class Guest {
  readonly world = new World(0.1);
  x = 0; y = 0; food = NONE;
  /** Where my spoon has just been, to compare with where others see it. */
  trail: { x: number; y: number }[] = [];
  sent = ""; record: NightRecord | null = null; nights = 0; people = 0; fed = 0; toasts = 0; invited = -2; treats = 0;
  /** Told where to hold the spoon, instead of playing. */
  orders: (() => { x: number; y: number }) | null = null;
  private ws!: WebSocket;
  private from = { x: 0, y: 0 }; private began = 0; private takes = 1; private goal: { dish: number } | { seat: number } | null = null;
  constructor(readonly name: string, private readonly pace: number) {}

  sit() {
    return new Promise<void>((ok, no) => {
      this.ws = new WebSocket(`${url.protocol === "https:" ? "wss" : "ws"}://${url.host}/api/table/${code}`);
      this.ws.binaryType = "arraybuffer";
      this.ws.onopen = () => this.act({ t: "sit", name: this.name, guest: "cat", fresh: false, key: `key-${this.name}` });
      this.ws.onerror = () => no(new Error("no answer from the server"));
      this.ws.onclose = () => { this.sent ||= "the line closed"; };
      this.ws.onmessage = (e) => {
        if (typeof e.data !== "string") {
          const t = decodeTick(e.data as ArrayBuffer);
          if (t) this.world.tick(t, clock());
          return;
        }
        const m = JSON.parse(e.data) as Msg;
        this.world.hear(m);
        if (m.t === "welcome") ok();
        else if (m.t === "bye" || m.t === "full") this.sent = m.t === "bye" ? m.why : m.t;
        else if (m.t === "window") this.record = m.record;
        else if (m.t === "begin") this.nights++;
        else if (m.t === "cheers") this.toasts++;
        else if (m.t === "invited") this.invited = m.hour;
        else if (m.t === "fed" && m.from === this.world.you) {
          this.fed++;
          if (m.to === STRANGER && this.world.stranger === "mouse") this.treats++;
          if (m.to !== STRANGER && this.world.faces[m.to].who === Who.PERSON) this.people++;
        }
      };
    });
  }
  act(a: Act) { if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(a)); }
  leave() { this.ws.onclose = null; this.ws.close(); }

  /** Eleven times a second, like the real page. */
  step(dt: number) {
    const w = this.world;
    w.step(clock(), dt);
    if (w.phase !== "supper" || w.you < 0) return;
    if (this.orders) {
      Object.assign(this, this.orders(), { goal: null, food: NONE });
      return this.show();
    }
    this.goal ??= this.choose();
    if (this.goal) {
      // The Mouse only eats what falls, so his is dropped on the cloth in front of him.
      const drop = "seat" in this.goal && this.goal.seat === STRANGER && w.mouseWaits, m = mouthOf("seat" in this.goal ? this.goal.seat : 0);
      const to = "dish" in this.goal ? dishAt(this.goal.dish, w.spin) : drop ? { x: m.x * 0.6, y: m.y * 0.6 } : m, k = Math.min(1, (clock() - this.began) / this.takes), e = k * k * (3 - 2 * k);
      this.x = this.from.x + (to.x - this.from.x) * e;
      this.y = this.from.y + (to.y - this.from.y) * e;
      if (k >= 1 && clock() - this.began > this.takes + 0.12) {
        if ("dish" in this.goal) this.food = w.dishes[this.goal.dish];
        else {
          this.act(drop ? { t: "spill", food: this.food, x: this.x, y: this.y } : { t: "feed", to: this.goal.seat, food: this.food, wiggle: true });
          this.food = NONE;
        }
        this.goal = null;
      }
    }
    this.show();
  }
  private show() {
    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > 9) this.trail.shift();
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(encodeMove(this.x, this.y, this.food));
  }
  private choose() {
    const w = this.world, need = (i: number) => w.faces[i].full + (w.faces[i].want === this.food ? -0.3 : 0) + (i === STRANGER ? -0.15 : 0) + (w.kingWaits && i === STRANGER ? -9 : 0) + Math.random() * 0.12;
    const who = [...Array(SEATS).keys()].filter((i) => i !== w.you && w.faces[i].who && (!w.refusal(i, this.food === NONE ? w.faces[i].want : this.food, true) || (i === STRANGER && w.mouseWaits))).sort((a, b) => need(a) - need(b))[0];
    this.from = { x: this.x, y: this.y };
    this.began = clock();
    this.takes = (0.55 + Math.random() * 0.5) * this.pace;
    if (who === undefined) return null;
    if (this.food !== NONE) return { seat: who };
    const wants = w.faces[who].want, dish = w.dishes.indexOf(wants);
    return { dish: dish >= 0 ? dish : Math.floor(Math.random() * w.dishes.length) };
  }
}

const guests = ["Ada", "Bo", "Cy", "Di", "Ed", "Flo"].slice(0, n).map((name, i) => new Guest(name, 1 + i * 0.12));
for (const g of guests) await g.sit();
await wait(0.4);
check(new Set(guests.map((g) => g.world.you)).size === n, `${n} people have their own chairs at ${code} (${guests.map((g) => g.world.you)})`);

// Everyone plays. Twice a second, compare where each spoon is with where the next person sees it.
let looks = 0, right = 0, hour = "";
const beat = setInterval(() => guests.forEach((g) => g.step(1 / 11)), 1000 / 11);
const watch = setInterval(() => {
  guests.forEach((g, i) => {
    const seen = guests[(i + 1) % n].world, f = seen.faces[g.world.you];
    if (n < 2 || seen.phase !== "supper" || !f || g.trail.length < 9) return;
    looks++;
    if (Math.min(...g.trail.map((p) => Math.hypot(p.x - f.x, p.y - f.y))) < 0.16) right++;
  });
  const w = guests[0].world, now = `${w.hour} ${w.stranger ?? "nobody"}`;
  if (whole && now !== hour && w.phase === "supper") console.log(`${clock().toFixed(0).padStart(4)} s      hour ${(hour = now)}, ${w.mouthfuls} mouthfuls`);
}, 500);
if (n > 1) {
  // Three seconds in, the first two stop to clink spoons. One holds still, the other taps.
  const [a, b] = guests, at = 3;
  setTimeout(() => { b.orders = () => ({ x: 0.12, y: 0.1 }); a.orders = () => ({ x: 0.1 - 0.5 * (0.5 - 0.5 * Math.cos((clock() - at) * 14)), y: 0.1 }); }, at * 1000);
  setTimeout(() => { a.orders = b.orders = null; check(guests.every((g) => g.toasts > 0), `two taps are a toast, and everybody hears it (${guests.map((g) => g.toasts)})`); }, (at + 3) * 1000);
}
if (whole) setTimeout(() => guests[0].act({ t: "invite" }), 9000);
const done = () => (whole ? guests.every((g) => g.record) : false) || guests.some((g) => g.sent);
while (!done() && clock() < seconds) await wait(0.25);

check(guests.every((g) => !g.sent), `nobody is sent away ${guests.filter((g) => g.sent).map((g) => `(${g.name}: ${g.sent})`).join(" ")}`);
check(n < 2 || right / looks > 0.9, `everyone sees each other's spoons move (${right} of ${looks} looks)`);
check(guests.every((g) => g.fed > 0), `everyone manages to feed somebody (${guests.map((g) => g.fed)})`);
check(n < 2 || guests.some((g) => g.people > 0), `people feed people (${guests.map((g) => g.people)})`);

if (whole) {
  const [r] = guests.map((g) => g.record), real = new URL("/", url);
  check(!!r && guests.every((g) => g.record?.id === r.id), `everyone gets the same window (${r?.id})`);
  if (r) {
    console.log(`            ${r.mouthfuls} mouthfuls, ${r.spilled} dropped, ${r.strangers.map((s) => `${s.id} ${Math.round(s.fed * 100)}%`).join(", ")}`);
    check(guests.every((g) => g.invited === 2) && r.strangers[1].id === "mouse", `the mouse was given a chair, and came (${r.strangers.map((s) => s.id)})`);
    check(guests.every((g) => g.treats > 0) && r.strangers[1].fed > 0.5, `everybody spilled something for him (${guests.map((g) => g.treats)}), and he left ${Math.round(r.strangers[1].fed * 100)}% full`);
    check(guests.every((g) => r.gave[g.world.you].reduce((a, b) => a + b, 0) > 8), `the record knows what each of them gave (${guests.map((g) => r.gave[g.world.you].reduce((a, b) => a + b, 0))})`);
    const kept = await fetch(new URL(`/api/window/${r.id}`, real)), hall = (await (await fetch(new URL("/api/hall?n=12", real))).json()) as NightRecord[];
    check(kept.ok && hall.some((w) => w.id === r.id), "the window is kept, and hangs in the hall");
    const at = clock(), nights = guests[0].nights;
    guests[0].act({ t: "ready" });
    await wait(1.5);
    check(n < 2 || guests[0].nights === nights, "the next night waits until everybody is ready");
    for (const g of guests.slice(1)) g.act({ t: "ready" });
    while (guests.some((g) => g.nights === nights) && clock() - at < 15) await wait(0.1);
    check(guests.every((g) => g.nights === nights + 1), `then it starts early, after ${(clock() - at).toFixed(1)} s`);
  }
}
clearInterval(beat);
clearInterval(watch);
for (const g of guests) g.leave();
console.log(bad.length ? `${bad.length} problems` : "all good");
process.exit(bad.length ? 1 : 0);
