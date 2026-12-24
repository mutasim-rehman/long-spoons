import { type Glazier, shape } from "./glazier.ts";
import { C } from "./palette.ts";
import { DISPLAY } from "./props.ts";

const FONT = `780 212px ${DISPLAY}`, BOWL = 104;
/** How far a spoon leans, in radians. */
const LEAN = 0.35;

/** Where everything in the title goes, in its own units, counted from its middle. */
export interface TitlePlan {
  w: number;
  h: number;
  words: [text: string, x: number, y: number][];
  /** The two spoons that stand in for the o's. On two lines they cross. On one line both lean toward the card. */
  bowls: { x: number; y: number; lean: number }[];
}
/** On one line, or two for a tall space. Measured, so nothing is ever cut off. */
export function planTitle(c: CanvasRenderingContext2D, tall: boolean): TitlePlan {
  c.font = FONT;
  const wide = (t: string) => c.measureText(t).width, a = wide("Long"), b = wide("Sp"), spoons = b + BOWL * 2 + wide("ns"), line = a + wide(" ") + spoons;
  const ya = tall ? -72 : 34, yb = tall ? 150 : 34, xa = tall ? -a / 2 - 30 : -line / 2, xb = tall ? -spoons / 2 : -line / 2 + a + wide(" ");
  return {
    w: (tall ? spoons : line) + 90, h: tall ? 480 : 310,
    words: [["Long", xa, ya], ["Sp", xb, yb], ["ns", xb + b + BOWL * 2, yb]],
    bowls: [0.5, 1.5].map((n) => ({ x: xb + b + BOWL * n, y: yb - 50, lean: tall && n < 1 ? -LEAN : LEAN })),
  };
}

/**
 * The name of the game in cut glass. The two o's in "Spoons" are the bowls of two spoons,
 * held by two people, neither of whom can eat with them.
 */
export function drawTitle(g: Glazier, plan: TitlePlan) {
  const tints = ["#ffe08a", "#fff0c0", "#ffc94e", "#ffeaa8"];
  g.c.font = FONT;
  const wide = (t: string) => g.c.measureText(t).width;
  // Letter by letter, so every one is its own piece of glass. Lead first, then colour.
  for (const [lead, soft] of [[26, 0.55], [9, 0.55]]) {
    let n = 0;
    for (const [text, x, y] of plan.words) for (let i = 0; i < text.length; i++) g.letters(text[i], x + wide(text.slice(0, i)) + wide(text[i]) / 2, y, FONT, tints[n++ % tints.length], lead, soft);
  }
  for (const { x, y, lean } of plan.bowls) g.at(x, y, () => {
    const rim = shape([[0, -62], [34, -48], [46, -8], [32, 36], [0, 56], [-32, 36], [-46, -8], [-34, -48]]), side = Math.sign(lean);
    g.lead(rim, 26);
    g.pane(rim, C.gold, 10, { self: 0.6, box: [-46, -62, 92, 118] });
    g.pane(shape([[0, -46], [23, -35], [31, -6], [21, 25], [0, 39], [-21, 25], [-31, -6], [-23, -35]]), "#fff6cf", 5, { self: 0.7 });
    g.brush([[side * 14, -26], [side * 20, -8], [side * 13, 12]], 4, 0.3);
  }, lean);
}
