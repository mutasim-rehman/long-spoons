import { describe, expect, test } from "vitest";
import { Spoon, SURE } from "../src/client/game/spoon.ts";
import { FOODS } from "../src/shared/foods.ts";
import { rng } from "../src/shared/math.ts";

/** Jerks the spoon to a new place several times a second. How many times does the food fall in a minute? */
function wild(slip: number, seed: number) {
  const r = rng(seed), s = new Spoon();
  let fell = 0;
  for (let i = 0; i < 60 * 60; i++) {
    if (r() < 0.12) s.aim((r() - 0.5) * 3, (r() - 0.5) * 3);
    if (!s.step(1 / 60, r(), slip, 1, { x: 0, y: 0 }, i / 60)) continue;
    fell++;
    s.place(s.x, s.y);
  }
  return fell;
}

describe("food on a spoon", () => {
  test("a beginner cannot lose the first spoonful, however wild the hand", () => {
    for (let seed = 1; seed <= 20; seed++) expect(wild(SURE, seed)).toBe(0);
  });
  test("after that, an egg falls more easily than bread", () => {
    const slip = (id: string) => FOODS.find((f) => f.id === id)!.slip, total = (id: string) => [1, 2, 3, 4, 5].reduce((n, seed) => n + wild(slip(id), seed), 0);
    const egg = total("egg"), bread = total("bread");
    expect(egg).toBeGreaterThan(50);
    expect(bread).toBeLessThan(egg / 2);
  });
});
