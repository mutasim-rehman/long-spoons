import { FOODS, NONE } from "../../shared/foods.ts";
import { clamp, ease, smooth } from "../../shared/math.ts";
import { type Msg, type NightRecord, Who } from "../../shared/protocol.ts";
import { STRANGERS, type StrangerId } from "../../shared/strangers.ts";
import { gust, mouthOf, SEATS, STRANGER } from "../../shared/table.ts";
import type { Sound } from "../audio/sound.ts";
import { Effects } from "./fx.ts";
import type { Link } from "./link.ts";
import { Spoon, SURE } from "./spoon.ts";
import type { Hand, View } from "./view.ts";
import { type Refusal, World } from "./world.ts";

export interface Says {
  /** Put words over the window. `title` is the news, `hint` is what to do about it. */
  say(title: string, hint?: string, seconds?: number): void;
  hush(): void;
  /** Where the words are on the screen, if there are any. */
  box(): { left: number; right: number; bottom: number } | null;
}
export interface Events {
  seated(w: World): void;
  window(r: NightRecord, w: World): void;
  begin(w: World): void;
  ready(seat: number, until: number): void;
  /** Somebody sent a heart while the window was up. */
  thanks(from: number, to: number): void;
  bye(why: "asleep" | "old" | "full"): void;
  /** You helped to fill a visitor up. Returns how many different ones that makes, or 0 if this one is an old friend. */
  friend(id: StrangerId): number;
}

const NO: Partial<Record<Refusal, string>> = { stuffed: "Full!", king: "King first!", wrong: "Not that." };
/** How close, in guest-pane radii, counts as in the mouth. */
const BITE = 0.6;

/** Something the spoon goes and does by itself. Feeding your own chair means trying to eat. */
type Errand = { dish: number } | { seat: number };

/** One person at one table: turns hand movements into deeds, and news from the table into a show. */
export class Supper {
  world = new World(0.1);
  readonly fx: Effects;
  readonly spoon = new Spoon();
  food = NONE;
  private bites = 0;
  private link: Link | null = null;
  private readonly hand: Hand = { x: 0, y: 0, food: NONE, qx: 0, qy: 0, strain: 0 };

  /**
   * `from`: the plate a finger came down on. `on`: the same, until the spoon has been there.
   * `rx`, `ry`, `rest`: where a finger has been resting, and since when.
   * `trail`: the spoon is somewhere else, with food on it, and is walking to the finger. If it leapt, the food would fly off.
   * `fetch`: until when a finger on your own face is excused, because it has just taken something from the nearest plate.
   */
  private pointer = { x: 0, y: 0, x0: 0, y0: 0, at: 0, down: false, drag: false, touch: false, seen: false, lift: 0, from: -1, on: -1, rx: 0, ry: 0, rest: 0, trail: false, fetch: 0 };
  private keys = new Set<string>();
  private keyAim = { x: 0, y: 0, on: false };
  /** What the spoon is walking to by itself, and where it will take the food after that. */
  private errand: Errand | null = null;
  private next: Errand | null = null;
  private selfTry = 0;
  private dwell = 0; private scoopFor = 0; private lastSent = 0; private sent = { x: 9, y: 9, food: -1 };
  private saidNo = -1; private lateFor: { at: number; fn: () => void }[] = [];
  private now = 0;
  private snore = 0;
  /** How far apart each pair of spoons was a moment ago, to hear them touch. */
  private readonly gaps = Array<number>(SEATS * SEATS).fill(0);
  private readonly mouths = Array.from({ length: 7 }, () => ({ full: 0, open: 0, here: false, guest: false }));
  /** The one lesson. 0 pick up, 1 try to eat, 2 feed someone, 3 be fed, 4 done. */
  lesson = 4;
  private lessonAt = 0;
  private lastFeeder = -1;
  /** You have given this visitor something. */
  private helped = false;

  constructor(readonly view: View, private readonly sound: Sound, private readonly words: Says, private readonly on: Events) {
    this.fx = new Effects(view);
    this.fx.news = () => words.box();
    this.fx.onMunch = () => sound.nibble();
    view.under = () => this.fx.low(this.world);
    view.over = () => this.fx.high();
  }

  get playing() {
    return this.world.you >= 0 && this.link !== null;
  }
  private get eating() {
    return this.playing && this.world.phase === "supper";
  }

  /** Sit at a table. The old one, if any, is left behind. */
  connect(link: Link, delay = link.live ? 0.13 : 0.09) {
    this.link?.close();
    this.link = link;
    this.world = new World(delay);
    this.lateFor = [];
    this.fx.clear();
    this.empty();
    link.onMsg = (m) => this.hear(m);
    link.onTick = (t) => this.world.tick(t, this.now);
  }
  disconnect() {
    this.link?.close();
    this.link = null;
  }

