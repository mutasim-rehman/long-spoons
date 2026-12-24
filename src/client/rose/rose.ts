import { FOODS } from "../../shared/foods.ts";
import { clamp, ease, lerp, rng, smooth, TAU } from "../../shared/math.ts";
import type { NightRecord } from "../../shared/protocol.ts";
import { STRANGER } from "../../shared/table.ts";
import type { Fx, Renderer, Sky, Sprite } from "../gl/renderer.ts";
import { type Costume, costume } from "../glass/costume.ts";
import { drawGlow, drawSpark, FOOD_ART } from "../glass/foods.ts";
import { drawLid, drawLips, drawPupil } from "../glass/guests.ts";
import { drawHeart, drawMouse, drawScroll, TEXT } from "../glass/props.ts";
import { around, eaten, FACE_AT, FACE_R, GEM_AT, GEM_R, given, GROUP, paintRose, type Plan, spot, SUN_R } from "./paint.ts";

/** Seconds from the first pane to the sunrise. */
export const RAISING = 5.2;
interface XY { x: number; y: number }
interface Portrait { seat: number; dress: Costume; from: XY & { s: number }; hop: number; blink: number; next: number; name: Sprite | null }
interface Spark { s: Sprite; x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; to?: XY & { x0: number; y0: number } }

/** The finished window: goes up pane by pane, then sits in the morning light. */
export class Rose {
  plan: Plan = { w: 1, h: 1, x: 0, y: 0, r: 1 };
  record: NightRecord | null = null;
  /** Seconds since the first pane went in. */
  age = 0;
  fade = 1;
  /** Which guest is being looked at, counted from the bottom, or -1. */
  focus = -1;
  /** Called as each guest's panes go in, for the sound. */
  onPane: (k: number, along: number) => void = () => {};
  onSun: () => void = () => {};
  seats: number[] = [];
  private you = 0;
  private wall = true;
  private faces: Portrait[] = [];
  private gems: { dress: Costume | null; sprite: Sprite | null; fed: number }[] = [];
  private sun!: Costume;
  private kit!: { glow: Sprite; spark: Sprite; heart: Sprite; lid: Sprite; lips: Sprite[]; pupils: Record<string, Sprite> };
  private wiped = -1;
  private sparks: Spark[] = [];
  private lit = new Float32Array(6).fill(1);
  private struck = 0;
  private risen = false;

  constructor(readonly R: Renderer) {}

  /** Put a night on the wall. `from` is where each guest's portrait starts, for the walk from the table to the window. */
  hang(n: NightRecord, plan: Plan, you = 0, o: { from?: (seat: number) => XY & { s: number }; wall?: boolean; done?: boolean } = {}) {
    Object.assign(this, { record: n, plan, you, wall: o.wall ?? true, age: o.done ? 99 : 0, focus: -1, sparks: [], struck: 0, risen: !!o.done });
    this.seats = around(you);
    this.faces = this.seats.map((seat, k) => {
      const [x, y] = spot(plan, FACE_AT, (k / 6) * TAU);
      return { seat, dress: null as unknown as Costume, from: o.from?.(seat) ?? { x, y, s: 1 }, hop: 0, blink: 0, next: Math.random() * 4, name: null };
    });
    this.repaint();
  }
  /** After the screen changes size. */
  move(plan: Plan) {
    this.plan = plan;
    this.repaint();
  }
  private repaint() {
    const n = this.record;
    if (!n) return;
    this.R.paintGround(n.seed, (g) => paintRose(g, this.plan, n, this.you, this.wall), 1);
    this.bake();
  }

