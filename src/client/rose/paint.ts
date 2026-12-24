import { TAU } from "../../shared/math.ts";
import type { NightRecord } from "../../shared/protocol.ts";
import { STRANGER } from "../../shared/table.ts";
import { circle, type Glazier, mix, polygon, type Pt } from "../glass/glazier.ts";
import { mark, sprig } from "../glass/ground.ts";
import { C, CHAIRS } from "../glass/palette.ts";

/**
 * The finished window.
 *
 * Every mouthful somebody gave is one pane of glass. Six guests sit in the middle. What each of them
 * gave fans out behind them like a peacock's tail, and each pane has the colour of whoever ate it.
 */
export interface Plan { w: number; h: number; x: number; y: number; r: number }

/** Groups of panes that are lit together. Tails and faces are counted from the bottom of the window. */
export const GROUP = { TAIL: 0, FACE: 6, SUN: 12, DARK: 13, GEM: 14, RIM: 15, FIELD: 16, STONE: 17, BAND: 18 } as const;
export const FACE_AT = 0.325, FACE_R = 0.146, SUN_R = 0.15, GEM_AT = 0.858, GEM_R = 0.082;
const TAIL_FROM = 0.5, TAIL_TO = 0.935;

/** The chairs in the order they go around the window, starting with whoever is looking. */
export const around = (you: number) => Array.from({ length: STRANGER + 1 }, (_, k) => (k + you) % (STRANGER + 1)).filter((s) => s !== STRANGER);
/** 0 is the bottom of the window. */
export const spot = (P: Plan, r: number, a: number): [number, number] => [P.x + Math.sin(a) * r * P.r, P.y + Math.cos(a) * r * P.r];
export const given = (n: NightRecord, seat: number) => n.gave[seat].reduce((a, b) => a + b, 0);
export const eaten = (n: NightRecord, seat: number) => n.gave.reduce((a, row) => a + row[seat], 0);

const FIRST = 3;
/** How many rows of feathers this night needs. The whole window shares one pattern. */
export function rowsFor(n: NightRecord): number {
  const need = Math.max(...n.gave.map((_, s) => given(n, s)));
  for (let rows = 5, room = 25; ; rows++, room += FIRST + rows - 1) if (room >= need || rows >= 10) return rows;
}
const roomIn = (rows: number) => (rows * (2 * FIRST + rows - 1)) / 2;

