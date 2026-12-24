import { ease } from "../shared/math.ts";
import { type NightRecord, Who } from "../shared/protocol.ts";
import { chronicle } from "../shared/chronicle.ts";
import { Sound } from "./audio/sound.ts";
import { type Link, LiveLink, SoloLink } from "./game/link.ts";
import { Fingers } from "./game/fingers.ts";
import { Supper } from "./game/supper.ts";
import { View } from "./game/view.ts";
import type { World } from "./game/world.ts";
import { Pace } from "./gl/pace.ts";
import { Renderer } from "./gl/renderer.ts";
import { picture } from "./rose/picture.ts";
import { RAISING, Rose } from "./rose/rose.ts";
import { planRose, Story } from "./rose/story.ts";
import { Door, recall } from "./ui/door.ts";
import { calm, errand, h, keep, note, svg } from "./ui/dom.ts";
import { Hall } from "./ui/hall.ts";
import { friends } from "./ui/shelf.ts";
import { shareLink, sharePicture } from "./ui/share.ts";

const canvas = document.querySelector<HTMLCanvasElement>("#glass")!;
const ui = document.querySelector<HTMLElement>("#ui")!;
const saying = document.querySelector<HTMLElement>("#say")!;
/** What to remember when the picture is lost for good and the page has to start again. */
interface Rescue { table: string; key: string; at: number; tries: number }
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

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
  /** Where the words are at the moment, so that nothing else is written on top of them. */
  box() {
    if (!saying.classList.contains("on")) return null;
    const lines = [...saying.children].map((p) => {
      const r = document.createRange();
      r.selectNodeContents(p);
      return r.getBoundingClientRect();
    }).filter((r) => r.width);
    return lines.length ? { left: Math.min(...lines.map((r) => r.left)), right: Math.max(...lines.map((r) => r.right)), bottom: Math.max(...lines.map((r) => r.bottom)) } : null;
  },
};

/** The size of the window, or of the smallest one we can draw. Some apps open a page before they have made room for it. */
const room = (): [number, number] => [Math.max(240, innerWidth), Math.max(200, innerHeight)];

class App {
  private readonly view: View;
  private readonly rose: Rose;
  private readonly supper: Supper;
  private readonly sound = new Sound();
  private readonly me = recall();
  private door: Door | null = null;
  private hall: Hall | null = null;
  private demo: SoloLink | null = null;
  /** The words beside a finished window. While this is set, the window has the screen. */
  private story: Story | null = null;
  /** Counts scene changes, so a slow one can tell that it is no longer wanted. */
  private scene = 0;
  private ready = new Set<number>();
  private live = false;
  private fade = 1;
  private leaving = 0;
  private last = 0;
  private pace = new Pace();
  /** The table you are at, for finding your way back. */
  private table = "";
  private key = Math.random().toString(36).slice(2) + Date.now().toString(36);
  private rescue = 0;
  private tries = 0;
  /** A friend's table, if you came by an invitation. */
  private code = "";
  /** You asked for a table of your own, and it is not ready yet. */
  private host = false;
  /** The search for a lost chair: when it ends, and how often we have knocked. */
  private lost: { until: number; knocks: number } | null = null;
  private steady = 0;
  /** What we say while we are looking for a chair. */
  private looking: HTMLElement | null = null;
  private slow = 0;
  /** How many dots there are to a pixel, when the picture was last painted. */
  private ratio = 0;

