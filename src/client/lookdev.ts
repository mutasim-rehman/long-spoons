/** The whole cast on one sheet, for judging the art. Not part of the game. */
import { rgb } from "./glass/glazier.ts";
import { circle } from "./glass/glazier.ts";
import { drawJaw, drawLid, drawLips, drawPupil, GUESTS, type Pupil, VISITORS } from "./glass/guests.ts";
import { C, CHAIRS } from "./glass/palette.ts";
import { Renderer, type Sky } from "./gl/renderer.ts";

const q = new URLSearchParams(location.search);
const only = q.get("only")?.split(",");
const canvas = document.querySelector("canvas")!;
const R = new Renderer(canvas);
const W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio);
R.resize(W, H, dpr);
const cast = Object.entries({ ...GUESTS, ...VISITORS }).filter(([id]) => !only || only.includes(id));
const cols = Number(q.get("cols") ?? 6), rows = Math.ceil(cast.length / cols);
const s = Math.min(W / cols / 220, H / rows / 220), px = s * dpr;
const t0 = performance.now();
const disc = new Path2D("M-94 0A94 94 0 1 0 94 0A94 94 0 1 0 -94 0");
const lid = R.bake(36, 32, 18, 16, px, 2, drawLid);
const lips = [-0.9, 0.9].map((m) => R.bake(44, 28, 22, 14, px, 2, (g) => drawLips(g, m)));
const pupils = Object.fromEntries((["round", "slit", "bar", "wisp"] as Pupil[]).map((k) => [k, R.bake(24, 24, 12, 12, px, 1, (g) => drawPupil(g, k))]));
const people = cast.map(([, art], i) => {
  const c = CHAIRS[i % 7], d = CHAIRS[(i + 3) % 7], b = art.box ?? [-75, -72, 150, 130];
  return {
    art,
    pane: R.bake(200, 200, 100, 100, px, i, (g) => g.pane(circle(0, 0, 94), i > 9 ? C.night : c.deep, 5)),
    body: R.bake(192, 74, 96, -20, px, i, (g) => g.inside(disc, () => art.body(g, d.pane, c.spoon))),
    head: R.bake(b[2], b[3], -b[0], -b[1], px, i + 20, (g) => art.head(g, d.pane, c.spoon)),
    ear: art.ear && R.bake(art.ear.box[2], art.ear.box[3], -art.ear.box[0], -art.ear.box[1], px, 5, (g) => art.ear!.draw(g)),
    jaw: R.bake(108, 84, 54, 14, px, 5, (g) => (art.jaw ? art.jaw(g) : drawJaw(g, art.mouth.w, art.skin))),
  };
});
console.log(`baked ${people.length} in ${(performance.now() - t0).toFixed(0)} ms`);

function frame(now: number) {
  const t = now / 1000;
  R.begin(t);
  people.forEach((p, i) => {
    const x = ((i % cols) + 0.5) * (W / cols), y = (Math.floor(i / cols) + 0.5) * (H / rows);
    const open = q.has("open") ? 1 : i % 2, light = 0.5, warm = q.has("cold") ? 0 : 0.55;
    R.sprite(p.pane, x, y, s, { light: 0.6, warm: warm * 0.5 });
    R.sprite(p.body, x, y, s, { light, warm });
    const hy = y - 8 * s, e = p.art.ear;
    if (p.ear && e) for (const d of [1, -1]) R.sprite(p.ear, x + e.x * s * d, hy + e.y * s, s, { light, warm, sx: d, turn: d * 0.1 });
    R.sprite(p.head, x, hy, s, { light, warm });
    p.art.eyes.forEach(([ex, ey, r]) => {
      R.sprite(pupils[p.art.pupil ?? "round"], x + (ex + 2) * s, hy + (ey + 2) * s, s * (r / 13.5));
      if (q.has("blink")) R.sprite(lid, x + ex * s, hy + ey * s, s * (r / 14), { light, warm, tint: rgb(p.art.skin).map((v) => v ** 2.2) as [number, number, number] });
    });
    const mx = x + p.art.mouth.x * s, my = hy + p.art.mouth.y * s;
    if (open) R.sprite(p.jaw, mx, my, s, { light, warm });
    else if (!p.art.lipless) R.sprite(lips[i % 4 ? 1 : 0], mx, my + 7 * s, s, { light, warm, sx: p.art.mouth.w / 15 });
  });
  const sky: Sky = {
    top: [0.3, 0.4, 0.8], low: [0.3, 0.36, 0.7], sun: [0, 0, 0.3, 0], sunColour: [0, 0, 0], snow: 0,
    candle: [W / 2, H / 2, H, 0.6], bloom: 0.05, rays: 0, exposure: 1.4, fade: 1,
  };
  R.end(sky);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
