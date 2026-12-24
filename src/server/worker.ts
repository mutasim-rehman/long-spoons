import { DurableObject } from "cloudflare:workers";
import { Host, RATE } from "../shared/host.ts";
import { hash } from "../shared/math.ts";
import type { Act, Msg, NightRecord } from "../shared/protocol.ts";

export interface Env {
  /** Where the page itself lives. */
  SITE: string;
  TABLE: DurableObjectNamespace<Table>;
  DOOR: DurableObjectNamespace<Door>;
  HALL: DurableObjectNamespace<Hall>;
}

/** Six eat. A few more may stand and watch while they wait. */
const ROOM = 12;
/** How long an empty table stays laid, in case whoever was there only went through a tunnel. */
const LAID = 120_000;
const door = (env: Env) => env.DOOR.get(env.DOOR.idFromName("door"));
const hall = (env: Env) => env.HALL.get(env.HALL.idFromName("hall"));

/**
 * One table. Wakes up when somebody sits down, runs the supper twelve times a second,
 * and stops the clock when the last person leaves.
 */
export class Table extends DurableObject<Env> {
  private host: Host | null = null;
  private name = "";
  private timer: ReturnType<typeof setInterval> | null = null;
  private last = 0;
  private left = 0;
  private warned = false;
  private told = { people: -1, at: 0 };
  private readonly lines = new Map<string, WebSocket>();

  override async fetch(req: Request): Promise<Response> {
    this.name = req.headers.get("x-table") ?? "table";
    if (this.host && !this.host.guests.size && Date.now() - this.left > LAID) this.host = null;
    this.host ??= this.open();
    if (this.host.guests.size >= ROOM) return new Response("The room is full", { status: 503 });
    const { 0: client, 1: ws } = new WebSocketPair();
    // Without this, newer versions of the platform hand over every movement wrapped in a Blob, which nobody can read in time.
    ws.binaryType = "arraybuffer";
    ws.accept();
    const id = crypto.randomUUID(), host = this.host;
    this.lines.set(id, ws);
    const send = (data: string | ArrayBuffer) => {
      try { ws.send(data); } catch { this.lost(id); }
    };
    host.join(id, { say: (m: Msg) => send(JSON.stringify(m)), show: send });
    ws.addEventListener("message", (e) => {
      const { data } = e;
      if (data instanceof ArrayBuffer) host.bytes(id, data);
      else if (typeof data !== "string") this.puzzled(data);
      else if (data.length < 500) {
        let act: Act | null = null;
        try { act = JSON.parse(data) as Act; } catch { /* nonsense from a stranger is ignored */ }
        if (act) host.act(id, act);
      }
      this.tell();
    });
    // 1000 and 1001 mean that somebody left or closed the page. Anything else is a tunnel.
    ws.addEventListener("close", (e) => (e.code === 1000 || e.code === 1001 ? this.gone(id) : this.lost(id)));
    ws.addEventListener("error", () => this.lost(id));
    this.start();
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Say so, once, when messages arrive in a shape we don't know. Staying quiet about this once cost every player their spoon. */
  private puzzled(data: unknown) {
    if (!this.warned) console.error("Unexpected kind of message:", Object.prototype.toString.call(data));
    this.warned = true;
  }

  private open(): Host {
    const host = new Host(hash(this.name) ^ Date.now(), this.name);
    host.onNight = (r) => {
      // Windows with nobody real in them are not worth hanging.
      if (r.seats.some((s) => s.person) && r.mouthfuls >= 12) this.ctx.waitUntil(hall(this.env).hang(r));
    };
    host.onLeave = (id) => {
      try { this.lines.get(id)?.close(1000, "Good night"); } catch { /* already gone */ }
      this.gone(id);
    };
    return host;
  }
  private lost(id: string) {
    this.lines.delete(id);
    this.host?.lost(id);
  }
  private gone(id: string) {
    this.lines.delete(id);
    this.host?.leave(id);
    this.tell();
    if (this.host?.guests.size) return;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.left = Date.now();
  }
  private start() {
    if (this.timer) return;
    this.last = Date.now();
    this.timer = setInterval(() => {
      const now = Date.now(), dt = Math.min(0.25, (now - this.last) / 1000);
      this.last = now;
      this.host?.step(dt);
      this.tell();
    }, 1000 / RATE);
  }
  /** Keep the front door up to date about free chairs. */
  private tell() {
    const people = this.host?.table.people ?? 0, now = Date.now();
    if (people === this.told.people && now - this.told.at < 20_000) return;
    this.told = { people, at: now };
    this.ctx.waitUntil(door(this.env).report(this.name, people));
  }
}

/** Shows people to a table with company and a free chair. */
export class Door extends DurableObject<Env> {
  private tables = new Map<string, { people: number; coming: number[]; at: number }>();

