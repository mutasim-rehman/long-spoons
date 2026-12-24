import { type Glazier, polygon, shape } from "./glazier.ts";
import { C } from "./palette.ts";
import { DISPLAY } from "./props.ts";

/** Size of the title in its own units, on one line or two. */
export const TITLE = { wide: { w: 1010, h: 330 }, tall: { w: 640, h: 500 } };

/**
 * The name of the game in cut glass. The two o's in "Spoons" are the bowls of two spoons,
 * held by two people, neither of whom can eat with them.
 */
export function drawTitle(g: Glazier, tall: boolean) {
  const size = 212, font = `780 ${size}px ${DISPLAY}`, tints = ["#ffe08a", "#fff0c0", "#ffc94e", "#ffeaa8"];
  g.c.font = font;
  const wide = (t: string) => g.c.measureText(t).width;
  let n = 0;
  const word = (text: string, x: number, y: number) => {
    // Letter by letter, so every one is its own piece of glass.
    for (let i = 0; i < text.length; i++) {
      const at = x + wide(text.slice(0, i)) + wide(text[i]) / 2;
      g.letters(text[i], at, y, font, tints[n++ % tints.length], 26, 0.55);
    }
    for (let i = 0; i < text.length; i++) {
      const at = x + wide(text.slice(0, i)) + wide(text[i]) / 2;
      g.letters(text[i], at, y, font, tints[(n - text.length + i) % tints.length], 9, 0.55);
    }
  };
  const bowl = 104, gap = wide(" ") * 1.0;
  const a = wide("Long"), b = wide("Sp"), c = wide("ns"), spoons = b + bowl * 2 + c;
  const yb = tall ? 178 : 40, ya = tall ? -44 : 40;
  const xa = tall ? -a / 2 - 30 : -(a + gap + spoons) / 2, xb = tall ? -spoons / 2 : xa + a + gap;

  // Handles first, so the letters stand in front of them.
  const o1 = xb + b + bowl * 0.5, o2 = o1 + bowl, oy = yb - 50;
  const handle = (x: number, side: number, colour: string) => {
    const end = x + side * (tall ? 300 : 470), drop = tall ? 120 : 128;
    const p = polygon([[x - 9, oy + 34], [x + 9, oy + 34], [end + 7, oy + drop + 7], [end - 7, oy + drop - 7]]);
    g.pane(p, colour, 9, { self: 0.4 });
    for (let i = 1; i < 7; i++) {
      const t = i / 7, px = x + (end - x) * t, py = oy + 34 + (drop - 34) * t;
      g.lead(polygon([[px - 2 * side, py - 9], [px + 2 * side, py + 9]], false), 6);
    }
    for (const [dx, dy] of [[0, -9], [0, 9], [side * 12, 0]] as const) g.pane(circleAt(end + side * 8 + dx, oy + drop + dy), colour, 6, { self: 0.4 });
  };
  handle(o1, -1, "#ff7a6e");
  handle(o2, 1, "#7de8ee");
  word("Long", xa, ya);
  word("Sp", xb, yb);
  word("ns", xb + b + bowl * 2, yb);
  for (const [x, side] of [[o1, -1], [o2, 1]] as const) {
    g.at(x, oy, () => {
      const rim = shape([[0, -62], [34, -48], [46, -8], [32, 36], [0, 56], [-32, 36], [-46, -8], [-34, -48]]);
      g.lead(rim, 26);
      g.pane(rim, C.gold, 10, { self: 0.6, box: [-46, -62, 92, 118] });
      g.pane(shape([[0, -46], [23, -35], [31, -6], [21, 25], [0, 39], [-21, 25], [-31, -6], [-23, -35]]), "#fff6cf", 5, { self: 0.7 });
      g.brush([[side * 14, -26], [side * 20, -8], [side * 13, 12]], 4, 0.3);
    }, side * 0.2);
  }
}
const circleAt = (x: number, y: number) => {
  const p = new Path2D();
  p.arc(x, y, 10, 0, Math.PI * 2);
  return p;
};