  constructor() {
    const R = new Renderer(canvas);
    R.onLost = () => this.blackout();
    R.onRestore = () => {
      clearTimeout(this.rescue);
      canvas.classList.remove("out");
      this.resize();
    };
    this.view = new View(R);
    this.rose = new Rose(R);
    this.rose.onPane = (k, along) => this.sound.pane(k, along);
    this.rose.onSun = () => this.sound.sunrise(this.rose.fedSun);
    this.view.dim = 0;
    this.view.veil = this.view.titled = 1;
    const before = errand.fetch<Rescue>(), rescued = before && Date.now() - before.at < 60_000 ? before : null;
    if (rescued) Object.assign(this, { key: rescued.key, tries: rescued.tries, pace: new Pace(0.7) });
    this.resize();
    this.supper = new Supper(this.view, this.sound, says, {
      seated: (w) => {
        this.lower();
        this.fade = 1;
        this.table = w.code;
        this.seek(false);
        if (this.lost) note("There you are.", 1.6);
        else if (this.host) note("Your table is ready. Use the top button to invite people.", 6);
        this.host = false;
        // A line that breaks again within seconds is still the same trouble, so keep counting.
        clearTimeout(this.steady);
        this.steady = window.setTimeout(() => { this.lost = null; }, 10_000);
      },
      begin: () => { if (!this.door) void this.back(); },
      window: (n, w) => {
        if (this.door || this.hall) this.demo?.host.table.begin();
        else void this.raise(n, w);
      },
      ready: (seat) => {
        this.ready.add(seat);
        this.nudge();
      },
      thanks: (from, to) => {
        const a = this.rose.seats.indexOf(from), b = this.rose.seats.indexOf(to);
        if (this.story && a >= 0 && b >= 0) this.rose.heart(a, b);
        this.sound.heart(to === this.supper.world.you);
      },
      friend: (id) => friends.add(id),
      bye: (why) => {
        const news = why === "asleep" ? "You nodded off, so a villager took your chair." : "That table is full.";
        note(news, why === "asleep" ? 1e5 : 3.2);
        this.go("/");
        if (why !== "asleep") return;
        // Whoever this is for is not looking. Leave it up until they are back.
        const back = new AbortController();
        for (const e of ["pointermove", "pointerdown", "keydown"]) addEventListener(e, () => { back.abort(); note(news, 4); }, { signal: back.signal });
      },
    });
    this.listen();
    this.route();
    if (rescued?.table && this.door) {
      this.code = rescued.table;
      void this.sit(false);
    }
    requestAnimationFrame((t) => this.frame(t));
  }

  /** The browser took the picture away. If it is not given back in a few seconds, start again, more modestly, in the same chair. */
  private blackout() {
    canvas.classList.add("out");
    clearTimeout(this.rescue);
    this.rescue = window.setTimeout(() => {
      if (this.tries > 1) return void ui.replaceChildren(h("p", { class: "plain" }, "This device has run out of room for the picture. Close a few other tabs, then load this page again."));
      errand.leave({ table: this.live && this.supper.playing ? this.table : "", key: this.key, at: Date.now(), tries: this.tries + 1 } satisfies Rescue);
      location.reload();
    }, 3500);
  }

  /* ------------------------------------------------------------------ places */

  /** The address says where you are: the door, a friend's table, the hall, or one window in it. */
  private route() {
    const path = location.pathname, one = path.match(/^\/w\/([a-z0-9]{6,12})\/?$/), to = path.match(/^\/t\/([a-z0-9-]{3,16})\/?$/i);
    this.code = to?.[1].toLowerCase() ?? "";
    if (one) void this.visit(one[1]);
    else if (/^\/hall\/?$/.test(path)) this.browse();
    else this.welcome();
  }
  private go(path: string) {
    if (path !== location.pathname) history.pushState(null, "", path);
    this.route();
  }
  private clear() {
    this.scene++;
    this.lower();
    says.hush();
    canvas.classList.remove("eating");
    this.door?.close();
    this.hall?.close();
    this.door = this.hall = null;
    this.lost = null;
    this.seek(false);
    this.leaving = 0;
    this.fade = 1;
    document.getElementById("tools")?.remove();
  }