  /* ------------------------------------------------------------------ frame */

  /** `show` is false while something else, such as the finished window, has the screen. */
  frame(now: number, dt: number, show = true) {
    this.now = now;
    this.link?.step(dt);
    const w = this.world;
    w.step(now, dt);
    while (this.lateFor.length && this.lateFor[0].at <= now) this.lateFor.shift()!.fn();
    const active = this.eating;
    if (active) this.play(dt);
    else this.hand.strain = 0;
    this.fx.step(dt);
    if (w.stranger === "wind" && !w.sated) {
      const g = this.gale();
      const power = Math.hypot(g.x, g.y) / 0.2;
      if (Math.random() < dt * 34 * power) this.fx.gust(g.x, g.y, Math.min(1, power));
    }
    if ((this.snore -= dt) < 0) {
      this.snore = 1.5;
      w.faces.forEach((f, i) => {
        if (f.dozing || (i === STRANGER && w.sated && f.who && f.guest !== "sun")) {
          const m = this.view.mouth(i, f.guest);
          this.fx.snore(m.x + this.view.L.pane * 0.5, m.y - this.view.L.pane * 0.8);
        }
      });
    }
    for (let k = 0; k < 7; k++) {
      const i = this.view.turn.seatAt(k), f = w.faces[i], m = this.mouths[k];
      m.full = f.full;
      m.open = this.view.actors[i].open;
      m.here = f.who !== Who.EMPTY;
      m.guest = i === STRANGER;
    }
    this.sound.mood(this.link ? w : null, active, this.mouths);
    this.fx.seated = w.stranger === "mouse";
    if (show) this.view.draw(w, active ? this.hand : null, dt, now);
    if (active) this.clinks(dt);
  }

  /** Spoons that meet at speed go "tink", as long as a real person is holding one of them. */
  private clinks(dt: number) {
    const { view: v, world: w } = this, touch = 46 * v.fs;
    for (let i = 1; i < STRANGER; i++) for (let j = 0; j < i; j++) {
      const a = v.tips[i], b = v.tips[j], k = i * SEATS + j, was = this.gaps[k], d = Math.hypot(a.x - b.x, a.y - b.y);
      this.gaps[k] = d;
      if (d >= touch || was < touch || (w.faces[i].who !== Who.PERSON && w.faces[j].who !== Who.PERSON)) continue;
      const hard = clamp(((was - d) / dt / v.L.unit - 0.5) / 3);
      if (hard <= 0) continue;
      const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
      this.fx.spark(x, y, 3 + Math.round(hard * 5));
      this.sound.clink((x / v.L.w - 0.5) * 1.3, hard);
    }
  }

  private later(seconds: number, fn: () => void) {
    this.lateFor.push({ at: this.now + seconds, fn });
    this.lateFor.sort((a, b) => a.at - b.at);
  }

  /** The window gets a new shape, for instance because somebody turns their phone. The spoon keeps its place at the table, not on the glass. */
  reshape(change: () => void) {
    const { view: v, world: w, spoon } = this, { L } = v;
    if (!L || w.you < 0) return change();
    const at = v.untip(w, spoon.x * L.unit, spoon.y * L.unit);
    change();
    if (v.L.w === L.w && v.L.h === L.h) return;
    const p = v.tip(w, at.x, at.y);
    spoon.place(p.x / v.L.unit, p.y / v.L.unit);
    Object.assign(this.keyAim, p);
  }

  /** The wind on this screen, in table units. */
  private gale() {
    const w = this.world, on = w.stranger === "wind" && !w.sated;
    if (!on) return { x: 0, y: 0 };
    const g = gust(w.clock, 0.2 * (1 - 0.45 * w.faces[STRANGER].full));
    return this.view.turn.toView(g.x, g.y);
  }

