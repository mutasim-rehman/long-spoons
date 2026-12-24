import { FOODS, NONE } from "../../shared/foods.ts";
import { clamp, ease, hash, lerp, smooth } from "../../shared/math.ts";
import { Who } from "../../shared/protocol.ts";
import { dishAt, mouthOf, SEATS, STRANGER } from "../../shared/table.ts";
import { CLOTH, type Costume, costume, linear, type RGB } from "../glass/costume.ts";
import { FOOD_ART, drawBowl, drawFist, drawGlow, drawShade, drawShaft, drawSleeve, drawSpark } from "../glass/foods.ts";
import { paintGround, PANE } from "../glass/ground.ts";
import { artOf, drawLid, drawLips, drawPupil, type Pupil } from "../glass/guests.ts";
import { CHAIRS } from "../glass/palette.ts";
import type { StrangerId } from "../../shared/strangers.ts";
import { drawTitle, planTitle, type TitlePlan } from "../glass/title.ts";
import { drawChair, drawClock, drawFinial, drawHeart, drawMedal, drawMouse, drawPlate, drawRing, drawRodShade, drawScroll, drawStreak, drawWords, TEXT } from "../glass/props.ts";
import type { Dye, Fx, Renderer, Sky, Sprite } from "../gl/renderer.ts";
import { calm } from "../ui/dom.ts";
import { Layout, type XY } from "./layout.ts";
import { Turn, Wiggle, type World } from "./world.ts";

const dye = (dark: string, bright: string, on = 1): Dye => {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  return { dark: rgb(dark), bright: rgb(bright), on };
};
/** Every visitor brings their own colour, so you know who it is before you have read a word. */
const DYES: Record<StrangerId | "night" | "dusk" | "gold", Dye> = {
  night: dye("#0d1d58", "#1c3fae", 0), moon: dye("#0d1d58", "#1c3fae", 0), dusk: dye("#280d36", "#7b2d70"),
  wolf: dye("#220407", "#8c1519"), ghost: dye("#12302e", "#5f9a8d"), king: dye("#22093f", "#7230bf"), wind: dye("#06303f", "#1c93ad"),
  death: dye("#101016", "#565663"), baby: dye("#431033", "#c65a84"), mouse: dye("#1f1208", "#96622c"), sun: dye("#3a1246", "#a03a63"), gold: dye("#7a2c0c", "#f5a52e"),
};
const blend = (a: Dye, b: Dye, k: number): Dye => ({ dark: a.dark.map((v, i) => lerp(v, b.dark[i], k)), bright: a.bright.map((v, i) => lerp(v, b.bright[i], k)), on: lerp(a.on, b.on, k) });
const SPOONS = CHAIRS.map((c) => linear(c.spoon));
const SLEEVES = CLOTH.map((c) => linear(c.pane));

/** Your own spoon. In pixels, because your hand is. */
export interface Hand {
  x: number; y: number; food: number;
  /** Where the food has slid to, in pixels. */
  qx: number; qy: number;
  /** 0 to 1: how hard you are trying to feed yourself. */
  strain: number;
}

/** The moving parts of one guest. */
export class Actor {
  open = 0; chew = 0; flash = 0; no = 0; hop = 0; joy = 0;
  gx = 0; gy = 0; lx = 0; ly = 0; medal = 0; match = 0; here = 0; droop = 0; glare = 0;
  blink = 0; nextBlink = Math.random() * 4; ear = 0; nextEar = Math.random() * 5;
  wander: XY = { x: 0, y: 0 }; nextWander = 0;
  readonly wiggle = new Wiggle();
}
interface Kit {
  foods: Sprite[]; bowl: Sprite; shaft: Sprite; finial: Sprite; rodShade: Sprite; plate: Sprite; medal: Sprite; glow: Sprite; shade: Sprite;
  spark: Sprite; heart: Sprite; streak: Sprite; clock: Sprite; mouse: Sprite; chair: Sprite; ring: Sprite; lid: Sprite; fist: Sprite; sleeve: Sprite;
  lips: Sprite[]; pupils: Record<Pupil, Sprite>;
}

/** Draws the window: table, guests, spoons and light. It knows nothing about the rules. */
export class View {
  L!: Layout;
  turn = new Turn(0);
  /** Screen pixels per guest unit, and per food unit. */
  s = 1; fs = 1;
  readonly actors = Array.from({ length: SEATS }, () => new Actor());
  /** Spoon tips on screen, by seat. */
  readonly tips = Array.from({ length: SEATS }, () => ({ x: 0, y: 0, food: NONE }));
  /** 1 while the front door is open: only your own chair stays lit. */
  veil = 0;
  titled = 0;
  /** 0 at the table. Goes to 1 as the lights go down and everyone leaves for the window. */
  away = 0;
  dawn = 0; gloom = 0; dim = 1; shake = 0; storm = 0; hush = 0;
  kit!: Kit;
  /** Drawn between the food and the spoons, then over everything. */
  under: (v: View) => void = () => {};
  over: (v: View) => void = () => {};
  private costumes = new Map<string, Costume>();
  private notes = new Map<string, Sprite>();
  private plates = Array.from({ length: 8 }, () => ({ food: 0, next: 0, size: 1, wait: 0 }));
  private full = false;
  /** If the pictures don't all fit on the sheet, they are painted a little smaller. */
  private fine = 1; private filled = -99;
  private painted = "";
  private readonly measure = document.createElement("canvas").getContext("2d")!;