  /** The front door, with a table of villagers eating behind it. */
  private welcome() {
    this.clear();
    document.title = "Long Spoons";
    this.demo = new SoloLink(undefined, true);
    this.supper.connect(this.demo);
    this.supper.world.load(this.demo.host.table.state());
    this.view.sitAt(0);
    const door = (this.door = new Door(this.me, { invited: !!this.code, change: () => this.dress(), sit: (friends) => void this.sit(friends), hall: () => this.go("/hall") }));
    door.open(ui);
    this.dress();
    this.tools(false);
    void fetch("/api/door").then((r) => r.json()).then((d: { eating: number; windows: number }) => door.tell(d.eating, d.windows)).catch(() => door.tell(0, 0));
  }
  /** Your chosen guest sits in the chair at the bottom of the window. */
  private dress() {
    const table = this.demo?.host.table;
    if (table) {
      Object.assign(table.seats[0], { name: this.me.name, guest: this.me.guest });
      table.makeWay(0);
    }
    Object.assign(this.supper.world.faces[0], { name: this.me.name, guest: this.me.guest, who: Who.VILLAGER });
  }

  private browse() {
    this.clear();
    document.title = "The hall of windows · Long Spoons";
    this.supper.disconnect();
    this.hall = new Hall({ open: (id) => this.go(`/w/${id}`), home: () => this.go("/") });
    this.hall.open(ui);
  }
  /** One finished window, on its own page. */
  private async visit(id: string) {
    this.clear();
    const scene = this.scene;
    this.fade = 0;
    this.supper.disconnect();
    try {
      const r = await fetch(`/api/window/${id}`);
      if (!r.ok) throw new Error("gone");
      const n = (await r.json()) as NightRecord;
      if (scene !== this.scene) return;
      document.title = `${chronicle(n).title} · Long Spoons`;
      this.show(n, 0, false, { text: "Sit down to supper", go: () => this.go("/") });
      this.tools(false);
    } catch {
      if (scene !== this.scene) return;
      note("That window could not be found.", 4);
      this.go("/hall");
    }
  }

  /* ------------------------------------------------------------------- table */

  private async sit(friends: boolean) {
    const scene = this.scene, ask = new URLSearchParams(location.search), rehearse = ask.get("rehearse");
    this.sound.wake(true);
    this.fade = 0;
    // First the lights go out. Then the band can start without anybody seeing the page stand still.
    const dark = wait(260).then(() => { if (scene === this.scene) this.sound.wake(); });
    this.table = "";
    this.host = friends && !rehearse;
    this.seek(true);
    let link: Link;
    if (rehearse) (link = new SoloLink(Number(ask.get("seed")) || 5) as Link & SoloLink).rehearse(rehearse.split(","));
    else try {
      const code = this.code || (friends ? Math.random().toString(36).slice(2, 7).padEnd(5, "x") : "");
      link = await LiveLink.open(code ? `/api/table/${code}` : "/api/sit");
      if (code) history.replaceState(null, "", `/t/${code}`);
    } catch {
      link = this.alone();
    }
    await dark;
    if (scene !== this.scene) return link.close();
    this.clear();
    this.fade = 0;
    this.view.veil = this.view.titled = 0;
    this.supper.lesson = keep.get("taught") ? 4 : 0;
    this.seek(true);
    this.take(link);
    this.demo = null;
    canvas.classList.add("eating");
    this.tools(true);
  }
  /** Say that we are looking for a chair, but only if it takes a while. */
  private seek(on: boolean) {
    clearTimeout(this.slow);
    this.looking?.remove();
    this.looking = null;
    if (on) this.slow = window.setTimeout(() => { this.looking = note("Looking for a free chair…", 90); }, 1200);
  }
  /** No line to the tables. Some offices and hotels block it, and so does a day with too many guests. The villagers still come. */
  private alone() {
    this.seek(false);
    const why = this.code ? "We can't reach your friend's table." : this.host ? "We can't open a table for friends right now." : "We can't reach the other tables right now.";
    note(`${why} The villagers will eat with you.${this.code ? " To try again, reload the page." : ""}`, this.code || this.host ? 8 : 5);
    // Nobody should pass on an address that leads to a table without you.
    if (this.host) history.replaceState(null, "", "/");
    this.host = false;
    return new SoloLink();
  }