  private play(dt: number) {
    const { view, world: w, spoon, hand, pointer: p } = this, { L } = view, u = L.unit, me = w.faces[w.you];
    const mine = view.mouth(w.you, me.guest), home = { x: L.seats[0].x, y: L.seats[0].y + 10 * view.s };

    // Hold still for a moment and a touch becomes a drag.
    if (p.down && p.touch && !p.drag && this.now - p.at > 0.2) p.drag = true;

    // Where the hand wants the spoon to be.
    let tx = spoon.tx * u, ty = spoon.ty * u, trying = false;
    this.steerWithKeys(dt);
    const wish = p.touch && p.down && p.drag ? this.wish() : null;
    if (wish) {
      this.errand = wish;
      Object.assign(p, { lift: 0, trail: true });
    } else if (this.keyAim.on) [tx, ty] = [this.keyAim.x, this.keyAim.y];
    else if (p.seen && (!p.touch || (p.down && p.drag))) {
      p.lift = ease(p.lift, p.touch ? 1 : 0, 12, dt);
      const dx = p.x - home.x, dy = p.y - (home.y + L.pane), d = Math.hypot(dx, dy) || 1, off = p.lift * 60;
      tx = p.x + (dx / d) * off * 0.6;
      ty = p.y + Math.min(0, dy / d) * off - off * 0.2;
      this.errand = this.next = null;
    }
    tx = clamp(tx, 6, L.w - 6);
    ty = clamp(ty, 6, L.h - 6);
    if (this.selfTry > 0) {
      this.selfTry -= dt;
      [tx, ty] = [mine.x, mine.y - 2];
    }

    // The whole game: you can never quite reach your own mouth.
    const wall = L.pane * 1.46, dx = tx - home.x, dy = ty - home.y, d = Math.hypot(dx, dy);
    const own = (x: number, y: number, r: number) => Math.hypot(x - mine.x, y - mine.y) < L.pane * r;
    // Under a finger the spoon floats a little higher, so that you can see it. On a phone that alone would keep it from
    // your mouth, and nobody would ever tell you why. So a finger resting on your own face counts as trying, too.
    const face = p.touch && p.drag && own(p.x, p.y, 0.85);
    if (!face) p.fetch = 0;
    trying = this.food !== NONE && (this.selfTry > 0 || ((p.down || !p.touch || this.keyAim.on) && !p.trail && (own(tx, ty, 0.95) || (face && (p.fetch < this.now || d < wall)))));
    if (d < wall) {
      const a = clamp(Math.atan2(dx, -dy), -1.75, 1.75);
      tx = home.x + Math.sin(a) * wall;
      ty = home.y - Math.cos(a) * wall;
    }
    this.strain(trying, dt);

    if (this.errand) {
      // The Mouse is served on the tablecloth, just in front of him.
      const e = this.errand, tip = "seat" in e && e.seat === STRANGER && w.mouseWaits, m = mouthOf(STRANGER);
      const goal = "dish" in e ? view.dish(e.dish, w.spin) : tip ? view.place(m.x * 0.6, m.y * 0.6) : view.mouth(e.seat, w.faces[e.seat].guest);
      spoon.walk(goal.x / u, goal.y / u);
      if (tip && this.food !== NONE && Math.hypot(spoon.x - goal.x / u, spoon.y - goal.y / u) < 0.1) this.lose();
      else if ("dish" in e && w.dishes[e.dish] === this.food) this.fetched();
    } else if (p.trail && p.drag) {
      // Walk back to the finger, so that nothing falls off on the way.
      spoon.walk(tx / u, ty / u);
      if (Math.hypot(spoon.tx - tx / u, spoon.ty - ty / u) < 0.1) p.trail = false;
    } else if (!spoon.goal || p.drag || !p.touch || this.keyAim.on || this.selfTry > 0) spoon.aim(tx / u, ty / u);

    const reach = Math.hypot(spoon.x * u - home.x, spoon.y * u - home.y) / (Math.hypot(L.w, L.h) * 0.62);
    // With the Mouse at the table nothing wants to stay on a spoon, not even honey.
    // Until you have fed somebody for the first time nothing falls at all. One new thing at a time.
    const slip = this.food === NONE ? -1 : this.lesson < 3 ? Math.min(SURE, FOODS[this.food].slip) : w.mouseWaits ? 0.8 + FOODS[this.food].slip : FOODS[this.food].slip;
    const fell = spoon.step(dt, clamp(reach), slip, smooth(0.24, 0.02, me.full), this.gale(), this.now);
    // The real tip obeys the same wall as the target.
    const rx = spoon.x * u - home.x, ry = spoon.y * u - home.y, rd = Math.hypot(rx, ry);
    if (rd < wall * 0.97 && rd > 1) {
      spoon.x = (home.x + (rx / rd) * wall * 0.97) / u;
      spoon.y = (home.y + (ry / rd) * wall * 0.97) / u;
      spoon.vx *= 0.7; spoon.vy *= 0.7;
    }
    const jig = hand.strain * 2.4;
    hand.x = spoon.x * u + Math.sin(this.now * 47) * jig;
    hand.y = spoon.y * u + Math.cos(this.now * 41) * jig;
    hand.qx = spoon.qx * u;
    hand.qy = spoon.qy * u;

    if (this.food !== NONE && (fell || (w.mouseWaits && view.actors[w.you].wiggle.see(hand.x / u, hand.y / u, this.now)))) this.lose();
    if (this.food === NONE || this.scoopFor > 0 || this.fetching()) this.scoop(dt);
    else if (this.nearDish(0.15) >= 0 && spoon.speed < 0.5) this.scoop(dt);
    if (this.food !== NONE) this.offer(dt);
    hand.food = this.food;
    this.report();
  }

