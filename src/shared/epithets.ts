import { type Rng, shuffle } from "./math.ts";

/** What the table saw you do. Enough to earn you a name. */
export interface Deeds {
  gave: number[]; got: number[]; wrong: number; spilled: number; thanked: number; starved: number;
}
const total = (v: number[]) => v.reduce((a, b) => a + b, 0);

/**
 * Medieval kings were named for what people noticed: the Bald, the Unready, the Great.
 * So are you. Each guest gets the name that best sets them apart from the rest of the table.
 */
export function epithets(all: Deeds[], r: Rng): string[] {
  const gave = all.map((s) => total(s.gave)), got = all.map((s) => total(s.got));
  const strangers = all.map((s) => s.gave[6] ?? 0);
  const top = (v: number[], i: number) => v[i] > 0 && v[i] === Math.max(...v);
  const mean = total(gave) / all.length || 1;
  const taken = new Set<string>();
  const scored: { i: number; name: string; weight: number }[] = [];

  all.forEach((s, i) => {
    const add = (weight: number, ...names: string[]) => {
      for (const name of names) scored.push({ i, name, weight: weight + r() * 0.8 });
    };
    const best = Math.max(...s.gave.slice(0, 6)), share = best / Math.max(1, gave[i]);
    if (gave[i] === 0) add(20, "Who Fed No One", "the Observer", "the Decorative");
    else if (gave[i] < mean * 0.35) add(9, "the Reluctant", "the Late", "the Thoughtful but Slow");
    if (top(gave, i) && gave[i] > mean * 1.25) add(12, "the Generous", "the Tireless", "of the Long Arm");
    else if (gave[i] > mean * 1.15) add(6, "the Kind", "the Steady", "the Open-Handed");
    if (top(got, i) && got[i] > gave[i] * 1.5) add(9, "the Well-Fed", "the Round", "the Beloved");
    if (got[i] < gave[i] * 0.45) add(8, "the Selfless", "Who Gave More Than They Got");
    if (s.spilled >= 8) add(13, "the Spiller", "the Catastrophe", "Friend of Mice");
    else if (s.spilled >= 4) add(7, "the Clumsy", "Butterfingers", "the Slippery");
    else if (s.spilled === 0 && gave[i] > mean) add(6.5, "the Unspilling", "the Steady of Hand");
    if (s.wrong > gave[i] * 0.55 && gave[i] > 5) add(9, "Who Did Not Listen", "the Approximate", "the Creative");
    else if (s.wrong === 0 && gave[i] > 6) add(7, "the Attentive", "Who Remembers Orders");
    if (share > 0.5 && gave[i] > 7) add(8, "the Devoted", "Who Had a Favourite");
    if (top(strangers, i) && strangers[i] > 6) add(8, "Friend of Strangers", "Keeper of the Empty Chair");
    if (s.starved > 45) add(9, "the Hollow", "the Rumbling", "the Forgotten");
    else if (s.starved > 20) add(5, "the Peckish", "the Unfed");
    if (s.thanked >= 5) add(9, "the Polite", "the Grateful", "Who Said Thank You");
    add(1, "the Present", "the Quiet", "of the Third Chair", "the Hungry", "the Hopeful", "the Early", "of No Fixed Turnip", "the Plain", "the Mild", "the Unexpected");
  });

  const out: string[] = Array(all.length).fill("");
  for (const { i, name } of shuffle(r, scored).sort((a, b) => b.weight - a.weight)) {
    if (out[i] || taken.has(name)) continue;
    out[i] = name;
    taken.add(name);
  }
  return out;
}
