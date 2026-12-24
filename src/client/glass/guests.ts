import { TAU } from "../../shared/math.ts";
import { circle, type Glazier, mix, polygon, type Pt, shape, sym } from "./glazier.ts";
import { C } from "./palette.ts";

/**
 * The guests. Each is drawn face on, as if its round pane were 100 units in radius and centred on 0, 0.
 * The face looks slightly wrong on purpose. Medieval painters had often never seen the animal.
 */
export interface GuestArt {
  name: string;
  /** "a cat", "an owl". */
  article: string;
  skin: string;
  /** Painted behind everything: robe, shoulders. */
  body(g: Glazier, cloth: string, trim: string): void;
  /** Ears that twitch. Drawn around their own root at 0, 0, for the right side. */
  ear?: { x: number; y: number; box: Box; draw(g: Glazier): void };
  /** Room the head needs, if hats or horns make it bigger than usual. */
  box?: Box;
  head(g: Glazier, cloth: string, trim: string): void;
  /** Each eye: x, y, radius. */
  eyes: [number, number, number][];
  pupil?: Pupil;
  /** Top lip centre and half-width. */
  mouth: { x: number; y: number; w: number };
  /** A mouth of their own, such as a beak. Drawn wide open, hanging from 0, 0. */
  jaw?(g: Glazier): void;
  /** Lips do not show on beaks and beards. */
  lipless?: boolean;
}
export type Box = [x: number, y: number, w: number, h: number];
export type Pupil = "round" | "slit" | "bar" | "wisp";

const LW = 4.2;
const skinSelf = 0.1;

/* ---------------------------------------------------------------- wardrobe */