  constructor(readonly R: Renderer) {}

  /** `top` and `bottom` are pixels kept clear for words. */
  resize(w: number, h: number, dpr: number, top: number, bottom: number, corner: number) {
    this.R.resize(w, h, dpr);
    this.L = new Layout(w, h, top, bottom, corner);
    this.fine = 1;
    this.s = this.L.pane / 100;
    this.fs = Math.min(this.L.table.x, this.L.table.y) * 0.0046;
    this.refresh();
  }
  sitAt(seat: number) {
    if (this.turn.seat === seat) return;
    this.turn = new Turn(seat);
    this.paint();
  }
  /** Redraw every sprite and the still window. Takes about a tenth of a second. */
  refresh() {
    this.painted = "";
    this.rebuild();
    this.paint();
  }
  private paint() {
    const key = `${this.L.w}x${this.L.h}@${this.R.dpr}/${this.turn.seat}`;
    if (key === this.painted) return;
    this.painted = key;
    this.R.paintGround(7, (g) => paintGround(g, this.L, this.turn.seat));
  }

  rebuild() {
    const { R, s, fs } = this;
    R.clearAtlas();
    this.costumes.clear();
    this.notes.clear();
    this.full = false;
    const px = Math.min(s * R.dpr, 2.4) * this.fine, fpx = Math.min(fs * R.dpr, 2.6) * this.fine;
    this.kit = {
      foods: FOODS.map((f, i) => R.bake(108, 108, 54, 54, fpx, i, FOOD_ART[f.id])),
      bowl: R.bake(150, 90, 94, 45, fpx, 3, drawBowl), shaft: R.bake(64, 24, 0, 12, fpx, 3, drawShaft),
      finial: R.bake(50, 50, 47, 25, fpx, 3, drawFinial), rodShade: R.bake(64, 24, 0, 12, 0.5, 3, drawRodShade),
      plate: R.bake(110, 52, 55, 26, fpx, 3, drawPlate), medal: R.bake(104, 104, 52, 52, px * 0.8, 3, drawMedal),
      glow: R.bake(120, 120, 60, 60, 0.8, 3, drawGlow), shade: R.bake(120, 120, 60, 60, 0.6, 3, drawShade),
      spark: R.bake(30, 30, 15, 15, Math.max(1, px), 3, drawSpark), heart: R.bake(62, 58, 31, 26, px, 3, drawHeart),
      streak: R.bake(124, 6, 62, 3, 1, 3, drawStreak), clock: R.bake(120, 120, 60, 60, fpx * 0.9, 3, drawClock),
      mouse: R.bake(122, 50, 70, 30, fpx, 3, drawMouse), chair: R.bake(120, 170, 60, 94, px, 3, drawChair),
      ring: R.bake(100, 100, 50, 50, px, 3, drawRing), lid: R.bake(36, 32, 18, 16, px, 2, drawLid),
      fist: R.bake(52, 48, 26, 23, px, 3, drawFist), sleeve: R.bake(94, 54, 10, 27, px, 3, drawSleeve),
      lips: [-0.9, 0.1, 0.9].map((m) => R.bake(44, 28, 22, 14, px, 2, (g) => drawLips(g, m))),
      pupils: Object.fromEntries((["round", "slit", "bar", "wisp"] as Pupil[]).map((k) => [k, R.bake(24, 24, 12, 12, px, 1, (g) => drawPupil(g, k))])) as Kit["pupils"],
    };
  }

  private bake(...a: Parameters<Renderer["bake"]>): Sprite {
    const s = this.R.bake(...a);
    if (!s.w) this.full = true;
    return s;
  }
  private costume(seat: number, guest: string): Costume {
    const key = `${guest}/${seat}`;
    let c = this.costumes.get(key);
    if (!c) {
      c = costume((...a) => this.bake(...a), guest, seat, Math.min(this.s * this.R.dpr, 2.4) * this.fine);
      this.costumes.set(key, c);
    }
    return c;
  }
  /** A name on a scroll. */
  private scroll(text: string, person: boolean): Sprite {
    const key = `${person ? "+" : "-"}${text}`;
    let n = this.notes.get(key);
    if (!n) {
      this.measure.font = `600 23px ${TEXT}`;
      const w = Math.max(54, this.measure.measureText(text).width + 20);
      n = this.bake(w + 44, 56, w / 2 + 22, 22, Math.min(Math.max(this.s, 0.6) * this.R.dpr, 2.2), hash(text), (g) => drawScroll(g, w, text, person));
      this.notes.set(key, n);
    }
    return n;
  }
  /** Something shouted, in gold glass. */
  words(text: string, colour = "#ffd75e"): Sprite {
    const key = `!${text}${colour}`;
    let n = this.notes.get(key);
    if (!n) {
      this.measure.font = `800 40px 'Grenze Gotisch Variable'`;
      const w = this.measure.measureText(text).width + 24;
      n = this.bake(w, 62, w / 2, 32, Math.min(Math.max(this.s, 0.7) * this.R.dpr, 2.2), hash(text), (g) => drawWords(g, text, colour));
      this.notes.set(key, n);
    }
    return n;
  }

