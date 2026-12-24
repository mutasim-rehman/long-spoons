import { clamp } from "../../shared/math.ts";

/** Seconds between frames that still look smooth, and the time we aim for when we have to give something up. */
const SMOOTH = 0.0225, AIM = 0.014;
/** The softest picture we will show. */
const LEAST = 0.3;

/**
 * Watches how often frames arrive. A slow machine gets fewer pixels to draw, in as few steps as possible, because every
 * step means painting all the glass again. If fewer pixels do not help, pixels were not the problem: a phone that is saving
 * its battery shows thirty frames a second whatever we do. Then the sharp picture comes back.
 */
export class Pace {
  private gaps: number[] = [];
  private time = 0;
  private late = 0;
  private before: { quality: number; gap: number } | null = null;
  private settled = false;
  /** The share of late frames lately, from 0 to 1. Only the test scripts ask. */
  lateness = 0;
  constructor(public quality = 1) {}

  /** Hears how long the last frame took, in seconds. True means: paint everything again, at the new `quality`. */
  frame(gap: number): boolean {
    this.lateness += ((gap > SMOOTH ? 1 : 0) - this.lateness) * 0.015;
    if (this.settled) return false;
    this.gaps.push(gap);
    this.time += gap;
    if (this.time < 1.2 || this.gaps.length < 5) return false;
    // The middle one, so a single long wait (a page left in the background, a repaint) counts for nothing.
    const typical = this.gaps.sort((a, b) => a - b)[this.gaps.length >> 1], was = this.before;
    this.gaps = [];
    this.time = 0;
    this.before = null;
    if (was && typical > was.gap * 0.85) {
      this.settled = true;
      this.quality = was.quality;
      return true;
    }
    this.late = typical > SMOOTH ? this.late + 1 : 0;
    if (this.late < 2) return false;
    this.late = 0;
    if (this.quality <= LEAST) return !(this.settled = true);
    this.before = { quality: this.quality, gap: typical };
    this.quality = Math.max(LEAST, this.quality * clamp(Math.sqrt(AIM / typical), 0.5, 0.85));
    return true;
  }

  /** The window has a new size, so what we knew no longer counts. */
  again() {
    this.settled = false;
    this.before = null;
    this.gaps = [];
    this.time = this.late = 0;
  }
}
