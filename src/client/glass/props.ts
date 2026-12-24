import { TAU } from "../../shared/math.ts";
import { circle, type Glazier, polygon, type Pt, shape, sym } from "./glazier.ts";
import { C } from "./palette.ts";

/** Everything on the window that is neither a guest nor food. */

export const DISPLAY = "'Grenze Gotisch Variable', 'Grenze Gotisch', serif";
export const TEXT = "'Grenze', serif";

/** A name on a scroll, the way windows label their saints. Origin is the middle. */
export function drawScroll(g: Glazier, w: number, text: string, person: boolean) {
  const h = 15, x = w / 2, paper = person ? "#fff3c9" : "#d8d3c2";
  g.twice(() => {
    g.pane(shape([[x - 6, -h + 5, 1], [x + 17, -h + 9, 1], [x + 11, 3], [x + 17, h + 9, 1], [x - 6, h + 5, 1]]), person ? "#e7bd55" : "#a8a290", 3.2, { self: 0.28 });
  });
  const p = polygon([[-x, -h], [x, -h], [x, h], [-x, h]]);
  g.pane(p, paper, 3.6, { self: person ? 0.62 : 0.4, vary: 0.4, box: [-x, -h, w, h * 2] });
  g.letters(text, 0, 7.5, `600 23px ${TEXT}`, "#1c0f07", 0);
  // A ruby at each end means that somebody, somewhere, is really holding that spoon.
  if (person) g.twice(() => g.pane(circle(x + 1, 0, 6.2), C.ruby, 3, { self: 0.45 }));
}

/** What somebody is hungry for hangs in one of these. */
export function drawMedal(g: Glazier) {
  const n = 18;
  g.pane(circle(0, 0, 47), C.gold, 5, { self: 0.35 });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    g.dot(Math.sin(a) * 42, Math.cos(a) * 42, 2.6, 0.8);
  }
  g.pane(circle(0, 0, 37), "#fdf3d3", 3.4, { self: 0.62, vary: 0.4 });
}

export function drawPlate(g: Glazier) {
  g.pane(circle(0, 0, 50, 21), "#c7d2d8", 4.2, { self: 0.42, vary: 0.8, box: [-50, -21, 100, 42] });
  g.pane(circle(0, -2, 34, 12.5), "#e9eef0", 2.6, { self: 0.5, vary: 0.5 });
}

/** The far end of a spoon. White, tinted to match its owner. */
export function drawFinial(g: Glazier) {
  g.pane(circle(-10, 0, 7), C.white, 4, { self: 0.5 });
  for (const [x, y] of [[-24, -9], [-24, 9], [-34, 0]] as const) g.pane(circle(x, y, 9.5), C.white, 4.2, { self: 0.5 });
  g.pane(circle(-23, 0, 5.5), C.gold, 3, { self: 0.5 });
}

/** One stretch of soft shadow under a spoon handle. */
export function drawRodShade(g: Glazier) {
  const f = g.c.createLinearGradient(0, -12, 0, 12);
  for (let i = 0; i <= 8; i++) f.addColorStop(i / 8, `rgba(24,10,0,${0.5 * Math.sin((i / 8) * Math.PI) ** 1.6})`);
  g.c.fillStyle = f;
  g.c.fillRect(0, -12, 64, 24);
}

/** The seventh chair, kept free. */
export function drawChair(g: Glazier) {
  const wood = "#8a5f34", dark = "#6a4524";
  g.twice(() => {
    g.pane(polygon([[38, -44], [50, -44], [54, 90], [40, 90]]), dark, 4.2);
    g.pane(circle(44, -53, 9), C.gold, 4, { self: 0.12 });
  });
  const back = sym([[0, -88, 1], [18, -66], [38, -46, 1], [40, 62, 1], [0, 62]]);
  g.pane(back, wood, 4.6, { box: [-40, -88, 80, 150] });
  g.inside(back, () => {
    g.pane(sym([[0, -66, 1], [13, -48], [25, -30, 1], [25, 30, 1], [0, 30]]), "#23407f", 4, { box: [-25, -66, 50, 96] });
    for (const [x, y, r] of [[0, -34, 8], [-11, -12, 4], [12, -4, 5], [-6, 12, 5.5], [8, 20, 3.5]] as const) star(g, x, y, r);
    g.brush([[-34, -30], [-33, 10], [-34, 54]], 2.4, 0.6);
    g.brush([[34, -30], [33, 10], [34, 54]], 2.4, 0.6);
  });
  g.pane(sym([[0, 38], [44, 38], [52, 50], [44, 64], [0, 66]]), C.ruby, 4.4, { box: [-52, 38, 104, 28] });
  g.brush([[-30, 52], [0, 56], [30, 52]], 2.6, 0.6);
}
const star = (g: Glazier, x: number, y: number, r: number) => {
  const p: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU, d = i % 2 ? r * 0.42 : r;
    p.push([x + Math.sin(a) * d, y - Math.cos(a) * d]);
  }
  g.pane(polygon(p), C.gold, 1.8, { self: 0.45 });
};