  private steerWithKeys(dt: number) {
    const k = this.keys, L = this.view.L, x = +(k.has("ArrowRight") || k.has("KeyD")) - +(k.has("ArrowLeft") || k.has("KeyA")), y = +(k.has("ArrowDown") || k.has("KeyS")) - +(k.has("ArrowUp") || k.has("KeyW"));
    if (!x && !y) return;
    if (!this.keyAim.on) this.keyAim = { x: this.hand.x, y: this.hand.y, on: true };
    const v = (L.unit * 1.75 * dt) / Math.hypot(x, y);
    this.keyAim.x = clamp(this.keyAim.x + x * v, 10, L.w - 10);
    this.keyAim.y = clamp(this.keyAim.y + y * v, 10, L.h - 10);
    this.errand = this.next = null;
  }

  private strain(trying: boolean, dt: number) {
    const h = this.hand, was = h.strain;
    h.strain = trying ? Math.min(1, h.strain + dt * 1.7) : Math.max(0, h.strain - dt * 3);
    if (was < 0.42 && h.strain >= 0.42) {
      const p = this.view.L.seats[0];
      this.fx.say("Too long!", p.x, p.y - this.view.L.pane * 1.75, { size: 1.15, life: 1.5 });
      this.sound.tooLong();
      if (this.lesson <= 2) this.teach(2);
    }
  }

  private nearDish(reach: number): number {
    const { view, world: w, spoon } = this, u = view.L.unit;
    let best = -1, near = Math.max(reach, 24 / u);
    for (let i = 0; i < w.dishes.length; i++) {
      const p = view.dish(i, w.spin), d = Math.hypot(p.x / u - spoon.x, p.y / u - spoon.y);
      if (d < near) [near, best] = [d, i];
    }
    return best;
  }

  private scoop(dt: number) {
    const i = this.nearDish(0.2), sent = this.fetching(), empty = this.food === NONE, sure = empty || !!sent;
    // A spoon that was sent to one plate takes nothing from the others on its way.
    if (i < 0 || (sent && i !== sent.dish) || this.spoon.speed > (sure ? 1.5 : 0.5) || (!empty && this.world.dishes[i] === this.food)) {
      this.scoopFor = 0;
      return;
    }
    this.scoopFor += dt;
    if (this.scoopFor < (sure ? 0.09 : 0.45)) return;
    this.scoopFor = 0;
    this.food = this.world.dishes[i];
    this.bites = FOODS[this.food].bites ?? 1;
    this.fetched();
    this.saidNo = -1;
    this.view.nudge(i);
    this.sound.scoop(this.food);
    const p = this.pointer;
    if (p.on < 0) p.fetch = this.lesson < 3 ? this.now + 1.5 : Infinity;
    p.on = -1;
    if (this.lesson === 0) this.teach(1);
  }

  /** Is there a mouth here, and is it open? */
  private offer(dt: number) {
    const { view, world: w, hand } = this, pane = view.L.pane;
    let at = -1, near = 1.15;
    w.faces.forEach((f, i) => {
      if (i === w.you || !f.who) return;
      const m = view.mouth(i, f.guest), d = Math.hypot(m.x - hand.x, m.y - hand.y) / pane;
      if (d < near) [near, at] = [d, i];
    });
    if (at < 0) {
      this.saidNo = -1;
      this.dwell = 0;
      return;
    }
    const f = w.faces[at], waved = this.view.actors[w.you].wiggle.see(hand.x / view.L.unit, hand.y / view.L.unit, this.now), why = w.refusal(at, this.food, waved);
    if (why) {
      this.dwell = 0;
      // No need to tell somebody to drop it if they are on their way to do so.
      if (this.saidNo === at || near > 0.85 || (this.errand && f.guest === "mouse")) return;
      this.saidNo = at;
      const line = why === "shut" && f.guest === "baby" ? "Wiggle it!" : why === "shut" && f.guest === "mouse" ? "Drop it!" : NO[why];
      if (!line) return;
      const m = view.mouth(at, f.guest);
      view.actors[at].no = 1;
      this.fx.say(line, m.x, m.y - pane * 0.9);
      this.sound.refuse();
      return;
    }
    if (near > BITE || view.actors[at].open < 0.5) return;
    this.dwell += dt;
    if (this.dwell < 0.06) return;
    this.dwell = 0;
    this.errand = null;
    this.report(true);
    this.link?.send({ t: "feed", to: at, food: this.food, wiggle: true });
    if (f.guest !== "ghost") this.eaten(w.you, at, this.food, f.want === NONE || f.want === this.food);
    if (this.lesson < 3) this.teach(3);
    if (--this.bites <= 0) this.food = NONE;
  }

