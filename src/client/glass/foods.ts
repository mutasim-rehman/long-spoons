import { TAU } from "../../shared/math.ts";
import { circle, type Glazier, polygon, shape, sym } from "./glazier.ts";
import { C } from "./palette.ts";

/** Every food is drawn inside a 100 by 100 box, centred on 0, 0. */
const W = 4.6;
const self = 0.55;

const leaf = (g: Glazier, x: number, y: number, turn: number, s = 1, colour: string = C.moss) =>
  g.at(x, y, () => {
    g.pane(shape([[0, 0, 1], [10, -9], [24, -7], [32, 0, 1], [22, 7], [9, 7]]), colour, W * 0.72, { self });
    g.brush([[3, 0], [14, -1], [27, 0]], 1.8, 0.8);
  }, turn, s);

export const FOOD_ART: Record<string, (g: Glazier) => void> = {
  bread(g) {
    const loaf = sym([[0, -27], [24, -25], [43, -8], [44, 10], [30, 24], [0, 27]]);
    g.glass(loaf, "#d08a35", { self, box: [-44, -27, 88, 54] });
    g.inside(loaf, () => {
      const base = shape([[-46, 8], [-20, 15], [0, 17], [20, 15], [46, 8], [46, 32, 1], [-46, 32, 1]]);
      g.pane(base, "#a35e22", W * 0.7, { self });
      for (const x of [-23, 0, 23]) {
        g.pane(shape([[x - 9, 5], [x - 4, -9], [x + 7, -19], [x + 9, -14], [x + 5, -2], [x - 4, 8]]), "#f6d694", W * 0.62, { self });
      }
    });
    g.lead(loaf, W);
    g.brush([[-36, -8], [-26, -18], [-14, -23]], 2.4, 0.5);
  },

  pear(g) {
    leaf(g, 4, -33, -0.5, 0.85, C.emerald);
    const p = sym([[0, -34], [10, -29], [14, -12], [29, 8], [28, 30], [13, 41], [0, 42]]);
    g.glass(p, "#c8cc3e", { self, box: [-30, -34, 60, 76] });
    g.inside(p, () => {
      g.pane(shape([[8, -40], [14, -14], [14, 8], [6, 28], [2, 50], [50, 50, 1], [50, -40, 1]]), "#e08a2c", W * 0.66, { self });
      g.brush([[-19, 8], [-22, 20], [-16, 31]], 3, 0.35);
    });
    g.lead(p, W);
    g.brush([[0, -33], [2, -40], [7, -45]], 5, 1, 0.7);
    for (const [x, y] of [[-8, 14], [-4, 26], [-12, 24]] as const) g.dot(x, y, 1.3, 0.6);
  },

  egg(g) {
    const e = sym([[0, -36], [15, -28], [26, -4], [26, 14], [15, 31], [0, 35]]);
    g.glass(e, "#f7efdc", { self: 0.75, box: [-26, -36, 52, 70] });
    g.inside(e, () => {
      g.pane(shape([[-40, 14], [-18, 18], [-6, 10], [6, 19], [20, 12], [40, 17], [40, 50, 1], [-40, 50, 1]]), "#9fc6dd", W * 0.66, { self });
      for (const [x, y, r] of [[-9, -12, 2], [6, -18, 1.6], [12, -2, 2.2], [-4, 0, 1.5], [-15, 4, 1.7]] as const) g.dot(x, y, r, 0.75);
    });
    g.lead(e, W);
  },

  cherries(g) {
    g.brush([[-16, 14], [-10, -12], [6, -36]], 4, 1, 0.8);
    g.brush([[18, 18], [16, -8], [6, -36]], 4, 1, 0.8);
    leaf(g, 5, -34, 0.35, 0.95, C.emerald);
    for (const [x, y, r] of [[-17, 17, 19], [19, 21, 18]] as const) {
      const c = circle(x, y, r);
      g.pane(c, C.ruby, W, { self, box: [x - r, y - r, r * 2, r * 2] });
      g.inside(c, () => g.pane(shape([[x - r * 0.75, y - 2], [x - r * 0.45, y - r * 0.7], [x - 1, y - r * 0.72], [x - r * 0.35, y - r * 0.2]]), "#ff9a92", W * 0.4, { self }));
    }
  },

  fish(g) {
    const tail = shape([[22, 0, 1], [38, -19], [47, -22, 1], [42, 0], [47, 22, 1], [38, 19]]);
    g.pane(tail, C.cobalt, W, { self });
    g.brush([[30, -6], [40, -14]], 2, 0.8);
    g.brush([[30, 6], [40, 14]], 2, 0.8);
    g.pane(shape([[-8, -15, 1], [4, -30], [18, -26, 1], [16, -10, 1]]), C.sea, W * 0.8, { self });
    const body = shape([[-46, 2], [-30, -15], [-4, -20], [20, -9], [30, 0], [20, 9], [-4, 20], [-30, 16]]);
    g.glass(body, "#6fb1d8", { self, box: [-46, -20, 76, 40] });
    g.inside(body, () => {
      g.pane(shape([[-60, 4], [-30, 6], [0, 7], [40, 2], [40, 30, 1], [-60, 30, 1]]), "#d7e7ea", W * 0.5, { self });
      g.pane(shape([[-60, -30, 1], [-22, -30, 1], [-16, 0], [-22, 30, 1], [-60, 30, 1]]), "#f0a860", W * 0.7, { self });
      for (let i = 0; i < 4; i++) for (let j = -1; j <= 1; j++) {
        const x = -8 + i * 9 + (j & 1 ? 4 : 0);
        g.brush([[x - 1, j * 9 - 4], [x + 4, j * 9], [x - 1, j * 9 + 4]], 2.2, 0.75);
      }
    });
    g.lead(body, W);
    g.pane(circle(-31, -3, 5.4), C.white, W * 0.45, { self: 1 });
    g.dot(-31, -3, 2.6);
    g.brush([[-45, 6], [-38, 8], [-34, 6]], 2, 0.9);
  },

  cheese(g) {
    const top = polygon([[-44, 0], [18, -28], [44, -6]]);
    const side = polygon([[-44, 0], [44, -6], [44, 22], [-44, 27]]);
    g.pane(side, C.amber, W, { self, box: [-44, -6, 88, 33] });
    g.pane(top, "#fbe08a", W, { self, box: [-44, -28, 88, 28] });
    for (const [x, y, r] of [[-20, 13, 7], [6, 8, 5], [25, 12, 7.5], [-34, 18, 3.5], [4, 20, 3.6]] as const) {
      g.pane(circle(x, y, r, r * 0.86), "#a35a10", W * 0.55, { self: 0.3 });
    }
    g.brush([[-20, -6], [0, -13], [14, -20]], 2, 0.35);
  },

  soup(g) {
    const bowl = shape([[-45, -4, 1], [45, -4, 1], [38, 18], [20, 33], [-20, 33], [-38, 18]]);
    g.glass(bowl, C.cobalt, { self, box: [-45, -4, 90, 37] });
    g.inside(bowl, () => {
      g.pane(polygon([[-50, 7], [50, 7], [50, 16], [-50, 16]]), C.white, W * 0.55, { self });
      for (let i = -3; i <= 3; i++) g.dot(i * 12, 11.5, 2.1, 0.9);
    });
    g.lead(bowl, W);
    g.pane(circle(0, -5, 45, 12), "#ee7a22", W, { self, box: [-45, -17, 90, 24] });
    g.pane(circle(-14, -6, 9, 4), "#ffd06a", W * 0.45, { self });
    g.pane(circle(15, -3, 7, 3.4), "#7bb03a", W * 0.45, { self });
    for (const x of [-12, 8]) g.brush([[x, -20], [x + 6, -27], [x, -34], [x + 5, -42]], 3, 0.5);
  },

  grapes(g) {
    leaf(g, 0, -30, -0.35, 1.1);
    leaf(g, 0, -30, Math.PI + 0.35, 0.85);
    g.brush([[0, -24], [1, -36], [6, -44]], 4.6, 1, 0.8);
    const rows = [[-21, -7, 7, 21], [-14, 0, 14], [-7, 7], [0]];
    rows.forEach((row, j) => row.forEach((x) => {
      const y = -17 + j * 15.5;
      g.pane(circle(x, y, 9.8), (x + j) % 2 ? "#8b45c4" : "#6d2ba6", W * 0.78, { self, vary: 1.5 });
      g.pane(circle(x - 3, y - 3.4, 2.5), "#d9b8f5", 0.6, { self });
    }));
  },

  pie(g) {
    g.pane(polygon([[-40, 5], [40, 5], [29, 28], [-29, 28]]), C.slate, W, { self, box: [-40, 5, 80, 23] });
    for (const x of [-20, -7, 7, 20]) g.brush([[x * 1.22, 8], [x, 26]], 2.2, 0.8);
    const lid = sym([[0, -20], [22, -16], [41, 2], [44, 9], [30, 12], [0, 13]]);
    g.glass(lid, "#dd9a3f", { self, box: [-44, -20, 88, 34] });
    g.inside(lid, () => {
      g.pane(shape([[-10, -3], [0, -12], [10, -3], [0, 5]]), C.wine, W * 0.6, { self });
      for (const s of [-1, 1]) {
        g.brush([[s * 14, -12], [s * 24, -3], [s * 28, 7]], 3, 0.6);
        g.brush([[s * 28, -8], [s * 18, 0], [s * 14, 9]], 3, 0.6);
      }
    });
    g.lead(lid, W);
    for (let i = -3; i <= 3; i++) g.pane(circle(i * 12.6, 9.5, 6.4, 5.4), "#f0be6a", W * 0.55, { self });
    for (const x of [-8, 6]) g.brush([[x, -25], [x + 5, -31], [x, -37], [x + 4, -43]], 2.6, 0.45);
  },

  pepper(g) {
    const p = shape([[-26, -22], [-10, -30], [8, -20], [16, 0], [28, 18], [44, 30, 1], [20, 32], [-6, 20], [-24, 0]]);
    g.glass(p, "#d8231f", { self, box: [-26, -30, 70, 62] });
    g.inside(p, () => g.pane(shape([[-18, -20], [-6, -18], [4, 0], [16, 18], [4, 14], [-12, -2]]), "#ff7a4a", W * 0.5, { self }));
    g.lead(p, W);
    g.pane(shape([[-34, -18], [-26, -33], [-8, -35], [-2, -26], [-14, -22], [-22, -10]]), C.emerald, W * 0.85, { self });
    g.brush([[-24, -30], [-30, -40], [-40, -42]], 6, 1, 0.8);
  },

  honey(g) {
    const pot = sym([[0, -18], [24, -18], [36, -2], [36, 18], [22, 34], [0, 35]]);
    g.glass(pot, C.amber, { self: 0.7, box: [-36, -18, 72, 54] });
    g.inside(pot, () => {
      g.pane(shape([[-50, -4], [-28, 4], [-20, 18], [-12, 4], [4, 6], [10, 22], [18, 5], [50, -4], [50, -40, 1], [-50, -40, 1]]), "#ffe27a", W * 0.6, { self });
      g.brush([[-27, 10], [-26, 20], [-18, 28]], 3, 0.35);
    });
    g.lead(pot, W);
    g.pane(polygon([[-27, -26], [27, -26], [25, -16], [-25, -16]]), C.milk, W * 0.8, { self });
    g.brush([[8, -24], [18, -36], [30, -46]], 5.5, 1, 0.8);
  },

  mushroom(g) {
    g.pane(shape([[-12, 2, 1], [12, 2, 1], [15, 26], [18, 36], [0, 39], [-18, 36], [-15, 26]]), "#f3ead2", W, { self, box: [-18, 2, 36, 37] });
    g.brush([[-5, 10], [-7, 22], [-9, 33]], 2, 0.5);
    g.brush([[5, 10], [6, 22], [9, 33]], 2, 0.5);
    const cap = sym([[0, -38], [22, -32], [42, -8], [44, 6], [26, 10], [0, 11]]);
    g.glass(cap, C.ruby, { self, box: [-44, -38, 88, 49] });
    g.inside(cap, () => {
      for (const [x, y, r] of [[-2, -22, 8], [-24, -8, 6.5], [22, -10, 7.5], [2, 0, 5], [-38, 4, 5], [40, 4, 5]] as const)
        g.pane(circle(x, y, r, r * 0.9), C.white, W * 0.55, { self: 0.75 });
    });
    g.lead(cap, W);
  },

  cake(g) {
    g.pane(polygon([[-38, -6], [38, -14], [38, 26], [-38, 28]]), "#f7d9d0", W, { self, box: [-38, -14, 76, 42] });
    g.pane(polygon([[-38, 9], [38, 4], [38, 13], [-38, 17]]), C.rose, W * 0.6, { self });
    g.pane(shape([[-40, -6, 1], [10, -27, 1], [40, -14, 1], [36, -4], [26, -9], [16, 0], [4, -7], [-8, 3], [-20, -3], [-32, 5]]), C.white, W * 0.9, { self: 0.8 });
    g.pane(circle(8, -31, 9.5), C.ruby, W * 0.85, { self });
    g.brush([[9, -39], [12, -45]], 3, 1, 0.8);
  },

  turnip(g) {
    leaf(g, 0, -20, -1.9, 0.85, C.emerald);
    leaf(g, 0, -20, -1.2, 0.85, C.moss);
    const t = sym([[0, -24], [22, -22], [35, -4], [28, 13], [10, 25], [3, 38], [0, 45]]);
    g.glass(t, "#f3ecdf", { self: 0.65, box: [-35, -24, 70, 69] });
    g.inside(t, () => g.pane(shape([[-50, -40, 1], [50, -40, 1], [50, -6], [26, -2], [8, -9], [-10, 0], [-28, -7], [-50, -3]]), "#a13f9a", W * 0.7, { self }));
    g.lead(t, W);
    g.brush([[-12, 14], [0, 17], [11, 13]], 1.8, 0.6);
  },

  pomegranate(g) {
    g.pane(polygon([[-11, -24], [-13, -42], [-4, -34], [0, -45], [4, -34], [13, -42], [11, -24]]), C.gold, W * 0.8, { self });
    const p = circle(0, 6, 34, 32);
    g.glass(p, "#c22a35", { self, box: [-34, -26, 68, 64] });
    g.inside(p, () => {
      g.pane(shape([[-4, -22], [18, -12], [26, 8], [14, 27], [-2, 24], [-12, 6]]), "#f8dfa8", W * 0.7, { self: 0.7 });
      for (const [x, y] of [[1, -11], [11, -5], [2, 1], [14, 6], [5, 12], [-4, 9], [10, 18], [0, 19]] as const)
        g.pane(circle(x, y, 4.7, 4), "#ff4f5e", W * 0.36, { self: 0.8 });
    });
    g.lead(p, W);
  },
};

