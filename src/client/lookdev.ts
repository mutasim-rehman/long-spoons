/** A still life for judging the art. Not part of the game. */
import { SEATS } from "../shared/table.ts";
import { Layout } from "./game/layout.ts";
import { drawBowl, drawFist, drawGlow, drawShade, drawShaft, FOOD_ART } from "./glass/foods.ts";
import { paintGround, PANE } from "./glass/ground.ts";
import { drawJaw, drawLips, drawPupil, GUESTS } from "./glass/guests.ts";
import { CHAIRS } from "./glass/palette.ts";
import { Renderer, type Sky } from "./gl/renderer.ts";

const q = new URLSearchParams(location.search);
const dawn = Number(q.get("dawn") ?? 0);
const canvas = document.querySelector("canvas")!;
const R = new Renderer(canvas);
const W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio);
R.resize(W, H, dpr);
const L = new Layout(W, H, W < H ? 54 : 0, 0);
const t0 = performance.now();
R.paintGround(7, (g) => paintGround(g, L, 0));
const s = L.pane / 100, px = s * dpr;
const names = Object.keys(GUESTS);
const guests = Array.from({ length: SEATS }, (_, k) => {
  const art = GUESTS[names[k % names.length]], chair = CHAIRS[k], next = CHAIRS[(k + 3) % SEATS];
  return {
    art,
    body: R.bake(200, 90, 100, -22, px, k, (g) => g.inside(new Path2D("M-94 0A94 94 0 1 0 94 0A94 94 0 1 0 -94 0"), () => art.body(g, next.pane, chair.spoon))),
    head: R.bake(150, 130, 75, 72, px, k + 20, (g) => art.head(g, next.pane, chair.spoon)),
    ear: art.ear && R.bake(art.ear.box[2], art.ear.box[3], -art.ear.box[0], -art.ear.box[1], px, 5, (g) => art.ear!.draw(g)),
    jaw: R.bake(90, 80, 45, 14, px, 5, (g) => drawJaw(g, 0.95, art.mouth.w, art.skin)),
    lips: R.bake(70, 40, 35, 20, px, 5, (g) => drawLips(g, art.mouth.w, k % 2 ? 0.9 : -0.9)),
    fist: R.bake(60, 70, 30, 24, px, 5, (g) => drawFist(g, art.skin, next.pane)),
  };
});
const pupils = { round: R.bake(24, 24, 12, 12, px, 1, (g) => drawPupil(g)), slit: R.bake(24, 24, 12, 12, px, 1, (g) => drawPupil(g, "slit")), bar: R.bake(24, 24, 12, 12, px, 1, (g) => drawPupil(g, "bar")) };
const fs = Math.min(L.table.x, L.table.y) * 0.0046, fpx = fs * dpr;
const foods = Object.entries(FOOD_ART).map(([id, draw], i) => ({ id, s: R.bake(108, 108, 54, 54, fpx, i, draw) }));
const bowl = R.bake(140, 76, 88, 38, fpx, 3, drawBowl);
const shaft = R.bake(64, 24, 0, 12, fpx, 3, drawShaft);
const glow = R.bake(120, 120, 60, 60, dpr, 3, drawGlow);
const shade = R.bake(120, 120, 60, 60, 0.6, 3, drawShade);
console.log(`baked in ${(performance.now() - t0).toFixed(0)} ms`);
const mixv = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t) as [number, number, number];
const fullness = [0.85, 0.15, 1, 0.05, 0.7, 0.3, 1];