  private tidy() {
    const now = Date.now();
    for (const [k, t] of this.tables) {
      t.coming = t.coming.filter((at) => now - at < 8000);
      if (now - t.at > 50_000 || (!t.people && !t.coming.length)) this.tables.delete(k);
    }
  }
  report(name: string, people: number) {
    const t = this.tables.get(name);
    if (t) {
      if (people > t.people) t.coming.splice(0, people - t.people);
      Object.assign(t, { people, at: Date.now() });
    } else if (people) this.tables.set(name, { people, coming: [], at: Date.now() });
  }
  find(): string {
    this.tidy();
    let best = "", most = 0;
    for (const [name, t] of this.tables) {
      const n = t.people + t.coming.length;
      if (name.startsWith("s-") && n < 6 && n > most) [best, most] = [name, n];
    }
    if (!best) {
      best = `s-${crypto.randomUUID().slice(0, 6)}`;
      this.tables.set(best, { people: 0, coming: [], at: Date.now() });
    }
    this.tables.get(best)!.coming.push(Date.now());
    return best;
  }
  count() {
    this.tidy();
    let eating = 0;
    for (const t of this.tables.values()) eating += t.people;
    return { eating, tables: this.tables.size };
  }
}

/** Keeps every finished window. */
export class Hall extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS windows (id TEXT PRIMARY KEY, at INTEGER NOT NULL, body TEXT NOT NULL); CREATE INDEX IF NOT EXISTS by_time ON windows (at);");
  }
  hang(r: NightRecord) {
    this.ctx.storage.sql.exec("INSERT OR IGNORE INTO windows VALUES (?, ?, ?)", r.id, r.at, JSON.stringify(r));
  }
  list(before: number, n: number): string[] {
    return this.ctx.storage.sql.exec<{ body: string }>("SELECT body FROM windows WHERE at < ? ORDER BY at DESC LIMIT ?", before, n).toArray().map((w) => w.body);
  }
  one(id: string): string | null {
    return this.ctx.storage.sql.exec<{ body: string }>("SELECT body FROM windows WHERE id = ?", id).toArray()[0]?.body ?? null;
  }
  count(): number {
    return this.ctx.storage.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM windows").one().n;
  }
}

const json = (body: string, seconds = 0) =>
  new Response(body, { headers: { "content-type": "application/json", "cache-control": seconds ? `public, max-age=${seconds}` : "no-store" } });

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url), path = url.pathname;
    if (path === "/api/door") {
      const [now, windows] = await Promise.all([door(env).count(), hall(env).count()]);
      return json(JSON.stringify({ ...now, windows }));
    }
    if (path === "/api/hall") {
      const before = Number(url.searchParams.get("before")) || 1e15, n = Math.min(48, Math.max(1, Number(url.searchParams.get("n")) || 24));
      return json(`[${(await hall(env).list(before, n)).join(",")}]`, 5);
    }
    const one = path.match(/^\/api\/window\/([a-z0-9]{6,12})$/);
    if (one) {
      const body = await hall(env).one(one[1]);
      return body ? json(body, 86400) : new Response("No such window", { status: 404 });
    }
    const sit = path === "/api/sit", named = path.match(/^\/api\/table\/([a-z0-9-]{3,16})$/);
    if (sit || named) {
      if (req.headers.get("upgrade") !== "websocket") return new Response("Come in by the front door", { status: 426 });
      const from = req.headers.get("origin");
      if (from && new URL(from).host !== url.host && !/^(localhost|127\.0\.0\.1)(:|$)/.test(new URL(from).host)) return new Response("Wrong house", { status: 403 });
      const name = named ? named[1] : await door(env).find();
      const to = new Request(req);
      to.headers.set("x-table", name);
      return env.TABLE.get(env.TABLE.idFromName(name)).fetch(to);
    }
    if (path.startsWith("/api/")) return new Response("Not found", { status: 404 });
    return Response.redirect(env.SITE + path, 302);
  },
} satisfies ExportedHandler<Env>;