const robe = (g: Glazier, cloth: string, trim: string, neck = 30, folds = true) => {
  const p = sym([[0, 30], [neck, 32], [70, 52], [88, 84], [92, 110, 1], [0, 110]]);
  g.glass(p, cloth, { box: [-92, 30, 184, 80] });
  g.inside(p, () => {
    g.pane(polygon([[-12, 20], [12, 20], [18, 120], [-18, 120]]), trim, LW * 0.8);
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
const ruff = (g: Glazier, colour: string = C.white, n = 4) => {
  for (let i = -n; i <= n; i++) g.pane(circle(i * 11.5, 41 - Math.abs(i) * 1.6, 9.5, 8.5), colour, LW * 0.7, { self: 0.15 });
};
const cloud = (g: Glazier, colour: string, lower: string) => {
  const row = (y: number, r: number, n: number, tint: string) => {
    for (let i = -n; i <= n; i++) g.pane(circle((i * 172) / (2 * n), y + Math.abs(i) * 3, r, r * 0.92), tint, LW * 0.8, { vary: 1.4, self: 0.06 });
  };
  row(58, 25, 3, colour);
  row(82, 27, 3, lower);
  g.twice(() => {
    g.brush([[18, 52], [27, 46], [36, 54], [30, 61]], 2.6, 0.5);
    g.brush([[52, 78], [62, 72], [70, 82], [63, 88]], 2.6, 0.5);
  });
};
const feather = (g: Glazier, x: number, y: number, turn: number, s: number, colour: string) =>
  g.at(x, y, () => {
    g.pane(shape([[0, 0, 1], [6, -16], [18, -34], [34, -44, 1], [28, -24], [14, -6]]), colour, LW * 0.8 / s, { self: 0.12 });
    g.brush([[2, -2], [12, -20], [30, -40]], 2 / s, 0.8);
  }, turn, s);
const flower = (g: Glazier, x: number, y: number, r: number, petal: string, heart: string = C.gold) => {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + x;
    g.pane(circle(x + Math.sin(a) * r * 0.62, y + Math.cos(a) * r * 0.62, r * 0.48), petal, LW * 0.55, { self: 0.18, vary: 0.6 });
  }
  g.pane(circle(x, y, r * 0.36), heart, LW * 0.5, { self: 0.3 });
};

/* -------------------------------------------------------------------- face */

const socket = (g: Glazier, x: number, y: number, r: number, white: string = C.white, self = 1) => {
  const p = shape([[x - r * 1.12, y + 1], [x - r * 0.5, y - r * 0.86], [x + r * 0.5, y - r * 0.86], [x + r * 1.12, y + 1], [x + r * 0.5, y + r * 0.84], [x - r * 0.5, y + r * 0.84]]);
  g.pane(p, white, 2.6, { self, vary: 0.25 });
  g.brush([[x - r * 1.2, y - 1], [x - r * 0.5, y - r * 1.02], [x + r * 0.5, y - r * 1.02], [x + r * 1.2, y - 1]], 3.6, 1);
};
const sockets = (g: Glazier, eyes: [number, number, number][], white?: string) => {
  for (const [x, y, r] of eyes) socket(g, x, y, r, white);
};
const nose = (g: Glazier, y: number, w: number, colour: string = "#2a1a16") =>
  g.pane(shape([[-w, y - w * 0.3], [0, y - w * 0.62], [w, y - w * 0.3], [w * 0.5, y + w * 0.5], [0, y + w * 0.8], [-w * 0.5, y + w * 0.5]]), colour, 2.8, { self: 0.25, vary: 0.4 });
const whiskers = (g: Glazier, x: number, y: number, len = 30) =>
  g.twice(() => {
    g.brush([[x, y], [x + len * 0.5, y - 3], [x + len, y - 9]], 1.8, 0.75, 0.1);
    g.brush([[x, y + 4], [x + len * 0.5, y + 5], [x + len, y + 4]], 1.8, 0.75, 0.1);
  });
const brows = (g: Glazier, x: number, y: number, tilt = 0) => g.twice(() => g.brush([[x - 11, y + tilt], [x, y - 4], [x + 13, y + 2 - tilt]], 2.8, 0.75));
const beak = (g: Glazier, w: number, h: number, colour: string) => {
  const p = sym([[0, 0], [w, -2], [w * 0.92, h * 0.5], [w * 0.45, h * 0.92], [0, h]]);
  g.glass(p, colour, { self: 0.2, vary: 0.5 });
  g.inside(p, () => {
    g.pane(sym([[0, -8], [w * 0.74, -8], [w * 0.66, h * 0.42], [w * 0.3, h * 0.72], [0, h * 0.78]]), "#6a0d18", 2.6, { self: 0.34 });
    g.pane(circle(0, h * 0.62, w * 0.34, h * 0.24), "#e8576a", 2, { self: 0.6 });
  });
  g.lead(p, LW);
};

const GOAT: GuestArt["eyes"] = [[-19, -11, 11.5], [19, -11, 11.5]];
const FROG: GuestArt["eyes"] = [[-28, -33, 14], [28, -33, 14]];
const KING: GuestArt["eyes"] = [[-17, -11, 9.5], [17, -11, 9.5]];

/** People at the table, played by strangers and villagers alike. */
export const GUESTS: Record<string, GuestArt> = {
  cat: {
    name: "Cat", article: "a", skin: "#e8e2d2",
    body(g, cloth, trim) {
      robe(g, cloth, trim);
      g.pane(sym([[0, 36], [18, 34], [34, 40], [22, 50], [0, 62, 1]]), trim, LW * 0.8);
      g.pane(circle(0, 51, 6.5), C.ruby, LW * 0.6, { self: 0.2 });
    },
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
      sockets(g, GUESTS.cat.eyes, "#ffe9a6");
      g.twice(() => g.brush([[8, -14], [6, 0], [9, 9]], 2.4, 0.7));
      g.pane(shape([[-9, 8], [0, 5], [9, 8], [0, 17, 1]]), C.rose, 2.8, { self: 0.3 });
      whiskers(g, 19, 20, 38);
      brows(g, 21, -29);
    },
    eyes: [[-20, -9, 14], [20, -9, 14]],
    pupil: "slit",
    mouth: { x: 0, y: 21, w: 15 },
  },

  hare: {
    name: "Hare", article: "a", skin: "#d9b484",
    body(g, cloth, trim) {
      robe(g, cloth, trim, 26);
      ruff(g, C.white, 3);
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
      sockets(g, GUESTS.hare.eyes);
      whiskers(g, 12, 17, 36);
      brows(g, 23, -27);
    },
    eyes: [[-23, -9, 13.5], [23, -9, 13.5]],
    mouth: { x: 0, y: 23, w: 14 },
  },

  goat: {
    name: "Goat", article: "a", skin: "#ddd6c6",
    body(g, cloth, trim) {
      robe(g, cloth, trim, 24);
      // A monk's cowl.
      g.pane(sym([[0, 30], [26, 26], [50, 40], [40, 58], [0, 72, 1]]), mix(cloth, "#3a2a1c", 0.35), LW * 0.85);
      g.brush([[0, 44], [0, 68]], 3, 0.8);
    },
    ear: {
      x: 33, y: -20, box: [-8, -20, 58, 42],
      draw(g) {
        g.pane(shape([[-3, -7, 1], [16, -14], [36, -8], [45, 4], [28, 13], [4, 9, 1]]), "#b9ab90", LW);
        g.pane(shape([[6, -2], [20, -6], [34, 0], [22, 6]]), C.blush, LW * 0.55);
      },
    },
    box: [-72, -98, 144, 178],
    head(g) {
      g.twice(() => {
        const horn = shape([[9, -34, 1], [11, -56], [24, -78], [46, -92, 1], [44, -72], [33, -54], [29, -34, 1]]);
        g.pane(horn, "#a8813f", LW, { box: [9, -92, 40, 60] });
        g.inside(horn, () => {
          for (let i = 0; i < 5; i++) g.brush([[6 + i * 4, -42 - i * 9], [22 + i * 4, -46 - i * 8], [40 + i * 3, -44 - i * 7]], 2.8, 0.75);
        });
      });
      const beard = sym([[0, 30], [15, 30], [14, 50], [7, 66], [0, 78, 1]]);
      g.pane(beard, "#f2ead8", LW * 0.9, { self: skinSelf });
      g.brush([[-5, 44], [-4, 56], [-1, 68]], 2, 0.6);
      g.brush([[6, 44], [5, 54], [2, 64]], 2, 0.6);
      const f = sym([[0, -44], [18, -43], [34, -28], [37, -6], [28, 20], [23, 40], [0, 47]]);
      g.glass(f, "#ddd6c6", { self: skinSelf, box: [-37, -44, 74, 92] });
      g.inside(f, () => {
        g.pane(shape([[-8, -60, 1], [8, -60, 1], [10, -20], [7, 8], [-7, 8], [-10, -20]]), "#8a5a34", LW * 0.6);
        g.twice(() => {
          g.pane(shape([[60, 0, 1], [32, 2], [24, 22], [26, 60, 1], [60, 60, 1]]), "#c4b598", LW * 0.6);
          for (let i = 0; i < 3; i++) g.brush([[33 - i * 3, 8 + i * 9], [27 - i * 2, 12 + i * 9]], 2, 0.6);
        });
      });
      g.lead(f, LW);
      g.pane(sym([[0, 8], [13, 9], [17, 17], [9, 21], [0, 22]]), "#e7a79b", LW * 0.7, { self: 0.18 });
      g.dot(-6, 15, 2.4);
      g.dot(6, 15, 2.4);
      sockets(g, GOAT, "#ffdf8a");
      brows(g, 19, -27, -2);
    },
    eyes: GOAT,
    pupil: "bar",
    mouth: { x: 0, y: 26, w: 12 },
  },

  goose: {
    name: "Goose", article: "a", skin: "#f4f1e6",
    body(g, cloth, trim) {
      robe(g, cloth, trim, 20);
      g.pane(sym([[0, 10], [19, 12], [21, 44], [30, 64], [0, 70]]), "#f1ede0", LW, { self: skinSelf });
      for (let j = 0; j < 3; j++) for (let i = -1; i <= 1; i++) g.brush([[i * 12 - 5, 40 + j * 9], [i * 12, 45 + j * 9], [i * 12 + 5, 40 + j * 9]], 2.2, 0.55);
      g.pane(sym([[0, 62], [28, 56], [44, 66], [30, 80], [0, 78]]), trim, LW * 0.8);
    },
    box: [-72, -78, 144, 142],
    head(g, cloth) {
      // A starched bonnet, tied under the chin.
      const hood = sym([[0, -62], [34, -58], [57, -32], [58, 2], [44, 30], [24, 44], [0, 46]]);
      g.glass(hood, cloth, { box: [-58, -62, 116, 110] });
      g.inside(hood, () => g.twice(() => {
        g.brush([[14, -60], [40, -36], [48, 0]], 3, 0.6);
        g.brush([[30, -58], [54, -28], [56, 10]], 2.6, 0.5);
      }));
      g.lead(hood, LW);
      const n = 17;
      for (let i = 0; i < n; i++) {
        const a = -2.5 + (i / (n - 1)) * 5;
        g.pane(circle(Math.sin(a) * 43, -8 - Math.cos(a) * 41, 7.4), C.white, LW * 0.6, { self: 0.16 });
      }
      const f = sym([[0, -44], [21, -40], [35, -20], [35, 6], [22, 26], [0, 32]]);
      g.pane(f, "#f6f3ea", LW, { self: skinSelf, box: [-35, -44, 70, 76] });
      g.inside(f, () => g.twice(() => {
        g.pane(circle(27, 10, 10, 8), "#f3b8a8", LW * 0.45, { self: 0.12 });
      }));
      const b = sym([[0, -9], [9, -6], [17, 6], [24, 16], [14, 21], [0, 22]]);
      g.pane(b, "#f08a1c", LW, { self: 0.18, box: [-24, -9, 48, 30] });
      g.brush([[0, -6], [0, 6]], 2, 0.5);
      g.dot(-6, 5, 1.9);
      g.dot(6, 5, 1.9);
      sockets(g, GUESTS.goose.eyes, "#d9ecff");
      brows(g, 18, -31, 2);
    },
    eyes: [[-18, -16, 10.5], [18, -16, 10.5]],
    mouth: { x: 0, y: 17, w: 20 },
    lipless: true,
    jaw: (g) => beak(g, 21, 40, "#e67a14"),
  },

  bear: {
    name: "Bear", article: "a", skin: "#8f5f38",
    body(g, cloth, trim) {
      robe(g, cloth, trim, 34);
      g.twice(() => {
        for (let i = 0; i < 4; i++) g.pane(polygon([[20 + i * 11, 36 + i * 3], [32 + i * 11, 38 + i * 4], [24 + i * 11, 54 + i * 4]]), "#7a4c2a", LW * 0.7);
      });
    },
    ear: {
      x: 36, y: -34, box: [-22, -26, 48, 48],
      draw(g) {
        g.pane(circle(0, 0, 17), "#84532c", LW);
        g.pane(circle(-1, 2, 9), "#d39c74", LW * 0.6);
      },
    },
    box: [-75, -80, 150, 138],
    head(g) {
      const f = sym([[0, -46], [26, -43], [47, -24], [53, 6], [42, 33], [20, 46], [0, 48]]);
      g.glass(f, "#93623a", { self: skinSelf, box: [-53, -46, 106, 94] });
      g.inside(f, () => g.twice(() => {
        g.pane(shape([[60, -20, 1], [40, -12], [36, 10], [46, 60, 1], [70, 60, 1]]), "#7a4c2a", LW * 0.6);
        for (let i = 0; i < 4; i++) g.brush([[46 - i, -6 + i * 10], [40 - i, 0 + i * 10]], 2.6, 0.7);
      }));
      g.lead(f, LW);
      g.pane(sym([[0, 0], [18, 3], [29, 17], [22, 33], [0, 39]]), "#dcb083", LW * 0.8, { self: skinSelf });
      nose(g, 8, 12);
      g.brush([[0, 16], [0, 23]], 2.4, 0.9, 0.8);
      sockets(g, GUESTS.bear.eyes);
      brows(g, 20, -27);
      // Daisies. Somebody made him wear them, and he likes them now.
      for (const [x, y, r] of [[-32, -44, 11], [-12, -53, 12], [11, -53, 12], [31, -45, 11]] as const) flower(g, x, y, r, C.white);
    },
    eyes: [[-20, -10, 11.5], [20, -10, 11.5]],
    mouth: { x: 0, y: 24, w: 15 },
  },

  owl: {
    name: "Owl", article: "an", skin: "#c49a62",
    body(g, cloth, trim) {
      robe(g, cloth, trim, 30);
      const bib = sym([[0, 28], [27, 32], [31, 62], [18, 94], [0, 100]]);
      g.glass(bib, "#ead2a4", { self: 0.05 });
      g.inside(bib, () => {
        for (let j = 0; j < 5; j++) for (let i = -2; i <= 2; i++) {
          const x = i * 14 + (j % 2 ? 7 : 0), y = 42 + j * 12;
          g.brush([[x - 6, y], [x, y + 7], [x + 6, y]], 2.6, 0.7);
        }
      });
      g.lead(bib, LW * 0.85);
    },
    box: [-78, -88, 156, 146],
    head(g) {
      const f = sym([[0, -40], [22, -42], [52, -58, 1], [53, -18], [48, 14], [28, 36], [0, 42]]);
      g.glass(f, "#a87641", { self: skinSelf, box: [-53, -58, 106, 100] });
      g.inside(f, () => g.twice(() => {
        for (let i = 0; i < 4; i++) g.brush([[42 - i * 3, 10 + i * 8], [36 - i * 4, 16 + i * 7]], 2.8, 0.7);
      }));
      g.lead(f, LW);
      g.twice(() => {
        g.pane(circle(21, -5, 24), "#f0dcb2", LW * 0.8, { self: skinSelf });
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * TAU;
          g.brush([[21 + Math.sin(a) * 17, -5 + Math.cos(a) * 17], [21 + Math.sin(a) * 22, -5 + Math.cos(a) * 22]], 1.8, 0.55);
        }
      });
      sockets(g, GUESTS.owl.eyes, "#ffc63a");
      g.pane(sym([[0, 2], [8, 6], [9, 16], [0, 26, 1]]), "#e89a24", LW * 0.75, { self: 0.2 });
      // A doctor's cap. In what subject, nobody has asked.
      g.pane(polygon([[-32, -44], [32, -44], [28, -30], [-28, -30]]), "#5a1030", LW);
      g.pane(polygon([[-56, -52], [0, -74], [56, -52], [0, -36]]), "#7d1838", LW, { box: [-56, -74, 112, 38] });
      g.brush([[0, -56], [28, -50], [50, -46]], 2.6, 1, 0.8);
      g.pane(shape([[47, -48], [54, -48], [57, -26], [44, -26]]), C.gold, LW * 0.6, { self: 0.2 });
    },
    eyes: [[-21, -5, 15], [21, -5, 15]],
    mouth: { x: 0, y: 17, w: 9 },
    lipless: true,
    jaw: (g) => beak(g, 12, 30, "#c97d16"),
  },

  frog: {
    name: "Frog", article: "a", skin: "#79b83e",
    body(g, cloth, trim) {
      robe(g, cloth, trim, 32);
      g.pane(sym([[0, 22], [34, 24], [44, 40], [28, 52], [0, 56]]), "#d9e6a0", LW * 0.85, { self: skinSelf });
      ruff(g, trim, 4);
    },
    box: [-78, -84, 156, 140],
    head(g) {
      const f = sym([[0, -26], [22, -28], [50, -18], [62, 4], [50, 27], [24, 38], [0, 41]]);
      g.glass(f, "#6fae38", { self: skinSelf, box: [-62, -28, 124, 70] });
      g.inside(f, () => {
        g.pane(shape([[-80, 12], [-40, 22], [0, 24], [40, 22], [80, 12], [80, 80, 1], [-80, 80, 1]]), "#cfe08a", LW * 0.65, { self: skinSelf });
        for (const [x, y, r] of [[-48, -4, 5], [-40, 8, 3.4], [47, -6, 4.4], [39, 6, 5]] as const) g.pane(circle(x, y, r), "#3f7f22", LW * 0.4);
      });
      g.lead(f, LW);
      g.twice(() => g.pane(circle(28, -32, 20), "#7fc043", LW, { self: skinSelf, box: [8, -52, 40, 40] }));
      sockets(g, FROG, "#fff0b0");
      g.dot(-6, 0, 2.6);
      g.dot(6, 0, 2.6);
      // A crown, in case anyone is thinking of kissing him.
      const crown = polygon([[-15, -34], [-19, -60], [-8, -47], [0, -66], [8, -47], [19, -60], [15, -34]]);
      g.pane(crown, C.gold, LW * 0.9, { self: 0.2, box: [-19, -66, 38, 32] });
      for (const [x, y] of [[-19, -61], [0, -67], [19, -61]] as const) g.pane(circle(x, y, 4), C.ruby, LW * 0.5, { self: 0.25 });
      g.brush([[-14, -39], [0, -37], [14, -39]], 2, 0.7);
    },
    eyes: FROG,
    pupil: "bar",
    mouth: { x: 0, y: 13, w: 30 },
  },

  fox: {
    name: "Fox", article: "a", skin: "#f3e6d0",
    body(g, cloth, trim) {
      robe(g, cloth, trim, 28);
      g.pane(sym([[0, 24], [22, 28], [34, 46], [16, 54], [0, 74, 1]]), "#f6ecd8", LW * 0.85, { self: skinSelf });
      g.brush([[-10, 40], [-6, 50], [-2, 60]], 2.2, 0.6);
      g.brush([[10, 40], [6, 50], [2, 60]], 2.2, 0.6);
    },
    ear: {
      x: 33, y: -30, box: [-24, -48, 52, 66],
      draw(g) {
        const e = shape([[-18, 12, 1], [-8, -18], [8, -44, 1], [18, -14], [19, 14, 1]]);
        g.pane(e, "#d4622a", LW);
        g.inside(e, () => g.pane(polygon([[-30, -50], [40, -50], [30, -24], [-10, -22]]), "#3a2420", LW * 0.6));
        g.lead(e, LW);
        g.pane(shape([[-6, 8, 1], [0, -10], [7, -20, 1], [11, -6], [11, 10, 1]]), "#f3cdb0", LW * 0.55);
      },
    },
    box: [-80, -96, 166, 152],
    head(g) {
      const f = sym([[0, -44], [22, -43], [44, -28], [56, 2, 1], [36, 18], [17, 40], [0, 48]]);
      g.glass(f, "#dd6a2c", { self: skinSelf, box: [-56, -44, 112, 92] });
      g.inside(f, () => {
        g.twice(() => {
          g.pane(shape([[72, -14, 1], [40, -6], [22, 4], [9, 20], [0, 60, 1], [72, 60, 1]]), "#f7ecd8", LW * 0.7, { self: skinSelf });
          for (let i = 0; i < 3; i++) g.brush([[46 - i * 7, 6 + i * 6], [40 - i * 7, 11 + i * 6]], 2.4, 0.6);
        });
        g.pane(shape([[-5, -60, 1], [5, -60, 1], [6, -20], [0, -8, 1], [-6, -20]]), "#f3a05a", LW * 0.55);
      });
      g.lead(f, LW);
      nose(g, 12, 9);
      g.brush([[0, 18], [0, 25]], 2.2, 0.9, 0.8);
      sockets(g, GUESTS.fox.eyes, "#fff0bd");
      brows(g, 20, -25, 4);
      // A hunting cap. He has never explained whose.
      const cap = shape([[-31, -38, 1], [-24, -56], [4, -70], [28, -58], [48, -38, 1], [10, -34], [-10, -34]]);
      g.pane(cap, C.emerald, LW, { box: [-31, -70, 80, 36] });
      g.pane(shape([[-35, -40, 1], [-8, -48], [22, -46], [54, -36, 1], [18, -31], [-10, -31]]), "#0b6038", LW * 0.85);
      feather(g, 14, -47, 0.1, 0.95, C.ruby);
    },
    eyes: [[-20, -8, 11.5], [20, -8, 11.5]],
    pupil: "slit",
    mouth: { x: 0, y: 26, w: 12 },
  },

  lion: {
    name: "Lion", article: "a", skin: "#f1c468",
    body(g, cloth, trim) {
      robe(g, cloth, trim, 34);
      g.pane(circle(0, 66, 13), C.gold, LW * 0.8, { self: 0.15 });
      flower(g, 0, 66, 9, C.ruby);
    },
    box: [-84, -84, 168, 168],
    head(g) {
      // A mane cut like the rays of a halo.
      const ring = (n: number, r0: number, r1: number, off: number, a: string, b: string) => {
        for (let i = 0; i < n; i++) {
          const t = ((i + off) / n) * TAU, w = (TAU / n) * 0.62;
          const at = (ang: number, r: number): Pt => [Math.sin(ang) * r, -Math.cos(ang) * r];
          g.pane(shape([at(t - w, r0), at(t - w * 0.7, (r0 + r1) / 2), [...at(t + 0.1, r1), 1] as unknown as Pt, at(t + w * 0.8, (r0 + r1) / 2), at(t + w, r0)]), i % 2 ? a : b, LW * 0.8, { vary: 1.3 });
        }
      };
      ring(15, 38, 78, 0, "#b8541a", "#8a3714");
      ring(13, 34, 62, 0.5, "#dd8a24", "#c96f1c");
      const f = sym([[0, -42], [20, -40], [37, -22], [40, 4], [32, 28], [16, 42], [0, 45]]);
      g.glass(f, "#f3c96e", { self: skinSelf, box: [-40, -42, 80, 88] });
      g.inside(f, () => {
        g.pane(shape([[-10, -60, 1], [10, -60, 1], [11, -14], [14, 10], [-14, 10], [-11, -14]]), "#fadf9a", LW * 0.6, { self: skinSelf });
        g.twice(() => g.brush([[34, 6], [28, 14], [30, 24]], 2.6, 0.6));
      });
      g.lead(f, LW);
      g.pane(shape([[-22, 15], [-10, 7], [0, 10], [10, 7], [22, 15], [17, 28], [0, 30], [-17, 28]]), "#fff2d6", LW * 0.7, { self: 0.2 });
      for (const [x, y] of [[-13, 17], [-9, 22], [13, 17], [9, 22]] as const) g.dot(x, y, 1.4, 0.7);
      nose(g, 6, 11, "#7d2a22");
      g.brush([[0, 12], [0, 23]], 2.4, 0.9, 0.8);
      sockets(g, GUESTS.lion.eyes, "#eaf6d0");
      brows(g, 19, -26);
    },
    eyes: [[-18, -10, 11.5], [18, -10, 11.5]],
    mouth: { x: 0, y: 25, w: 15 },
  },

  hedgehog: {
    name: "Hedgehog", article: "a", skin: "#ecd3ad",
    body(g, cloth, trim) {
      robe(g, cloth, trim, 30);
      ruff(g, C.white, 4);
    },
    box: [-88, -88, 176, 146],
    head(g) {
      const spikes = (n: number, r0: number, r1: number, off: number, a: string, b: string) => {
        for (let i = 0; i < n; i++) {
          const t = -2.05 + ((i + off) / n) * 4.1, w = 2.7 / n;
          const at = (ang: number, r: number): [number, number] => [Math.sin(ang) * r, -Math.cos(ang) * r - 2];
          g.pane(polygon([at(t - w, r0), at(t, r1), at(t + w, r0)]), i % 2 ? a : b, LW * 0.72, { vary: 1.2 });
        }
      };
      g.pane(sym([[0, -58], [40, -44], [58, -6], [44, 34], [0, 44]]), "#4d3220", LW);
      spikes(17, 46, 80, 0.5, "#7a5230", "#5c3a20");
      spikes(14, 36, 64, 0.5, "#b98a54", "#94683a");
      // The old books say hedgehogs roll on fallen fruit to carry it home. So this one does.
      g.pane(circle(-45, -46, 12.5), C.ruby, LW * 0.85, { self: 0.12 });
      g.brush([[-45, -57], [-42, -65]], 3, 1, 0.8);
      g.pane(shape([[-43, -62, 1], [-34, -70], [-24, -66, 1], [-32, -60]]), C.emerald, LW * 0.55);
      for (const [x, y] of [[38, -56], [48, -50], [43, -44]] as const) g.pane(circle(x, y, 7), C.violet, LW * 0.6, { vary: 1.5 });
      const f = sym([[0, -24, 1], [15, -36], [35, -26], [40, 0], [28, 26], [12, 40], [0, 43]]);
      g.glass(f, "#efd8b4", { self: skinSelf, box: [-40, -36, 80, 80] });
      g.inside(f, () => g.twice(() => g.pane(circle(31, 13, 11, 9), "#eaa58c", LW * 0.45)));
      g.lead(f, LW);
      nose(g, 9, 9);
      sockets(g, GUESTS.hedgehog.eyes);
      brows(g, 18, -24);
    },
    eyes: [[-17, -8, 10.5], [17, -8, 10.5]],
    mouth: { x: 0, y: 22, w: 12 },
  },
};

