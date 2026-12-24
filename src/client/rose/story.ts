import { chronicle } from "../../shared/chronicle.ts";
import type { NightRecord } from "../../shared/protocol.ts";
import { CHAIRS } from "../glass/palette.ts";
import { h, svg } from "../ui/dom.ts";
import { around, eaten, given, type Plan } from "./paint.ts";

/** Room for the window and for the words beside or below it. */
export function planRose(w: number, h: number): { plan: Plan; panel: { x: number; y: number; w: number; h: number }; tall: boolean } {
  if (w / h < 0.95) {
    const r = Math.min(w * 0.472, h * 0.262), y = r + Math.max(10, h * 0.014);
    return { tall: true, plan: { w, h, x: w / 2, y, r }, panel: { x: Math.max(0, (w - 620) / 2), y: y + r + 6, w: Math.min(w, 620), h: h - y - r - 6 } };
  }
  // The last 58 pixels belong to the round buttons in the corner.
  const r = Math.min(h * 0.462, w * 0.268), gap = Math.min(70, w * 0.045), room = w - 58, wide = Math.min(520, room - r * 2 - gap - 28), left = (room - r * 2 - gap - wide) / 2;
  return { tall: false, plan: { w, h, x: left + r, y: h / 2, r }, panel: { x: left + r * 2 + gap, y: 0, w: wide, h } };
}

export const dateOf = (at: number) => new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

interface Options {
  /** Seconds to wait before the words arrive, so the window goes up first. */
  after: number;
  main: { text: string; go(): void };
  keep(): void;
  look(k: number): void;
}

/** The words beside the window: the mouse's account, and who sat where. */
export class Story {
  readonly el: HTMLElement;
  private readonly rows: HTMLElement[];
  private readonly main: HTMLButtonElement;
  private readonly count = h("span", { class: "count" });
  private readonly wait = h("p", { class: "wait", role: "status" });

  constructor(readonly n: NightRecord, you: number, o: Options, mine: boolean) {
    const c = chronicle(n), late = (i: number) => ({ style: `animation-delay:${(o.after + i * 0.55).toFixed(2)}s` });
    this.rows = around(you).map((seat, k) => {
      const s = n.seats[seat], gave = given(n, seat), ate = eaten(n, seat);
      return h("li", { class: mine && k === 0 ? "me" : "", onpointerenter: () => o.look(k), onpointerleave: () => o.look(-1), onclick: () => o.look(k) },
        h("i", { style: `--jewel:${CHAIRS[seat].pane};--glint:${CHAIRS[seat].spoon}` }), h("b", {}, s.name), ` ${s.epithet} `, h("small", {}, `gave ${gave}, ate ${ate}`));
    });
    this.main = h("button", { class: "pane", onclick: o.main.go }, o.main.text, this.count);
    this.el = h("section", { id: "story", "aria-label": "The story of the night" },
      h("div", { class: "page" },
        h("h2", late(0), c.title),
        h("p", { class: "date", ...late(0.5) }, dateOf(n.at)),
        h("div", { class: "tale" }, ...c.lines.map((l, i) => h("p", late(1 + i), l))),
        h("p", { class: "sign", ...late(1.5 + c.lines.length) }, "The Mouse"),
        h("ul", { class: "cast", ...late(2 + c.lines.length) }, ...this.rows),
        h("p", { class: "key", ...late(2.4 + c.lines.length) }, "Every pane is a mouthful somebody gave, in the colour of whoever ate it."),
        h("div", { class: "go", ...late(1) }, this.main, h("button", { class: "pane blue small", onclick: o.keep }, svg('<path d="M12 3v11m-4-4 4 4 4-4M5 17v3h14v-3"/>'), h("span", {}, "Keep", h("span", { class: "long" }, " this window")))),
        this.wait));
  }
  private again = () => {};
  open(parent: HTMLElement, panel: { x: number; y: number; w: number; h: number }, tall: boolean) {
    parent.append(this.el);
    this.fit(panel, tall);
  }
  fit(p: { x: number; y: number; w: number; h: number }, tall: boolean) {
    this.again = () => this.fit(p, tall);
    Object.assign(this.el.style, { left: `${p.x}px`, top: `${p.y}px`, width: `${p.w}px`, height: `${p.h}px` });
    this.el.classList.toggle("tall", tall);
    // Longer than the screen? Then the words scroll and the buttons stay put.
    const { classList: is } = this.el;
    is.remove("over", "slim");
    is.toggle("over", !tall && this.el.scrollHeight > this.el.clientHeight + 1);
    // Still too narrow for two buttons? Then the second one shows only its picture.
    const edge = this.el.getBoundingClientRect().right;
    is.toggle("slim", [...this.el.querySelectorAll(".go .pane")].some((b) => b.getBoundingClientRect().right > edge));
    document.body.classList.toggle("tall-window", tall);
  }
  mark(k: number) {
    this.rows.forEach((r, i) => r.classList.toggle("on", i === k));
  }
  seconds(n: number | null) {
    const was = this.count.textContent;
    this.count.textContent = n === null ? "" : String(n);
    // A button with a number in it is wider than one without.
    if (!was !== (n === null)) this.again();
  }
  waiting(text: string) {
    this.main.disabled = true;
    this.wait.textContent = text;
  }
  close() {
    document.body.classList.remove("tall-window");
    this.el.remove();
  }
}