  private lose() {
    const w = this.world, p = this.view.untip(w, this.hand.x + this.hand.qx, this.hand.y + this.hand.qy);
    this.fall(this.food, p.x, p.y);
    this.sound.spill();
    this.link?.send({ t: "spill", food: this.food, x: p.x, y: p.y });
    this.empty();
  }
  /** Nothing on the spoon, and nothing to do with it. */
  private empty() {
    this.food = NONE;
    this.errand = this.next = null;
  }

  /** Food leaves a spoon. It lands on the cloth, unless somebody has been waiting for it. */
  private fall(food: number, x: number, y: number) {
    if (!this.world.mouseWaits) return this.fx.drop(food, x, y);
    const p = this.view.place(x, y), m = this.view.mouth(STRANGER, "mouse");
    this.fx.crumbs(food, p.x, p.y, 4);
    this.fx.toss(food, p.x, p.y, m.x, m.y);
  }

  private report(now = false) {
    if (!now && this.now - this.lastSent < 1 / 11) return;
    const q = this.view.untip(this.world, this.hand.x, this.hand.y), s = this.sent;
    if (Math.abs(q.x - s.x) + Math.abs(q.y - s.y) < 0.004 && s.food === this.food && !now) return;
    this.lastSent = this.now;
    this.sent = { x: q.x, y: q.y, food: this.food };
    this.link?.move(q.x, q.y, this.food);
  }

  /* ------------------------------------------------------------------- hands */

  pointerDown(x: number, y: number, touch: boolean) {
    this.keyAim.on = false;
    const full = this.food !== NONE, p = Object.assign(this.pointer, { x, y, x0: x, y0: y, at: this.now, down: true, drag: false, touch, seen: true, lift: 0, from: -1, on: -1, rx: x, ry: y, rest: this.now, trail: touch && full, fetch: 0 });
    if (!touch || !this.eating || this.seatAt(x, y) >= 0 || this.mouseAt(x, y)) return;
    p.from = this.plateAt(x, y, this.touching);
    if (full || p.from < 0) return;
    // Put a finger on some food and the spoon sets off for it at once, whatever the finger does next.
    p.on = p.from;
    this.go({ dish: p.on });
  }
  pointerMove(x: number, y: number, touch: boolean) {
    const p = this.pointer;
    if (this.keyAim.on && Math.hypot(x - p.x, y - p.y) < 3) return;
    this.keyAim.on = false;
    Object.assign(p, { x, y, touch, seen: true });
    if (p.down && !p.drag && Math.hypot(x - p.x0, y - p.y0) > 9) p.drag = true;
    if (Math.hypot(x - p.rx, y - p.ry) > 10) Object.assign(p, { rx: x, ry: y, rest: this.now });
  }
  /** `meant` is false when the finger was taken away by something else, such as a phone call. */
  pointerUp(x: number, y: number, meant = true) {
    const p = this.pointer, held = this.now - p.at, tap = !p.drag && held < 0.45, moved = Math.hypot(p.rx - p.x0, p.ry - p.y0) > 0;
    p.down = false;
    if (meant && tap) this.tap(x, y);
    else if (meant && p.touch && p.drag) this.letGo(x, y, !moved && held < 1.5);
    Object.assign(p, { drag: false, trail: false, from: -1, on: -1 });
  }
  /**
   * People watch their finger, not the spoon. So a finger that rests on something means that thing,
   * and one that came down on a plate means that food, even if it has already moved on.
   */
  private wish(): Errand | null {
    const p = this.pointer, empty = this.food === NONE;
    if (empty && p.on >= 0) return { dish: p.on };
    // Somebody who does watch the spoon rests a little below what they want. Give the spoon time to get there first.
    if (this.now - p.rest < (empty ? 0.55 : 0.3)) return null;
    const dish = empty ? this.plateAt(p.x, p.y, this.touching) : -1, seat = empty ? -1 : this.seatAt(p.x, p.y);
    if (dish >= 0) return { dish };
    if (seat < 0 || seat === this.world.you || !this.world.faces[seat].who) return null;
    return this.unfit(seat) ? { dish: p.from } : { seat };
  }
  /** They will not have what is on the spoon, but the finger brought something else from a plate. */
  private unfit(seat: number) {
    const w = this.world, { from } = this.pointer;
    return from >= 0 && w.dishes[from] !== this.food && w.refusal(seat, this.food, false) === "wrong";
  }
  private fetching() {
    return this.errand && "dish" in this.errand ? this.errand : null;
  }
  private fetched() {
    this.errand = null;
    if (this.next) this.go(this.next);
  }
  private go(e: Errand) {
    const self = "seat" in e && e.seat === this.world.you;
    this.next = null;
    this.errand = self ? null : e;
    if (self) this.selfTry = 1.15;
  }
  /** Take what is on the spoon to somebody, or what the spoon has just gone to fetch. False if there is nothing to take. */
  private bring(seat: number) {
    if (this.fetching()) this.next = { seat };
    else if (this.food !== NONE) this.go({ seat });
    else return false;
    return true;
  }
  /** Food can be dropped on a face, like a card on a pile. A `slow` finger never moved, so it was only a long tap. */
  private letGo(x: number, y: number, slow: boolean) {
    const seat = this.seatAt(x, y), me = this.world.you;
    if (slow && (seat >= 0 || this.mouseAt(x, y))) return this.tap(x, y);
    if (!this.eating || seat < 0 || !this.world.faces[seat].who || (seat === me && this.pointer.fetch > this.now)) return;
    if (this.unfit(seat)) this.go({ dish: this.pointer.from });
    this.bring(seat);
  }
  /** Whose pane is here? */
  private seatAt(x: number, y: number) {
    const { L, turn } = this.view, k = L.seats.findIndex((s) => Math.hypot(s.x - x, s.y - y) < L.pane * 1.02);
    return k < 0 ? -1 : turn.seatAt(k);
  }
  /** How near to the middle of a plate a finger has to be to be touching the food. */
  private get touching() {
    return Math.max(32, 40 * this.view.fs);
  }
  /** Which plate is here? */
  private plateAt(x: number, y: number, near = 46) {
    let dish = -1;
    this.world.dishes.forEach((_, i) => {
      const p = this.view.dish(i, this.world.spin), d = Math.hypot(p.x - x, p.y - y);
      if (d < near) [near, dish] = [d, i];
    });
    return dish;
  }
  private tap(x: number, y: number) {
    if (!this.eating) return;
    const { world: w } = this, { touch } = this.pointer, seat = this.seatAt(x, y);
    if (seat === w.you) {
      if (!touch || !this.bring(seat)) this.beg();
    } else if (seat >= 0 && w.faces[seat].who) {
      if (!touch || !this.bring(seat)) this.thank(seat);
    } else if (this.mouseAt(x, y)) {
      this.sound.squeak();
      this.link?.send({ t: "invite" });
    } else if (touch) {
      const dish = this.plateAt(x, y), { unit } = this.view.L;
      this.errand = this.next = null;
      if (dish >= 0) this.go({ dish });
      else this.spoon.walk(x / unit, y / unit);
    }
  }
  /** Is this where the mouse is, and nearer to him than to any plate? */
  private mouseAt(x: number, y: number) {
    const { view, world: w } = this, m = this.fx.mouse, p = view.place(m.x, m.y), d = Math.hypot(p.x - x, p.y - y);
    if (m.out < 0.4 || this.fx.seated || d > Math.max(30, 52 * view.fs)) return false;
    return !this.pointer.touch || w.dishes.every((_, i) => { const q = view.dish(i, w.spin); return Math.hypot(q.x - x, q.y - y) > d; });
  }
  key(code: string, down: boolean) {
    if (!down) return void this.keys.delete(code);
    this.keys.add(code);
    if (code === "Space") this.beg();
    if (code === "KeyT" && this.lastFeeder >= 0) this.thank(this.lastFeeder);
  }
  /** Seen enough of the window. */
  ready() {
    if (this.playing) this.link?.send({ t: "ready" });
  }
  beg() {
    if (this.playing) this.link?.send({ t: "beg" });
  }
  thank(seat: number) {
    if (this.playing) this.link?.send({ t: "thank", to: seat });
  }

