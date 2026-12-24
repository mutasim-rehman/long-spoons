import { hash } from "../../shared/math.ts";
import type { Renderer, Sprite } from "../gl/renderer.ts";
import { rgb } from "./glazier.ts";
import { artOf, drawJaw, type GuestArt } from "./guests.ts";
import { CHAIRS } from "./palette.ts";

export type RGB = readonly [number, number, number];
export const linear = (hex: string): RGB => rgb(hex).map((v) => v ** 2.2) as [number, number, number];
/** Everyone wears a colour that stands out against their own chair. */
export const CLOTH = CHAIRS.map((_, i) => CHAIRS[(i + 3) % CHAIRS.length]);

/** The separate pieces of one guest, dressed for one chair. */
export interface Costume { art: GuestArt; body: Sprite; head: Sprite; ear?: Sprite; jaw: Sprite; tint: RGB }

/** `px` is device pixels per guest unit. A guest's pane has a radius of 100 units. */
export function costume(bake: Renderer["bake"], guest: string, seat: number, px: number): Costume {
  const art = artOf(guest), b = art.box ?? [-75, -72, 150, 130], cloth = CLOTH[seat].pane, trim = CHAIRS[seat].spoon, seed = hash(`${guest}/${seat}`);
  return {
    art, tint: linear(art.skin),
    body: bake(192, 74, 96, -20, px, seed, (g) => g.inside(new Path2D("M-94 0A94 94 0 1 0 94 0A94 94 0 1 0 -94 0"), () => art.body(g, cloth, trim))),
    head: bake(b[2], b[3], -b[0], -b[1], px, seed + 1, (g) => art.head(g, cloth, trim)),
    ear: art.ear && bake(art.ear.box[2], art.ear.box[3], -art.ear.box[0], -art.ear.box[1], px, 5, (g) => art.ear!.draw(g)),
    jaw: bake(108, 84, 54, 14, px, 5, (g) => (art.jaw ? art.jaw(g) : drawJaw(g, art.mouth.w, art.skin))),
  };
}
