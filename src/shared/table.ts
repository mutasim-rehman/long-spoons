import { TAU } from "./math.ts";

/** Six chairs for people, and one kept empty for a stranger. */
export const SEATS = 7;
export const STRANGER = 6;
/** The table's rim is 1 unit from the middle. Mouths are here. */
export const MOUTH_R = 1.5;

export const seatAngle = (seat: number) => (seat / SEATS) * TAU;
export const mouthOf = (seat: number) => ({
  x: Math.sin(seatAngle(seat)) * MOUTH_R,
  y: Math.cos(seatAngle(seat)) * MOUTH_R,
});