/** The ones who knock. */
export const VISITORS: Record<string, GuestArt> = {
  moon: {
    name: "The Moon", article: "", skin: "#dfe5f0",
    body: (g) => cloud(g, "#8fa9d8", "#5f7cc0"),
    box: [-72, -74, 144, 144],
    head(g) {
      const f = circle(0, 0, 60);
      g.glass(f, "#eef1f6", { self: 0.24, box: [-60, -60, 120, 120] });
      g.inside(f, () => {
        g.pane(shape([[20, -80, 1], [34, -46], [44, -10], [38, 30], [18, 80, 1], [90, 80, 1], [90, -80, 1]]), "#b9c8e6", LW * 0.7, { self: 0.16 });
        for (const [x, y, r] of [[-36, -34, 8], [-46, -12, 4.5], [46, -30, 7], [51, 10, 5], [-32, 38, 6], [36, 40, 7.5], [-4, -48, 5]] as const) g.pane(circle(x, y, r, r * 0.86), "#a5b6d8", LW * 0.5, { self: 0.12 });
      });
      g.lead(f, LW * 1.1);
      g.twice(() => g.pane(circle(33, 15, 11, 8.5), "#e8b9c4", LW * 0.4, { self: 0.2 }));
      g.brush([[3, -6], [9, 6], [2, 12], [-4, 10]], 3, 0.75);
      sockets(g, VISITORS.moon.eyes, "#fffdf0");
      // Heavy lids. She has been up all night, every night.
      g.twice(() => {
        g.pane(shape([[6, -11, 1], [13, -23], [28, -23], [35, -11, 1], [20, -13]]), "#8ea4cf", LW * 0.6, { self: 0.1 });
        g.brush([[33, -10], [39, -13]], 2, 0.9);
        g.brush([[31, -7], [38, -7]], 2, 0.9);
      });
    },
    eyes: [[-20, -9, 12], [20, -9, 12]],
    mouth: { x: 0, y: 24, w: 13 },
  },

  wolf: {
    name: "The Wolf", article: "", skin: "#c9d0d6",
    // In sheep's clothing. It fools nobody, and nobody says so.
    body(g) {
      for (const [y, n, r] of [[96, 5, 17], [78, 5, 17], [60, 4, 17], [44, 3, 16]] as const)
        for (let i = -n; i <= n; i++) g.pane(circle(i * 20 + (n % 2 ? 0 : 10), y + Math.abs(i) * 2, r), i % 2 ? "#f4efe0" : "#e2dac6", LW * 0.7, { self: 0.08 });
      g.pane(circle(0, 62, 8), C.gold, LW * 0.8, { self: 0.2 });
      g.brush([[0, 62], [0, 70]], 2.4, 1, 0.8);
    },
    ear: {
      x: 34, y: -32, box: [-24, -50, 54, 66],
      draw(g) {
        g.pane(shape([[-18, 12, 1], [-10, -20], [10, -46, 1], [19, -14], [20, 14, 1]]), "#6f7b88", LW);
        g.pane(shape([[-7, 8, 1], [-1, -12], [9, -28, 1], [12, -8], [12, 10, 1]]), "#3a4048", LW * 0.55);
      },
    },
    box: [-78, -78, 156, 138],
    head(g) {
      for (let i = -4; i <= 4; i++) g.pane(circle(i * 11, -46 + Math.abs(i) * 3.4, 12), "#efe9d8", LW * 0.7, { self: 0.08 });
      const f = polygon([[0, -44], [24, -42], [42, -28], [50, -10], [60, 4], [50, 8], [56, 22], [42, 22], [42, 34], [26, 32], [16, 46], [-16, 46], [-26, 32], [-42, 34], [-42, 22], [-56, 22], [-50, 8], [-60, 4], [-50, -10], [-42, -28], [-24, -42]]);
      g.glass(f, "#84909c", { self: skinSelf, box: [-60, -44, 120, 92] });
      g.inside(f, () => {
        g.twice(() => g.pane(shape([[80, 0, 1], [38, -2], [24, 6], [12, 20], [8, 60, 1], [80, 60, 1]]), "#d8dde0", LW * 0.7, { self: skinSelf }));
        g.pane(shape([[-9, -60, 1], [9, -60, 1], [9, -20], [12, 6], [-12, 6], [-9, -20]]), "#5d6975", LW * 0.55);
      });
      g.lead(f, LW);
      nose(g, 9, 12);
      g.brush([[0, 16], [0, 23]], 2.4, 0.9, 0.8);
      sockets(g, VISITORS.wolf.eyes, "#ffd83a");
      brows(g, 20, -24, 6);
    },
    eyes: [[-20, -9, 11.5], [20, -9, 11.5]],
    pupil: "slit",
    mouth: { x: 0, y: 24, w: 20 },
    jaw(g) {
      const w = 27, h = 50;
      g.pane(sym([[0, 0], [w + 5, -1], [w + 9, 18], [w * 0.8, h * 0.85 + 6], [0, h + 9]]), "#c9d0d6", LW, { self: skinSelf });
      const hole = sym([[0, -1], [w * 0.8, -3], [w, 14], [w * 0.7, h * 0.78], [0, h]]);
      g.glass(hole, "#5c0a14", { self: 0.34, vary: 0.2 });
      g.inside(hole, () => {
        g.pane(circle(0, h * 0.94, w * 0.6, h * 0.36), "#e8576a", 2.6, { self: 0.6 });
        for (const [x, d, s] of [[-19, 16, 5], [-10, 9, 4], [0, 7, 4.5], [10, 9, 4], [19, 16, 5]] as const) g.pane(polygon([[x - s, -6], [x + s, -6], [x, d]]), C.white, 1.8, { self: 0.95, vary: 0.2 });
        g.twice(() => g.pane(polygon([[13, h * 0.95], [21, h * 0.8], [16, h * 0.5]]), C.white, 1.8, { self: 0.95 }));
      });
      g.lead(hole, 3.2);
    },
  },

  ghost: {
    name: "The Ghost", article: "", skin: "#e6eef2",
    body(g) {
      const s = sym([[0, 24], [36, 26], [62, 50], [74, 84], [80, 110, 1], [0, 110]]);
      g.glass(s, "#d5e2ea", { self: 0.2, box: [-80, 24, 160, 86] });
      g.inside(s, () => g.twice(() => {
        g.pane(shape([[30, 20], [34, 60], [26, 120, 1], [60, 120, 1], [58, 60], [48, 24]]), "#b7cbd8", LW * 0.6, { self: 0.16 });
        g.brush([[14, 40], [18, 70], [12, 106]], 3, 0.5);
        g.brush([[66, 62], [70, 84], [68, 106]], 2.6, 0.5);
      }));
      g.lead(s, LW);
    },
    box: [-72, -100, 144, 158],
    head(g) {
      // Medieval ghosts wore their shrouds tied in a knot on top, like a wrapped sweet.
      const s = sym([[0, -66], [20, -58], [44, -36], [52, 0], [46, 34], [28, 48], [0, 50]]);
      g.pane(shape([[-6, -60, 1], [-18, -84], [-8, -80], [0, -94], [8, -80], [18, -84], [6, -60, 1]]), "#cfdde6", LW, { self: 0.2 });
      g.glass(s, "#e4edf2", { self: 0.24, box: [-52, -66, 104, 116] });
      g.inside(s, () => g.twice(() => {
        g.pane(shape([[24, -70, 1], [38, -30], [40, 10], [30, 60, 1], [70, 60, 1], [70, -70, 1]]), "#bfd1dc", LW * 0.6, { self: 0.18 });
        g.brush([[4, -62], [14, -48], [18, -34]], 2.6, 0.5);
      }));
      g.lead(s, LW);
      g.pane(polygon([[-11, -64], [11, -64], [9, -56], [-9, -56]]), "#8aa6b8", LW * 0.7);
      for (const [x, y, r] of VISITORS.ghost.eyes) g.pane(circle(x, y, r * 1.1, r * 1.3), "#141a2a", 2.6, { self: 0.5 });
      g.twice(() => g.brush([[8, -31], [18, -36], [30, -28]], 2.6, 0.5));
    },
    eyes: [[-18, -8, 11], [18, -8, 11]],
    pupil: "wisp",
    mouth: { x: 0, y: 18, w: 12 },
    lipless: true,
    jaw(g) {
      g.pane(sym([[0, -3], [11, 0], [16, 16], [12, 36], [0, 43]]), "#141a2a", 3, { self: 0.4 });
      g.pane(sym([[0, 24], [8, 27], [8, 36], [0, 40]]), "#5a7796", 1.8, { self: 0.4 });
    },
  },

  king: {
    name: "The King", article: "", skin: "#efe9dc",
    body(g) {
      const robeP = sym([[0, 30], [34, 32], [72, 52], [90, 84], [94, 110, 1], [0, 110]]);
      g.pane(robeP, "#a3122a", LW, { box: [-94, 30, 188, 80] });
      g.inside(robeP, () => g.twice(() => {
        g.brush([[54, 60], [58, 80], [56, 104]], 3, 0.6);
        g.brush([[74, 66], [80, 84], [80, 104]], 2.8, 0.6);
      }));
      const fur = sym([[0, 34], [30, 32], [58, 44], [44, 66], [18, 80], [0, 104, 1]]);
      g.pane(fur, C.white, LW, { self: 0.12 });
      for (const [x, y] of [[-40, 48], [-26, 60], [-30, 44], [38, 48], [26, 61], [30, 44], [-10, 78], [10, 80], [0, 92]] as const) g.brush([[x, y], [x + 1, y + 8]], 4, 0.95);
    },
    box: [-72, -102, 144, 178],
    head(g) {
      const beard = sym([[0, 4], [36, 0], [46, 26], [34, 52], [18, 64], [0, 74, 1]]);
      g.pane(beard, "#f2eee2", LW, { self: skinSelf, box: [-46, 0, 92, 74] });
      g.twice(() => {
        g.brush([[14, 44], [18, 54], [10, 64]], 2.6, 0.6);
        g.brush([[28, 32], [34, 42], [26, 54]], 2.6, 0.6);
      });
      const f = sym([[0, -44], [22, -42], [38, -24], [39, 2], [28, 16], [0, 20]]);
      g.glass(f, "#f0bf98", { self: skinSelf, box: [-39, -44, 78, 64] });
      g.inside(f, () => g.twice(() => g.pane(circle(26, 5, 10, 8), "#e2776a", LW * 0.45, { self: 0.12 })));
      g.lead(f, LW);
      sockets(g, KING);
      g.twice(() => g.pane(shape([[5, -21, 1], [16, -29], [31, -24, 1], [17, -20]]), "#e6e0d0", LW * 0.6, { self: skinSelf }));
      g.pane(shape([[-7, 2], [-5, -10], [0, -14], [5, -10], [7, 2], [0, 7]]), "#e39a7c", LW * 0.65, { self: skinSelf });
      const tash = shape([[0, 6, 1], [14, 5], [34, 14], [44, 6, 1], [36, 24], [16, 22], [0, 15, 1], [-16, 22], [-36, 24], [-44, 6, 1], [-34, 14], [-14, 5]]);
      g.pane(tash, C.white, LW * 0.8, { self: 0.16 });
      const crown = polygon([[-40, -34], [-48, -76], [-26, -56], [-16, -88], [0, -60], [16, -88], [26, -56], [48, -76], [40, -34]]);
      g.pane(crown, C.gold, LW, { self: 0.22, box: [-48, -88, 96, 54] });
      g.pane(polygon([[-41, -44], [41, -44], [40, -32], [-40, -32]]), "#e79a12", LW * 0.8, { self: 0.2 });
      for (const [x, y, c, r] of [[-48, -78, C.white, 5], [-16, -90, C.ruby, 5.5], [16, -90, C.ruby, 5.5], [48, -78, C.white, 5], [-24, -38, C.emerald, 4.4], [0, -38, C.ruby, 5], [24, -38, C.emerald, 4.4]] as const) g.pane(circle(x, y, r), c, LW * 0.55, { self: 0.3 });
    },
    eyes: KING,
    mouth: { x: 0, y: 21, w: 14 },
    lipless: true,
  },

  wind: {
    name: "The Wind", article: "", skin: "#d5e7f3",
    body: (g) => cloud(g, "#dfeaf2", "#a9c6de"),
    box: [-98, -108, 200, 172],
    head(g) {
      // Drawn like the winds in the corner of an old map: all cheeks, hair everywhere.
      const lock = (y: number, len: number, up: number, colour: string, x0 = 6) =>
        g.pane(shape([[x0, y, 1], [x0 + len * 0.45, y - 8 - up], [x0 + len * 0.9, y - 6 - up * 1.6], [x0 + len, y - 16 - up * 2], [x0 + len * 0.93, y - 25 - up * 1.8], [x0 + len * 0.82, y - 18 - up * 1.7], [x0 + len * 0.5, y - 22 - up], [x0, y - 20, 1]]), colour, LW * 0.8, { vary: 1.3, self: 0.1 });
      lock(20, 80, -10, "#a9cbe4", 14);
      lock(2, 88, -2, "#eef6fb", 6);
      lock(-16, 84, 5, "#b9d6ea", 0);
      lock(-28, 72, 12, "#f4fafc", -10);
      lock(-34, 56, 18, "#a9cbe4", -24);
      const f = sym([[0, -44], [20, -42], [36, -26], [40, -6], [54, 8], [50, 28], [30, 40], [0, 44]]);
      g.glass(f, "#dcebf5", { self: skinSelf, box: [-54, -44, 108, 88] });
      g.lead(f, LW);
      g.twice(() => {
        g.pane(circle(33, 17, 18, 16), "#f1b9b4", LW * 0.6, { self: 0.14 });
        g.brush([[28, 8], [22, 14], [23, 22]], 2.2, 0.5);
      });
      g.pane(shape([[-32, -40, 1], [-12, -54], [16, -52], [34, -38, 1], [20, -36], [4, -42], [-14, -36]]), "#f4fafc", LW * 0.8, { self: 0.1 });
      g.brush([[-3, -4], [5, 3], [-1, 8]], 2.6, 0.6);
      sockets(g, VISITORS.wind.eyes, "#ffffff");
      brows(g, 17, -29, 5);
    },
    eyes: [[-17, -13, 10.5], [17, -13, 10.5]],
    mouth: { x: 0, y: 19, w: 10 },
  },

  death: {
    name: "Death", article: "", skin: "#e4dfcd",
    body(g) {
      const p = sym([[0, 24], [38, 26], [74, 50], [90, 84], [94, 110, 1], [0, 110]]);
      g.pane(p, "#2b3047", LW, { box: [-94, 24, 188, 86] });
      g.inside(p, () => g.twice(() => {
        g.brush([[40, 70], [46, 86], [42, 106]], 3.4, 0.9);
        g.pane(shape([[62, 36], [56, 70], [66, 120, 1], [120, 120, 1], [110, 40]]), "#20243a", LW * 0.7);
      }));
      // He says he is off duty.
      const n = 9;
      for (let i = 0; i < n; i++) {
        const a = -1.15 + (i / (n - 1)) * 2.3;
        flower(g, Math.sin(a) * 47, 30 + Math.cos(a) * 40, 11.5, [C.rose, C.amber, "#f6f3e6"][i % 3], i % 3 === 1 ? C.ruby : C.gold);
      }
    },
    box: [-78, -90, 156, 146],
    head(g) {
      const hood = sym([[0, -82], [22, -72], [52, -46], [62, -6], [56, 30], [36, 48], [0, 50]]);
      g.pane(hood, "#343a55", LW, { box: [-62, -82, 124, 132] });
      g.inside(hood, () => g.twice(() => {
        g.brush([[6, -78], [36, -56], [50, -20]], 3, 0.8);
        g.brush([[58, -20], [56, 14], [44, 36]], 3, 0.8);
      }));
      g.pane(sym([[0, -58], [30, -48], [46, -20], [42, 18], [28, 38], [0, 42]]), "#12141f", LW * 0.8);
      const f = sym([[0, -46], [22, -43], [38, -24], [37, -2], [27, 12], [22, 26], [0, 29]]);
      g.glass(f, "#eee9d8", { self: 0.18, box: [-38, -46, 76, 76] });
      g.inside(f, () => g.twice(() => {
        g.brush([[34, -14], [28, 2], [24, 14]], 2.4, 0.6);
        g.brush([[12, -46], [16, -38], [12, -32]], 2, 0.5);
      }));
      g.lead(f, LW);
      for (const [x, y, r] of VISITORS.death.eyes) g.pane(circle(x, y, r * 1.14, r * 1.2), "#191320", 2.8, { self: 0.4 });
      g.pane(sym([[0, 2, 1], [6, 11], [2.5, 14], [0, 11, 1]]), "#191320", 2, { self: 0.3 });
      for (let i = -3; i <= 3; i++) g.pane(polygon([[i * 5.4 - 2.7, 17], [i * 5.4 + 2.7, 17], [i * 5.4 + 2.4, 25], [i * 5.4 - 2.4, 25]]), "#fbf7ea", 1.6, { self: 0.3 });
    },
    eyes: [[-16, -11, 11], [16, -11, 11]],
    pupil: "wisp",
    mouth: { x: 0, y: 24, w: 15 },
    lipless: true,
    jaw(g) {
      const w = 21, h = 42;
      g.pane(sym([[0, 0], [w + 3, -1], [w + 5, 16], [w * 0.78, h], [0, h + 6]]), "#e4dfcd", LW, { self: 0.16 });
      const hole = sym([[0, -1], [w * 0.86, -2], [w * 0.88, 14], [w * 0.62, h * 0.72], [0, h * 0.78]]);
      g.glass(hole, "#191320", { self: 0.3 });
      g.inside(hole, () => { for (let i = -3; i <= 3; i++) g.pane(polygon([[i * 5.4 - 2.6, h * 0.62], [i * 5.4 + 2.6, h * 0.62], [i * 5.4 + 2.6, h], [i * 5.4 - 2.6, h]]), "#fbf7ea", 1.6, { self: 0.3 }); });
      g.lead(hole, 3);
    },
  },

  baby: {
    name: "The Baby", article: "", skin: "#f8d3b6",
    body(g) {
      const p = sym([[0, 26], [40, 30], [58, 60], [52, 110, 1], [0, 110]]);
      g.glass(p, "#cfe0ee", { self: 0.08, box: [-58, 26, 116, 84] });
      g.inside(p, () => {
        for (let i = 0; i < 5; i++) {
          const y = 36 + i * 17, s = i % 2 ? 1 : -1;
          g.pane(polygon([[-70, y + 9 * s], [70, y - 9 * s], [70, y + 8 - 9 * s], [-70, y + 8 + 9 * s]]), i % 2 ? C.rose : "#f2ede0", LW * 0.6, { self: 0.08 });
        }
      });
      g.lead(p, LW);
      g.twice(() => g.pane(shape([[2, 46, 1], [16, 36], [28, 44], [16, 54]]), C.azure, LW * 0.8, { self: 0.1 }));
      g.pane(circle(0, 46, 6), C.azure, LW * 0.7);
    },
    box: [-80, -84, 160, 144],
    head(g) {
      const n = 21;
      for (let i = 0; i < n; i++) {
        const a = -2.35 + (i / (n - 1)) * 4.7;
        g.pane(circle(Math.sin(a) * 60, 2 - Math.cos(a) * 60, 10.5), i % 2 ? "#ffffff" : "#dbe8f4", LW * 0.65, { self: 0.14 });
      }
      const f = sym([[0, -54], [30, -50], [52, -28], [57, 4], [50, 32], [26, 50], [0, 53]]);
      g.glass(f, "#f9d8bd", { self: skinSelf, box: [-57, -54, 114, 108] });
      g.inside(f, () => g.twice(() => g.pane(circle(40, 22, 15, 12), "#ee9c90", LW * 0.45, { self: 0.12 })));
      g.lead(f, LW);
      g.brush([[0, -50], [10, -44], [8, -32], [-3, -31], [-4, -39], [2, -41]], 4.2, 0.9, 0.5);
      g.pane(circle(0, 15, 6, 5), "#ee9c90", LW * 0.55, { self: 0.12 });
      sockets(g, VISITORS.baby.eyes, "#ffffff");
      brows(g, 21, -18, -3);
      // One tear, kept in reserve.
      g.pane(shape([[36, 8, 1], [41, 17], [36, 22], [31, 17]]), "#9fd4f2", LW * 0.45, { self: 0.4 });
    },
    eyes: [[-21, -2, 13], [21, -2, 13]],
    mouth: { x: 0, y: 29, w: 9 },
  },

  mouse: {
    name: "The Mouse", article: "", skin: "#c6af93",
    body(g) {
      const p = sym([[0, 30], [26, 33], [52, 52], [66, 82], [70, 110, 1], [0, 110]]);
      g.glass(p, "#b89f82", { self: 0.1, box: [-70, 30, 140, 80] });
      g.inside(p, () => {
        // His good waistcoat. His only waistcoat.
        g.twice(() => {
          g.pane(shape([[1, 62, 1], [18, 34, 1], [44, 40], [54, 72], [56, 120, 1], [1, 120, 1]]), "#0f8a4d", LW * 0.8, { box: [0, 34, 56, 86], vary: 1.4 });
          g.brush([[34, 46], [40, 70], [38, 104]], 2.8, 0.6);
        });
        for (const y of [84, 98]) g.pane(circle(0, y, 4.4), C.gold, LW * 0.5, { self: 0.3 });
      });
      g.lead(p, LW);
      // And a napkin, because he has watched how it is done.
      const cloth = sym([[0, 34], [25, 35], [31, 54], [17, 70], [0, 82, 1]]);
      g.glass(cloth, "#fbf6e6", { self: 0.18 });
      g.inside(cloth, () => {
        for (let i = -2; i <= 2; i++) g.glass(polygon([[i * 13 - 2.4, 30], [i * 13 + 2.4, 30], [i * 13 + 2.4, 90], [i * 13 - 2.4, 90]]), C.rose, { self: 0.12 });
        for (let j = 0; j < 4; j++) g.glass(polygon([[-40, 41 + j * 12], [40, 41 + j * 12], [40, 45.5 + j * 12], [-40, 45.5 + j * 12]]), C.ruby, { self: 0.12 });
      });
      g.lead(cloth, LW * 0.8);
    },
    ear: {
      x: 37, y: -33, box: [-28, -52, 74, 74],
      draw(g) {
        g.pane(circle(8, -14, 31), "#b0977a", LW);
        g.pane(circle(6, -11, 20), "#efb3a8", LW * 0.6, { self: 0.12 });
        g.brush([[0, 2], [6, -8], [16, -16]], 2.6, 0.6);
      },
    },
    box: [-84, -100, 168, 160],
    head(g) {
      // The pen he writes all this down with.
      feather(g, 12, -34, -0.35, 1.25, "#f6f3e6");
      const f = sym([[0, -45], [22, -43], [41, -26], [45, -4], [35, 16], [20, 32], [0, 41]]);
      g.glass(f, "#c9b297", { self: skinSelf, box: [-45, -45, 90, 86] });
      g.inside(f, () => {
        g.pane(sym([[0, -6], [10, 0], [22, 12], [40, 60, 1], [0, 60]]), "#eee2cd", LW * 0.6, { self: skinSelf });
        g.twice(() => {
          g.brush([[46, 0], [38, 4], [33, 10]], 2.6, 0.6);
          g.brush([[10, -43], [9, -36], [6, -31]], 2.6, 0.6);
        });
      });
      g.lead(f, LW);
      whiskers(g, 15, 17, 48);
      // Spectacles, for the small print.
      g.pane(polygon([[-8, -13], [8, -13], [8, -8.5], [-8, -8.5]]), C.gold, 2, { self: 0.3 });
      for (const [x, y, r] of VISITORS.mouse.eyes) g.pane(circle(x, y, r * 1.42), C.gold, 2.6, { self: 0.3 });
      sockets(g, VISITORS.mouse.eyes, "#fffdf2");
      brows(g, 19, -31, 4);
      g.pane(shape([[-9, 11], [0, 7], [9, 11], [5, 18], [0, 20], [-5, 18]]), "#e8737a", 2.8, { self: 0.28 });
      g.brush([[0, 19], [0, 25]], 2, 0.9, 0.8);
    },
    eyes: [[-19, -9, 12], [19, -9, 12]],
    mouth: { x: 0, y: 24, w: 10 },
  },

  sun: {
    name: "The Sun", article: "", skin: "#ffd65c",
    body() {},
    box: [-112, -112, 224, 224],
    head(g) {
      const n = 18;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, u: [number, number] = [Math.sin(a), -Math.cos(a)], v: [number, number] = [u[1], -u[0]];
        const at = (r: number, s: number): [number, number] => [u[0] * r + v[0] * s, u[1] * r + v[1] * s];
        if (i % 2) g.pane(polygon([at(46, -10), at(96, 0), at(46, 10)]), "#f7a51c", LW * 0.85, { self: 0.2, vary: 1.2 });
        else g.pane(shape([[...at(46, -9), 1] as unknown as Pt, at(62, -12), at(76, -2), [...at(104, 4), 1] as unknown as Pt, at(82, 9), at(66, 4), [...at(46, 9), 1] as unknown as Pt]), "#e2541c", LW * 0.85, { self: 0.2, vary: 1.2 });
      }
      g.pane(circle(0, 0, 53), C.amber, LW, { self: 0.24 });
      const f = circle(0, 0, 46);
      g.glass(f, "#ffd65c", { self: 0.3, box: [-46, -46, 92, 92] });
      g.inside(f, () => {
        g.twice(() => g.pane(circle(29, 14, 12, 9.5), "#f58a3c", LW * 0.45, { self: 0.25 }));
        g.pane(shape([[-7, -60, 1], [7, -60, 1], [6, -22], [9, 4], [-9, 4], [-6, -22]]), "#fff0a8", LW * 0.5, { self: 0.3 });
      });
      g.lead(f, LW);
      g.brush([[-7, 6], [0, 10], [7, 6]], 2.6, 0.7);
      sockets(g, VISITORS.sun.eyes, "#fffbe6");
      brows(g, 18, -25);
    },
    eyes: [[-18, -8, 11], [18, -8, 11]],
    mouth: { x: 0, y: 20, w: 15 },
  },
};