  /* -------------------------------------------------------------------- news */

  /** Speak, but only to somebody who is actually at the table. */
  private tell(title: string, hint?: string, seconds?: number) {
    if (this.playing) this.words.say(title, hint, seconds);
  }

  private hear(m: Msg) {
    const w = this.world, v = this.view, me = w.you, was = m.t === "seat" ? w.faces[m.i].who : Who.EMPTY;
    w.hear(m);
    // Other people are drawn slightly in the past, so news about them waits to match.
    const soon = (fn: () => void) => this.later(0.1, fn);
    const mouth = (i: number) => v.mouth(i, w.faces[i].guest);
    switch (m.t) {
      case "welcome": {
        v.sitAt(m.you);
        const p = v.L.seats[0], u = v.L.unit;
        this.spoon.place(p.x / u, (p.y - v.L.pane * 2) / u);
        this.pointer.seen = false;
        this.lessonAt = this.now;
        this.on.seated(w);
        if (this.lesson < 4) this.teach(0);
        else if (w.phase === "supper") this.greet();
        if (w.phase === "window" && w.record) this.on.window(w.record, w);
        break;
      }
      case "seat": {
        if (!this.playing || w.phase !== "supper" || m.i === me || m.i === STRANGER) break;
        const came = m.seat.who === Who.PERSON, p = mouth(m.i);
        if (came === (was === Who.PERSON)) {
          // One villager has made way for another.
          if (!came) v.actors[m.i].flash = 1;
          break;
        }
        this.fx.say(came ? "Good evening!" : "Good night!", p.x, p.y - v.L.pane * 0.95, { life: 2.2, size: came ? 0.95 : 0.8, ...(!came && { colour: "#bcd4ff" }) });
        if (came) Object.assign(v.actors[m.i], { flash: 1.3, hop: 1, joy: 1.6 });
        this.sound.company(v.turn.slot(m.i), came);
        break;
      }
      case "full": this.on.bye("full"); break;
      case "bye": this.on.bye(m.why); break;
      case "begin":
        this.fx.clear();
        this.empty();
        this.on.begin(w);
        this.greet();
        this.sound.begin();
        break;
      case "window":
        this.empty();
        this.on.window(m.record, w);
        break;
      case "fed":
        if (m.from === me && m.to === STRANGER) this.helped = true;
        // He has to catch it first.
        if (m.to === STRANGER && w.faces[STRANGER].guest === "mouse") this.later(0.6, () => this.eaten(m.from, m.to, m.food, m.good));
        else if (m.from !== me || w.faces[m.to].guest === "ghost") soon(() => this.eaten(m.from, m.to, m.food, m.good));
        break;
      case "refuse":
        if (m.from !== me) soon(() => { v.actors[m.to].no = 1; });
        break;
      case "half": soon(() => {
        const p = mouth(STRANGER);
        this.fx.float(m.food, p.x, p.y + 20 * v.s, 1.7);
        this.fx.ring(p.x, p.y + 20 * v.s, 1.7);
        this.fx.say("One more!", p.x, p.y - v.L.pane * 0.9, { life: 1.6 });
        this.sound.half();
      }); break;
      case "fell": {
        const p = v.L.toScreen(...toward(v.turn.slot(STRANGER), 0.94)), q = v.untip(w, p.x, p.y);
        this.fx.drop(m.food, q.x, q.y);
        this.sound.spill();
        break;
      }
      case "howl": {
        const p = mouth(STRANGER);
        v.actors[STRANGER].glare = 1;
        v.actors[STRANGER].flash = 0.6;
        v.shake = 1;
        this.fx.say("Aroooo!", p.x, p.y - v.L.pane, { size: 1.2, colour: "#ff8a5c" });
        this.sound.howl();
        break;
      }
      case "spill":
        if (m.from !== me) soon(() => { this.fall(m.food, m.x, m.y); this.sound.spill(0.4); });
        break;
      case "cheers": soon(() => {
        const a = v.tips[m.a], b = v.tips[m.b], x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
        this.fx.say("Cheers!", x, y - 30 * v.s, { size: 1.15, life: 1.7 });
        this.fx.feast(x, y, true);
        for (const i of [m.a, m.b]) Object.assign(v.actors[i], { joy: 1.6, hop: 1 });
        this.sound.cheers((x / v.L.w - 0.5) * 1.3);
      }); break;
      case "invited": {
        const { mouse } = this.fx, p = mouse.out > 0.2 ? v.place(mouse.x, mouse.y) : v.L.centre;
        this.fx.say("Me?", p.x, p.y - 40 * v.s, { size: 1.15, life: 2.2 });
        this.sound.squeak();
        this.later(1.3, () => this.tell(`${m.from === me ? "You" : w.faces[m.from].name} offered the mouse a chair.`, m.hour > 0 ? "He has gone to wash his face." : "Tonight is full. He will come tomorrow.", 6));
        break;
      }
      case "ready": this.on.ready(m.from, m.until); break;
      case "thank": {
        if (w.phase === "window") {
          this.on.thanks(m.from, m.to);
          break;
        }
        const a = mouth(m.from), b = mouth(m.to);
        this.fx.heart(a.x, a.y, b.x, b.y);
        this.later(0.85, () => { v.actors[m.to].joy = 1.4; v.actors[m.to].hop = 1; this.sound.heart(m.to === me); });
        break;
      }
      case "beg": {
        const p = mouth(m.from);
        this.fx.say("Aah!", p.x, p.y - v.L.pane * 0.95, { life: 1.1 });
        this.sound.beg(v.turn.slot(m.from));
        break;
      }
      case "knock":
        v.actors[STRANGER].glare = 2;
        v.shake = 0.35;
        this.sound.knock();
        if (this.lesson >= 4) this.tell("Somebody is at the door.", "", 2.4);
        break;
      case "arrive": {
        const s = STRANGERS[m.stranger];
        this.helped = false;
        v.actors[STRANGER].here = 0;
        v.actors[STRANGER].flash = 1.6;
        this.sound.arrive(m.stranger);
        this.tell(s.arrive, s.hint, 9);
        break;
      }
      case "sated": {
        const s = STRANGERS[w.faces[STRANGER].guest as StrangerId], p = mouth(STRANGER), known = this.playing && this.helped ? this.on.friend(s.id) : 0, all = Object.keys(STRANGERS).length;
        w.faces.forEach((f, i) => {
          if (!f.who) return;
          this.later(0.1 + i * 0.07, () => {
            Object.assign(v.actors[i], { hop: 1, joy: 2, flash: 1 });
            const q = mouth(i);
            this.fx.feast(q.x, q.y, false);
          });
        });
        for (let i = 0; i < 3; i++) this.later(i * 0.15, () => this.fx.feast(p.x, p.y, true));
        this.sound.sated(w.stranger === "sun");
        this.tell(s.full, known === all ? "You have now fed everybody who ever knocks." : known > 1 ? `You have fed ${known} of the ${all} visitors.` : "", w.stranger === "sun" ? 6 : 4.5);
        break;
      }
      case "leave": {
        const s = STRANGERS[w.hours[w.hour]?.stranger ?? "moon"];
        this.tell(s.sad, "", 4);
        this.sound.leave();
        break;
      }
    }
  }

