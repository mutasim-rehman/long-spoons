import { ease } from "../shared/math.ts";
import { Who } from "../shared/protocol.ts";
import { Sound } from "./audio/sound.ts";
import { type Link, LiveLink, SoloLink } from "./game/link.ts";
import { Supper } from "./game/supper.ts";
import { View } from "./game/view.ts";
import { Renderer } from "./gl/renderer.ts";
import { Door, recall } from "./ui/door.ts";
import { h, keep, note, svg } from "./ui/dom.ts";

const canvas = document.querySelector<HTMLCanvasElement>("#glass")!;
const ui = document.querySelector<HTMLElement>("#ui")!;
const saying = document.querySelector<HTMLElement>("#say")!;

/** News and hints, in words, above the window. */
const says = {
  timer: 0,
  say(title: string, hint = "", seconds = 5) {
    const [news, tip] = saying.children;
    news.textContent = title;
    tip.textContent = hint;
    saying.classList.add("on");
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.hush(), seconds * 1000);
  },
  hush() {
    saying.classList.remove("on");
  },
};

class App {
  private readonly view: View;
  private readonly supper: Supper;
  private readonly sound = new Sound();
  private readonly me = recall();
  private door: Door | null = null;
  private demo: SoloLink | null = null;
  private fade = 1;
  private last = 0;
  private quality = 1;
  private slow = 0;
  /** The table you are at, for finding your way back. */
  private table = "";
  private readonly key = Math.random().toString(36).slice(2) + Date.now().toString(36);
  private code = location.pathname.match(/^\/t\/([a-z0-9]{3,12})$/i)?.[1]?.toLowerCase() ?? "";

  constructor() {
    this.view = new View(new Renderer(canvas));
    this.view.dim = 0;
    this.resize();
    this.supper = new Supper(this.view, this.sound, says, {
      seated: (w) => {
        this.fade = 1;
        this.table = w.code;
      },
      begin: () => {},
      window: () => {},
      bye: (why) => {
        note(why === "asleep" ? "You nodded off, so a villager took your chair." : "That table is full.");
        this.welcome();
      },
    });
    this.listen();
    this.welcome();
    requestAnimationFrame((t) => this.frame(t));
  }

  private resize() {
    const w = innerWidth, h = innerHeight;
    // Very large screens get slightly softer glass rather than a slow game.
    const dpr = Math.max(0.6, Math.min(devicePixelRatio, 2, Math.sqrt(3.4e6 / (w * h))) * this.quality);
    this.view.resize(w, h, dpr, w / h < 0.9 ? 78 : 62, 4);
  }

  private listen() {
    let wait = 0;
    addEventListener("resize", () => {
      clearTimeout(wait);
      wait = window.setTimeout(() => this.resize(), 120);
    });
    const s = this.supper;
    canvas.addEventListener("pointerdown", (e) => {
      canvas.setPointerCapture(e.pointerId);
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      s.pointerDown(e.clientX, e.clientY, e.pointerType !== "mouse");
    });
    canvas.addEventListener("pointermove", (e) => {
      const last = e.getCoalescedEvents?.().at(-1) ?? e;
      s.pointerMove(last.clientX, last.clientY, e.pointerType !== "mouse");
    });
    canvas.addEventListener("pointerup", (e) => s.pointerUp(e.clientX, e.clientY));
    canvas.addEventListener("pointercancel", (e) => s.pointerUp(e.clientX, e.clientY));
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    addEventListener("keydown", (e) => {
      if (e.target instanceof HTMLInputElement || e.repeat || e.metaKey || e.ctrlKey) return;
      if (s.playing && (e.code === "Space" || e.code.startsWith("Arrow"))) e.preventDefault();
      s.key(e.code, true);
    });
    addEventListener("keyup", (e) => s.key(e.code, false));
  }

  private frame(ms: number) {
    const now = ms / 1000, dt = Math.min(0.05, Math.max(0.001, now - this.last));
    this.govern(now - this.last);
    this.last = now;
    const v = this.view, atDoor = this.door ? 1 : 0;
    v.veil = ease(v.veil, atDoor, 4, dt);
    v.titled = ease(v.titled, atDoor, 5, dt);
    v.dim = ease(v.dim, this.fade, 6, dt);
    this.supper.frame(now, dt);
    requestAnimationFrame((t) => this.frame(t));
  }
  /** If frames keep arriving late, draw fewer pixels. */
  private govern(gap: number) {
    if (gap > 0.25) return;
    this.slow = this.slow * 0.985 + (gap > 0.0225 ? 1 : 0) * 0.015;
    if (this.slow > 0.62 && this.quality > 0.55) {
      this.quality *= 0.82;
      this.slow = 0;
      this.resize();
    }
  }

