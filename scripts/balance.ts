/** Plays many nights with pretend people to check the difficulty. Usage: tsx scripts/balance.ts [nights] */
import { CASUAL, EXPERT, IDLE, night, NOVICE, type Skill } from "./night.ts";

const N = Number(process.argv[2] ?? 60);
const cases: [string, Skill[]][] = [
  ["1 idle", [IDLE]], ["1 novice", [NOVICE]], ["1 casual", [CASUAL]], ["1 expert", [EXPERT]],
  ["2 novices", [NOVICE, NOVICE]], ["2 experts", [EXPERT, EXPERT]], ["3 casual", Array(3).fill(CASUAL)],
  ["6 novices", Array(6).fill(NOVICE)], ["6 casual", Array(6).fill(CASUAL)], ["6 experts", Array(6).fill(EXPERT)],
];
console.log("table        light  bites  dark(s)  appetite  bot-gives  length | how full each stranger leaves");
for (const [name, people] of cases) {
  const all = Array.from({ length: N }, (_, i) => night(i * 7 + 1, people));
  const avg = (f: (x: (typeof all)[0]) => number) => all.reduce((a, x) => a + f(x), 0) / N;
  const who: Record<string, number[]> = {};
  for (const x of all) for (const [k, v] of Object.entries(x.strangers)) (who[k] ??= []).push(v);
  const s = Object.entries(who).map(([k, v]) => `${k} ${((v.reduce((a, b) => a + b, 0) / v.length) * 100).toFixed(0)}% (${((v.filter((y) => y >= 0.995).length / v.length) * 100).toFixed(0)})`).join("  ");
  console.log(`${name.padEnd(12)} ${avg((x) => x.light).toFixed(0).padStart(4)}  ${avg((x) => x.bites).toFixed(0).padStart(5)}  ${avg((x) => x.ownDark).toFixed(0).padStart(6)}  ${avg((x) => x.appetite).toFixed(2).padStart(7)}  ${avg((x) => x.bots).toFixed(0).padStart(8)}  ${avg((x) => x.time).toFixed(0).padStart(6)} | ${s}`);
}