/** The night's clock: the moon on one side, the sun on the other. It turns once from dusk to dawn. */
export function drawClock(g: Glazier) {
  g.pane(circle(0, 0, 56), C.gold, 5, { self: 0.3 });
  const face = circle(0, 0, 49);
  g.glass(face, C.deep, { self: 0.25 });
  g.inside(face, () => {
    g.pane(polygon([[-60, -60], [60, -60], [60, 0], [-60, 0]]), "#1a2f86", 3, { self: 0.28 });
    g.pane(polygon([[-60, 0], [60, 0], [60, 60], [-60, 60]]), "#e8752a", 3, { self: 0.34 });
    star(g, -31, -15, 7);
    star(g, 32, -13, 6);
    star(g, 27, -31, 4.5);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      g.at(0, 25, () => g.pane(polygon([[-4.5, -12], [0, -23], [4.5, -12]]), i % 2 ? C.gold : C.ruby, 1.8, { self: 0.5 }), a);
    }
    g.pane(circle(0, 25, 12.5), "#ffe27a", 2.8, { self: 0.7 });
    g.at(0, 25, () => {
      g.dot(-4, -2, 1.5);
      g.dot(4, -2, 1.5);
      g.brush([[-4, 3], [0, 6], [4, 3]], 1.8, 0.9);
    }, Math.PI);
    const moon = shape([[-3, -42, 1], [-17, -36], [-20, -22], [-10, -10], [4, -9, 1], [-6, -17], [-9, -27], [-6, -37]]);
    g.at(5, 0, () => g.pane(moon, "#f4f2e6", 2.8, { self: 0.7 }));
  });
  g.lead(face, 4);
}

/** Lives under the table. Grows. */
export function drawMouse(g: Glazier) {
  g.brush([[-24, 10], [-42, 14], [-52, 2], [-66, 6]], 4, 1, 0.5);
  const b = shape([[34, 6, 1], [22, -7], [4, -19], [-18, -16], [-29, 2], [-22, 15], [4, 17], [24, 14]]);
  g.pane(b, "#b9a58e", 4, { self: 0.3, box: [-29, -19, 63, 36] });
  g.inside(b, () => g.pane(shape([[-30, 12], [-6, 6], [20, 10], [40, 6], [40, 30, 1], [-30, 30, 1]]), "#eadcc6", 2.6, { self: 0.3 }));
  g.lead(b, 4);
  g.pane(circle(6, -17, 9), "#b9a58e", 3.6, { self: 0.3 });
  g.pane(circle(6.5, -16, 4.6), "#eea9a4", 2, { self: 0.3 });
  g.dot(20, -4, 2.7);
  g.pane(circle(34, 6, 3), "#e8737a", 1.8, { self: 0.4 });
  g.brush([[27, 7], [36, 12], [44, 12]], 1.4, 0.8);
  g.brush([[27, 5], [38, 4], [45, 1]], 1.4, 0.8);
}

export function drawHeart(g: Glazier) {
  const h = sym([[0, -9, 1], [12, -22], [27, -13], [22, 6], [0, 26, 1]]);
  g.pane(h, C.ruby, 4, { self: 0.8, box: [-27, -22, 54, 48] });
  g.pane(shape([[-19, -8], [-14, -15], [-8, -13], [-14, -4]]), "#ffb3ab", 1.6, { self: 0.9 });
}

/** A streak of wind. */
export function drawStreak(g: Glazier) {
  const f = g.c.createLinearGradient(-60, 0, 60, 0);
  f.addColorStop(0, "rgba(255,255,255,0)");
  f.addColorStop(0.7, "rgba(255,255,255,0.8)");
  f.addColorStop(1, "rgba(255,255,255,0)");
  g.c.fillStyle = f;
  g.c.fill(polygon([[-60, 0], [30, -1.6], [60, 0], [30, 1.6]]));
}

/** Something somebody shouts, cut from gold glass. Origin is the middle. */
export function drawWords(g: Glazier, text: string, colour: string) {
  g.letters(text, 0, 12, `800 40px ${DISPLAY}`, colour, 9);
}

/** A bubble of light with a leaded edge, for the ghost's half a mouthful. */
export function drawRing(g: Glazier) {
  const p: Pt[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU, r = i % 2 ? 40 : 46;
    p.push([Math.sin(a) * r, Math.cos(a) * r]);
  }
  const path = shape(p);
  path.addPath(circle(0, 0, 33));
  g.c.fillStyle = "#dff2ff";
  g.c.fill(path, "evenodd");
  g.m.fillStyle = "rgb(0,230,128)";
  g.m.fill(path, "evenodd");
}
