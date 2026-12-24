import { clamp, smooth } from "../../shared/math.ts";

/**
 * Your spoon, as a long bendy stick with something loose in the bowl.
 *
 * All lengths are in "units", roughly the radius of the table, so it feels the same on any screen.
 * The tip chases your finger like a weight on a spring. Food slides about in the bowl as the tip
 * speeds up and slows down, and falls out if it slides too far.
 */
export const BOWL = 0.105;
/** Food this sticky wobbles but never falls, however wild the hand. */
export const SURE = 0.1;
/** Top speed of the tip when the game moves it for you, after a tap. */
const STROLL = 1.5;

export class Spoon {
  x = 0; y = 0; vx = 0; vy = 0;
  /** Where the food sits in the bowl. */
  qx = 0; qy = 0; pvx = 0; pvy = 0;
  /** Where the hand wants the tip. */
  tx = 0; ty = 0;
  /** After a tap the target walks there by itself, slowly enough to be safe. */
  goal: { x: number; y: number } | null = null;
  private gvx = 0; private gvy = 0;

  place(x: number, y: number) {
    this.x = this.tx = x;
    this.y = this.ty = y;
    this.vx = this.vy = this.qx = this.qy = this.pvx = this.pvy = 0;
    this.goal = null;
  }

  aim(x: number, y: number) {
    this.goal = null;
    this.gvx = this.gvy = 0;
    this.tx = x;
    this.ty = y;
  }
  /** Walk the tip to a place without spilling. */
  walk(x: number, y: number) {
    if (!this.goal) {
      this.tx = this.x;
      this.ty = this.y;
    }
    this.goal = { x, y };
  }

  /**
   * @param far    how stretched out the spoon is, 0 close to you and 1 across the table
   * @param slip   how slippery the food is, or -1 for an empty spoon
   * @param weak   0 to 1, how much your hand shakes from hunger
   * @returns true if the food just fell out
   */
  step(dt: number, far: number, slip: number, weak: number, wind: { x: number; y: number }, clock: number): boolean {
    let spilled = false;
    const n = Math.max(1, Math.ceil(dt / 0.004)), h = Math.min(dt, 0.05) / n;
    const w = 17 - 5 * far, z = 0.78 - 0.2 * far;
    // Drag on the food settles it quickly once the spoon is still.
    const grip = 62, drag = 9.5;
    for (let i = 0; i < n; i++) {
      if (this.goal) this.stroll(h, slip);
      const shake = weak * 0.03;
      const px = this.tx + Math.sin(clock * 23) * shake + Math.sin(clock * 37 + 1) * shake * 0.6 + wind.x;
      const py = this.ty + Math.cos(clock * 21) * shake + Math.sin(clock * 31 + 2) * shake * 0.6 + wind.y;
      let ax = w * w * (px - this.x) - 2 * z * w * this.vx, ay = w * w * (py - this.y) - 2 * z * w * this.vy;
      const a = Math.hypot(ax, ay), top = 90;
      if (a > top) { ax *= top / a; ay *= top / a; }
      this.vx += ax * h; this.vy += ay * h;
      this.x += this.vx * h; this.y += this.vy * h;
      if (slip < 0) { this.qx = this.qy = this.pvx = this.pvy = 0; continue; }
      // Hard jerks matter much more than gentle ones: food sticks until it doesn't.
      const jerk = Math.hypot(ax, ay), loose = slip * smooth(1, 12, jerk) * 0.62;
      this.pvx += (-ax * loose - grip * this.qx - drag * this.pvx) * h;
      this.pvy += (-ay * loose - grip * this.qy - drag * this.pvy) * h;
      this.qx += this.pvx * h; this.qy += this.pvy * h;
      if (Math.hypot(this.qx, this.qy) > BOWL) spilled = true;
    }
    return spilled;
  }

  private stroll(h: number, slip: number) {
    const g = this.goal!, dx = g.x - this.tx, dy = g.y - this.ty, d = Math.hypot(dx, dy) || 1e-6;
    const top = STROLL * (slip > 0.75 ? 0.75 : 1), v = Math.min(top, d * 5), k = clamp(h * 6);
    this.gvx += ((dx / d) * v - this.gvx) * k;
    this.gvy += ((dy / d) * v - this.gvy) * k;
    this.tx += this.gvx * h;
    this.ty += this.gvy * h;
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }
  /** How close the food is to falling, 0 to 1. */
  get risk() {
    return clamp(Math.hypot(this.qx, this.qy) / BOWL);
  }
}
