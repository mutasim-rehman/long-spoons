import { NONE } from "../../shared/foods.ts";
import { clamp, ease, smooth, TAU } from "../../shared/math.ts";
import type { Fx, Sprite } from "../gl/renderer.ts";
import type { View } from "./view.ts";
import type { World } from "./world.ts";

interface Mote {
  s: Sprite; x: number; y: number; vx: number; vy: number; g: number; drag: number;
  age: number; life: number; size: number; grow: number; turn: number; spin: number; fx: Fx;
  /** Fly to a point instead of falling. */
  to?: { x: number; y: number; bend: number; x0: number; y0: number };
  /** Words are looked up again every time they are drawn. */
  word?: [text: string, colour?: string];
}
/** Food on the tablecloth. Positions are in shared table space so everyone sees the same mess. */
interface Mess { food: number; x: number; y: number; age: number; turn: number; eaten: number }

const some = (n: number) => (Math.random() - 0.5) * n;

/** Sparks, crumbs, shouted words, dropped food, and the mouse who eats it. */
export class Effects {
  private motes: Mote[] = [];
  private mess: Mess[] = [];
  readonly mouse = { x: 0.3, y: -0.9, face: 1, fat: 0, eaten: 0, chew: 0, out: 0, run: 0 };
  onMunch: () => void = () => {};
  private wiped = 0;
  /** Where the announcement is, if there is one. */
  news: () => { left: number; right: number; bottom: number } | null = () => null;
  /** Tonight he has a chair, so he is not under the table. */
  seated = false;

  constructor(private readonly v: View) {}

  clear() {
    this.motes = [];
    this.mess = [];
    Object.assign(this.mouse, { fat: 0, eaten: 0, chew: 0, out: 0 });
  }

  private add(m: Partial<Mote> & { s: Sprite; x: number; y: number }) {
    if (this.motes.length > 260) this.motes.shift();
    this.motes.push({ vx: 0, vy: 0, g: 0, drag: 0, age: 0, life: 1, size: 1, grow: 0, turn: 0, spin: 0, fx: {}, ...m });
  }