  /** Take a chair at the other end of this line. */
  private take(link: Link) {
    this.live = link.live;
    this.supper.connect(link);
    link.onLost = () => void this.again();
    link.send({ t: "sit", name: this.me.name, guest: this.me.guest, epithet: keep.get("epithet") ?? "", fresh: !keep.get("taught"), key: this.key });
  }
  /** The line dropped. Phones do this all the time, so quietly try to get the same chair back. */
  private async again() {
    const scene = this.scene;
    clearTimeout(this.steady);
    if (!this.table) {
      // We never had a chair. The line opens here, but nothing comes through it.
      this.take(this.alone());
      return this.tools(true);
    }
    const lost = (this.lost ??= { until: performance.now() + 60_000, knocks: 0 });
    this.seek(false);
    this.looking = note("Finding your chair again…", 90);
    while (performance.now() < lost.until) {
      // At once, and then with more and more patience. A table in trouble is not helped by a crowd at the door.
      await wait(Math.min(4000, 500 * lost.knocks++));
      if (scene !== this.scene) return;
      const link = await LiveLink.open(`/api/table/${this.table}`, 4000).catch(() => null);
      if (scene !== this.scene) return link?.close();
      if (link) return this.take(link);
    }
    note("We lost the table. Here is the door again.");
    this.go("/");
  }

  /* ------------------------------------------------------------------ window */

  /** The night is over. The lights go down, and everyone walks over to the window they made. */
  private async raise(n: NightRecord, w: World) {
    const scene = this.scene, you = w.you;
    keep.set("epithet", n.seats[you]?.epithet ?? "");
    this.ready.clear();
    says.hush();
    canvas.classList.remove("eating");
    this.sound.curtain();
    this.leaving = 1;
    await wait(620);
    if (scene !== this.scene || w.phase !== "window") return void (this.leaving = 0);
    this.show(n, you, true, { text: "Another night", go: () => { this.supper.ready(); this.ready.add(you); this.nudge(); } });
  }
  private show(n: NightRecord, you: number, mine: boolean, main: { text: string; go(): void }) {
    const { plan, panel, tall } = planRose(...room());
    this.story?.close();
    this.story = new Story(n, you, { after: calm.matches ? 0.4 : RAISING + 0.3, main, keep: () => void this.keepsake(n, you, mine), look: (k) => this.look(k) }, mine);
    this.rose.hang(n, plan, you, { done: calm.matches, ...(mine && !calm.matches && { from: (seat: number) => this.view.portrait(seat) }) });
    this.story.open(ui, panel, tall);
    this.fade = 1;
    this.leaving = 0;
    this.view.away = 0;
  }
  private look(k: number) {
    this.rose.focus = k;
    this.story?.mark(k);
  }
  /** Say who we are still waiting for. */
  private nudge() {
    const w = this.supper.world;
    if (!this.story || !this.ready.has(w.you)) return;
    const late = w.faces.filter((f, i) => f.who === Who.PERSON && !this.ready.has(i)).map((f) => f.name);
    this.story.waiting(late.length ? `Waiting for ${late.length > 1 ? `${late.slice(0, -1).join(", ")} and ` : ""}${late.at(-1)}.` : "");
  }
  /** Put the window away and make the table ready to be drawn again. */
  private lower() {
    if (!this.story) return;
    this.story.close();
    this.story = null;
    const { R } = this.view;
    R.scene = 0;
    R.build.fill(3);
    this.view.rebuild();
    this.view.dawn = this.view.gloom = 0;
  }
  /** The next night. */
  private async back() {
    const scene = this.scene;
    if (this.story) {
      this.fade = 0;
      await wait(340);
      if (scene !== this.scene) return;
      this.lower();
    }
    this.leaving = 0;
    this.fade = 1;
    canvas.classList.add("eating");
  }
  private async keepsake(n: NightRecord, you: number, mine: boolean) {
    const saved = !mine || this.live;
    try {
      const c = chronicle(n);
      await sharePicture(await picture(n, you), c.title.toLowerCase().replace(/[^a-z]+/g, "-"), saved ? `${location.origin}/w/${n.id}` : null, `${c.title}. ${c.lines[1]}`);
    } catch (e) {
      console.error(e);
      note("The picture did not come out. Please try again.");
    }
  }

