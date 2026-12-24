/**
 * One robot plays. Usage: tsx scripts/play.ts [url] [seconds] [WxH] [--fresh] [--shots=2,10,30] [--name=x] [--dpr=2] [--touch] [--idle] [--party]
 */
import { mkdirSync } from "node:fs";
import { launch, Robot } from "./robot.ts";

const args = process.argv.slice(2), flags = Object.fromEntries(args.filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")).map(([k, v]) => [k, v ?? "1"]));
const [url = "http://localhost:5173/", seconds = "30", size = "1280x720"] = args.filter((a) => !a.startsWith("--"));
mkdirSync("shots", { recursive: true });
const browser = await launch(), name = flags.name ?? "play";
const r = new Robot({ size: size.split("x").map(Number) as [number, number], dpr: Number(flags.dpr ?? 1), fresh: !!flags.fresh, touch: !!flags.touch, log: true });
await r.open(browser, url);
await r.sit(flags.party ? 1 : 0);
const t0 = Date.now(), end = t0 + Number(seconds) * 1000;
const shots = (flags.shots ?? "").split(",").filter(Boolean).map(Number).map(async (s) => {
  await new Promise((ok) => setTimeout(ok, s * 1000));
  await r.shot(`${name}-${s}`);
});
if (flags.idle) await new Promise((ok) => setTimeout(ok, Number(seconds) * 1000));
else await r.playUntil(end);
await Promise.all(shots);
const p = await r.peek();
console.log(JSON.stringify({ code: p.code, hour: p.hour, phase: p.phase, lesson: p.lesson, mouthfuls: p.mouthfuls, spilled: p.spilled, quality: p.quality, late: Number(p.late.toFixed(2)), full: p.faces.map((f) => `${f.guest} ${f.full}`), fed: r.fed }));
await browser.close();