  private titlePlan: Record<"wide" | "tall", TitlePlan | null> = { wide: null, tall: null };
  /** On a phone held sideways the title stands beside the card instead of above it. */
  private get aside() { return this.L.w > 620 && this.L.h < 520; }
  /** Is this chair behind the title? Those stay empty until you sit down. */
  private covered(slot: number) { return this.titled > 0.4 && slot > (this.aside ? 1 : 2) && slot < (this.aside ? 6 : 5); }
  private title(t: number) {
    const { R, L: { w, h }, titled: a, aside } = this, tall = w / h < 0.9, form = tall || aside ? "tall" : "wide";
    const plan = (this.titlePlan[form] ??= planTitle(this.measure, form === "tall"));
    const k = Math.min((w * (aside ? 0.42 : tall ? 0.95 : 0.84)) / plan.w, (h * (aside ? 0.86 : tall ? 0.29 : 0.31)) / plan.h), key = "title";
    let n = this.notes.get(key);
    if (!n) this.notes.set(key, (n = this.bake(plan.w, plan.h, plan.w / 2, plan.h / 2, Math.min(k * R.dpr, 1.6), 12, (g) => drawTitle(g, plan))));
    const x = w * (aside ? 0.265 : 0.5), y = h * (aside ? 0.44 : tall ? 0.215 : 0.275) + (1 - a) * -14, glow = 0.94 + 0.06 * Math.sin(t * 1.3);
    R.sprite(this.kit.shade, x, y, (plan.w * k) / 92, { sy: form === "tall" ? 0.8 : 0.5, alpha: a });
    // The handles go down behind the card, or off the screen, and cross on the way.
    const fs = k * 1.18;
    plan.bowls.forEach((b, i) => {
      const long = ((aside ? h + 30 : h * 0.56) - y - b.y * k) / Math.cos(b.lean), turn = Math.PI / 2 + b.lean, ux = Math.cos(turn), uy = Math.sin(turn), bx = x + b.x * k, by = y + b.y * k;
      for (let q = 46 * k; q < long; q += 63 * fs) R.sprite(this.kit.shaft, bx + ux * q, by + uy * q, fs, { turn, tint: SPOONS[i ? 2 : 0], light: 0.6, warm: 0.6 * glow, alpha: a });
    });
    R.sprite(n, x, y, k, { light: 0.55, warm: 0.72 * glow, alpha: a });
  }

  /* --------------------------------------------------------------- geometry */

  /** Shared table space to screen. */
  place(x: number, y: number): XY {
    const v = this.turn.toView(x, y);
    return this.L.toScreen(v.x, v.y);
  }
  dish(i: number, spin: number): XY {
    const d = dishAt(i, spin);
    return this.place(d.x, d.y);
  }
  /** Mouths sit a little below the middle of a guest's pane. */
  private drop(seat: number, guest: string) {
    return (artOf(guest).mouth.y - 8 + 6) * this.s * (this.turn.slot(seat) ? 1 : 1.06);
  }
  mouth(seat: number, guest: string): XY {
    const p = this.L.seats[this.turn.slot(seat)], a = this.actors[seat];
    return { x: p.x + a.lx, y: p.y + this.drop(seat, guest) + a.ly };
  }
  /** Where a spoon is drawn. Near a face it slides from the middle of the pane to the actual mouth. */
  tip(w: World, x: number, y: number): XY {
    const p = this.place(x, y);
    for (let i = 0; i < SEATS; i++) {
      const m = mouthOf(i), d = Math.hypot(m.x - x, m.y - y);
      if (d < 0.7) p.y += this.drop(i, w.faces[i].guest) * smooth(0.7, 0.15, d);
    }
    return p;
  }
  /** The opposite of `tip`, for telling the table where your spoon is. */
  untip(w: World, px: number, py: number): XY {
    let y = py, v = { x: 0, y: 0 };
    for (let k = 0; k < 2; k++) {
      const q = this.L.toTable(px, y);
      v = this.turn.toTable(q.x, q.y);
      y = py;
      for (let i = 0; i < SEATS; i++) {
        const m = mouthOf(i), d = Math.hypot(m.x - v.x, m.y - v.y);
        if (d < 0.7) y -= this.drop(i, w.faces[i].guest) * smooth(0.7, 0.15, d);
      }
    }
    return v;
  }
  /** Where a guest holds their spoon. */
  grip(slot: number, tip: XY): XY {
    const p = this.L.seats[slot], r = this.L.pane;
    let x: number, y: number;
    if (slot === 0) [x, y] = [p.x + r * 1.04, p.y - r * 0.2];
    else {
      const dx = this.L.centre.x - p.x, dy = this.L.centre.y - p.y, d = Math.hypot(dx, dy);
      [x, y] = [p.x + (dx / d) * r * 0.86, p.y + (dy / d) * r * 0.72 + r * 0.26];
    }
    return { x: x + (tip.x - x) * 0.045, y: y + (tip.y - y) * 0.045 };
  }

  /* -------------------------------------------------------------- animation */

