import { TAU } from "../../shared/math.ts";
import { SEATS, seatAngle } from "../../shared/table.ts";
import type { Layout } from "../game/layout.ts";
import { circle, type Glazier, line, polygon } from "./glazier.ts";
import { C, CHAIRS } from "./palette.ts";

/** Which light each pane listens to. 0 to 6 are the chairs, counted from yours. */
export const PANE = { TABLE: 8, GROUND: 9, BORDER: 10, CLOCK: 11 } as const;
/** How a pane says which group it belongs to. The middle of a band of eight, so soft edges can't change the answer. */
export const mark = (id: number) => (id * 8 + 4) / 255;

/** Paint the still part of the window. `turn` is the chair you sit in. */
export function paintGround(g: Glazier, L: Layout, turn: number) {
  const { w, h } = L;
  const thin = L.pane * 0.026 + 0.7, mid = L.pane * 0.04 + 0.9, thick = L.pane * 0.06 + 1.3;

  // The field: rings of blue flowing around the table, like ripples.
  const at = (r: number, a: number) => {
    const p = L.toScreen(Math.sin(a) * r, Math.cos(a) * r);
    return [p.x, p.y] as [number, number];
  };
  const blues = [C.cobalt, C.deep, C.cobalt, "#17359a", "#2148bd", C.night];
  const whole = polygon([[0, 0], [w, 0], [w, h], [0, h]]);
  g.glass(whole, C.deep, { self: mark(PANE.GROUND) });
  const stepR = 0.2;
  const field = new Path2D();
  const jewels: [number, number, number][] = [];
  for (let ring = 0; ring < 22; ring++) {
    const r0 = 1.02 + ring * stepR, r1 = r0 + stepR;
    let len = 0, seen = false;
    for (let i = 0; i < 48; i++) {
      const [x0, y0] = at(r0, (i / 48) * TAU), [x1, y1] = at(r0, ((i + 1) / 48) * TAU);
      len += Math.hypot(x1 - x0, y1 - y0);
      if (x0 > -60 && x0 < w + 60 && y0 > -60 && y0 < h + 60) seen = true;
    }
    if (!seen) break;
    const n = Math.max(14, Math.round(len / (L.pane * 0.72) / 7) * 7);
    const shift = ring % 2 ? 0.5 : 0;
    for (let i = 0; i < n; i++) {
      const a0 = ((i + shift) / n) * TAU, a1 = ((i + 1 + shift) / n) * TAU, am = (a0 + a1) / 2;
      const c = polygon([at(r0, a0), at(r0, am), at(r0, a1), at(r1, a1), at(r1, am), at(r1, a0)]);
      const [x, y] = at(r0, a0);
      g.glass(c, blues[Math.floor(g.rand() * blues.length)], { vary: 1.5, self: mark(PANE.GROUND), box: [x - 30, y - 30, 60, 60] });
      field.addPath(c);
      if (ring % 2 === 0 && i % 2 === 0) jewels.push([...at(r1, a0), L.pane * 0.075]);
      const [mx, my] = at((r0 + r1) / 2, am);
      sprig(g, mx, my, L.pane * 0.2, Math.atan2(mx - L.centre.x, my - L.centre.y), 0.42);
    }
  }
  g.lead(field, thin);
  jewels.forEach(([x, y, r], i) => {
    const d = polygon([[x, y - r], [x + r, y], [x, y + r], [x - r, y]]);
    g.pane(d, i % 3 ? C.ruby : C.gold, thin, { self: mark(PANE.GROUND) });
  });

  // The table: pale glass, so food reads clearly on it at any hour.
  const { x: cx, y: cy } = L.centre;
  const oval = (k: number, grow = 0) => circle(cx, cy, L.table.x * k + grow, L.table.y * k + grow);
  const spot = (k: number, a: number): [number, number] => [cx + Math.sin(a) * L.table.x * k, cy + Math.cos(a) * L.table.y * k];
  const rim = L.pane * 0.11 + 3;
  g.pane(oval(1, rim), C.ruby, thick, { self: mark(PANE.TABLE) });
  g.inside(oval(1, rim), () => {
    const n = 56, bead = new Path2D();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const [x, y] = [cx + Math.sin(a) * (L.table.x + rim * 0.5), cy + Math.cos(a) * (L.table.y + rim * 0.5)];
      const b = circle(x, y, rim * 0.34);
      g.glass(b, i % 2 ? C.gold : C.white, { self: mark(PANE.TABLE) });
      bead.addPath(b);
    }
    g.lead(bead, thin * 0.8);
  });
  g.pane(oval(1), C.straw, mid, { self: mark(PANE.TABLE) });
  const cloth = [C.white, "#f7ecca", "#fbf4dc", "#efe3bd"];
  const rings = [1, 0.8, 0.5, 0.21], cuts = [28, 14, 14];
  const seams = new Path2D();
  for (let r = 0; r < 3; r++) {
    const [k1, k0] = [rings[r], rings[r + 1]], n = cuts[r], off = r === 1 ? 0.5 : 0;
    for (let i = 0; i < n; i++) {
      const a0 = ((i + off) / n) * TAU, a1 = ((i + 1 + off) / n) * TAU;
      const pts: [number, number][] = [];
      for (let s = 0; s <= 5; s++) pts.push(spot(k1, a0 + ((a1 - a0) * s) / 5));
      for (let s = 5; s >= 0; s--) pts.push(spot(k0, a0 + ((a1 - a0) * s) / 5));
      const c = polygon(pts);
      const tint = r === 0 ? (i % 2 ? "#e9c46a" : "#f6e3a8") : cloth[Math.floor(g.rand() * cloth.length)];
      g.glass(c, tint, { vary: 0.55, self: mark(PANE.TABLE) });
      seams.addPath(c);
      const am = (a0 + a1) / 2, [mx, my] = spot((k0 + k1) / 2, am);
      if (r === 0) sprig(g, mx, my, L.pane * 0.14, am, 0.5);
      else if (r === 2) sprig(g, mx, my, L.pane * 0.2, am, 0.28);
    }
  }
  g.lead(seams, thin);
  g.pane(oval(0.21), C.night, mid, { self: mark(PANE.CLOCK) });

  // Seven round panes for seven guests.
  for (let k = 0; k < SEATS; k++) {
    const s = L.seats[k], R = L.pane * (k === 0 ? 1.06 : 1);
    const chair = CHAIRS[(k + turn) % SEATS];
    const id = mark(k);
    g.pane(circle(s.x, s.y, R * 1.02), C.night, thick * 1.25, { self: id });
    const n = 26, ring = new Path2D();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, x = s.x + Math.sin(a) * R * 0.935, y = s.y + Math.cos(a) * R * 0.935;
      const b = circle(x, y, R * 0.062);
      g.glass(b, i % 2 ? C.gold : C.white, { self: id });
      ring.addPath(b);
    }
    g.lead(ring, thin * 0.8);
    const face = circle(s.x, s.y, R * 0.85);
    g.glass(face, chair.pane, { self: id });
    g.inside(face, () => {
      const cut = new Path2D(), m = 14;
      for (let i = 0; i < m; i++) {
        const a0 = seatAngle(0) + ((i + 0.5) / m) * TAU, a1 = a0 + TAU / m;
        const wedge = polygon([[s.x, s.y], [s.x + Math.sin(a0) * R, s.y + Math.cos(a0) * R], [s.x + Math.sin(a1) * R, s.y + Math.cos(a1) * R]]);
        g.glass(wedge, i % 2 ? chair.pane : chair.deep, { vary: 0.9, self: id });
        cut.addPath(wedge);
        const am = (a0 + a1) / 2;
        sprig(g, s.x + Math.sin(am) * R * 0.68, s.y + Math.cos(am) * R * 0.68, R * 0.17, am, 0.45);
      }
      g.lead(cut, thin);
    });
    g.lead(face, mid);
  }

  // A beaded frame.
  const b = Math.max(9, Math.min(18, L.pane * 0.17));
  const frame = new Path2D();
  const run = (x: number, y: number, len: number, across: boolean) => {
    const n = Math.max(2, Math.round(len / (b * 2.6)));
    for (let i = 0; i < n; i++) {
      const t0 = (i / n) * len, t1 = ((i + 1) / n) * len;
      const q = across
        ? polygon([[x + t0, y], [x + t1, y], [x + t1, y + b], [x + t0, y + b]])
        : polygon([[x, y + t0], [x + b, y + t0], [x + b, y + t1], [x, y + t1]]);
      g.glass(q, [C.ruby, C.gold, C.emerald, C.white][i % 4], { self: mark(PANE.BORDER) });
      frame.addPath(q);
    }
  };
  run(0, 0, w, true);
  run(0, h - b, w, true);
  run(0, b, h - b * 2, false);
  run(w - b, b, h - b * 2, false);
  g.lead(frame, thin);
  g.lead(line([b, b], [w - b, b], [w - b, h - b], [b, h - b], [b, b]), mid);
}

/** A little painted leaf spray, the background doodle of nearly every medieval window. */
export function sprig(g: Glazier, x: number, y: number, s: number, turn: number, a: number) {
  g.at(x, y, () => {
    g.brush([[0, 10], [0, 0], [0, -10]], 1.6, a);
    for (const side of [-1, 1]) {
      g.brush([[0, 5], [side * 5, 1], [side * 7, -5], [side * 3, -6]], 2, a);
      g.brush([[0, -2], [side * 3, -6], [side * 2, -10]], 1.6, a);
    }
    g.dot(0, -12, 1.5, a);
  }, -turn, s / 12);
}