function frame(now: number) {
  const t = now / 1000;
  R.begin(t);
  R.panes.fill(0.4); R.warmth.fill(0);
  const cold = (f: number) => 0.5 - 0.1 * f + dawn * 0.5, hot = (f: number) => f * f * 0.95 * (1 - dawn * 0.45);
  fullness.forEach((f, k) => { R.panes[k] = cold(f) * 0.8; R.warmth[k] = hot(f) * 0.62; });
  R.panes[PANE.TABLE] = 0.32 + dawn * 0.4; R.warmth[PANE.TABLE] = 0.66 * (1 - dawn * 0.4);
  R.panes[PANE.GROUND] = 0.8; R.warmth[PANE.GROUND] = 0.05; R.panes[PANE.BORDER] = 0.6; R.panes[PANE.CLOCK] = 0.6;
  L.seats.forEach((p, k) => {
    const u = guests[k], f = fullness[k], light = cold(f), warm = hot(f);
    const open = k === 2 || k === 5;
    R.sprite(u.body, p.x, p.y, s, { light, warm });
    const hy = p.y - 8 * s;
    if (u.ear) for (const d of [1, -1]) R.sprite(u.ear, p.x + u.art.ear!.x * s * d, hy + u.art.ear!.y * s, s, { light, warm, sx: d, turn: d * 0.12 });
    R.sprite(u.head, p.x, hy, s, { light, warm });
    for (const [x, y] of u.art.eyes) R.sprite(pupils[u.art.pupil ?? "round"], p.x + (x + (L.centre.x - p.x) * 0.03) * s, hy + (y + 2) * s, s);
    R.sprite(open ? u.jaw : u.lips, p.x + u.art.mouth.x * s, hy + (u.art.mouth.y + (open ? 0 : 7)) * s, s, { light, warm });
  });
  foods.slice(0, 8).forEach((f, i) => {
    const a = (i / 8) * Math.PI * 2 + t * 0.03, p = L.toScreen(Math.sin(a) * 0.66, Math.cos(a) * 0.66);
    R.sprite(shade, p.x + 2, p.y + 5 * fs * 5, fs * 0.95, {});
    R.sprite(f.s, p.x, p.y, fs, { light: 0.5, warm: 0.62 });
  });
  const spoon = (k: number, tx: number, ty: number, food: number) => {
    const p = L.seats[k], hx = p.x + (L.centre.x - p.x) * 0.2, hy = p.y + (k ? (L.centre.y - p.y) * 0.2 + 40 * s : -L.pane * 0.8);
    const a = Math.atan2(ty - hy, tx - hx), len = Math.hypot(tx - hx, ty - hy), step = 64 * fs;
    const tint = CHAIRS[k].spoon, n = Number.parseInt(tint.slice(1), 16), col = [((n >> 16) / 255) ** 2.2, (((n >> 8) & 255) / 255) ** 2.2, ((n & 255) / 255) ** 2.2] as const;
    for (let d = 60 * fs; d < len + 260 * s; d += step) R.sprite(shaft, tx - Math.cos(a) * d, ty - Math.sin(a) * d, fs, { turn: a + Math.PI, tint: col, light: 0.5, warm: 0.5 });
    R.sprite(bowl, tx, ty, fs, { turn: a, light: 0.5, warm: 0.6 });
    if (food >= 0) R.sprite(foods[food].s, tx, ty - 6 * fs, fs * 0.92, { light: 0.55, warm: 0.72 });
    R.sprite(guests[k].fist, hx, hy, s, { turn: a + Math.PI / 2, light: cold(fullness[k]), warm: hot(fullness[k]) });
  };
  const m2 = L.seats[2], m5 = L.seats[5];
  spoon(0, m5.x + L.pane * 0.5, m5.y + L.pane * 0.2, 1);
  spoon(4, m2.x - L.pane * 0.5, m2.y + L.pane * 0.25, 3);
  spoon(1, L.centre.x - 30, L.centre.y + 20, 6);
  R.sprite(glow, m2.x, m2.y, s * 2.2, { add: true, light: 0.16, tint: [1, 0.7, 0.35] });
  const sky: Sky = {
    top: mixv([0.15, 0.24, 0.62], [0.62, 0.62, 0.92], dawn), low: mixv([0.10, 0.17, 0.46], [1.5, 0.98, 0.72], dawn),
    sun: dawn ? [(W / H) * 0.5, 1.02 - dawn * 0.45, 0.34, dawn * 1.1] : [(W / H) * 0.78, 0.08, 0.3, 0.75],
    sunColour: dawn ? [1.7, 1.0, 0.5] : [0.42, 0.56, 0.95],
    snow: 1.5 * (1 - dawn), candle: [L.centre.x, L.centre.y, L.unit * 1.1, 1.0],
    bloom: 0.06, rays: dawn * 0.10, exposure: 1.45 - dawn * 0.35, fade: 1,
  };
  R.end(sky);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
(window as unknown as { ready: boolean }).ready = true;