  private act(w: World, hand: Hand | null, dt: number, t: number) {
    const { L, actors, tips } = this;
    w.faces.forEach((f, i) => {
      const own = i === w.you && hand, p = own ? hand : this.tip(w, f.x, f.y);
      const holds = f.who === Who.PERSON || f.who === Who.VILLAGER;
      Object.assign(tips[i], { x: p.x, y: p.y, food: !holds || w.phase !== "supper" ? NONE : own ? hand.food : f.food });
      actors[i].glare = Math.max(0, actors[i].glare - dt);
    });
    w.faces.forEach((f, i) => {
      const a = actors[i], slot = this.turn.slot(i), seat = L.seats[slot], m = this.mouth(i, f.guest);
      const here = f.who ? 1 : 0;
      a.here = here ? ease(a.here, this.covered(slot) ? 0 : 1, 5, dt) : 0;
      if (!here) return;
      // Whose spoon is nearest, and would I eat what is on it?
      let near = 1e9, look: XY | null = null, lookD = 1e9;
      for (let j = 0; j < SEATS; j++) {
        const q = tips[j];
        if (j === i || q.food === NONE) continue;
        const d = Math.hypot(q.x - m.x, q.y - m.y) / L.pane;
        const waved = f.guest === "baby" ? actors[j].wiggle.see(q.x / L.unit, q.y / L.unit, t) : false;
        if (d < lookD && d < 5.5) [lookD, look] = [d, q];
        if (d < near && d < 2.6 && !w.refusal(i, q.food, waved)) near = d;
      }
      let open = smooth(2.3, 1.05, near);
      if (f.begging) open = Math.max(open, 0.72 + 0.2 * Math.sin(t * 9));
      const strain = i === w.you && hand ? hand.strain : 0;
      if (strain > 0) {
        open = Math.max(open, smooth(0, 0.25, strain));
        look = hand;
      }
      a.open = ease(a.open, a.chew > 0 ? 0 : open, open > a.open ? 13 : 9, dt);
      a.chew = Math.max(0, a.chew - dt);
      a.flash = ease(a.flash, 0, 2.6, dt);
      a.no = Math.max(0, a.no - dt * 2.4);
      a.hop = Math.max(0, a.hop - dt * 2.2);
      a.joy = Math.max(0, a.joy - dt);
      a.droop = ease(a.droop, f.dozing ? 1 : f.who === Who.STRANGER ? 0 : smooth(0.24, 0.02, f.full) * 0.62, 2, dt);

      // Lean toward food, but only so far.
      const tx = look ? look.x - seat.x : 0, ty = look ? look.y - seat.y : 0, td = Math.hypot(tx, ty) || 1;
      const pull = strain > 0 ? 15 * this.s * Math.min(1, strain * 2) : look && a.open > 0.3 ? 10 * this.s * a.open * smooth(0.2, 1.2, td / L.pane) : 0;
      a.lx = ease(a.lx, (tx / td) * pull, 9, dt);
      a.ly = ease(a.ly, (ty / td) * pull * 0.8 + a.droop * 7 * this.s, 9, dt);

      if (t > a.nextWander) {
        a.nextWander = t + 1 + Math.random() * 3;
        const j = Math.floor(Math.random() * SEATS), q = L.seats[j];
        a.wander = Math.random() < 0.6 ? q : { x: L.centre.x, y: L.centre.y };
      }
      const g = look ?? a.wander, gx = g.x - seat.x, gy = g.y - seat.y, gd = Math.hypot(gx, gy) || 1;
      a.gx = ease(a.gx, (gx / gd) * 0.42, 14, dt);
      a.gy = ease(a.gy, (gy / gd) * 0.36, 14, dt);
      a.blink = Math.max(0, a.blink - dt * 7);
      if (t > a.nextBlink) {
        a.blink = 1;
        a.nextBlink = t + (Math.random() < 0.15 ? 0.25 : 2 + Math.random() * 4);
      }
      a.ear = ease(a.ear, 0, 8, dt);
      if (t > a.nextEar) {
        a.ear = (Math.random() - 0.5) * 0.8;
        a.nextEar = t + 1 + Math.random() * 6;
      }
      const wants = f.want !== NONE && w.phase === "supper" && !w.refusal(i, f.want, true);
      a.medal = ease(a.medal, wants ? 1 : 0, 8, dt);
      a.match = ease(a.match, wants && i !== w.you && hand && hand.food === f.want ? 1 : 0, 10, dt);
    });
    this.plates.forEach((p, i) => {
      const want = w.dishes[i];
      if (p.next !== want) Object.assign(p, { next: want, wait: 0.05 + i * 0.05 });
      if (p.wait > 0) {
        p.wait -= dt;
        p.size = Math.max(0, p.size - dt * 9);
        if (p.wait <= 0) p.food = p.next;
        else return;
      }
      if (p.food !== p.next && p.size <= 0) p.food = p.next;
      p.size = ease(p.size, 1, 9, dt);
    });
  }
  /** Give the food on a plate a little bounce. */
  nudge(i: number) {
    this.plates[i].size = 0.55;
  }

  /* ---------------------------------------------------------------- drawing */

