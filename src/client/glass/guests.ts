import { circle, type Glazier, polygon, type Pt, shape, sym } from "./glazier.ts";
import { C } from "./palette.ts";

/**
 * The guests. Each is drawn face on, as if its round pane were 100 units in radius and centred on 0, 0.
 * The face looks slightly wrong on purpose. Medieval painters had often never seen the animal.
 */
export interface GuestArt {
  name: string;
  skin: string;
  /** Painted behind everything: robe, shoulders. */
  body(g: Glazier, cloth: string, trim: string): void;
  /** Ears or horns that twitch. Drawn around their own root at 0, 0, for the right side. */
  ear?: { x: number; y: number; box: [number, number, number, number]; front?: boolean; draw(g: Glazier): void };
  head(g: Glazier, cloth: string, trim: string): void;
  /** Each eye: x, y, radius. */
  eyes: [number, number, number][];
  pupil?: "round" | "slit" | "bar";
  /** Top lip centre and half-width. */
  mouth: { x: number; y: number; w: number; kind?: "beak" };
}

const LW = 4.2;
const skinSelf = 0.1;

const robe = (g: Glazier, cloth: string, trim: string, neck = 30, folds = true) => {
  const p = sym([[0, 30], [neck, 32], [70, 52], [88, 84], [92, 110, 1], [0, 110]]);
  g.glass(p, cloth, { box: [-92, 30, 184, 80] });
  g.inside(p, () => {
    const cut = [polygon([[-12, 20], [12, 20], [18, 120], [-18, 120]])];
    for (const c of cut) g.pane(c, trim, LW * 0.8);
    g.twice(() => {
      g.pane(shape([[62, 36], [58, 66], [66, 120, 1], [120, 120, 1], [110, 40]]), cloth, LW * 0.75, { vary: 2.2 });
      if (folds) {
        g.brush([[30, 48], [36, 70], [33, 104]], 3.4, 0.75);
        g.brush([[47, 58], [50, 78], [48, 104]], 2.6, 0.6);
        g.brush([[76, 66], [80, 84], [80, 104]], 2.6, 0.6);
      }
    });
    for (let i = 0; i < 4; i++) g.dot(0, 58 + i * 13, 3.2, 0.9);
  });
  g.lead(p, LW);
};

const socket = (g: Glazier, x: number, y: number, r: number, white: string = C.white) => {
  const p = shape([[x - r * 1.12, y + 1], [x - r * 0.5, y - r * 0.86], [x + r * 0.5, y - r * 0.86], [x + r * 1.12, y + 1], [x + r * 0.5, y + r * 0.84], [x - r * 0.5, y + r * 0.84]]);
  g.pane(p, white, 2.6, { self: 1, vary: 0.25 });
  g.brush([[x - r * 1.2, y - 1], [x - r * 0.5, y - r * 1.02], [x + r * 0.5, y - r * 1.02], [x + r * 1.2, y - 1]], 3.6, 1);
};

