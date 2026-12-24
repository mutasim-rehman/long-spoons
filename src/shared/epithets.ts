import { type Rng, shuffle } from "./math.ts";

/** What the table saw you do. Enough to earn you a name. */
export interface Deeds {
  gave: number[]; got: number[]; wrong: number; spilled: number; thanked: number; starved: number;
}
const total = (v: number[]) => v.reduce((a, b) => a + b, 0);

const TITLES = {
  none: ["Who Fed No One", "the Observer", "the Decorative"],
  few: ["the Reluctant", "the Late", "the Thoughtful but Slow"],
  most: ["the Generous", "the Tireless", "of the Long Arm"],
  many: ["the Kind", "the Steady", "the Open-Handed"],
  eaten: ["the Well-Fed", "the Round", "the Beloved"],
  selfless: ["the Selfless", "Who Gave More Than They Got"],
  dropped: ["the Spiller", "the Catastrophe", "Friend of Mice"],
  clumsy: ["the Clumsy", "Butterfingers", "the Slippery"],
  careful: ["the Unspilling", "the Steady of Hand"],
  wrong: ["Who Did Not Listen", "the Approximate", "the Creative"],
  right: ["the Attentive", "Who Remembers Orders"],
  devoted: ["the Devoted", "Who Had a Favourite"],
  strangers: ["Friend of Strangers", "Keeper of the Empty Chair"],
  starved: ["the Hollow", "the Rumbling", "the Forgotten"],
  peckish: ["the Peckish", "the Unfed"],
  polite: ["the Polite", "the Grateful", "Who Said Thank You"],
  any: ["the Present", "the Quiet", "of the Third Chair", "the Hungry", "the Hopeful", "the Early", "of No Fixed Turnip", "the Plain", "the Mild", "the Unexpected"],
};
const KNOWN = new Set(Object.values(TITLES).flat());
/** Titles are earned here, not typed in. */
export const earned = (title: unknown): string => (typeof title === "string" && KNOWN.has(title) ? title : "");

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
    if (gave[i] === 0) add(20, ...TITLES.none);
    else if (gave[i] < mean * 0.35) add(9, ...TITLES.few);
    if (top(gave, i) && gave[i] > mean * 1.25) add(12, ...TITLES.most);
    else if (gave[i] > mean * 1.15) add(6, ...TITLES.many);
    if (top(got, i) && got[i] > gave[i] * 1.5) add(9, ...TITLES.eaten);
    if (got[i] < gave[i] * 0.45) add(8, ...TITLES.selfless);
    if (s.spilled >= 8) add(13, ...TITLES.dropped);
    else if (s.spilled >= 4) add(7, ...TITLES.clumsy);
    else if (s.spilled === 0 && gave[i] > mean) add(6.5, ...TITLES.careful);
    if (s.wrong > gave[i] * 0.55 && gave[i] > 5) add(9, ...TITLES.wrong);
    else if (s.wrong === 0 && gave[i] > 6) add(7, ...TITLES.right);
    if (share > 0.5 && gave[i] > 7) add(8, ...TITLES.devoted);
    if (top(strangers, i) && strangers[i] > 6) add(8, ...TITLES.strangers);
    if (s.starved > 45) add(9, ...TITLES.starved);
    else if (s.starved > 20) add(5, ...TITLES.peckish);
    if (s.thanked >= 5) add(9, ...TITLES.polite);
    add(1, ...TITLES.any);
  });

  const out: string[] = Array(all.length).fill("");
  for (const { i, name } of shuffle(r, scored).sort((a, b) => b.weight - a.weight)) {
    if (out[i] || taken.has(name)) continue;
    out[i] = name;
    taken.add(name);
  }
  return out;
}