  draw(w: World, hand: Hand | null, dt: number, t: number) {
    const { R, L } = this;
    if (this.full) {
      // Once in a while is only housekeeping: guests come and go, and their pictures are left behind.
      if (t - this.filled < 12) this.fine = Math.max(0.5, this.fine * 0.85);
      this.filled = t;
      this.rebuild();
    }
    this.act(w, hand, dt, t);
    this.weather(w, dt);
    R.begin(t);
    const jig = this.shake > 0.01 && !calm.matches ? { x: Math.sin(t * 61) * this.shake * 5, y: Math.cos(t * 53) * this.shake * 4 } : { x: 0, y: 0 };
    this.shake = ease(this.shake, 0, 3.4, dt);
    this.light(w, t);

    const c = this.kit.clock, night = w.night;
    R.sprite(c, L.centre.x + jig.x, L.centre.y + jig.y, (Math.min(L.table.x, L.table.y) * 0.21 * 1.12) / 56, { turn: Math.PI * smooth(0.02, 1, night), light: (0.35 + this.dawn * 0.4) * (1 - this.away), warm: 0.4 * (1 - this.away) });
    this.dishes(w, jig);
    this.under(this);
    for (let i = 0; i < SEATS; i++) if (this.holds(w, i)) this.rod(i, "back", hand);
    // The guest at the bottom is you, and is drawn last so nothing covers your face.
    for (let k = SEATS - 1; k >= 0; k--) this.guest(w, this.turn.seatAt(k), k, t, jig);
    for (let k = SEATS - 1; k >= 0; k--) if (this.holds(w, this.turn.seatAt(k))) this.rod(this.turn.seatAt(k), "front", hand);
    for (let i = 0; i < SEATS; i++) this.medal(w, i, t);
    this.over(this);
    if (this.titled > 0.01) this.title(t);
    R.end(this.sky(w, t));
  }
  private holds(w: World, i: number) {
    const who = w.faces[i].who;
    return w.phase === "supper" && (who === Who.PERSON || who === Who.VILLAGER) && this.actors[i].here > 0.4;
  }

  private tide: { was: Dye; now: Dye; who: keyof typeof DYES; x: number; y: number; r: number } = { was: DYES.night, now: DYES.night, who: "night", x: 0, y: 0, r: 1e5 };
  /** The colour of the window changes with the visitor, and spreads from their chair. */
  private colour(w: World, dt: number) {
    const { L, tide: d } = this, far = Math.hypot(L.w, L.h) * 1.2, who = this.titled > 0.5 ? "night" : w.phase !== "supper" ? d.who : (w.stranger ?? (w.hour ? d.who : "dusk"));
    if (who !== d.who) {
      const from = L.seats[w.stranger ? this.turn.slot(STRANGER) : 0];
      Object.assign(d, { was: d.r > far * 0.5 ? this.shade(d.now, w) : d.was, now: DYES[who], who, x: from.x, y: from.y, r: this.titled > 0.5 || calm.matches ? far : 0 });
    }
    d.r = Math.min(far, d.r + dt * (120 + d.r * 1.1 + far * 0.18));
  }
  /** The Sun's own hour starts violet and turns to gold as people feed it. */
  private shade(d: Dye, w: World): Dye {
    return d === DYES.sun ? blend(d, DYES.gold, smooth(0.1, 0.95, w.faces[STRANGER].full)) : d;
  }

  private weather(w: World, dt: number) {
    this.colour(w, dt);
    const sun = w.faces[STRANGER], isSun = w.stranger === "sun";
    let dawn = smooth(0.72, 1, w.night) * 0.1, gloom = 0;
    if (isSun) dawn = 0.12 + 0.5 * sun.full + (w.sated ? 0.38 : 0);
    if (w.phase === "window") {
      const fed = w.record?.strangers.at(-1)?.fed ?? 0;
      dawn = fed > 0.99 ? 1 : 0.55;
      gloom = fed > 0.99 ? 0 : 1;
    }
    this.dawn = ease(this.dawn, dawn, dawn < this.dawn ? 1.6 : 0.9, dt);
    this.gloom = ease(this.gloom, gloom, 0.9, dt);
    this.storm = ease(this.storm, w.stranger === "wind" && !w.sated ? 1 : 0, 1.5, dt);
    this.hush = ease(this.hush, w.kingWaits ? 1 : 0, 5, dt);
  }

  private get shown() { return (1 - this.veil * 0.6) * (1 - this.away); }
  /** Where a guest's portrait is, for the walk over to the window. */
  portrait(seat: number) {
    const slot = this.turn.slot(seat), p = this.L.seats[slot];
    return { x: p.x, y: p.y, s: this.s * (slot ? 1 : 1.06) };
  }
  /** The two guests behind the title are dimmed most of all. */
  private veiled(slot: number) { return slot === 0 ? 1 : 1 - this.veil * (slot === 3 || slot === 4 ? 0.9 : 0.6); }
  private cold(f: number) { return lerp(0.3, 0.46, f) + this.dawn * 0.45; }
  private hot(f: number) { return f * f * 0.95 * (1 - this.dawn * 0.45); }

