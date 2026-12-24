import { type Rng, TAU } from "../../shared/math.ts";

/**
 * The glazier cuts coloured glass and leads it together.
 *
 * Everything is drawn twice, onto two canvases:
 *   colour    what the glass looks like with white light behind it
 *   material  red = lead, green = shows without backlight (eyes, teeth), blue = per-piece variation
 * The shader combines the two and lights them, so the art here never bakes in any lighting.
 */
export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** x, y and an optional 1 for a hard corner. */
export type Pt = [number, number, 1?];

export const LEAD = "#0c0a08";
export const INK = "#1c0f07";

export class Glazier {
  constructor(
    readonly c: Ctx,
    readonly m: Ctx,
    public rand: Rng,
  ) {}

  private both(fn: (x: Ctx) => void) {
    fn(this.c);
    fn(this.m);
  }

  /** Run `fn` with a temporary transform. */
  at(x: number, y: number, fn: () => void, turn = 0, sx = 1, sy = sx) {
    this.both((k) => {
      k.save();
      k.translate(x, y);
      if (turn) k.rotate(turn);
      if (sx !== 1 || sy !== 1) k.scale(sx, sy);
    });
    fn();
    this.both((k) => k.restore());
  }

  /** Draw once as given and once flipped left to right. */
  twice(fn: (side: 1 | -1) => void) {
    fn(1);
    this.at(0, 0, () => fn(-1), 0, -1, 1);
  }

  /** Run `fn` with drawing limited to the inside of a shape. */
  inside(p: Path2D, fn: () => void) {
    this.both((k) => {
      k.save();
      k.clip(p);
    });
    fn();
    this.both((k) => k.restore());
  }

  /** One piece of glass. Each piece comes out a slightly different shade, as hand-made glass does. */
  glass(p: Path2D, colour: string, o: { vary?: number; self?: number; box?: [number, number, number, number]; /** Place in the queue when a window is built, 0 to 1. */ order?: number } = {}) {
    const vary = o.vary ?? 1;
    const chance = this.rand(), r = o.order ?? chance;
    const base = parse(colour);
    const tone = 1 + (this.rand() - 0.5) * 0.26 * vary;
    const warm = (this.rand() - 0.5) * 0.09 * vary;
    const flat = css(base[0] * tone * (1 + warm), base[1] * tone, base[2] * tone * (1 - warm));
    if (o.box) {
      const [x, y, w, h] = o.box;
      const a = this.rand() * TAU;
      const g = this.c.createLinearGradient(
        x + w / 2 - (Math.cos(a) * w) / 2, y + h / 2 - (Math.sin(a) * h) / 2,
        x + w / 2 + (Math.cos(a) * w) / 2, y + h / 2 + (Math.sin(a) * h) / 2,
      );
      const k = 0.16 * vary;
      g.addColorStop(0, css(base[0] * tone * (1 - k), base[1] * tone * (1 - k), base[2] * tone * (1 - k)));
      g.addColorStop(1, css(base[0] * tone * (1 + k), base[1] * tone * (1 + k), base[2] * tone * (1 + k)));
      this.c.fillStyle = g;
    } else this.c.fillStyle = flat;
    this.c.fill(p);
    this.m.fillStyle = `rgb(0,${Math.round((o.self ?? 0) * 255)},${Math.round(r * 255)})`;
    this.m.fill(p);
  }

  /** A strip of lead along a path. */
  lead(p: Path2D, w: number) {
    this.both((k) => {
      k.lineWidth = w;
      k.lineJoin = "round";
      k.lineCap = "round";
    });
    this.c.strokeStyle = LEAD;
    this.c.stroke(p);
    this.m.strokeStyle = "rgb(255,0,0)";
    this.m.stroke(p);
  }

  /** A blob of solder where leads meet. */
  solder(x: number, y: number, r: number) {
    const p = new Path2D();
    p.arc(x, y, r, 0, TAU);
    this.c.fillStyle = LEAD;
    this.c.fill(p);
    this.m.fillStyle = "rgb(255,0,0)";
    this.m.fill(p);
  }