export const artOf = (id: string): GuestArt => GUESTS[id] ?? VISITORS[id] ?? GUESTS.cat;
export const GUEST_IDS = Object.keys(GUESTS);

/** The lower face, dropped wide open. The view squashes it to close it. */
export function drawJaw(g: Glazier, half: number, skin: string) {
  const k = 0.95, w = half * (0.92 + 0.42 * k), h = 5 + 41 * k;
  const jaw: Pt[] = [[0, 0], [w + 5, -1], [w + 10, 5 + h * 0.3], [w * 0.8 + 8, h * 0.85 + 6], [0, h + 11]];
  g.pane(sym(jaw), skin, LW, { self: skinSelf, vary: 0.4 });
  const hole = sym([[0, -1], [w * 0.75, -3], [w, 3 + h * 0.22], [w * 0.78, h * 0.78], [0, h]]);
  g.glass(hole, "#5c0a14", { self: 0.34, vary: 0.2 });
  g.inside(hole, () => {
    g.pane(circle(0, h * 1.02, w * 0.72, h * 0.42), "#e8576a", 2.6, { self: 0.6 });
    g.pane(polygon([[-w * 0.62, -8], [w * 0.62, -8], [w * 0.5, 7], [-w * 0.5, 7]]), C.white, 2.2, { self: 0.95, vary: 0.2 });
    g.brush([[0, -5], [0, 6.5]], 1.6, 0.9, 1);
  });
  g.lead(hole, 3.2);
}