  private bake() {
    const { R, plan: P } = this, n = this.record!, bake: Renderer["bake"] = (...a) => R.bake(...a), r = rng(n.seed ^ 0x51ab);
    const px = (radius: number) => Math.min((radius * P.r * R.dpr) / 100, 2.4), face = px(FACE_R), gem = px(GEM_R);
    R.clearAtlas();
    this.wiped = R.wiped;
    const small = document.createElement("canvas").getContext("2d")!;
    small.font = `600 23px ${TEXT}`;
    for (const f of this.faces) {
      const s = n.seats[f.seat];
      f.dress = costume(bake, s.guest, f.seat, face);
      const w = Math.max(44, small.measureText(s.name).width + 18);
      f.name = P.r > 205 ? bake(w + 44, 56, w / 2 + 22, 22, face * 1.02, n.seed + f.seat, (g) => drawScroll(g, w, s.name, s.person)) : null;
    }
    const visits = n.strangers.filter((s) => s.id !== "sun").slice(0, 3), foods = [Math.floor(r() * FOODS.length), Math.floor(r() * FOODS.length)];
    const food = (i: number) => bake(108, 108, 54, 54, gem * 1.8, i, FOOD_ART[FOODS[foods[i]].id]);
    this.gems = [0, 1, 2].flatMap((i) => [
      visits[i] ? { dress: costume(bake, visits[i].id, STRANGER, gem), sprite: null, fed: visits[i].fed } : { dress: null, sprite: food(i % 2), fed: 1 },
      i === 1 ? { dress: null, sprite: bake(122, 50, 70, 30, gem * 1.4, 4, drawMouse), fed: 2 + clamp(n.spilled / 26) } : { dress: null, sprite: food(i ? 1 : 0), fed: 1 },
    ]);
    this.sun = costume(bake, "sun", STRANGER, px(SUN_R));
    const kinds = new Set([...this.faces.map((f) => f.dress), ...this.gems.flatMap((g) => g.dress ?? []), this.sun].map((d) => d.art.pupil ?? "round"));
    this.kit = {
      glow: bake(120, 120, 60, 60, 1, 3, drawGlow), spark: bake(30, 30, 15, 15, Math.max(1, face * 1.5), 3, drawSpark), heart: bake(62, 58, 31, 26, face * 1.4, 3, drawHeart),
      lid: bake(36, 32, 18, 16, face, 2, drawLid), lips: [-0.9, 0.1, 0.9].map((m) => bake(44, 28, 22, 14, face, 2, (g) => drawLips(g, m))),
      pupils: Object.fromEntries([...kinds].map((k) => [k, bake(24, 24, 12, 12, face, 1, (g) => drawPupil(g, k))])),
    };
  }

  /** How far the window has got, 0 to 1. */
  private get raised() { return clamp((this.age - 0.7) / (RAISING - 1.4)); }
  private get morning() { return smooth(RAISING - 0.5, RAISING + 1.6, this.age); }
  get fedSun() { return (this.record?.strangers.at(-1)?.fed ?? 0) > 0.99; }

