import { describe, expect, test } from "vitest";
import { Pace } from "../src/client/gl/pace.ts";

/** A pretend machine. `pixels` is how long a full, sharp picture takes to draw, `rest` is everything else, `screen` is the shortest time between frames. */
function machine({ pixels = 0, rest = 0.002, screen = 1 / 60 }) {
  const pace = new Pace(), steps: { at: number; quality: number }[] = [];
  let now = 0;
  const gap = () => Math.ceil((pixels * pace.quality ** 2 + rest) / screen - 1e-6) * screen;
  return {
    pace, steps, gap,
    run(seconds: number, extra?: (now: number) => number) {
      for (const end = now + seconds; now < end; ) {
        const g = gap() + (extra?.(now) ?? 0);
        now += g;
        if (pace.frame(g)) steps.push({ at: now, quality: pace.quality });
      }
    },
  };
}

describe("how sharp the picture is", () => {
  test("a good machine keeps the sharp picture", () => {
    for (const screen of [1 / 60, 1 / 120, 1 / 144]) {
      const m = machine({ pixels: 0.008, screen });
      m.run(120);
      expect([m.pace.quality, m.steps]).toEqual([1, []]);
    }
  });
  test("a weak one is smooth within seconds, in few steps", () => {
    for (const pixels of [0.03, 0.05, 0.09]) {
      const m = machine({ pixels });
      m.run(12);
      expect(m.gap()).toBeLessThan(0.0225);
      expect(m.steps.length).toBeLessThanOrEqual(3);
      expect(m.pace.quality).toBeGreaterThan(0.3);
    }
  });
  test("with no graphics card at all it goes as low as it can, and no lower", () => {
    const m = machine({ pixels: 0.24, screen: 1 / 1000 });
    m.run(20);
    expect(m.pace.quality).toBe(0.3);
    expect(m.steps.at(-1)!.at).toBeLessThan(10);
    const { length } = m.steps;
    m.run(300);
    expect(m.steps).toHaveLength(length);
  });
  test("a phone that saves its battery gets its sharp picture back", () => {
    const m = machine({ pixels: 0.006, screen: 1 / 30 });
    m.run(300);
    expect(m.pace.quality).toBe(1);
    expect(m.steps).toHaveLength(2);
    expect(m.steps[1].at).toBeLessThan(6);
  });
  test("a page left in the background, or one bad second, changes nothing", () => {
    const m = machine({ pixels: 0.008 });
    let away = false;
    m.run(60, (now) => (now > 20 && !away ? ((away = true), 300) : now > 340 && now < 341 ? 0.05 : 0));
    m.run(400, (now) => (now > 500 && now < 501 ? 0.05 : 0));
    expect(m.steps).toEqual([]);
  });
  test("a new size of window starts afresh", () => {
    const m = machine({ pixels: 0.006, screen: 1 / 30 });
    m.run(20);
    const { length } = m.steps;
    m.pace.again();
    m.run(20);
    expect(m.steps.length).toBe(length + 2);
    expect(m.pace.quality).toBe(1);
  });
});