/** The bowl end of a spoon, pointing right, with food resting at 0, 0. */
export function drawBowl(g: Glazier) {
  g.pane(shape([[-88, -4, 1], [-60, -8], [-44, -24], [-8, -39], [28, -33], [50, 0], [28, 33], [-8, 39], [-44, 24], [-60, 8], [-88, 4, 1]]), C.gold, 6, { self: 0.55, box: [-60, -39, 110, 78] });
  g.pane(shape([[-38, 0], [-28, -18], [-4, -28], [22, -23], [38, 0], [22, 23], [-4, 28], [-28, 18]]), "#fff3c4", 3, { self: 0.6 });
}

/** One length of spoon handle. White, so each chair can tint it. Tiles left to right. */
export function drawShaft(g: Glazier) {
  g.pane(polygon([[-4, -6], [68, -6], [68, 6], [-4, 6]]), C.white, 4.4, { self: 0.5, vary: 0.6 });
  g.lead(polygon([[0, -6], [0, 6]], false), 4);
  g.brush([[6, -2.4], [32, -3], [58, -2.4]], 1.4, 0.35);
}

/** A mitten of a hand wrapped round a spoon that points up. White, tinted like the guest's skin. */
export function drawFist(g: Glazier) {
  g.pane(sym([[0, -17], [14, -16], [22, -4], [20, 11], [11, 18], [0, 19]]), C.white, 4.4, { self: 0.2 });
  for (const y of [-8, 0, 8]) g.brush([[-14, y], [0, y - 2], [14, y]], 2.4, 0.85);
}