  /** The guest under a point on the screen, or -1. */
  hit(x: number, y: number): number {
    const P = this.plan, d = Math.hypot(x - P.x, y - P.y) / P.r;
    if (d > 0.95 || d < SUN_R) return -1;
    return Math.round((((Math.atan2(x - P.x, y - P.y) + TAU) % TAU) / TAU) * 6) % 6;
  }
  face(k: number): XY {
    const [x, y] = spot(this.plan, FACE_AT, (k / 6) * TAU);
    return { x, y };
  }
  /** A small heart, from one guest to another. */
  heart(from: number, to: number) {
    const a = this.face(from), b = this.face(to);
    this.sparks.push({ s: this.kit.heart, x: a.x, y: a.y, vx: 0, vy: 0, age: 0, life: 0.95, size: (FACE_R * this.plan.r) / 100 * 1.1, to: { ...b, x0: a.x, y0: a.y } });
    setTimeout(() => { if (this.faces[to]) this.faces[to].hop = 1; }, 850);
  }
  private burst(p: XY, n: number, v: number) {
    const s = (FACE_R * this.plan.r) / 100;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, k = v * (0.4 + Math.random()) * this.plan.r;
      this.sparks.push({ s: this.kit.spark, x: p.x, y: p.y, vx: Math.sin(a) * k, vy: Math.cos(a) * k, age: 0, life: 0.6 + Math.random() * 0.9, size: s * (0.5 + Math.random() * 0.7) });
    }
  }

  draw(dt: number, t: number) {
    const { R, plan: P } = this, n = this.record;
    if (!n) return;
    if (this.wiped !== R.wiped) this.bake();
    this.age += dt;
    const up = this.raised, day = this.morning, gold = this.fedSun, warm = (0.5 + 0.5 * (n.light / 70)) * (1 - day * 0.12);
    if (this.age > RAISING - 0.35 && !this.risen) {
      this.risen = true;
      this.onSun();
      if (gold) this.burst(P, 46, 0.9);
      for (const f of this.faces) f.hop = 1;
    }
    const step = Math.floor(up * 30);
    if (step > this.struck && up < 1) {
      this.struck = step;
      this.onPane(step % 6, up);
    }

    R.scene = 1;
    R.begin(t);
    R.panes.fill(0.5);
    R.warmth.fill(0);
    R.build.fill(3);
    const cold = lerp(0.42, gold ? 0.56 : 0.6, day);
    for (let k = 0; k < 6; k++) {
      this.lit[k] = ease(this.lit[k], this.focus < 0 ? 1 : this.focus === k ? 1.3 : 0.26, 9, dt);
      const l = this.lit[k], face = smooth(0.4, 1.1, this.age);
      R.panes[GROUP.TAIL + k] = cold * l;
      R.warmth[GROUP.TAIL + k] = warm * 0.62 * l;
      R.build[GROUP.TAIL + k] = up * 1.03;
      R.panes[GROUP.FACE + k] = cold * 0.72 * l * face;
      R.warmth[GROUP.FACE + k] = warm * 0.4 * l * face;
    }
    const soft = smooth(0, 1.4, this.age), rest = this.focus < 0 ? 1 : 0.5;
    R.panes[GROUP.DARK] = lerp(0.3, 0.4, day) * soft * rest;
    R.panes[GROUP.FIELD] = lerp(0.36, 0.42, day) * soft;
    R.panes[GROUP.RIM] = R.panes[GROUP.BAND] = lerp(0.34, 0.5, day) * soft;
    R.warmth[GROUP.RIM] = R.warmth[GROUP.BAND] = 0.16 * soft;
    R.panes[GROUP.GEM] = lerp(0.3, 0.42, day) * soft * rest;
    R.panes[GROUP.SUN] = lerp(0.12, 0.42, day) * soft;
    R.warmth[GROUP.SUN] = gold ? day * 0.55 : 0.02;
    R.panes[GROUP.STONE] = 0.004;

    this.gems.forEach((g, i) => {
      const [x, y] = spot(P, GEM_AT, ((i + 0.5) / 6) * TAU), s = (GEM_R * 0.92 * P.r) / 100, in_ = smooth(0.8 + i * 0.35, 1.2 + i * 0.35, this.age), fed = Math.min(1, g.fed);
      if (in_ <= 0) return;
      const look: Fx = { light: lerp(0.3, 0.46, day) * rest * (0.4 + 0.6 * fed), warm: 0.75 * fed * rest * (1 - day * 0.15) };
      if (g.dress) this.portrait(g.dress, x, y, s * in_, look, { sleepy: fed > 0.99 ? 1 : 0, mood: fed > 0.99 ? 2 : 0, blink: 0, tilt: Math.sin(t * 0.7 + i) * 0.03, wide: g.dress.art.name === "The Moon" ? lerp(0.62, 1.06, fed) : 1 });
      else if (g.sprite) {
        const fat = g.fed >= 2 ? g.fed - 2 : -1, k = fat < 0 ? s * 1.5 : s * (1.15 + fat * 0.35);
        R.sprite(g.sprite, x + (fat < 0 ? 0 : 7 * k), y + (fat < 0 ? 0 : 6 * k), k * in_, { ...look, sy: fat < 0 ? 1 : 1 + fat * 0.7, sx: fat < 0 ? 1 : 1 + fat * 0.12 });
      }
    });

    // The Sun gets up in the middle, if she was fed.
    const rise = smooth(RAISING - 0.6, RAISING + 0.5, this.age), ss = (SUN_R * P.r) / 100;
    if (gold) R.sprite(this.kit.glow, P.x, P.y, ss * (2 + day * 5), { add: true, light: day * 0.16, tint: [1, 0.72, 0.3] });
    if (rise > 0) this.portrait(this.sun, P.x, P.y, ss * (0.6 + 0.36 * rise), { light: gold ? 0.62 * rise : 0.3 * rise, warm: gold ? 0.72 * rise : 0.02, alpha: rise }, { sleepy: gold ? 0 : 1, mood: gold ? 2 : 0, blink: 0, tilt: Math.sin(t * 0.4) * 0.05, wide: 1 });

    const walk = smooth(0, 1.25, this.age);
    this.faces.forEach((f, k) => {
      const p = this.face(k), s = (FACE_R * P.r) / 100, x = lerp(f.from.x, p.x, walk), y = lerp(f.from.y, p.y, walk) - Math.sin(walk * Math.PI) * 26, size = lerp(f.from.s === 1 ? s : f.from.s, s, walk);
      f.hop = Math.max(0, f.hop - dt * 2);
      if (t > f.next) { f.blink = 1; f.next = t + 2 + Math.random() * 4; }
      f.blink = Math.max(0, f.blink - dt * 7);
      const l = this.lit[k], got = eaten(n, f.seat), mood = got > 9 ? 2 : got > 4 ? 1 : 0;
      this.portrait(f.dress, x, y - Math.sin(f.hop * Math.PI) * 10 * s, size, { light: lerp(0.5, 0.52, day) * l, warm: (0.3 + 0.45 * smooth(2, 20, got)) * (1 - day * 0.15) * l }, { sleepy: 0, mood: day > 0.5 && gold ? 2 : mood, blink: f.blink, tilt: Math.sin(t * 0.8 + k * 2) * 0.03, wide: 1 });
      if (f.name) {
        const k2 = s * 0.98, fit = Math.min(1, (FACE_R * 2.02 * P.r) / (f.name.w * k2));
        R.sprite(f.name, p.x, p.y + s * 84, k2 * fit, { light: 0.55 * l, warm: 0.4 * l, alpha: smooth(1, 1.5, this.age) });
      }
    });

    for (const q of this.sparks) {
      q.age += dt;
      if (q.to) {
        const u = smooth(0, 1, q.age / q.life), dx = q.to.x - q.to.x0, dy = q.to.y - q.to.y0, bend = Math.sin(u * Math.PI) * 0.22;
        q.x = q.to.x0 + dx * u + dy * bend;
        q.y = q.to.y0 + dy * u - dx * bend;
      } else {
        q.vx *= Math.exp(-2.2 * dt); q.vy *= Math.exp(-2.2 * dt);
        q.x += q.vx * dt; q.y += q.vy * dt;
      }
      R.sprite(q.s, q.x, q.y, q.size, { light: 0.9, warm: 1.1, alpha: 1 - smooth(0.6, 1, q.age / q.life), turn: q.to ? 0 : q.age * 3 });
    }
    this.sparks = this.sparks.filter((q) => q.age < q.life);
    R.end(this.sky(t, day, gold));
  }

  private portrait(c: Costume, x: number, y: number, s: number, look: Fx, m: { sleepy: number; mood: number; blink: number; tilt: number; wide: number }) {
    const { R, kit } = this, { art } = c, cos = Math.cos(m.tilt), sin = Math.sin(m.tilt), hy = y - 8 * s;
    const at = (ox: number, oy: number): XY => ({ x: x + (ox * m.wide * cos - oy * sin) * s, y: hy + (ox * m.wide * sin + oy * cos) * s });
    R.sprite(c.body, x, y, s, look);
    if (c.ear && art.ear) for (const d of [1, -1]) {
      const q = at(art.ear.x * d, art.ear.y);
      R.sprite(c.ear, q.x, q.y, s, { ...look, sx: d, turn: m.tilt + d * 0.08 });
    }
    R.sprite(c.head, x, hy, s, { ...look, turn: m.tilt, sx: m.wide });
    const kind = art.pupil ?? "round", shut = Math.max(m.sleepy * 0.92, Math.sin(m.blink * Math.PI));
    // Sprites here were drawn for the big portraits, so smaller ones shrink them.
    for (const [ex, ey, r] of art.eyes) {
      const q = at(ex, ey + 1.5);
      R.sprite(kit.pupils[kind], q.x, q.y, s * (r / 13.5), { light: 0.6, warm: 0.6, alpha: look.alpha, turn: m.tilt });
      if (kind === "wisp" || shut < 0.12) continue;
      const l = at(ex, ey - r * 0.86 * (1 - shut));
      R.sprite(kit.lid, l.x, l.y, s * (r / 14), { ...look, sy: shut, turn: m.tilt, tint: c.tint });
    }
    if (art.jaw && !art.lipless) {
      const q = at(art.mouth.x, art.mouth.y);
      R.sprite(c.jaw, q.x, q.y, s, { ...look, turn: m.tilt, sy: 0.05, sx: 0.8 });
    } else if (!art.lipless) {
      const q = at(art.mouth.x, art.mouth.y + 7);
      R.sprite(kit.lips[m.mood], q.x, q.y, s, { ...look, turn: m.tilt, sx: (art.mouth.w / 15) * m.wide });
    }
  }

  private sky(t: number, day: number, gold: boolean): Sky {
    const P = this.plan, H = P.h, mixed = (a: number[], b: number[]) => a.map((v, i) => v + (b[i] - v) * day) as [number, number, number];
    return {
      top: mixed([0.16, 0.24, 0.6], gold ? [0.5, 0.5, 0.78] : [0.46, 0.52, 0.62]), low: mixed([0.12, 0.17, 0.44], gold ? [1.0, 0.68, 0.48] : [0.56, 0.6, 0.66]),
      sun: [P.x / H, (P.y + P.r * lerp(0.9, 0.05, day)) / H, (P.r / H) * 0.62, day * (gold ? 0.36 : 0.08)], sunColour: gold ? [1.6, 1, 0.55] : [0.8, 0.85, 0.95],
      snow: 1.2 * (1 - day), candle: [P.x, P.y, P.r * 1.05, 0.85 + day * 0.7 + 0.05 * Math.sin(t * 9)],
      bloom: 0.07, rays: gold ? day * 0.13 : 0, exposure: 1.4, fade: this.fade,
    };
  }

  /** Who gave what, for the words beside the window. */
  tally(k: number) {
    const n = this.record!, seat = this.seats[k];
    return { seat, ...n.seats[seat], gave: given(n, seat), ate: eaten(n, seat) };
  }
}