export const GUESTS: Record<string, GuestArt> = {
  cat: {
    name: "Cat",
    skin: "#e8e2d2",
    body: robe,
    ear: {
      x: 33, y: -34, box: [-24, -46, 52, 62],
      draw(g) {
        g.pane(shape([[-17, 12, 1], [-9, -18], [6, -42, 1], [18, -16], [21, 14, 1]]), "#d8c4a0", LW);
        g.pane(shape([[-7, 8, 1], [-2, -12], [6, -27, 1], [11, -10], [12, 9, 1]]), C.blush, LW * 0.6);
      },
    },
    head(g) {
      const f = sym([[0, -45], [20, -46], [42, -30], [52, -2], [45, 24], [26, 42], [0, 47]]);
      g.glass(f, "#eae4d5", { self: skinSelf, box: [-52, -46, 104, 92] });
      g.inside(f, () => {
        g.pane(shape([[-9, -60, 1], [9, -60, 1], [8, -30], [0, -18, 1], [-8, -30]]), "#c98d4a", LW * 0.62);
        g.twice(() => {
          g.pane(shape([[60, -34, 1], [36, -22], [30, 2], [37, 24], [60, 34, 1]]), "#dcb27a", LW * 0.62, { self: skinSelf });
          g.brush([[56, -10], [46, -6], [38, -8]], 3.4, 0.8);
          g.brush([[57, 4], [47, 6], [39, 3]], 3.4, 0.8);
          g.brush([[18, -44], [17, -36], [14, -30]], 3.4, 0.8);
        });
      });
      g.lead(f, LW);
      socket(g, -20, -9, 14, "#ffe9a6");
      socket(g, 20, -9, 14, "#ffe9a6");
      g.brush([[-8, -14], [-6, 0], [-9, 9]], 2.4, 0.7);
      g.brush([[8, -14], [6, 0], [9, 9]], 2.4, 0.7);
      g.pane(shape([[-9, 8], [0, 5], [9, 8], [0, 17, 1]]), C.rose, 2.8, { self: 0.3 });
      g.twice(() => {
        g.brush([[19, 20], [36, 17], [55, 10]], 1.8, 0.75, 0.1);
        g.brush([[19, 24], [37, 25], [57, 24]], 1.8, 0.75, 0.1);
        g.brush([[8, -29], [20, -33], [34, -26]], 2.6, 0.7);
      });
    },
    eyes: [[-20, -9, 14], [20, -9, 14]],
    pupil: "slit",
    mouth: { x: 0, y: 21, w: 15 },
  },

  hare: {
    name: "Hare",
    skin: "#d9b484",
    body(g, cloth, trim) {
      robe(g, cloth, trim, 26);
      for (let i = -3; i <= 3; i++) g.pane(circle(i * 12.5, 40 + Math.abs(i) * -1.2, 9.5, 8.5), C.white, LW * 0.7, { self: 0.15 });
    },
    ear: {
      x: 15, y: -36, box: [-18, -88, 42, 98],
      draw(g) {
        g.pane(shape([[-10, 8, 1], [-13, -28], [-4, -68], [6, -84], [15, -62], [14, -24], [11, 8, 1]]), "#c79a63", LW);
        g.pane(shape([[-3, 0], [-5, -30], [1, -60], [6, -70], [8, -50], [6, -20]]), C.blush, LW * 0.6);
      },
    },
    head(g) {
      const f = sym([[0, -47], [17, -45], [35, -26], [43, 2], [38, 28], [20, 44], [0, 48]]);
      g.glass(f, "#d6ad78", { self: skinSelf, box: [-43, -47, 86, 95] });
      g.inside(f, () => {
        g.pane(shape([[-7, -60, 1], [7, -60, 1], [9, -20], [15, 6], [-15, 6], [-9, -20]]), "#e6c79a", LW * 0.6, { self: skinSelf });
        g.twice(() => {
          g.pane(shape([[60, 4, 1], [40, 6], [27, 16], [24, 34], [30, 60, 1], [60, 60, 1]]), "#b9824a", LW * 0.6);
          for (let i = 0; i < 3; i++) g.brush([[40 - i * 4, 14 + i * 9], [34 - i * 3, 18 + i * 9]], 2.2, 0.7);
          for (let i = 0; i < 3; i++) g.brush([[12 + i * 6, -40 + i * 5], [11 + i * 6, -33 + i * 5]], 2.2, 0.6);
        });
      });
      g.lead(f, LW);
      g.pane(shape([[-19, 14], [-8, 6], [0, 9], [8, 6], [19, 14], [15, 25], [0, 27], [-15, 25]]), C.white, LW * 0.7, { self: 0.25 });
      g.pane(shape([[-6, 5], [0, 3], [6, 5], [0, 12, 1]]), C.rose, 2.4, { self: 0.3 });
      g.brush([[0, 11], [0, 20]], 2, 0.9, 0.8);
      socket(g, -23, -9, 13.5);
      socket(g, 23, -9, 13.5);
      g.twice(() => {
        g.brush([[12, 18], [30, 15], [48, 17]], 1.6, 0.7, 0.1);
        g.brush([[11, -26], [22, -31], [35, -24]], 2.6, 0.75);
      });
    },
    eyes: [[-23, -9, 13.5], [23, -9, 13.5]],
    mouth: { x: 0, y: 23, w: 14 },
  },
};

/** The lower face, dropping open. `k` runs from just parted to as wide as it goes. */
export function drawJaw(g: Glazier, k: number, half: number, skin: string) {
  const w = half * (0.92 + 0.42 * k), h = 5 + 41 * k;
  const jaw: Pt[] = [[0, 0], [w + 5, -1], [w + 10, 5 + h * 0.3], [w * 0.8 + 8, h * 0.85 + 6], [0, h + 11]];
  g.pane(sym(jaw), skin, LW, { self: skinSelf, vary: 0.4 });
  const hole = sym([[0, -1], [w * 0.75, -3], [w, 3 + h * 0.22], [w * 0.78, h * 0.78], [0, h]]);
  g.glass(hole, "#5c0a14", { self: 0.34, vary: 0.2 });
  g.inside(hole, () => {
    if (k > 0.25) g.pane(circle(0, h * 1.02, w * 0.72, h * 0.42), "#e8576a", 2.6, { self: 0.6 });
    if (k > 0.12) g.pane(polygon([[-w * 0.62, -8], [w * 0.62, -8], [w * 0.5, 3.4 + 4 * k], [-w * 0.5, 3.4 + 4 * k]]), C.white, 2.2, { self: 0.95, vary: 0.2 });
    if (k > 0.12) g.brush([[0, -5], [0, 3 + 4 * k]], 1.6, 0.9, 1);
  });
  g.lead(hole, 3.2);
}

/** A closed mouth. `mood` runs from -1, a deep frown, to 1, a smile. */
export function drawLips(g: Glazier, half: number, mood: number) {
  const c = mood * 7;
  g.brush([[-half, -c * 0.55], [-half * 0.45, c * 0.35], [0, c * 0.62], [half * 0.45, c * 0.35], [half, -c * 0.55]], 4.4, 1, 0.3);
  g.twice(() => g.brush([[half - 2, -c * 0.55 - 3], [half + 1.5, -c * 0.5], [half - 1, -c * 0.45 + 3]], 2.4, 0.9));
}

export function drawPupil(g: Glazier, kind: GuestArt["pupil"] = "round") {
  const p = kind === "slit" ? circle(0, 0, 4.4, 8) : kind === "bar" ? circle(0, 0, 8, 4.2) : circle(0, 0, 6.8);
  g.glass(p, "#120a06", { vary: 0 });
  const shine = circle(-2, -2.8, 1.9);
  g.glass(shine, "#ffffff", { self: 1, vary: 0 });
}