/** A sleeve 80 long, shoulder at 0, 0 and cuff on the right. White, tinted like the robe. */
export function drawSleeve(g: Glazier) {
  const p = shape([[-6, -11], [20, -17], [52, -23], [78, -22, 1], [80, 22, 1], [52, 21], [20, 15], [-6, 11]]);
  g.glass(p, C.white, { vary: 0.5, box: [-6, -23, 86, 46] });
  g.inside(p, () => {
    g.brush([[10, 3], [36, 7], [66, 10]], 2.8, 0.6);
    g.brush([[22, -7], [44, -9], [66, -9]], 2.4, 0.5);
  });
  g.lead(p, 4.4);
}

/** A soft pool of light, used for halos and flashes. */
export function drawGlow(g: Glazier) {
  const f = g.c.createRadialGradient(0, 0, 0, 0, 0, 60);
  for (let i = 0; i <= 10; i++) f.addColorStop(i / 10, `rgba(255,255,255,${(1 - i / 10) ** 2.4})`);
  g.c.fillStyle = f;
  g.c.fillRect(-60, -60, 120, 120);
}

/** A soft shadow. */
export function drawShade(g: Glazier) {
  const f = g.c.createRadialGradient(0, 0, 0, 0, 0, 60);
  for (let i = 0; i <= 10; i++) f.addColorStop(i / 10, `rgba(20,8,0,${0.62 * (1 - (i / 10) ** 1.6)})`);
  g.c.fillStyle = f;
  g.c.fillRect(-60, -60, 120, 120);
}

/** A tiny leaded star, for crumbs of light. */
export function drawSpark(g: Glazier) {
  const p: [number, number][] = [];
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? 4 : 13, a = (i / 8) * TAU;
    p.push([Math.sin(a) * r, Math.cos(a) * r]);
  }
  g.pane(polygon(p), C.gold, 1.6, { self: 1 });
}
