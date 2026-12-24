/**
 * Runs something against the game, then clears up. Starts the site, and the game server too if asked, waits until
 * they answer, runs each script in turn, or all `--together`, and stops everything again, after `--limit` seconds at the latest.
 * Usage: tsx scripts/stage.ts [--server] [--together] [--limit=90] "visitors 1000x600 7,22 mouse" "party" ...
 */
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { connect } from "node:net";
import { createServer } from "vite";

const args = process.argv.slice(2), jobs = args.filter((a) => !a.startsWith("--")), started: ChildProcess[] = [];
const answers = (port: number) => new Promise<boolean>((ok) => {
  const s = connect(port, "127.0.0.1", () => { s.destroy(); ok(true); });
  s.on("error", () => ok(false));
});
const run = ([script, ...rest]: string[]) => new Promise<number>((ok) => {
  const p = spawn(process.execPath, ["--import", "tsx", `scripts/${script}.ts`, ...rest], { stdio: "inherit" });
  started.push(p.on("exit", (code) => ok(code ?? 1)));
});
const end = (code: number): never => {
  for (const p of started.filter((p) => p.exitCode === null)) {
    // On Windows, stopping the shell would leave the server behind.
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(p.pid), "/T", "/F"], { stdio: "ignore" });
    else p.kill();
  }
  process.exit(code);
};
const limit = Number(args.find((a) => a.startsWith("--limit="))?.slice(8));
if (limit) setTimeout(() => { console.log(`FAIL stopped after ${limit} seconds`); end(1); }, limit * 1000);

if (args.includes("--server") && !(await answers(8787))) {
  const p = spawn("npx wrangler dev --port 8787 --ip 127.0.0.1 --log-level warn", { shell: true, stdio: ["ignore", "inherit", "inherit"], env: { ...process.env, WRANGLER_HIDE_BANNER: "true" } });
  started.push(p);
  for (let i = 0; i < 150 && !(await answers(8787)); i++) await new Promise((ok) => setTimeout(ok, 200));
}
const site = (await answers(5173)) ? null : await createServer({ logLevel: "error", server: { host: "127.0.0.1" } }).then((s) => s.listen());
let bad = 0;
if (args.includes("--together")) bad = (await Promise.all(jobs.map((job) => run(job.split(" "))))).filter(Boolean).length;
else for (const job of jobs) if (await run(job.split(" "))) bad++;
await site?.close();
end(bad ? 1 : 0);
