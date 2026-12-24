/** A pretend person: opens the game in a real browser and plays it with a mouse, the way someone would. */
import { type Browser, chromium, type Page } from "playwright-core";
import type { Msg } from "../src/shared/protocol.ts";

export interface Peek {
  you: number; code: string; phase: string; stranger: string | null; sated: boolean; food: number; lesson: number; kingWaits: boolean; hour: number; night: number; mouthfuls: number; spilled: number; quality: number; late: number; people: number; door: boolean;
  spoon: { x: number; y: number }; tip: { x: number; y: number }; dishes: { food: number; x: number; y: number }[];
  faces: { seat: number; who: number; name: string; guest: string; full: number; want: number; food: number; tip: { x: number; y: number }; x: number; y: number }[];
}
interface Options { name?: string; size?: [number, number]; dpr?: number; fresh?: boolean; touch?: boolean; pace?: number; log?: boolean }

/** What draws the picture: this machine's best graphics card, its weakest, or none at all. */
const CARDS = { best: ["--use-angle=d3d11", "--force_high_performance_gpu"], weak: ["--use-angle=d3d11", "--force_low_power_gpu"], none: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] };
export const launch = (card: keyof typeof CARDS = "best") => chromium.launch({ channel: "chrome", headless: true, args: [...CARDS[card], "--ignore-gpu-blocklist", "--enable-gpu", "--autoplay-policy=no-user-gesture-required", "--disable-quic"] });
const NONE = 255;

export class Robot {
  page!: Page;
  hand = { x: 640, y: 500 };
  fed: Record<string, number> = {};
  errors: string[] = [];
  /** Everything the server has told this page, in words. */
  heard: Msg[] = [];
  constructor(readonly o: Options = {}) {}

  async open(browser: Browser, url: string) {
    const [w, h] = this.o.size ?? [1280, 720];
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: this.o.dpr ?? 1, hasTouch: !!this.o.touch, isMobile: !!this.o.touch });
    this.page = await ctx.newPage();
    this.hand = { x: w / 2, y: h * 0.7 };
    // Rehearsals need no game server. Without one the door asks who is at the table, gets no answer, and that is fine here.
    const alone = /^http:..(127\.0\.0\.1|localhost)/.test(url);
    this.page.on("console", (m) => {
      if (alone && /502 \(Bad Gateway\)/.test(m.text())) return;
      if (m.type() === "error" || m.type() === "warning") this.errors.push(m.text().slice(0, 200));
      if (this.o.log && m.type() !== "debug") console.log(`${this.o.name ?? ""} ${m.type()}: ${m.text().slice(0, 300)}`);
    });
    this.page.on("pageerror", (e) => {
      this.errors.push(e.message);
      console.log("ERROR", e.stack?.slice(0, 700));
    });
    this.page.on("websocket", (ws) => ws.on("framereceived", (f) => { if (typeof f.payload === "string" && f.payload[0] === "{") this.heard.push(JSON.parse(f.payload) as Msg); }));
    const { name, fresh } = this.o;
    // The tool that runs these scripts labels functions with this helper. The page has never heard of it.
    await ctx.addInitScript("window.__name = (f) => f");
    await ctx.addInitScript(([n, f]) => {
      if (n) localStorage.setItem("name", n as string);
      if (!f) localStorage.setItem("taught", "1");
    }, [name, fresh] as const);
    await this.page.goto(url);
    await this.page.waitForSelector("#door .pane", { timeout: 15000 });
  }
  peek() {
    return this.page.evaluate(() => (window as unknown as { longspoons: { peek(): unknown } }).longspoons.peek()) as Promise<Peek>;
  }
  async sit(button = 0) {
    await this.page.waitForTimeout(300);
    await this.page.locator("#door .pane").nth(button).click();
    await this.page.waitForFunction(() => (window as unknown as { longspoons: { peek(): { you: number } } }).longspoons.peek().you >= 0, undefined, { timeout: 15000 });
  }
  async shot(name: string) {
    await this.page.screenshot({ path: `shots/${name}.png` });
  }

  private async reach(to: (p: Peek) => { x: number; y: number }, ms: number) {
    const from = { ...this.hand }, n = Math.max(6, Math.round((ms * (this.o.pace ?? 1)) / 30));
    let goal = to(await this.peek());
    for (let i = 1; i <= n; i++) {
      const u = i / n, k = u ** 3 * (10 - 15 * u + 6 * u * u);
      if (i % 8 === 0) goal = to(await this.peek());
      this.hand = { x: from.x + (goal.x - from.x) * k + (Math.random() - 0.5) * 2, y: from.y + (goal.y - from.y) * k + (Math.random() - 0.5) * 2 };
      await this.page.mouse.move(this.hand.x, this.hand.y);
      await this.page.waitForTimeout(14);
    }
  }
  /** One decision and one movement. */
  async turn() {
    const p = await this.peek();
    if (p.phase !== "supper" || p.you < 0) return void (await this.page.waitForTimeout(250));
    const others = p.faces.filter((f) => f.seat !== p.you && f.who && (f.seat === 6 ? !p.sated && !(f.guest === "king" && f.want === NONE) : f.full < 0.9 && !p.kingWaits));
    const need = (f: Peek["faces"][0]) => (f.seat === 6 ? 0.42 : f.full) + (p.food !== NONE && f.want === p.food ? -0.35 : 0);
    const target = others.sort((a, b) => need(a) - need(b))[0];
    if (!target) return void (await this.page.waitForTimeout(200));
    const self = p.lesson === 1;
    if (p.food === NONE) {
      const want = target.want === NONE ? p.dishes[0].food : target.want;
      const near = p.dishes.map((d, i) => ({ ...d, i })).filter((d) => d.food === want).sort((a, b) => Math.hypot(a.x - this.hand.x, a.y - this.hand.y) - Math.hypot(b.x - this.hand.x, b.y - this.hand.y))[0] ?? { i: 0 };
      await this.reach((q) => q.dishes[near.i], 600);
      await this.page.waitForTimeout(200);
      return;
    }
    const seat = self ? p.you : target.seat, mouse = target.guest === "mouse" && !self;
    // The Mouse wants it on the tablecloth in front of him.
    const cloth = (q: Peek) => { const f = q.faces[seat], n = q.dishes.length, x = q.dishes.reduce((a, d) => a + d.x, 0) / n, y = q.dishes.reduce((a, d) => a + d.y, 0) / n; return { x: x + (f.x - x) * 0.62, y: y + (f.y - y) * 0.62 }; };
    await this.reach((q) => (mouse ? cloth(q) : q.faces[seat]), 900);
    if ((target.guest === "baby" || mouse) && !self) for (let i = 0; i < 6; i++) {
      await this.page.mouse.move(this.hand.x + (i % 2 ? 45 : -45), this.hand.y, { steps: 4 });
      await this.page.waitForTimeout(50);
    }
    await this.page.waitForTimeout(self ? 1000 : 240);
    this.fed[target.guest] = (this.fed[target.guest] ?? 0) + 1;
  }
  async playUntil(end: number) {
    while (Date.now() < end) await this.turn();
  }
}