  private light(w: World, t: number) {
    const { R, dawn, hush } = this;
    R.panes.fill(0.4);
    R.warmth.fill(0);
    w.faces.forEach((f, i) => {
      const k = this.turn.slot(i), a = this.actors[i], full = f.who ? f.full : 0;
      const dull = (w.kingWaits && i !== STRANGER ? 1 - hush * 0.35 : 1) * this.veiled(k);
      R.panes[k] = (f.who ? this.cold(full) * 0.85 : 0.34 + 0.4 * dawn) * dull;
      R.warmth[k] = (this.hot(full) * 0.66 + a.flash * 0.5) * dull;
    });
    const o = this.shown;
    R.panes[PANE.TABLE] = (0.3 + dawn * 0.4) * o;
    R.warmth[PANE.TABLE] = o * lerp(0.38, 0.7, w.light) * (1 - dawn * 0.4) * (1 + 0.03 * Math.sin(t * 5.1));
    R.panes[PANE.GROUND] = 0.8 * lerp(1, o, 0.5);
    R.warmth[PANE.GROUND] = 0.04;
    R.panes[PANE.BORDER] = 0.6;
    R.warmth[PANE.BORDER] = w.light * 0.2;
    R.panes[PANE.CLOCK] = 0.5;
    if (this.away > 0) for (let i = 0; i < 32; i++) {
      R.panes[i] *= 1 - this.away;
      R.warmth[i] *= 1 - this.away;
    }
  }

  private dishes(w: World, jig: XY) {
    const { R, kit, fs } = this, o = this.shown;
    this.plates.forEach((p, i) => {
      const q = this.dish(i, w.spin), x = q.x + jig.x, y = q.y + jig.y;
      R.sprite(kit.shade, x + 3 * fs, y + 28 * fs, fs * 1.02, { sy: 0.55 });
      R.sprite(kit.plate, x, y + 24 * fs, fs, { light: (0.45 + this.dawn * 0.3) * o, warm: 0.4 * o });
      if (p.size > 0.02) R.sprite(kit.foods[p.food], x, y + (1 - p.size) * 18 * fs, fs, { light: (0.46 + this.dawn * 0.3) * o, warm: 0.6 * o, sx: p.size * (2 - p.size), sy: p.size });
    });
  }

  /** Light and warmth of a guest's own glass. */
  lit(w: World, i: number): { light: number; warm: number } {
    const f = w.faces[i], a = this.actors[i], dull = (w.kingWaits && i !== STRANGER ? 1 - this.hush * 0.4 : 1) * this.veiled(this.turn.slot(i));
    return { light: (this.cold(f.full) + a.flash * 0.2) * dull, warm: (this.hot(f.full) + a.flash * 0.55) * dull };
  }