export function paintRose(g: Glazier, P: Plan, n: NightRecord, you: number, wall = true) {
  const { x: cx, y: cy, r: U } = P, seats = around(you), sixth = TAU / 6;
  const at = (r: number, a: number) => spot(P, r, a);
  const thin = U * 0.004 + 0.55, mid = U * 0.0075 + 0.8, thick = U * 0.015 + 1.2;
  if (wall) stonework(g, P);

  // The rim, and the dark glass behind everything.
  g.pane(circle(cx, cy, U), C.gold, thick, { self: mark(GROUP.RIM) });
  const beads = new Path2D(), nb = 84;
  for (let i = 0; i < nb; i++) {
    const a0 = (i / nb) * TAU, a1 = ((i + 1) / nb) * TAU, q = polygon([at(0.955, a0), at(0.955, a1), at(0.995, a1), at(0.995, a0)]);
    g.glass(q, [C.ruby, C.gold, "#1f6fae", C.white][i % 4], { self: mark(GROUP.RIM) });
    beads.addPath(q);
  }
  g.lead(beads, thin);
  g.pane(circle(cx, cy, U * 0.955), C.night, mid * 1.2, { self: mark(GROUP.FIELD) });

  // Tails.
  const rows = rowsFor(n), step = (TAIL_TO - TAIL_FROM) / (rows + 0.35), high = step * 1.35, room = roomIn(rows), half = sixth / 2 - 0.018;
  seats.forEach((seat, k) => {
    const axis = k * sixth, eaters: number[] = [];
    // The one you fed most sits closest to you.
    n.gave[seat].map((count, to) => ({ count, to })).sort((a, b) => b.count - a.count || a.to - b.to).forEach(({ count, to }) => { for (let i = 0; i < count; i++) eaters.push(to); });
    for (let row = rows - 1; row >= 0; row--) {
      const cells = FIRST + row, before = roomIn(row), r0 = TAIL_FROM + row * step;
      for (let c = 0; c < cells; c++) {
        const a0 = axis - half + (c / cells) * half * 2, a1 = a0 + (half * 2) / cells, am = (a0 + a1) / 2;
        const pts: [number, number][] = [at(r0 - step * 1.15, a0)];
        for (let s = 0; s <= 12; s++) {
          const t = s / 12;
          pts.push(at(r0 + high * Math.sqrt(1 - (2 * t - 1) ** 2) ** 0.9, a0 + (a1 - a0) * t));
        }
        pts.push(at(r0 - step * 1.15, a1));
        const place = before + middleOut(cells).indexOf(c), to = eaters[place], lit = to !== undefined, path = polygon(pts), [x, y] = at(r0 + step * 0.4, am), size = U * 0.12;
        const base = lit ? (to === STRANGER ? "#d6e4f2" : CHAIRS[to].pane) : [C.deep, C.night, "#15308f", "#10246b"][Math.floor(g.rand() * 4)];
        g.pane(path, lit ? mix(base, CHAIRS[to].spoon, g.rand() * 0.34) : base, thin * 1.15, { self: mark(lit ? GROUP.TAIL + k : GROUP.DARK), vary: lit ? 1.1 : 1.5, box: [x - size / 2, y - size / 2, size, size], order: lit ? Math.min(0.98, (place + 0.5) / room) : undefined });
        // The eye of the feather, painted on in brown.
        const s = (U * step) / 26, w = (half * U * (r0 + step)) / cells / 13;
        g.at(...at(r0 + step * 0.52, am), () => {
          g.brush([[-6.5 * w, 7 * s], [-5 * w, -4 * s], [0, -11 * s], [5 * w, -4 * s], [6.5 * w, 7 * s]], 1.5 * s + 0.3, lit ? 0.42 : 0.3);
          if (lit) g.dot(0, 0, 2.6 * s, 0.5);
          else g.dot(0, 0, 1.6 * s, 0.28);
        }, -am + Math.PI);
      }
    }
  });

  // Ribs between the tails, each ending in a jewel.
  for (let k = 0; k < 6; k++) {
    const a = (k + 0.5) * sixth, wide = 0.0125, nr = 9, cut = new Path2D();
    const across = (r: number, side: number): [number, number] => { const [x, y] = at(r, a); return [x + Math.cos(a) * side * wide * U, y - Math.sin(a) * side * wide * U]; };
    for (let i = 0; i < nr; i++) {
      const r0 = TAIL_FROM + (i / nr) * (0.955 - TAIL_FROM), r1 = TAIL_FROM + ((i + 1) / nr) * (0.955 - TAIL_FROM), q = polygon([across(r0, -1), across(r0, 1), across(r1, 1), across(r1, -1)]);
      g.glass(q, i % 2 ? C.gold : C.ruby, { self: mark(GROUP.BAND) });
      cut.addPath(q);
    }
    g.lead(cut, thin * 1.2);
    const [x, y] = at(GEM_AT, a), R = GEM_R * U;
    g.pane(circle(x, y, R * 1.13), C.night, thick * 0.7, { self: mark(GROUP.GEM) });
    ringOfBeads(g, x, y, R * 1.03, R * 0.1, 18, GROUP.GEM, thin * 0.7);
    g.pane(circle(x, y, R * 0.9), "#274f9e", thin * 1.4, { self: mark(GROUP.GEM), box: [x - R, y - R, R * 2, R * 2] });
  }

  // The middle, where everyone sits.
  g.pane(circle(cx, cy, U * TAIL_FROM), C.gold, mid * 1.3, { self: mark(GROUP.BAND) });
  ringOfBeads(g, cx, cy, U * (TAIL_FROM - 0.0125), U * 0.0085, 108, GROUP.BAND, thin * 0.6);
  g.pane(circle(cx, cy, U * (TAIL_FROM - 0.025)), C.cobalt, mid, { self: mark(GROUP.FIELD) });
  const field = new Path2D();
  for (let i = 0; i < 24; i++) {
    const a0 = (i / 24) * TAU, a1 = a0 + TAU / 24, q = polygon([at(0.05, a0), at(TAIL_FROM - 0.025, a0), at(TAIL_FROM - 0.025, (a0 + a1) / 2), at(TAIL_FROM - 0.025, a1), at(0.05, a1)]);
    g.glass(q, i % 2 ? C.cobalt : "#2148bd", { self: mark(GROUP.FIELD), vary: 1.4 });
    field.addPath(q);
  }
  g.lead(field, thin);
  for (let k = 0; k < 6; k++) {
    const a = (k + 0.5) * sixth, [x, y] = at(0.428, a);
    sprig(g, x, y, U * 0.034, a, 0.6);
  }
  seats.forEach((seat, k) => {
    const [x, y] = at(FACE_AT, k * sixth), R = FACE_R * U, id = GROUP.FACE + k, chair = CHAIRS[seat], face = circle(x, y, R * 0.86), cut = new Path2D();
    g.pane(circle(x, y, R * 1.02), C.night, thick * 0.95, { self: mark(id) });
    ringOfBeads(g, x, y, R * 0.94, R * 0.066, 24, id, thin * 0.7);
    g.glass(face, chair.pane, { self: mark(id) });
    g.inside(face, () => {
      for (let i = 0; i < 14; i++) {
        const a0 = ((i + 0.5) / 14) * TAU, a1 = a0 + TAU / 14, q = polygon([[x, y], [x + Math.sin(a0) * R, y + Math.cos(a0) * R], [x + Math.sin(a1) * R, y + Math.cos(a1) * R]]);
        g.glass(q, i % 2 ? chair.pane : chair.deep, { self: mark(id), vary: 0.9 });
        cut.addPath(q);
      }
      g.lead(cut, thin);
    });
    g.lead(face, mid);
  });

  // The Sun's place, empty until morning.
  const flames = new Path2D(), nf = 24;
  g.pane(circle(cx, cy, U * SUN_R), "#8a1230", thick * 0.95, { self: mark(GROUP.SUN) });
  for (let i = 0; i < nf; i++) {
    const a0 = (i / nf) * TAU, a1 = a0 + TAU / nf, q = polygon([at(0.03, a0), at(SUN_R - 0.008, a0), at(SUN_R - 0.008, a1), at(0.03, a1)]);
    g.glass(q, i % 2 ? "#c9361c" : C.ruby, { self: mark(GROUP.SUN) });
    flames.addPath(q);
  }
  g.lead(flames, thin);
}

