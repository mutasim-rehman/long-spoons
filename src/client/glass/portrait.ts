import { rng } from "../../shared/math.ts";
import { circle, Glazier } from "./glazier.ts";
import { artOf, drawLips, drawPupil } from "./guests.ts";
import { C, CHAIRS } from "./palette.ts";

/** A guest in a small round pane, painted flat onto an ordinary canvas. For places where the light does not have to move. */
export function portrait(id: string, px: number, ground: string = C.cobalt): HTMLCanvasElement {
  const canvas = document.createElement("canvas"), spare = document.createElement("canvas"), art = artOf(id), chair = CHAIRS[(id.length * 3 + id.charCodeAt(0)) % 6];
  const [c, m] = [canvas, spare].map((el) => {
    el.width = el.height = px;
    const k = el.getContext("2d")!;
    k.setTransform(px / 236, 0, 0, px / 236, px / 2, px / 2 + (px / 236) * 14);
    return k;
  });
  const g = new Glazier(c, m, rng(id.length + id.charCodeAt(1))), pane = circle(0, 0, 98);
  g.pane(pane, ground, 9);
  g.inside(pane, () => art.body(g, chair.pane, chair.spoon));
  g.lead(pane, 9);
  g.at(0, -8, () => {
    if (art.ear) g.twice(() => g.at(art.ear!.x, art.ear!.y, () => art.ear!.draw(g)));
    art.head(g, chair.pane, chair.spoon);
    for (const [x, y, r] of art.eyes) g.at(x, y, () => drawPupil(g, art.pupil ?? "round"), 0, r / 13.5);
    if (!art.lipless) g.at(art.mouth.x, art.mouth.y + 7, () => drawLips(g, 0.9), 0, art.mouth.w / 15, 1);
  });
  return canvas;
}