  /* ----------------------------------------------------------------- buttons */

  private tools(seated: boolean) {
    document.getElementById("tools")?.remove();
    const loud = () => svg(this.sound.quiet ? '<path d="M4 9v6h4l5 4V5L8 9H4M17 9l5 6M22 9l-5 6"/>' : '<path d="M4 9v6h4l5 4V5L8 9H4M16.5 8.5a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12"/>');
    const sound = h("button", {
      "aria-label": "Sound", title: "Sound", ariaPressed: String(!this.sound.quiet),
      onclick: () => {
        this.sound.hush(!this.sound.quiet);
        sound.replaceChildren(loud());
        sound.ariaPressed = String(!this.sound.quiet);
      },
    }, loud());
    ui.append(h("div", { id: "tools" },
      seated && this.live && h("button", { "aria-label": "Invite somebody", title: "Invite somebody", onclick: () => void this.invite() }, svg('<path d="M10 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8M3 20c.6-4 3.4-6 7-6 1.5 0 2.8.4 4 1M18 13v7M14.5 16.5h7"/>')),
      sound,
      seated && h("button", { "aria-label": "Leave the table", title: "Leave the table", onclick: () => this.go("/") }, svg('<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h9"/>'))));
  }
  private invite() {
    return shareLink(`${location.origin}/t/${this.table}`, "Come and eat with me. The spoons are too long.", "Link copied. Send it to somebody hungry.");
  }

  /* ------------------------------------------------------------------- frame */

  /** Has the window really changed? Not if a keyboard squeezes the page while somebody types. Then the picture stays, and the keyboard covers part of it. */
  private changed() {
    const { L } = this.view, [w, h] = room(), typing = document.activeElement instanceof HTMLInputElement && w === L.w && h < L.h;
    const fresh = !typing && (w !== L.w || h !== L.h || devicePixelRatio !== this.ratio);
    if (!fresh) canvas.style.height = innerHeight < L.h ? `${L.h}px` : "";
    return fresh;
  }
  private resize() {
    const [w, h] = room();
    this.ratio = devicePixelRatio;
    canvas.style.height = innerHeight < h ? `${h}px` : "";
    // Very large screens get slightly softer glass rather than a slow game.
    const dpr = Math.max(0.3, Math.min(devicePixelRatio, 2, Math.sqrt(3.4e6 / (w * h))) * this.pace.quality);
    const pad = getComputedStyle(ui), [bottom, left, right] = [pad.paddingBottom, pad.paddingLeft, pad.paddingRight].map((p) => parseFloat(p) || 0);
    const fit = () => this.view.resize(w, h, dpr, w / h < 0.9 ? 78 : 62, 14 + bottom, 66 + Math.max(left, right));
    // The first time, nobody is at the table yet.
    if (this.supper) this.supper.reshape(fit);
    else fit();
    document.body.classList.toggle("strip", this.view.L.strip);
    document.body.style.setProperty("--words", `${Math.round(this.view.L.words)}px`);
    if (!this.story) return;
    const { plan, panel, tall } = planRose(w, h);
    this.rose.move(plan);
    this.story.fit(panel, tall);
  }

