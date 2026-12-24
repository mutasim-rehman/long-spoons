import { beforeEach, describe, expect, it } from "vitest";
import { Fingers } from "../src/client/game/fingers.ts";

describe("several fingers on one phone", () => {
  let said: string[], f: Fingers;
  const since = () => said.splice(0);
  beforeEach(() => {
    said = [];
    f = new Fingers({
      pointerDown: (x, y) => said.push(`down ${x},${y}`),
      pointerMove: (x, y) => said.push(`move ${x},${y}`),
      pointerUp: (x, y, meant = true) => said.push(`up ${x},${y}${meant ? "" : " not meant"}`),
    });
  });

  it("passes a single finger on as it is", () => {
    f.press(1, 10, 20, 0);
    f.move(1, 12, 20);
    f.lift(1, 60, 20, 900);
    expect(since()).toEqual(["down 10,20", "move 12,20", "up 60,20"]);
  });

  it("is not disturbed by a thumb that comes to rest on the edge", () => {
    f.press(1, 100, 100, 0);
    f.move(1, 130, 100);
    since();
    f.press(2, 380, 700, 500);
    f.move(2, 384, 703);
    f.move(1, 160, 100);
    expect(since()).toEqual(["move 160,100"]);
    // Nor by the same thumb going away again.
    f.lift(2, 384, 703, 4000);
    f.move(1, 190, 100);
    expect(since()).toEqual(["move 190,100"]);
  });

  it("lets a finger steer although a thumb was there first", () => {
    f.press(2, 5, 300, 0);
    since();
    f.press(1, 100, 100, 5000);
    f.move(1, 105, 100);
    expect(since()).toEqual([]);
    f.move(1, 120, 100);
    expect(since()).toEqual(["up 5,300 not meant", "down 100,100", "move 120,100"]);
    f.lift(1, 120, 100, 6000);
    expect(since()).toEqual(["up 120,100"]);
    // The thumb does not get the spoon back by trembling, only by moving.
    f.move(2, 9, 305);
    expect(since()).toEqual([]);
    f.move(2, 40, 300);
    expect(since()).toEqual(["down 5,300", "move 40,300"]);
  });

  it("hears a tap beside a finger that is steering", () => {
    f.press(1, 100, 100, 0);
    f.move(1, 150, 100);
    since();
    f.press(2, 300, 600, 1000);
    f.lift(2, 301, 600, 1090);
    expect(since()).toEqual(["up 150,100 not meant", "down 300,600", "up 301,600"]);
    f.move(1, 158, 100);
    expect(since()).toEqual([]);
    f.move(1, 170, 100);
    expect(since()).toEqual(["down 150,100", "move 170,100"]);
  });

  it("does not take a phone call for a tap", () => {
    f.press(1, 100, 100, 0);
    f.lift(1, 100, 100, 50, false);
    expect(since()).toEqual(["down 100,100", "up 100,100 not meant"]);
  });

  it("starts afresh after a finger whose end was never heard of", () => {
    f.press(1, 100, 100, 0);
    since();
    f.press(2, 200, 200, 90_000);
    f.lift(2, 200, 200, 90_080);
    expect(since().slice(1)).toEqual(["down 200,200", "up 200,200"]);
  });
});