/** A closed mouth, 15 units to each side. `mood` runs from -1, a deep frown, to 1, a smile. */
export function drawLips(g: Glazier, mood: number) {
  const half = 15, c = mood * 8;
  g.brush([[-half, -c * 0.55], [-half * 0.45, c * 0.35], [0, c * 0.62], [half * 0.45, c * 0.35], [half, -c * 0.55]], 4.6, 1, 0.3);
  g.twice(() => g.brush([[half - 2, -c * 0.55 - 3], [half + 1.5, -c * 0.5], [half - 1, -c * 0.45 + 3]], 2.4, 0.9));
}

export function drawPupil(g: Glazier, kind: Pupil) {
  if (kind === "wisp") {
    g.glass(circle(0, 0, 4.6), "#fff6d8", { self: 1, vary: 0 });
    return;
  }
  g.glass(kind === "slit" ? circle(0, 0, 4.4, 8) : kind === "bar" ? circle(0, 0, 8, 4.2) : circle(0, 0, 6.8), "#120a06", { vary: 0 });
  g.glass(circle(-2, -2.8, 1.9), "#ffffff", { self: 1, vary: 0 });
}

/** An eyelid, radius 14. White, so it takes the colour of any face. */
export function drawLid(g: Glazier) {
  g.pane(shape([[-15.7, 1], [-7, -12], [7, -12], [15.7, 1], [7, 11.8], [-7, 11.8]]), C.white, 2.8, { self: skinSelf, vary: 0.2 });
  g.brush([[-14, 4], [-5, 10], [5, 10], [14, 4]], 3, 0.95);
}