  /* ------------------------------------------------------------------- rooms */

  /** The front door, with a table of villagers eating behind it. */
  private welcome() {
    document.getElementById("tools")?.remove();
    canvas.classList.remove("eating");
    says.hush();
    this.demo = new SoloLink(undefined, true);
    this.supper.connect(this.demo);
    this.supper.world.load(this.demo.host.table.state());
    this.view.sitAt(0);
    this.fade = 1;
    this.door?.close();
    this.door = new Door(this.me, { invited: !!this.code, change: () => this.dress(), sit: (friends) => void this.sit(friends) });
    this.door.open(ui);
    this.dress();
  }
  /** Your chosen guest sits in the chair at the bottom of the window. */
  private dress() {
    const seat = this.demo?.host.table.seats[0];
    if (seat) Object.assign(seat, { name: this.me.name, guest: this.me.guest });
    Object.assign(this.supper.world.faces[0], { name: this.me.name, guest: this.me.guest, who: Who.VILLAGER });
  }

  private async sit(friends: boolean) {
    this.fade = 0;
    const started = performance.now();
    let link: Link;
    const rehearse = new URLSearchParams(location.search).get("rehearse");
    if (rehearse) (link = new SoloLink(Number(new URLSearchParams(location.search).get("seed")) || 5) as Link & SoloLink).rehearse(rehearse.split(","));
    else try {
      const code = this.code || (friends ? Math.random().toString(36).slice(2, 7).padEnd(5, "x") : "");
      link = await LiveLink.open(code ? `/api/table/${code}` : "/api/sit");
    } catch {
      link = new SoloLink();
      note("Nobody else is up. The villagers will eat with you.");
    }
    await new Promise((r) => setTimeout(r, Math.max(0, 260 - (performance.now() - started))));
    this.door?.close();
    this.door = null;
    this.view.veil = this.view.titled = 0;
    const s = this.supper;
    s.lesson = keep.get("taught") ? 4 : 0;
    this.take(link);
    this.demo = null;
    canvas.classList.add("eating");
    this.tools();
  }

  /** Take a chair at the other end of this line. */
  private take(link: Link) {
    this.supper.connect(link);
    link.onLost = () => void this.again();
    link.send({ t: "sit", name: this.me.name, guest: this.me.guest, epithet: keep.get("epithet") ?? "", fresh: !keep.get("taught"), key: this.key });
  }
  /** The line dropped. Phones do this all the time, so quietly try to get the same chair back. */
  private async again() {
    note("Finding your chair again…", 9);
    for (let i = 0; i < 6 && !this.door; i++) {
      try {
        const link = await LiveLink.open(`/api/table/${this.table}`, 4000);
        if (this.door) return link.close();
        this.take(link);
        return note("There you are.", 1.6);
      } catch {
        await new Promise((r) => setTimeout(r, 600 * (i + 1)));
      }
    }
    if (this.door) return;
    note("We lost the table. Here is the door again.");
    this.welcome();
  }

  private tools() {
    document.getElementById("tools")?.remove();
    ui.append(h("div", { id: "tools" },
      h("button", { "aria-label": "Leave the table", title: "Leave the table", onclick: () => this.welcome() }, svg('<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h9"/>'))));
  }

  peek() {
    return { ...this.supper.peek(), door: !!this.door, fps: this.slow, quality: this.quality };
  }
}

function start() {
  try {
    const app = new App();
    Object.assign(window, { longspoons: app });
  } catch (e) {
    console.error(e);
    ui.append(h("p", { class: "plain" }, "This window needs WebGL 2 to let the light through. Please try a newer browser."));
  }
}
// Names are painted onto the glass, so the lettering has to arrive first. Three seconds is long enough to wait.
Promise.race([
  Promise.all([document.fonts.load("780 40px 'Grenze Gotisch Variable'", "Long Spoons"), document.fonts.load("600 23px 'Grenze'", "Maud")]),
  new Promise((r) => setTimeout(r, 3000)),
]).then(start, start);