  private greet() {
    const w = this.world;
    if (this.lesson < 4) return;
    if (w.stranger) {
      const s = STRANGERS[w.stranger];
      this.tell(s.arrive, s.hint, 6);
    } else if (w.hour === 0) this.tell("The longest night of the year.", "Feed each other until morning.", 5);
  }

  /** Someone just swallowed something. */
  private eaten(from: number, to: number, food: number, good: boolean) {
    const { view: v, world: w } = this, a = v.actors[to], p = v.mouth(to, w.faces[to].guest), mine = to === w.you;
    Object.assign(a, { chew: 0.72, flash: good ? 1.1 : 0.45, hop: good ? 1 : 0.4 });
    this.fx.crumbs(food, p.x, p.y + 6 * v.s);
    this.fx.feast(p.x, p.y, good);
    this.sound.eat(v.turn.slot(to), good, mine, from === w.you);
    if (!good && to !== STRANGER) a.no = 0.5;
    if (!mine) return;
    this.lastFeeder = from;
    v.actors[from].joy = 0.8;
    if (this.lesson === 3) this.teach(4);
  }

  /* ------------------------------------------------------------------ lesson */

  private teach(step: number) {
    this.lesson = step;
    this.lessonAt = this.now;
    const touch = this.pointer.touch || matchMedia("(pointer: coarse)").matches, say = this.words;
    if (step === 0) say.say("You are hungry.", touch ? "Put your finger on some food." : "Your mouse is a very long spoon. Get some food.", 60);
    else if (step === 1) say.say("Now eat it.", touch ? "Bring it to your own mouth, at the bottom." : "That's you at the bottom.", 60);
    else if (step === 2) this.later(0.9, () => { if (this.lesson === 2) say.say("Your spoon is too long to feed yourself.", "Feed somebody else.", 60); });
    else if (step === 3) say.say("They liked that.", "Now wait.", 9);
    else {
      this.later(0.6, () => say.say("That's the whole game.", "Feed them, and they feed you.", 6));
      try { localStorage.setItem("taught", "1"); } catch { /* private window */ }
    }
  }
  /** Seconds since the lesson last moved on. */
  get stuckFor() {
    return this.lesson < 4 ? this.now - this.lessonAt : 0;
  }