  private listen() {
    let soon = 0;
    addEventListener("resize", () => {
      clearTimeout(soon);
      soon = window.setTimeout(() => {
        if (!this.changed()) return;
        this.pace.again();
        this.resize();
      }, 120);
    });
    addEventListener("popstate", () => this.route());
    const s = this.supper, fingers = new Fingers(s);
    canvas.addEventListener("pointerdown", (e) => {
      this.sound.wake();
      canvas.setPointerCapture(e.pointerId);
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      if (this.story) return this.touchWindow(e.clientX, e.clientY);
      if (e.pointerType === "mouse") s.pointerDown(e.clientX, e.clientY, false);
      else fingers.press(e.pointerId, e.clientX, e.clientY, e.timeStamp);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (this.story) {
        if (e.pointerType === "mouse") this.look(this.rose.hit(e.clientX, e.clientY));
        return;
      }
      const { clientX: x, clientY: y } = e.getCoalescedEvents?.().at(-1) ?? e;
      if (e.pointerType === "mouse") s.pointerMove(x, y, false);
      else fingers.move(e.pointerId, x, y);
    });
    const lift = (e: PointerEvent) => {
      const meant = e.type === "pointerup";
      if (e.pointerType === "mouse") s.pointerUp(e.clientX, e.clientY, meant);
      else fingers.lift(e.pointerId, e.clientX, e.clientY, e.timeStamp, meant);
    };
    canvas.addEventListener("pointerup", lift);
    canvas.addEventListener("pointercancel", lift);
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    // Tap, then press again and drag: an iPhone takes that for a wish to see things larger, and brings up its magnifying glass.
    canvas.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
    addEventListener("keydown", (e) => {
      // Not while somebody types their name. The page would stand still after the first letter.
      if (e.target instanceof HTMLInputElement || e.repeat || e.metaKey || e.ctrlKey) return;
      this.sound.wake();
      if (this.story) return;
      if (s.playing && (e.code === "Space" || e.code.startsWith("Arrow"))) e.preventDefault();
      s.key(e.code, true);
    });
    addEventListener("keyup", (e) => s.key(e.code, false));
  }
  /** Tap somebody in the finished window to see what they gave, and to send them a heart. */
  private touchWindow(x: number, y: number) {
    const k = this.rose.hit(x, y);
    this.look(k === this.rose.focus && matchMedia("(pointer: coarse)").matches ? -1 : k);
    if (k > 0) this.supper.thank(this.rose.seats[k]);
  }

  private frame(ms: number) {
    // Asked for first, so that one bad frame can never be the last one.
    requestAnimationFrame((t) => this.frame(t));
    const now = ms / 1000, dt = Math.min(0.05, Math.max(0.001, now - this.last));
    if (this.pace.frame(now - this.last)) this.resize();
    this.last = now;
    const v = this.view, atDoor = this.door ? 1 : 0;
    v.veil = ease(v.veil, atDoor, 4, dt);
    v.titled = ease(v.titled, atDoor, 5, dt);
    v.dim = this.rose.fade = ease(v.dim, this.fade, this.fade ? 6 : 11, dt);
    v.away = ease(v.away, this.leaving, 6, dt);
    this.supper.frame(now, dt, !this.story && !this.hall);
    if (this.story) {
      const w = this.supper.world;
      this.rose.draw(dt, now);
      if (w.phase === "window") this.story.seconds(Math.max(0, Math.ceil(w.until - w.clock)));
    }
  }
  peek() {
    return { ...this.supper.peek(), door: !!this.door, story: !!this.story, quality: this.pace.quality, late: this.pace.lateness };
  }
}

function start() {
  try {
    const app = new App();
    Object.assign(window, { longspoons: app });
  } catch (e) {
    console.error(e);
    ui.append(h("p", { class: "plain" }, "The light won't come through. Close a few other tabs and load this page again. If that doesn't help, please try a newer browser."));
  }
}
// Names are painted onto the glass, so the lettering has to arrive first. Three seconds is long enough to wait.
Promise.race([
  Promise.all([document.fonts.load("780 40px 'Grenze Gotisch Variable'", "Long Spoons"), document.fonts.load("600 23px 'Grenze'", "Maud"), document.fonts.load("400 23px 'Grenze'", "Maud")]),
  wait(3000),
]).then(start, start);