  /** Light spilling out of someone who has just been fed. */
  feast(x: number, y: number, good: boolean) {
    const { s, kit } = this.v, n = good ? 13 : 5;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = (60 + Math.random() * 190) * s;
      this.add({ s: kit.spark, x, y, vx: Math.sin(a) * v, vy: Math.cos(a) * v - 90 * s, g: 260 * s, drag: 1.4, life: 0.6 + Math.random() * 0.7, size: s * (0.5 + Math.random() * 0.7), spin: some(9), turn: some(6), fx: { light: 0.7, warm: 1.3 } });
    }
    this.add({ s: kit.glow, x, y, life: 0.5, size: s * 0.8, grow: s * 4, fx: { add: true, light: good ? 0.5 : 0.2, tint: [1, 0.7, 0.32] } });
  }
  /** Metal on metal. */
  spark(x: number, y: number, n: number) {
    const { s, kit } = this.v;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = (80 + Math.random() * 160) * s;
      this.add({ s: kit.spark, x, y, vx: Math.sin(a) * v, vy: Math.cos(a) * v, drag: 3, life: 0.35 + Math.random() * 0.3, size: s * (0.35 + Math.random() * 0.4), spin: some(9), fx: { light: 1, warm: 1 } });
    }
  }
  /** Little bits of whatever was eaten. */
  crumbs(food: number, x: number, y: number, n = 6) {
    if (food === NONE) return;
    const { fs, kit } = this.v;
    for (let i = 0; i < n; i++) this.add({ s: kit.foods[food], x: x + some(14) * fs, y, vx: some(170) * fs, vy: -Math.random() * 130 * fs, g: 620 * fs, life: 0.5 + Math.random() * 0.3, size: fs * (0.1 + Math.random() * 0.1), spin: some(12), turn: some(6), fx: { light: 0.5, warm: 0.6 } });
  }
  say(text: string, x: number, y: number, o: { colour?: string; life?: number; size?: number; rise?: number } = {}) {
    const s = this.v.words(text, o.colour), k = Math.max(this.v.s, 0.6) * (o.size ?? 0.9), half = (s.w * k) / 2 + 8, life = o.life ?? 1.4, at = clamp(x, half, this.v.L.w - half);
    // Words rise, but never off the screen or into an announcement.
    const news = this.news(), top = news && at + half > news.left && at - half < news.right ? news.bottom + 20 * k : 34, from = Math.max(top, y);
    this.add({ s, word: [text, o.colour], x: at, y: from, vy: -Math.min((o.rise ?? 34) * this.v.s, (from - top) / life), life, size: k, turn: some(0.12), fx: { light: 0.9, warm: 1 } });
  }
  /** A small heart, delivered by hand. */
  heart(x0: number, y0: number, x: number, y: number) {
    this.add({ s: this.v.kit.heart, x: x0, y: y0, life: 0.95, size: this.v.s * 0.9, fx: { light: 0.8, warm: 1 }, to: { x, y, x0, y0, bend: (Math.random() < 0.5 ? -1 : 1) * 0.22 } });
  }
  ring(x: number, y: number, life: number) {
    this.add({ s: this.v.kit.ring, x, y, life, size: this.v.s * 1.3, spin: 1.4, grow: -this.v.s * 0.3, fx: { light: 0.9, warm: 0.4 } });
  }
  float(food: number, x: number, y: number, life: number) {
    this.add({ s: this.v.kit.foods[food], x, y, life, size: this.v.fs * 0.8, vy: 5, spin: 0.5, fx: { light: 0.8, warm: 0.5, alpha: 0.85 } });
  }
  gust(x: number, y: number, power: number) {
    const { L, kit, s } = this.v, a = Math.atan2(y, x), v = 500 + power * 900;
    this.add({ s: kit.streak, x: Math.random() * L.w, y: Math.random() * L.h, vx: Math.cos(a) * v, vy: Math.sin(a) * v, turn: a, life: 0.5, size: s * (1.4 + Math.random() * 2), fx: { add: true, light: 0.35 * power, tint: [0.7, 0.85, 1] } });
  }
  snore(x: number, y: number) {
    this.say("z", x + some(10), y, { life: 2, size: 0.55 + Math.random() * 0.4, rise: 40, colour: "#bcd4ff" });
  }

  /** Somebody at the table catches it before it lands. */
  toss(food: number, x0: number, y0: number, x: number, y: number) {
    this.add({ s: this.v.kit.foods[food], x: x0, y: y0, life: 0.62, size: this.v.fs * 0.72, fx: { light: 0.55, warm: 0.6 }, to: { x, y, x0, y0, bend: x0 < x ? -0.3 : 0.3 } });
  }

  /** Food lands on the cloth. `x`, `y` in shared table space. */
  drop(food: number, x: number, y: number) {
    const d = Math.hypot(x, y), k = d > 1.12 ? 1.12 / d : 1;
    if (this.mess.length > 24) this.mess.shift();
    this.mess.push({ food, x: x * k, y: y * k, age: 0, turn: some(2.4), eaten: 0 });
    const p = this.v.place(x * k, y * k);
    this.crumbs(food, p.x, p.y, 5);
  }

  step(dt: number) {
    for (const m of this.motes) {
      m.age += dt;
      if (m.to) {
        const u = smooth(0, 1, m.age / m.life), { x, y, x0, y0, bend } = m.to, arc = Math.sin(u * Math.PI) * bend;
        m.x = x0 + (x - x0) * u + (y - y0) * arc;
        m.y = y0 + (y - y0) * u - (x - x0) * arc;
        continue;
      }
      m.vy += m.g * dt;
      const k = Math.exp(-m.drag * dt);
      m.vx *= k; m.vy *= k;
      m.x += m.vx * dt; m.y += m.vy * dt;
      m.turn += m.spin * dt;
      m.size = Math.max(0, m.size + m.grow * dt);
    }
    this.motes = this.motes.filter((m) => m.age < m.life);
    this.scurry(dt);
    this.mess = this.mess.filter((m) => m.eaten < 1);
  }

  /** The mouse comes out for dropped food, eats it, and is never quite the same size again. */
  private scurry(dt: number) {
    const m = this.mouse, meal = this.seated ? undefined : this.mess.find((q) => q.age > 0.7);
    for (const q of this.mess) q.age += dt;
    const edge = Math.atan2(m.x, m.y), hx = Math.sin(edge) * 1.02, hy = Math.cos(edge) * 1.02;
    const tx = meal ? meal.x : hx, ty = meal ? meal.y : hy, dx = tx - m.x, dy = ty - m.y, d = Math.hypot(dx, dy);
    if (meal) m.out = Math.min(1, m.out + dt * 4);
    else if (d < 0.06) m.out = Math.max(0, m.out - dt * 2.5);
    if (m.out <= 0 && !meal) return;
    if (meal && d < 0.09) {
      meal.eaten += dt * 1.1;
      m.chew += dt;
      if (Math.floor(m.chew * 6) !== Math.floor((m.chew - dt) * 6)) this.onMunch();
      if (meal.eaten >= 1) m.eaten++;
    } else if (d > 0.03) {
      const v = Math.min((1.25 - m.fat * 0.4) * dt, d);
      m.x += (dx / d) * v;
      m.y += (dy / d) * v;
      m.run += dt;
    }
    m.fat = ease(m.fat, clamp(m.eaten / 16), 3, dt);
    const a = this.v.place(m.x, m.y), b = this.v.place(tx, ty);
    if (Math.abs(b.x - a.x) > 3) m.face = b.x > a.x ? 1 : -1;
  }

  /** Under the spoons: the mess and the mouse. */
  low(w: World) {
    const { v } = this, { R, kit, fs } = v, l = 0.45 + v.dawn * 0.3;
    for (const q of this.mess) {
      const p = v.place(q.x, q.y), drop = 1 + 0.5 * (1 - smooth(0, 0.18, q.age)), left = 1 - q.eaten * 0.85;
      R.sprite(kit.shade, p.x + 2 * fs, p.y + 10 * fs, fs * 0.62 * left, { sy: 0.6 });
      R.sprite(kit.foods[q.food], p.x, p.y, fs * 0.66 * drop * left, { turn: q.turn, light: l, warm: 0.5 });
    }
    const m = this.mouse;
    if (m.out <= 0 || w.phase === "idle") return;
    const p = v.place(m.x, m.y), k = fs * (0.72 + m.fat * 0.75) * m.out, chew = this.mess.length ? Math.sin(m.chew * 38) * 0.05 : 0;
    R.sprite(kit.shade, p.x, p.y + 14 * k, k * 0.9, { sy: 0.4 });
    R.sprite(kit.mouse, p.x, p.y - Math.abs(Math.sin(m.run * 24)) * 3 * k, k, { sx: m.face * (1 + m.fat * 0.15), sy: 1 + m.fat * 0.45 + chew, turn: Math.sin(m.run * 24) * 0.06, light: l, warm: 0.55 });
  }

  high() {
    const { R } = this.v;
    // When the sheet of pictures has been painted again, old sparks no longer know where theirs is.
    if (this.wiped !== R.wiped) {
      this.wiped = R.wiped;
      this.motes = this.motes.filter((m) => m.word);
    }
    for (const m of this.motes) {
      const u = m.age / m.life, pop = Math.min(1, m.age * 9), fade = 1 - smooth(0.62, 1, u);
      const f = m.fx;
      R.sprite(m.word ? this.v.words(...m.word) : m.s, m.x, m.y, m.size * (f.add ? 1 : pop), { ...f, turn: m.turn, alpha: (f.alpha ?? 1) * fade });
    }
  }
}