  /** Where things are on screen, for tests and for the curious. */
  peek() {
    const { view: v, world: w } = this, r = (p: { x: number; y: number }) => ({ x: Math.round(p.x), y: Math.round(p.y) });
    return {
      you: w.you, phase: w.phase, hour: w.hour, stranger: w.stranger, sated: w.sated, food: this.food, lesson: this.lesson, clock: w.clock, night: w.night, mouthfuls: w.mouthfuls, spilled: w.spilled, code: w.code,
      spoon: r(this.hand), tip: v.untip(w, this.hand.x, this.hand.y), risk: this.spoon.risk, kingWaits: w.kingWaits,
      dishes: w.dishes.map((food, i) => ({ food, ...r(v.dish(i, w.spin)) })),
      faces: w.faces.map((f, i) => ({ seat: i, who: f.who, name: f.name, guest: f.guest, full: Math.round(f.full * 100) / 100, want: f.want, food: f.food, dozing: f.dozing, tip: { x: f.x, y: f.y }, ...r(v.mouth(i, f.guest)) })),
      people: w.faces.filter((f) => f.who === Who.PERSON).length,
    };
  }
}

/** A point on the line from the table's middle to a chair, in view space. */
const toward = (slot: number, r: number): [number, number] => {
  const a = (slot / 7) * Math.PI * 2;
  return [Math.sin(a) * r, Math.cos(a) * r];
};