  /** Glass with a lead outline: the most common call. */
  pane(p: Path2D, colour: string, w: number, o?: Parameters<Glazier["glass"]>[2]) {
    this.glass(p, colour, o);
    this.lead(p, w);
  }

  /** Brown enamel brushed on the glass and fired: faces, folds, feathers. Thick in the middle, thin at the ends. */
  brush(pts: Pt[], w: number, a = 1, taper = 0.25) {
    const line = sample(pts, false);
    if (line.length < 2) return;
    const p = new Path2D();
    const left: [number, number][] = [];
    const right: [number, number][] = [];
    for (let i = 0; i < line.length; i++) {
      const [x, y] = line[i];
      const [x0, y0] = line[Math.max(0, i - 1)];
      const [x1, y1] = line[Math.min(line.length - 1, i + 1)];
      const d = Math.hypot(x1 - x0, y1 - y0) || 1;
      const t = i / (line.length - 1);
      const half = (w / 2) * (taper + (1 - taper) * Math.sin(Math.PI * t) ** 0.7);
      const nx = (-(y1 - y0) / d) * half;
      const ny = ((x1 - x0) / d) * half;
      left.push([x + nx, y + ny]);
      right.push([x - nx, y - ny]);
    }
    left.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
    right.reverse().forEach(([x, y]) => p.lineTo(x, y));
    p.closePath();
    this.wash(p, a);
  }

  /** Enamel laid over a whole shape, for shading. */
  wash(p: Path2D, a = 1) {
    this.c.save();
    this.c.globalAlpha *= a;
    this.c.fillStyle = INK;
    this.c.fill(p);
    this.c.restore();
  }

  /** A dot of enamel. */
  dot(x: number, y: number, r: number, a = 1) {
    const p = new Path2D();
    p.arc(x, y, r, 0, TAU);
    this.wash(p, a);
  }

  /** Letters cut from glass, or painted on it when `lead` is 0. */
  letters(text: string, x: number, y: number, font: string, colour: string, lead: number, self = 0.9) {
    this.both((k) => {
      k.font = font;
      k.textAlign = "center";
      k.textBaseline = "alphabetic";
      k.lineJoin = "round";
      k.lineWidth = lead;
    });
    if (lead) {
      this.c.strokeStyle = LEAD;
      this.c.strokeText(text, x, y);
      this.m.strokeStyle = "rgb(255,0,0)";
      this.m.strokeText(text, x, y);
    }
    this.c.fillStyle = colour;
    this.c.fillText(text, x, y);
    if (!lead) return;
    this.m.fillStyle = `rgb(0,${Math.round(self * 255)},128)`;
    this.m.fillText(text, x, y);
  }

  /** Fill a shape with irregular pieces, as a glazier fills a large background from offcuts. */
  shatter(p: Path2D, box: [number, number, number, number], size: number, colours: string[], w: number, jitter = 0.8) {
    const [x0, y0, bw, bh] = box;
    const nx = Math.max(1, Math.round(bw / size));
    const ny = Math.max(1, Math.round(bh / size));
    const seeds: [number, number][] = [];
    for (let j = -1; j <= ny; j++)
      for (let i = -1; i <= nx; i++)
        seeds.push([
          x0 + ((i + 0.5 + (this.rand() - 0.5) * jitter) * bw) / nx,
          y0 + ((j + 0.5 + (this.rand() - 0.5) * jitter) * bh) / ny,
        ]);
    this.inside(p, () => {
      const edges = new Path2D();
      for (const s of seeds) {
        const cell = voronoi(s, seeds, size * 3);
        if (cell.length < 3) continue;
        const q = polygon(cell);
        this.glass(q, colours[Math.floor(this.rand() * colours.length)], { box: [s[0] - size / 2, s[1] - size / 2, size, size] });
        edges.addPath(q);
      }
      this.lead(edges, w);
    });
  }
}

/* ------------------------------------------------------------------ shapes */

export function polygon(pts: readonly (readonly [number, number, 1?])[], closed = true): Path2D {
  const p = new Path2D();
  pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  if (closed) p.closePath();
  return p;
}

export function circle(x: number, y: number, r: number, ry = r, turn = 0): Path2D {
  const p = new Path2D();
  p.ellipse(x, y, r, ry, turn, 0, TAU);
  return p;
}