  private guest(w: World, i: number, slot: number, t: number, jig: XY) {
    const { R, kit, L } = this, f = w.faces[i], a = this.actors[i], base = L.seats[slot], big = slot ? 1 : 1.06, s = this.s * big;
    const knock = this.actors[i].glare > 0 && !f.who ? Math.sin(t * 70) * 3 * a.glare : 0;
    const x = base.x + jig.x + knock, y = base.y + jig.y;
    if (!f.who) {
      R.sprite(kit.chair, x, y + 8 * s, s * 0.78, { light: (0.42 + this.dawn * 0.4 + a.glare * 0.5) * (1 - this.away), warm: 0.05 + a.glare * 0.5 });
      return;
    }
    const c = this.costume(i, f.guest), { art } = c;
    this.skins[i] = c.tint;
    const lit = this.lit(w, i), pop = a.here < 0.98 ? a.here * (1 + 0.6 * (1 - a.here)) : 1;
    if (pop < 0.02) return;
    const alpha = f.guest === "ghost" ? lerp(0.42, 0.96, f.full) : 1, look: Fx = { ...lit, alpha };
    const hop = Math.sin(a.hop * Math.PI) * 9 * s, breath = Math.sin(t * 1.9 + i * 1.7);
    if (a.flash > 0.03) R.sprite(kit.glow, x, y, s * 2.7, { add: true, light: a.flash * 0.16, tint: [1, 0.72, 0.36] });
    R.sprite(c.body, x, y, s * pop, { ...look, sy: 1 + breath * 0.008 });

    // The head: leaning, nodding, shaking.
    const wide = f.guest === "moon" ? lerp(0.62, 1.06, f.full) : f.guest === "mouse" ? lerp(0.94, 1.14, f.full) : f.guest === "sun" ? lerp(0.86, 1.06, f.full) : 1 + (a.chew > 0 ? 0.03 * Math.sin(a.chew * 26) : 0);
    const tall = f.guest === "sun" ? wide : f.guest === "wind" ? 1 : 1 - (a.chew > 0 ? 0.02 * Math.sin(a.chew * 26) : 0);
    const tilt = (a.lx / Math.max(1, L.pane)) * 0.7 + Math.sin(t * 0.8 + i * 2) * 0.02 + a.no * Math.sin(t * 34) * 0.06 + (f.guest === "sun" ? Math.sin(t * 0.4) * 0.05 : 0) + a.droop * 0.12 * (i % 2 ? 1 : -1);
    const hx = x + a.lx + a.no * Math.sin(t * 34) * 5 * s, hy = y - 8 * s + a.ly - hop + breath * 0.9 * s;
    const cos = Math.cos(tilt), sin = Math.sin(tilt), hs = s * pop;
    const at = (ox: number, oy: number): XY => ({ x: hx + (ox * wide * cos - oy * tall * sin) * hs, y: hy + (ox * wide * sin + oy * tall * cos) * hs });
    if (c.ear && art.ear) {
      const e = art.ear;
      for (const d of [1, -1]) {
        const q = at(e.x * d, e.y);
        R.sprite(c.ear, q.x, q.y, hs, { ...look, sx: d, turn: tilt + d * (0.08 + a.droop * 0.7 + a.ear * (d > 0 ? 1 : 0.4) - a.joy * 0.05 + Math.sin(t * 1.3 + i) * 0.03) });
      }
    }
    R.sprite(c.head, hx, hy, hs, { ...look, turn: tilt, sx: wide, sy: tall });
    const eager = a.open > 0.35 ? 1.18 : 1;
    art.eyes.forEach(([ex, ey, r]) => {
      const cross = slot === 0 && a.open > 0.6 && w.phase === "supper" ? -Math.sign(ex) * 0.22 : 0;
      const q = at(ex + (a.gx + cross) * r, ey + 1.5 + a.gy * r);
      const kind = art.pupil ?? "round", wisp = kind === "wisp";
      R.sprite(kit.pupils[kind], q.x, q.y, hs * (r / 13.5) * eager * (wisp ? 1 + 0.15 * Math.sin(t * 3 + ex) : 1), { light: 0.6, warm: 0.6, alpha: wisp ? 1 : alpha, turn: tilt });
      const shut = wisp ? 0 : Math.max(Math.sin(a.blink * Math.PI), a.droop > 0.05 ? a.droop : 0, a.joy > 0 ? 0.5 : 0, w.sated && i === STRANGER && f.guest !== "sun" ? 0.92 : 0);
      if (shut > 0.12) {
        const l = at(ex, ey - r * 0.86 * (1 - shut));
        R.sprite(kit.lid, l.x, l.y, hs * (r / 14), { ...look, sy: shut, turn: tilt, tint: c.tint });
      }
    });
    const munch = a.chew > 0 ? 0.3 * Math.abs(Math.sin(a.chew * 13)) : 0, open = Math.max(a.open, munch), m = at(art.mouth.x, art.mouth.y);
    if (open > 0.05 || (art.jaw && !art.lipless)) R.sprite(c.jaw, m.x, m.y, hs, { ...look, turn: tilt, sy: Math.max(0.04, open ** 0.85), sx: lerp(0.8, 1, open) * wide });
    else if (!art.lipless) {
      const l = at(art.mouth.x, art.mouth.y + 7), mood = a.joy > 0 || f.full > 0.55 ? 2 : f.full > 0.3 ? 1 : 0;
      R.sprite(kit.lips[mood], l.x, l.y, hs, { ...look, turn: tilt, sx: (art.mouth.w / 15) * wide });
    }
    const person = f.who === Who.PERSON, name = this.scroll(f.epithet ? `${f.name} ${f.epithet}` : f.name, person);
    const ns = Math.max(this.s, 0.6), fit = Math.min(1, (L.pane * 2.35) / (name.w * ns));
    R.sprite(name, x, y + L.pane * big * 0.88, ns * fit * pop, { light: (person ? 0.5 : 0.36) * (slot ? this.shown : 1 - this.away), warm: (person ? 0.46 : 0.12) * (slot ? this.shown : 1 - this.away) });
  }

  private rod(i: number, part: "back" | "front", hand: Hand | null) {
    const { R, kit, L, fs } = this, slot = this.turn.slot(i), tip = this.tips[i], h = this.grip(slot, tip), tint = SPOONS[i];
    const dx = tip.x - h.x, dy = tip.y - h.y, d = Math.hypot(dx, dy) || 1, a = Math.atan2(dy, dx), ux = dx / d, uy = dy / d;
    const step = 64 * fs * 0.985, whole = Math.max(L.unit * 3.05, d + 60 * fs), o = this.shown, light = (0.44 + this.dawn * 0.4) * o;
    const from = part === "front" ? 66 * fs : Math.max(66 * fs, d - 4), to = part === "front" ? d : whole;
    if (part === "front") for (let q = from; q < to - step * 0.3; q += step) {
      const x = tip.x - ux * q + 5 * fs, y = tip.y - uy * q + 22 * fs;
      R.sprite(kit.rodShade, x, y, fs, { turn: a + Math.PI, alpha: 0.75 });
    }
    // Lay the handle from the tip outward, so the joints stay put as it slides through the hand.
    const first = Math.floor((from - 66 * fs) / step), last = Math.ceil((to - 66 * fs) / step);
    for (let n = first; n < last; n++) {
      const q = 66 * fs + n * step;
      if (part === "back" && q > whole) break;
      R.sprite(kit.shaft, tip.x - ux * q, tip.y - uy * q, fs, { turn: a + Math.PI, tint, light, warm: 0.42 * o });
    }
    if (part === "back") {
      R.sprite(kit.finial, tip.x - ux * whole, tip.y - uy * whole, fs * 1.1, { turn: a, tint, light, warm: 0.42 * o });
      return;
    }
    const mine = hand && this.tips[i].x === hand.x && this.tips[i].y === hand.y ? hand : null;
    R.sprite(kit.shade, tip.x + 5 * fs, tip.y + 24 * fs, fs * 0.9, { sy: 0.7 });
    R.sprite(kit.bowl, tip.x, tip.y, fs, { turn: a, light: light + 0.05, warm: 0.55 * o });
    if (tip.food !== NONE) {
      const qx = mine?.qx ?? 0, qy = mine?.qy ?? 0;
      R.sprite(kit.foods[tip.food], tip.x + qx, tip.y + qy - 5 * fs, fs * 0.8, { light: (0.52 + this.dawn * 0.3) * o, warm: 0.7 * o, turn: clamp(qx / (40 * fs), -0.5, 0.5) });
    }
    const big = slot ? 1 : 1.06, p = L.seats[slot], side = h.x > p.x ? 1 : -1, sx = p.x + side * 36 * this.s * big, sy = p.y + 66 * this.s * big;
    const ax = h.x - sx, ay = h.y - sy, len = Math.hypot(ax, ay), lit = { light: this.cold(0.5) * 0.95 * o, warm: (this.actors[i].flash * 0.4 + 0.22) * o };
    R.sprite(kit.sleeve, sx, sy, this.s * big, { turn: Math.atan2(ay, ax), sx: len / (78 * this.s * big), sy: 0.92, tint: SLEEVES[i], ...lit });
    R.sprite(kit.fist, h.x, h.y, this.s * big * 1.05, { turn: a + Math.PI / 2, tint: this.skins[i], ...lit });
  }
  private readonly skins: RGB[] = Array(SEATS).fill([1, 1, 1]);

