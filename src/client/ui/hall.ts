import { chronicle } from "../../shared/chronicle.ts";
import type { NightRecord } from "../../shared/protocol.ts";
import { Renderer } from "../gl/renderer.ts";
import { dateOf } from "../rose/story.ts";
import { Rose } from "../rose/rose.ts";
import { h } from "./dom.ts";

const PAGE = 24;

/** One small workshop paints every window in the hall, one at a time. */
class Workshop {
  private readonly size = Math.round(300 * Math.min(2, devicePixelRatio));
  private readonly R = new Renderer(document.createElement("canvas"));
  private readonly rose = new Rose(this.R);
  private queue: [NightRecord, HTMLCanvasElement][] = [];
  private busy = false;

  constructor() {
    this.R.resize(this.size, this.size, 1);
  }
  order(n: NightRecord, on: HTMLCanvasElement) {
    this.queue.push([n, on]);
    if (!this.busy) this.next();
  }
  private next() {
    const job = this.queue.shift();
    this.busy = !!job;
    if (!job) return;
    const [n, on] = job, s = this.size;
    this.rose.hang(n, { w: s, h: s, x: s / 2, y: s / 2, r: s * 0.482 }, 0, { wall: false, done: true });
    this.rose.draw(0, 3.2);
    on.width = on.height = s;
    on.getContext("2d")!.drawImage(this.R.canvas, 0, 0);
    on.classList.add("lit");
    requestAnimationFrame(() => this.next());
  }
  close() {
    this.queue = [];
    this.R.close();
  }
}

/** Every night at every table ends as a window. They all hang here. */
export class Hall {
  private readonly shop = new Workshop();
  private readonly wall = h("div", { class: "wall" });
  private readonly about = h("p", { class: "about" }, "Every supper ends as a window. Every pane is a mouthful somebody gave.");
  private readonly end = h("div", { class: "end" });
  private readonly el: HTMLElement;
  private readonly eye: IntersectionObserver;
  private before = 0;
  private loading = false;
  private done = false;

  constructor(private readonly o: { open(id: string): void; home(): void }) {
    this.el = h("main", { id: "hall" },
      h("header", {}, h("h1", {}, "The hall of windows"), this.about, h("button", { class: "pane", onclick: () => o.home() }, "Sit down to supper")),
      this.wall, this.end);
    this.eye = new IntersectionObserver((seen) => { if (seen.some((s) => s.isIntersecting)) void this.more(); }, { root: this.el, rootMargin: "500px" });
  }
  open(parent: HTMLElement) {
    parent.append(this.el);
    this.eye.observe(this.end);
  }
  private async more() {
    if (this.loading || this.done) return;
    this.loading = true;
    try {
      const list = (await (await fetch(`/api/hall?n=${PAGE}${this.before ? `&before=${this.before}` : ""}`)).json()) as NightRecord[];
      this.done = list.length < PAGE;
      if (!list.length && !this.before) this.about.textContent = "No windows yet. Sit down, and yours will be the first.";
      for (const n of list) this.hang(n);
      this.before = list.at(-1)?.at ?? 0;
      // Watching an element that is already in view says nothing, so look again.
      this.eye.unobserve(this.end);
      if (!this.done) this.eye.observe(this.end);
    } catch {
      this.done = true;
      this.about.textContent = "The hall is dark. Please try again in a minute.";
    }
    this.loading = false;
  }
  private hang(n: NightRecord) {
    const glass = h("canvas", { width: 2, height: 2 }), people = n.seats.filter((s) => s.person).map((s) => s.name);
    this.wall.append(h("a", { href: `/w/${n.id}`, onclick: (e: MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      this.o.open(n.id);
    } }, glass, h("b", {}, chronicle(n).title), h("small", {}, `${people.length > 3 ? `${people.slice(0, 3).join(", ")} and ${people.length - 3} more` : people.join(" and ")} · ${dateOf(n.at)}`)));
    this.shop.order(n, glass);
  }
  close() {
    this.eye.disconnect();
    this.shop.close();
    this.el.remove();
  }
}