export function line(...pts: [number, number][]): Path2D {
  return polygon(pts, false);
}

/** A smooth shape through the given points. A third value of 1 makes that point a hard corner. */
export function shape(pts: Pt[], closed = true): Path2D {
  const p = polygon(sample(pts, closed), false);
  if (closed) p.closePath();
  return p;
}

/** A left-right symmetric shape, given only its right half from top to bottom. */
export function sym(half: Pt[]): Path2D {
  const other = half
    .filter(([x]) => Math.abs(x) > 0.01)
    .map(([x, y, k]): Pt => (k ? [-x, y, k] : [-x, y]))
    .reverse();
  return shape([...half, ...other]);
}

/** Points along a Catmull-Rom curve through `pts`. */
export function sample(pts: Pt[], closed: boolean, step = 9): [number, number][] {
  const n = pts.length;
  if (n < 3 && !closed) return pts.map(([x, y]) => [x, y]);
  const out: [number, number][] = [];
  const get = (i: number) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = get(i - 1);
    const p1 = get(i);
    const p2 = get(i + 1);
    const p3 = get(i + 2);
    const k = 0.5;
    const t1x = p1[2] ? 0 : (p2[0] - p0[0]) * k;
    const t1y = p1[2] ? 0 : (p2[1] - p0[1]) * k;
    const t2x = p2[2] ? 0 : (p3[0] - p1[0]) * k;
    const t2y = p2[2] ? 0 : (p3[1] - p1[1]) * k;
    for (let s = 0; s < step; s++) {
      const t = s / step;
      const a = 2 * t ** 3 - 3 * t ** 2 + 1;
      const b = t ** 3 - 2 * t ** 2 + t;
      const c = -2 * t ** 3 + 3 * t ** 2;
      const d = t ** 3 - t ** 2;
      out.push([a * p1[0] + b * t1x + c * p2[0] + d * t2x, a * p1[1] + b * t1y + c * p2[1] + d * t2y]);
    }
  }
  if (!closed) out.push([pts[n - 1][0], pts[n - 1][1]]);
  return out;
}

/** The region closer to `s` than to any other seed, by clipping a box against each bisector. */
function voronoi(s: [number, number], seeds: [number, number][], reach: number): [number, number][] {
  let cell: [number, number][] = [
    [s[0] - reach, s[1] - reach],
    [s[0] + reach, s[1] - reach],
    [s[0] + reach, s[1] + reach],
    [s[0] - reach, s[1] + reach],
  ];
  for (const o of seeds) {
    if (o === s) continue;
    const dx = o[0] - s[0];
    const dy = o[1] - s[1];
    if (dx * dx + dy * dy > reach * reach * 4) continue;
    const mx = (o[0] + s[0]) / 2;
    const my = (o[1] + s[1]) / 2;
    const side = (p: [number, number]) => (p[0] - mx) * dx + (p[1] - my) * dy;
    const next: [number, number][] = [];
    for (let i = 0; i < cell.length; i++) {
      const a = cell[i];
      const b = cell[(i + 1) % cell.length];
      const sa = side(a);
      const sb = side(b);
      if (sa <= 0) next.push(a);
      if (sa < 0 !== sb < 0) {
        const t = sa / (sa - sb);
        next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    cell = next;
    if (cell.length < 3) return [];
  }
  return cell;
}

/* ------------------------------------------------------------------ colour */

const parsed = new Map<string, [number, number, number]>();
function parse(hex: string): [number, number, number] {
  let v = parsed.get(hex);
  if (!v) {
    const n = Number.parseInt(hex.slice(1), 16);
    v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    parsed.set(hex, v);
  }
  return v;
}
export const rgb = (hex: string): [number, number, number] => {
  const [r, g, b] = parse(hex);
  return [r / 255, g / 255, b / 255];
};
const css = (r: number, g: number, b: number) => {
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
};
/** Blend two hex colours. */
export function mix(a: string, b: string, t: number): string {
  const p = parse(a);
  const q = parse(b);
  const h = (i: number) => Math.round(p[i] + (q[i] - p[i]) * t).toString(16).padStart(2, "0");
  return `#${h(0)}${h(1)}${h(2)}`;
}