  private medal(w: World, i: number, t: number) {
    const a = this.actors[i], f = w.faces[i];
    if (a.medal < 0.03 || f.want === NONE) return;
    const { R, kit, L } = this, slot = this.turn.slot(i), p = L.seats[slot];
    const out = [-0.86, 0.9, 0.92, 1.05, -1.05, -0.92, -0.9][slot], r = L.pane * (slot ? 1.0 : 1.06);
    const hungry = smooth(0.4, 0.1, f.full), size = (Math.max(L.pane * 0.33, 17) / 47) * a.medal * (1 + a.match * 0.2 + hungry * 0.07 * Math.sin(t * 7 + i) + (f.begging ? 0.25 : 0));
    if (this.veil > 0.5) return;
    const x = p.x + Math.sin(out) * r, y = p.y - Math.cos(out) * r;
    if (a.match > 0.05) R.sprite(kit.glow, x, y, size * 1.9, { add: true, light: a.match * (0.3 + 0.08 * Math.sin(t * 8)), tint: [1, 0.78, 0.3] });
    R.sprite(kit.medal, x, y, size, { light: 0.5 + this.dawn * 0.3, warm: 0.45 + a.match * 0.5 });
    R.sprite(kit.foods[f.want], x, y, size * 0.62, { light: 0.55 + this.dawn * 0.2, warm: 0.7 });
  }

  /** The light outside, from the first star to the last. */
  private sky(w: World, t: number): Sky {
    const { L, dawn, gloom } = this, W = L.w / L.h, n = w.night, dusk = smooth(0.17, 0.02, n) * (w.phase === "supper" ? 1 : 0);
    const mixed = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k) as [number, number, number];
    let top = mixed([0.15, 0.24, 0.62], [0.2, 0.17, 0.5], dusk), low = mixed([0.1, 0.17, 0.46], [0.85, 0.33, 0.3], dusk);
    top = mixed(top, mixed([0.62, 0.62, 0.92], [0.55, 0.6, 0.68], gloom), dawn);
    low = mixed(low, mixed([1.5, 0.98, 0.72], [0.72, 0.74, 0.78], gloom), dawn);
    const up = smooth(0.12, 0.5, dawn), sunlit = (1 - gloom) * up;
    // The night outside is blue, and blue light through red glass is nearly black. Even it out for the dyed panes.
    const day = [0, 1, 2].map((i) => Math.max(0.08, (top[i] + low[i]) / 2)), even = (day[0] + day[1] + day[2] * 0.6) / 2.6, d = this.tide, far = Math.hypot(L.w, L.h);
    return {
      top, low,
      dye: { was: d.was, now: this.shade(d.now, w), x: d.x, y: d.y, r: d.r, edge: 0.55 * smooth(far, far * 0.4, d.r), light: day.map((v) => clamp(even / v, 0.3, 3)) as [number, number, number] },
      sun: up > 0.01 ? [W * 0.5, 1.05 - dawn * 0.45, 0.34, dawn * 1.1 * sunlit] : [W * lerp(0.86, 0.3, n), 0.08 + 0.1 * (n - 0.5) ** 2, 0.3, 0.75 * (1 - dusk * 0.7)],
      sunColour: mixed([0.42, 0.56, 0.95], [1.7, 1, 0.5], up),
      snow: 1.5 * (1 - dawn) * (1 - dusk * 0.6), candle: [L.centre.x, L.centre.y, L.unit * 1.1, 1 + 0.08 * Math.sin(t * 9)],
      bloom: 0.06, rays: dawn * 0.1 * sunlit, exposure: 1.45 - dawn * 0.35, fade: this.dim,
    };
  }
}
