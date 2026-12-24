/** Several robots at one table, checking they all see the same supper. Usage: tsx scripts/party.ts [url] [people] [seconds] [--shots] */
import { launch, type Peek, Robot } from "./robot.ts";

const args = process.argv.slice(2).filter((a) => !a.startsWith("--")), pics = process.argv.includes("--shots");
const url = args[0] ?? "http://localhost:5173/", n = Number(args[1] ?? 3), seconds = Number(args[2] ?? 25);
const browser = await launch(), bad: string[] = [];
const check = (ok: boolean, what: string) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) bad.push(what); };
const names = ["Ada", "Bo", "Cy", "Di", "Ed", "Flo"];
const party = names.slice(0, n).map((name, i) => new Robot({ name, size: i % 2 ? [390, 780] : [1100, 660], pace: 0.85 + i * 0.12 }));
await Promise.all(party.map((r) => r.open(browser, url)));
for (const r of party) await r.sit();
await party[0].page.waitForTimeout(700);
let all: Peek[] = await Promise.all(party.map((r) => r.peek()));
check(new Set(all.map((p) => p.code)).size === 1, `everyone is shown to one table (${all.map((p) => p.code)})`);
check(new Set(all.map((p) => p.you)).size === n, `everyone has their own chair (${all.map((p) => p.you)})`);
check(all.every((p) => p.people === n), `everyone sees ${n} people (${all.map((p) => p.people)})`);
check(all.every((p) => names.slice(0, n).every((m) => p.faces.some((f) => f.name === m))), "everyone can read everyone's name");
const end = Date.now() + seconds * 1000;
// While they play, compare where each browser thinks a given spoon is.
let gap = 0, seen = 0;
const watch = (async () => {
  while (Date.now() < end - 500) {
    await party[0].page.waitForTimeout(700);
    const [a, b] = await Promise.all([party[0].peek(), party[1 % n].peek()]);
    a.faces.forEach((f, i) => { gap = Math.max(gap, Math.abs(f.full - b.faces[i].full)); });
    seen++;
  }
})();
await Promise.all([...party.map((r) => r.playUntil(end)), watch]);
if (pics) await Promise.all(party.map((r, i) => r.shot(`party-${i}`)));
await party[0].page.waitForTimeout(400);
all = await Promise.all(party.map((r) => r.peek()));
const m = all.map((p) => p.mouthfuls);
check(Math.max(...m) - Math.min(...m) <= 1, `everyone agrees on mouthfuls (${m})`);
check(gap < 0.5, `fullness never differs by much between browsers (worst ${gap.toFixed(2)} over ${seen} looks)`);
check(m[0] > n * 2, "food is getting into people");
const quitter = party.at(-1)!;
await quitter.page.close();
await party[0].page.waitForTimeout(1500);
const left = await party[0].peek();
check(left.people === n - 1, `a villager takes the chair when someone leaves (${left.people} people)`);
check(party.every((r) => !r.errors.length), `no errors in any browser ${[...new Set(party.flatMap((r) => r.errors))].join(" | ")}`);
await browser.close();
console.log(bad.length ? `${bad.length} problems` : "all good");
process.exit(bad.length ? 1 : 0);
