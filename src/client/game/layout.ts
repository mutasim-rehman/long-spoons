import { clamp, lerp, TAU } from "../../shared/math.ts";
import { MOUTH_R, SEATS, seatAngle } from "../../shared/table.ts";

export interface XY { x: number; y: number }

/** A window lower than this is a strip: a phone held sideways, minus the browser's own bars. */
const STRIP = 430;

/**
 * Bends the round table to fit any screen.
 *
 * The rules of the game live on a perfect circle. A phone is tall and a laptop is wide, so each
 * screen gets seven hand-placed spots, and everything between them is stretched to match.
 * Your own seat is always at the bottom.
 */
export class Layout {
  readonly centre: XY;
  /** Radius of a guest's round pane, in CSS pixels. */
  readonly pane: number;
  readonly table: { x: number; y: number };
  readonly seats: XY[];
  readonly portrait: boolean;
  /** Wide and low. The words stand between the two guests furthest away, not above everybody. */
  readonly strip: boolean;
  /** How much room the words have on either side of the middle. */
  readonly words: number;
  /** Rough pixels per unit of table space, for sizing. */
  readonly unit: number;
  private readonly bend: Float64Array;
  private readonly reach: Float64Array;
  private static readonly STEPS = 720;

  /** `top` is kept free for words, `bottom` for the edge of the phone, and `corner` for the round buttons at the side. */
  constructor(readonly w: number, readonly h: number, top = 0, bottom = 0, corner = 66) {
    const cx = w / 2;
    this.portrait = w / h < 0.9;
    this.strip = !this.portrait && h < STRIP;
    this.words = w / 2 - 72;
    let spots: [number, number][];
    if (this.portrait) {
      const r = (this.pane = clamp(Math.min(w * 0.137, (h - top - bottom) * 0.088), 34, 110));
      const own = h - bottom - r * 1.16 - 6;
      const span = Math.min(own - (top + r * 1.5 + 6), w * 1.72);
      const first = own - span;
      const side = w / 2 - r - 7;
      spots = [
        [0, own],
        [side, own - Math.max(r * 1.72, span * 0.2)],
        [side, own - span * 0.595],
        [Math.max(r * 1.16, w * 0.2), first],
      ];
      const ty = (own - first) / 2 - r * 0.62;
      this.table = { x: w / 2 - r * 1.62 - 6, y: Math.min(ty, (w / 2 - r * 1.62) * 1.95) };
      this.centre = { x: cx, y: (own + first) / 2 - r * 0.06 };
    } else if (this.strip) {
      const wide = Math.min(w, h * 2.6);
      const r = (this.pane = clamp(Math.min((h - bottom) * 0.118, wide * 0.06), 20, 110));
      const own = h - bottom - r * 1.06 - 6, first = r * 1.3 + 8;
      const side = clamp(w / 2 - corner - r, wide * 0.36, wide * 0.44), far = wide * 0.25;
      spots = [
        [0, own],
        [wide * 0.26, own - r * 0.42],
        [side, lerp(own, first, 0.55)],
        [far, first],
      ];
      this.words = far - r - 10;
      this.table = { x: side - r * 1.2, y: (own - first) / 2 - r * 0.74 };
      this.centre = { x: cx, y: (own + first) / 2 - r * 0.02 };
    } else {
      const wide = Math.min(w, h * 1.95);
      const free = h - top - bottom;
      const r = (this.pane = clamp(Math.min(free * 0.142, wide * 0.082), 34, 150));
      const own = h - bottom - r * 1.06 - 6;
      const first = top + r * 1.12 + 8;
      spots = [
        [0, own],
        [wide * 0.262, own - r * 0.42],
        [wide * 0.372, lerp(own, first, 0.62)],
        [wide * 0.172, first],
      ];
      this.table = { x: wide * 0.372 - r * 1.2, y: (own - first) / 2 - r * 0.74 };
      this.centre = { x: cx, y: (own + first) / 2 - r * 0.02 };
    }
    this.seats = Array.from({ length: SEATS }, (_, k) => {
      const m = k > SEATS / 2 ? SEATS - k : k;
      const [x, y] = spots[m];
      return { x: cx + (k > SEATS / 2 ? -x : x), y };
    });
    // However small the window, there is a table. Without one, some drawings would never end.
    this.table = { x: Math.max(24, this.table.x), y: Math.max(24, this.table.y) };
    this.unit = Math.sqrt(this.table.x * this.table.y);

    const turn = new Array<number>(SEATS), dist = new Array<number>(SEATS);
    this.seats.forEach((s, k) => {
      const dx = s.x - this.centre.x, dy = s.y - this.centre.y;
      let a = Math.atan2(dx, dy) - seatAngle(k);
      a -= Math.round(a / TAU) * TAU;
      turn[k] = a;
      dist[k] = Math.hypot(dx, dy);
    });
    const n = Layout.STEPS;
    this.bend = new Float64Array(n + 1);
    this.reach = new Float64Array(n + 1);
    for (let i = 0; i <= n; i++) {
      const at = (i / n) * SEATS;
      this.bend[i] = (i / n) * TAU + loop(turn, at);
      this.reach[i] = loop(dist, at);
    }
  }

  private rim(a: number) {
    return 1 / Math.hypot(Math.sin(a) / this.table.x, Math.cos(a) / this.table.y);
  }

  /** Table space (your seat at the bottom) to CSS pixels. */
  toScreen(x: number, y: number): XY {
    const r = Math.hypot(x, y);
    if (r < 1e-6) return { x: this.centre.x, y: this.centre.y };
    const n = Layout.STEPS;
    let a = Math.atan2(x, y);
    if (a < 0) a += TAU;
    const f = (a / TAU) * n, i = Math.min(n - 1, Math.floor(f)), t = f - i;
    const phi = lerp(this.bend[i], this.bend[i + 1], t);
    const far = lerp(this.reach[i], this.reach[i + 1], t);
    const rim = this.rim(phi);
    const d = r <= 1 ? r * rim : rim + ((r - 1) / (MOUTH_R - 1)) * (far - rim);
    return { x: this.centre.x + Math.sin(phi) * d, y: this.centre.y + Math.cos(phi) * d };
  }

  /** CSS pixels to table space. */
  toTable(px: number, py: number): XY {
    const dx = px - this.centre.x, dy = py - this.centre.y;
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) return { x: 0, y: 0 };
    const n = Layout.STEPS;
    let phi = Math.atan2(dx, dy);
    while (phi < this.bend[0]) phi += TAU;
    while (phi >= this.bend[n]) phi -= TAU;
    let lo = 0, hi = n;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.bend[mid] <= phi) lo = mid;
      else hi = mid;
    }
    const t = (phi - this.bend[lo]) / (this.bend[hi] - this.bend[lo] || 1);
    const a = ((lo + t) / n) * TAU;
    const far = lerp(this.reach[lo], this.reach[hi], t);
    const rim = this.rim(phi);
    const r = d <= rim ? d / rim : 1 + ((d - rim) / Math.max(1, far - rim)) * (MOUTH_R - 1);
    return { x: Math.sin(a) * r, y: Math.cos(a) * r };
  }
}

/** Smooth interpolation around a closed ring of values. */
function loop(v: number[], at: number) {
  const n = v.length, i = Math.floor(at), t = at - i;
  const p = (k: number) => v[(((i + k) % n) + n) % n];
  const a = p(-1), b = p(0), c = p(1), d = p(2);
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}
