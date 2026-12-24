/** Something that a mouse or a finger can steer. */
export interface Steered {
  pointerDown(x: number, y: number, touch: boolean): void;
  pointerMove(x: number, y: number, touch: boolean): void;
  /** `meant` is false when the finger did not decide to let go. */
  pointerUp(x: number, y: number, meant?: boolean): void;
}

/** Pixels before a finger that was resting counts as moving. */
const FIRM = 12;
/** Milliseconds within which down and up make a tap. */
const TAP = 450;

/**
 * Decides who steers when there are several fingers on the glass. People hold a phone with a thumb on the edge of the
 * screen, and a sideways one with two. So a finger leads when it moves or taps, and one that only rests is ignored.
 */
export class Fingers {
  private readonly down = new Map<number, { x: number; y: number; x0: number; y0: number; at: number }>();
  private lead = -1;

  constructor(private readonly hand: Steered) {}

  press(id: number, x: number, y: number, at: number) {
    this.down.set(id, { x, y, x0: x, y0: y, at });
    if (!this.down.has(this.lead)) this.take(id);
  }
  move(id: number, x: number, y: number) {
    const f = this.down.get(id);
    if (!f) return;
    f.x = x;
    f.y = y;
    if (id !== this.lead && Math.hypot(x - f.x0, y - f.y0) > FIRM) this.take(id);
    if (id === this.lead) this.hand.pointerMove(x, y, true);
  }
  lift(id: number, x: number, y: number, at: number, meant = true) {
    const f = this.down.get(id);
    if (!f) return;
    if (id !== this.lead && meant && at - f.at < TAP) this.take(id);
    this.down.delete(id);
    if (id !== this.lead) return;
    this.lead = -1;
    this.hand.pointerUp(x, y, meant);
  }

  private take(id: number) {
    const before = this.down.get(this.lead), f = this.down.get(id)!;
    if (before) {
      // Whoever had the spoon gets it back by moving again.
      this.hand.pointerUp(before.x, before.y, false);
      Object.assign(before, { x0: before.x, y0: before.y, at: -Infinity });
    }
    this.lead = id;
    this.hand.pointerDown(f.x0, f.y0, true);
  }
}
