import { describe, expect, it } from "vitest";
import { Layout } from "../src/client/game/layout.ts";
import { rng } from "../src/shared/math.ts";
import { decodeMove, decodeTick, encodeMove, encodeTick } from "../src/shared/protocol.ts";
import { mouthOf, SEATS, Table } from "../src/shared/table.ts";

describe("bytes on the wire", () => {
  it("carry a table tick there and back", () => {
    const t = new Table(9);
    t.sit("a", "A", "", "cat", false);
    for (let i = 0; i < 400; i++) t.step(1 / 12);
    const sent = t.tick(), got = decodeTick(encodeTick(sent))!;
    expect(got.seats).toHaveLength(SEATS);
    expect(got.clock).toBeCloseTo(sent.clock, 2);
    sent.seats.forEach((s, i) => {
      expect(got.seats[i].x).toBeCloseTo(s.x, 3);
      expect(got.seats[i].y).toBeCloseTo(s.y, 3);
      expect(got.seats[i].full).toBeCloseTo(s.full, 2);
      expect(got.seats[i]).toMatchObject({ food: s.food, want: s.want, who: s.who });
    });
    expect(encodeTick(sent).byteLength).toBeLessThan(80);
  });
  it("carry a move there and back, and refuse junk", () => {
    expect(decodeMove(encodeMove(1.25, -0.5, 7))).toEqual({ x: 1.25, y: -0.5, food: 7 });
    expect(decodeMove(new ArrayBuffer(3))).toBeNull();
    expect(decodeTick(new ArrayBuffer(2))).toBeNull();
    expect(decodeTick(encodeMove(1, 1, 1))).toBeNull();
  });
});

describe("the bent table", () => {
  const screens: [string, number, number][] = [["phone", 390, 844], ["short phone", 390, 640], ["small phone", 320, 568], ["laptop", 1280, 720], ["wide", 2560, 1080], ["tablet", 820, 1180], ["phone on its side", 844, 390], ["square", 900, 900]];
  it.each(screens)("maps screen to table and back on a %s", (_, w, h) => {
    const L = new Layout(w, h, 40, 0), r = rng(1);
    for (let i = 0; i < 300; i++) {
      const a = r() * Math.PI * 2, d = 0.02 + r() * 1.9;
      const x = Math.sin(a) * d, y = Math.cos(a) * d, s = L.toScreen(x, y), b = L.toTable(s.x, s.y);
      expect(b.x).toBeCloseTo(x, 1);
      expect(b.y).toBeCloseTo(y, 1);
    }
  });
  it("has a real table in every window, and on every phone nobody sits in anybody's lap", () => {
    const wrong: string[] = [];
    for (let w = 240; w <= 2000; w += 40) for (let h = 200; h <= 1400; h += 15) {
      const L = new Layout(w, h, w / h < 0.9 ? 78 : 62, 14), { x, y } = L.table, near = Math.min(...L.seats.flatMap((a, i) => L.seats.slice(0, i).map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
      const inside = L.seats.every((s) => s.x > L.pane * 0.95 && s.x < w - L.pane * 0.95 && s.y > L.pane * 0.95 && s.y < h - L.pane * 0.95);
      // Phones on their side start at 568 by 232, upright ones at 320 by 440. Those have to be good. Smaller windows only have to work.
      const phone = w / h < 0.9 ? w >= 320 && h >= 440 : w >= 560 && h >= 230, good = Math.min(x, y) >= (phone ? 44 : 24) && (!phone || (near > L.pane * 1.85 && inside));
      if (!good || !Number.isFinite(L.unit + L.toTable(w / 2 + 9, h / 2 + 9).x + L.toScreen(0.5, 0.5).y)) wrong.push(`${w}x${h} table ${x.toFixed(0)}x${y.toFixed(0)}, nearest ${(near / L.pane).toFixed(2)}, ${inside ? "inside" : "OUTSIDE"}`);
    }
    expect(wrong.slice(0, 12)).toEqual([]);
  });
  it.each([[640, 120], [400, 60], [1, 1], [120, 400], [0, 0]])("does not lose its head in a window of %i by %i", (w, h) => {
    const L = new Layout(w, h, 62, 14), p = L.toScreen(0.4, 0.7), q = L.toTable(5, 9);
    expect(Math.min(L.table.x, L.table.y, L.unit, L.pane)).toBeGreaterThan(0);
    expect(Number.isFinite(p.x + p.y + q.x + q.y)).toBe(true);
  });
  it.each(screens)("puts mouths on their panes, on screen and apart on a %s", (_, w, h) => {
    const L = new Layout(w, h, 40, 0);
    for (let k = 0; k < SEATS; k++) {
      const m = mouthOf(k), s = L.toScreen(m.x, m.y);
      expect(Math.hypot(s.x - L.seats[k].x, s.y - L.seats[k].y)).toBeLessThan(2);
      expect(s.x).toBeGreaterThan(L.pane * 0.9);
      expect(s.x).toBeLessThan(w - L.pane * 0.9);
      expect(s.y).toBeGreaterThan(L.pane * 0.9);
      expect(s.y).toBeLessThan(h - L.pane * 0.9);
      for (let j = 0; j < k; j++) expect(Math.hypot(L.seats[j].x - s.x, L.seats[j].y - s.y)).toBeGreaterThan(L.pane * 1.85);
    }
  });
});