function ringOfBeads(g: Glazier, x: number, y: number, r: number, size: number, n: number, group: number, lead: number) {
  const all = new Path2D();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, b = circle(x + Math.sin(a) * r, y + Math.cos(a) * r, size);
    g.glass(b, i % 2 ? C.gold : C.white, { self: mark(group) });
    all.addPath(b);
  }
  g.lead(all, lead);
}

/** The wall the window is set in. */
function stonework(g: Glazier, P: Plan) {
  const { w, h, x, y, r: U } = P, tones = ["#8d8375", "#9a8f80", "#7f766a", "#a09585", "#877c6e"], id = mark(GROUP.STONE), gap = U * 0.0035 + 0.6;
  // Mortar first, then each stone a little smaller than its place.
  const stone = (pts: Pt[]) => {
    const mx = pts.reduce((a, p) => a + p[0], 0) / pts.length, my = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    const q = polygon(pts.map(([px, py]): Pt => [px - Math.sign(px - mx) * Math.min(gap, Math.abs(px - mx)), py - Math.sign(py - my) * Math.min(gap, Math.abs(py - my))]));
    g.glass(q, tones[Math.floor(g.rand() * tones.length)], { self: id, vary: 1.3, box: [mx - U * 0.15, my - U * 0.1, U * 0.3, U * 0.2] });
  };
  const mortar = "#4a443c";
  g.glass(polygon([[0, 0], [w, 0], [w, h], [0, h]]), mortar, { self: id, vary: 0 });
  const tall = U * 0.2, wide = U * 0.5, top = y - Math.ceil(y / tall) * tall;
  for (let row = 0; top + row * tall < h; row++) {
    const y0 = top + row * tall, shift = x - Math.ceil(x / wide + 1) * wide + (row % 2 ? wide / 2 : 0);
    for (let i = 0; shift + i * wide < w; i++) {
      const x0 = shift + i * wide, cut = wide * (0.42 + g.rand() * 0.16);
      stone([[x0, y0], [x0 + cut, y0], [x0 + cut, y0 + tall], [x0, y0 + tall]]);
      stone([[x0 + cut, y0], [x0 + wide, y0], [x0 + wide, y0 + tall], [x0 + cut, y0 + tall]]);
    }
  }
  // Two rings of wedges carry the weight of the wall around the opening.
  for (const [r0, r1, n] of [[1.12, 1.25, 30], [0.99, 1.115, 36]] as const) {
    g.glass(circle(x, y, U * (r1 + 0.006)), mortar, { self: id, vary: 0 });
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU, pts: Pt[] = [];
      for (let s = 0; s <= 4; s++) pts.push(spot(P, r1, a0 + ((a1 - a0) * s) / 4));
      for (let s = 4; s >= 0; s--) pts.push(spot(P, r0, a0 + ((a1 - a0) * s) / 4));
      stone(pts);
    }
  }
}

/** Rows fill from their middle, so an unfinished tail is still even on both sides. */
const middleOut = (cells: number) => Array.from({ length: cells }, (_, i) => i).sort((a, b) => Math.abs(a - (cells - 1) / 2) - Math.abs(b - (cells - 1) / 2) || a - b);
