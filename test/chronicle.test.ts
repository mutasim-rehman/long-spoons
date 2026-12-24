import { describe, expect, test } from "vitest";
import { simulate } from "../scripts/night.ts";
import { chronicle } from "../src/shared/chronicle.ts";
import { STRANGERS } from "../src/shared/strangers.ts";

const nights = Array.from({ length: 60 }, (_, i) => simulate(i + 1, (i % 6) + 1));

describe("the mouse's account", () => {
  test("tells everyone at the table the same story", () => {
    for (const n of nights.slice(0, 10)) expect(chronicle(structuredClone(n))).toEqual(chronicle(n));
  });
  test("is short, finished and free of holes", () => {
    const bad: string[] = [];
    for (const n of nights) {
      const { title, lines } = chronicle(n);
      if (lines.length < 4 || lines.length > 6) bad.push(`${lines.length} lines`);
      for (const l of [title, ...lines]) if (/undefined|NaN|null|\s\s| ,| \./.test(l) || l.length > 118 || l[0] !== l[0].toUpperCase()) bad.push(l);
      for (const l of lines) if (!/[.!?]$/.test(l)) bad.push(l);
      if (new Set(lines).size !== lines.length) bad.push(`repeats itself: ${title}`);
    }
    expect(bad).toEqual([]);
  });
  test("only mentions visitors who came", () => {
    const words: Record<string, RegExp> = { wolf: /wolf/i, ghost: /ghost/i, king: /\bking\b/i, wind: /\bwind\b/i, death: /\bdeath\b/i, baby: /\bbaby\b/i };
    const bad: string[] = [];
    for (const n of nights) {
      const { title, lines } = chronicle(n), text = [title, ...lines].join(" ");
      for (const [id, re] of Object.entries(words)) if (re.test(text) && !n.strangers.some((s) => s.id === id)) bad.push(`${id}: ${text}`);
    }
    expect(bad).toEqual([]);
  });
  test("names plenty of different nights", () => {
    expect(new Set(nights.map((n) => chronicle(n).title)).size).toBeGreaterThan(18);
  });
  test("has something to say about every visitor", () => {
    expect(Object.keys(STRANGERS)).toHaveLength(8);
    for (const fed of [0, 1]) for (const id of Object.keys(STRANGERS)) {
      const n = structuredClone(nights[3]);
      n.strangers = [{ id: id as keyof typeof STRANGERS, fed }];
      expect(chronicle(n).lines.length).toBeGreaterThan(3);
    }
  });
});
