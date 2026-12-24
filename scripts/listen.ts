/**
 * Check the sound without ears. Plays every kind of music and every noise into memory, measures them,
 * and draws them. Needs the dev server.
 * Usage: tsx scripts/listen.ts [music|noises|mix|all] [--wav]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import type { Heard, Take } from "./ear.ts";

const what = process.argv[2] ?? "all", keep = process.argv.includes("--wav");
mkdirSync("shots/sound", { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const pool = await Promise.all(Array.from({ length: 8 }, async () => {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.log("ERROR", e.message.slice(0, 400)));
  await page.route("**/ear.html", (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html><title>ear</title>" }));
  await page.goto("http://localhost:5173/ear.html");
  return page;
}));
async function all(takes: Take[]): Promise<Heard[]> {
  const out: Heard[] = [], queue = takes.map((t, i) => ({ t, i }));
  await Promise.all(pool.map(async (page) => {
    for (let job = queue.shift(); job; job = queue.shift()) out[job.i] = (await page.evaluate(`import("/scripts/ear.ts").then((m) => m.hear(${JSON.stringify(job.t)}))`)) as Heard;
  }));
  for (const h of out) if (h.wav) writeFileSync(`shots/sound/${h.name.replace(/\W+/g, "-")}.wav`, Buffer.from(h.wav, "base64"));
  return out;
}
const n = (x: number, d = 1) => x.toFixed(d).padStart(7);
function table(list: Heard[]) {
  console.log(`${"".padEnd(26)}   loud   peak   clip    low    mid   high   left   ends`);
  for (const h of list) console.log(h.name.padEnd(26) + n(h.loud) + n(h.peak) + n(h.clipped, 0) + n(h.low * 100, 0) + n(h.mid * 100, 0) + n(h.high * 100, 0) + n(h.left) + n(h.tail, 2));
}
async function sheet(list: Heard[], name: string) {
  const page = await browser.newPage({ viewport: { width: 1840, height: 100 } });
  await page.setContent(`<body style="margin:8px;background:#111;display:grid;grid-template-columns:1fr 1fr;gap:8px">${list.map((h) => `<img src="${h.png}" width=900>`).join("")}`);
  await page.screenshot({ path: `shots/sound/${name}.png`, fullPage: true });
  await page.close();
}

/** Roughly what a table does in twelve seconds. */
const supper: Take["events"] = [[1, "scoop", 1], [2.2, "eat", 2, true, false, true], [3, "scoop", 3], [3.6, "eat", 4, true, false, false], [4.1, "heart", true], [4.8, "eat", 0, true, true, false], [6, "eat", 1, false, false, false], [6.4, "spill", 1], [7.5, "scoop", 0], [8.4, "eat", 6, true, false, true], [9.5, "eat", 3, true, false, false], [10.2, "heart", false], [10.8, "eat", 5, true, false, true]];
const opens: Take["opens"] = [[1.7, 2], [3.1, 4], [4.3, 0], [5.6, 1], [7.9, 6], [9, 3], [10.3, 5]];
const scenes: Take["scene"][] = ["door", "dusk", "moon", "wolf", "ghost", "king", "waiting", "wind", "death", "baby", "mouse", "sun", "dawn", "grey"];

if (what === "all" || what === "music") {
  console.log("\nMUSIC, with a table eating (loudness: -16 is a normal web video)");
  const list = await all(scenes.map((scene) => ({ name: scene, scene, seconds: 14, picture: true, wav: keep, fed: scene === "dusk" ? [0.15, 0.6] : [0.6, 0.9], opens: ["dawn", "grey", "door"].includes(scene) ? [] : opens, events: ["dawn", "grey", "door"].includes(scene) ? [] : supper })));
  table(list);
  await sheet(list, "music");
}
if (what === "all" || what === "mix") {
  console.log("\nMIX, one instrument at a time (moon and sun)");
  const channels = ["choir", "strings", "tune", "drums", "drone", "events"] as const;
  const list = await all((["moon", "sun"] as const).flatMap((scene) => channels.map((c): Take => ({ name: `${scene} ${c}`, scene, seconds: 12, solo: [c], opens, events: supper, picture: true }))));
  table(list);
  await sheet(list, "mix");
  console.log("\nHUNGER, the same tune at four tables");
  table(await all([0.05, 0.35, 0.65, 0.95].flatMap((f): Take[] => [{ name: `fed ${f}`, scene: "moon", seconds: 12, fed: [f, f] }, { name: `fed ${f} choir only`, scene: "moon", seconds: 12, fed: [f, f], solo: ["choir"] }])));
}
if (what === "all" || what === "noises") {
  console.log("\nNOISES, each alone");
  const one: [string, ...unknown[]][] = [["scoop", 1], ["eat", 2, true, false, true], ["eat", 0, true, true, false], ["eat", 3, true, false, false], ["eat", 2, false, false, true], ["spill", 1], ["spill", 0.4], ["refuse"], ["tooLong"], ["half"], ["howl"], ["heart", true], ["heart", false], ["beg", 2], ["knock"], ["nibble"], ["begin"], ["sated", false], ["sated", true], ["leave"], ["curtain"], ["pane", 1, 0.5], ["sunrise", true], ["sunrise", false],
    ["company", 2, true], ["company", 2, false], ["clink", 0, 0.2], ["clink", 0, 1], ["cheers", 0], ["squeak"],
    ...(["moon", "wolf", "ghost", "king", "wind", "death", "baby", "mouse", "sun"].map((s): [string, string] => ["arrive", s]))];
  const list = await all(one.map(([name, ...args]) => ({ name: [name, ...args].join(" "), scene: "moon", seconds: name === "sated" || name === "arrive" ? 5.5 : 3.6, solo: ["events"], events: [[0.2, name, ...args]], picture: true, wav: keep })));
  table(list);
  await sheet(list, "noises");
}
await browser.close();
