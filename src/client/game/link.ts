import { Host, RATE } from "../../shared/host.ts";
import { type Act, decodeTick, encodeMove, type Hour, type Msg, type Tick } from "../../shared/protocol.ts";
import { STRANGERS, type StrangerId } from "../../shared/strangers.ts";

/** A line to a table, wherever it runs. */
export interface Link {
  readonly live: boolean;
  onMsg: (m: Msg) => void;
  onTick: (t: Tick) => void;
  onLost: () => void;
  send(a: Act): void;
  move(x: number, y: number, food: number): void;
  /** Called once a frame. */
  step(dt: number): void;
  close(): void;
}

/** A table that runs in this browser tab. Used alone, offline, and behind the title. */
export class SoloLink implements Link {
  readonly live = false;
  onMsg: Link["onMsg"] = () => {};
  onTick: Link["onTick"] = () => {};
  onLost = () => {};
  readonly host: Host;
  private owed = 0;

  constructor(seed = Math.floor(Math.random() * 2 ** 31), watch = false) {
    this.host = new Host(seed, "");
    this.host.join("me", {
      say: (m) => this.onMsg(m),
      show: (b) => {
        const t = decodeTick(b);
        if (t) this.onTick(t);
      },
    });
    if (watch) {
      this.host.table.begin();
      this.host.table.out.length = 0;
    }
  }
  send(a: Act) {
    this.host.act("me", a);
    if (a.t !== "sit" || !this.script) return;
    this.host.table.hours = this.script;
    if (this.script.length === 1) this.skip();
  }
  /** Play a whole night in a blink, feeding whoever is hungry, to get to the window. */
  private skip() {
    const t = this.host.table, me = t.seatOf("me");
    t.begin();
    for (let n = 0; t.phase === "supper"; n++) {
      t.out.length = 0;
      t.step(1 / RATE);
      if (n % 34 === 0) {
        const to = n % 3 ? t.seats.reduce((a, s, i) => (i !== me && s.who && s.full < t.seats[a].full ? i : a), (me + 1) % 6) : 6, food = t.seats[to].want === 255 ? t.dishes[n % 8] : t.seats[to].want;
        if (n % 510 === 0) t.spill(me, food, 0, 0);
        else t.feed(me, to, food, true);
      }
    }
  }
  /** Rehearse a particular night: `?rehearse=wolf,sun` skips the small talk, `?rehearse=window` skips to the end. */
  private script: Hour[] | null = null;
  rehearse(cast: string[]) {
    const known = cast.filter((c): c is StrangerId => c in STRANGERS);
    this.script = [{ stranger: null, length: 2.5 }, ...known.map((stranger) => ({ stranger, length: STRANGERS[stranger].id === "sun" ? 50 : 42 }))];
  }
  move(x: number, y: number, food: number) {
    this.host.bytes("me", encodeMove(x, y, food));
  }
  step(dt: number) {
    this.owed = Math.min(this.owed + dt, 0.5);
    while (this.owed > 1 / RATE) {
      this.owed -= 1 / RATE;
      this.host.step(1 / RATE);
    }
  }
  close() {
    this.host.leave("me");
  }
}

/** Seconds without a word from the server before we call it a dead line. It normally speaks twelve times a second. */
const SILENCE = 4;

/** A table on the server, shared with other people. */
export class LiveLink implements Link {
  readonly live = true;
  onMsg: Link["onMsg"] = () => {};
  onTick: Link["onTick"] = () => {};
  private readonly ws: WebSocket;
  private done = false;
  private lost = false;
  private tell = () => {};
  /** A line can break before anybody is listening, while the lights go out. Then they hear of it as soon as they do. */
  set onLost(f: () => void) {
    this.tell = f;
    if (this.lost) queueMicrotask(f);
  }
  get onLost() { return this.tell; }
  /** Counted in frames, so a page that was asleep in the background gets a moment to catch up. */
  private quiet = 0;

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.binaryType = "arraybuffer";
    ws.onmessage = (e) => {
      this.quiet = 0;
      if (typeof e.data === "string") this.onMsg(JSON.parse(e.data) as Msg);
      else {
        const t = decodeTick(e.data as ArrayBuffer);
        if (t) this.onTick(t);
      }
    };
    ws.onclose = ws.onerror = () => this.drop();
  }
  private drop() {
    if (this.done) return;
    this.done = this.lost = true;
    this.tell();
  }

  /** Resolves once the line is open, or rejects within `patience` milliseconds. */
  static open(path: string, patience = 6000): Promise<LiveLink> {
    return new Promise((ok, no) => {
      const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${path}`);
      const late = setTimeout(() => {
        ws.close();
        no(new Error("The door is stuck"));
      }, patience);
      ws.onopen = () => {
        clearTimeout(late);
        ok(new LiveLink(ws));
      };
      ws.onerror = ws.onclose = () => {
        clearTimeout(late);
        no(new Error("Nobody answered the door"));
      };
    });
  }
  send(a: Act) {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(a));
  }
  move(x: number, y: number, food: number) {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(encodeMove(x, y, food));
  }
  /** A phone that changes from Wi-Fi to mobile data loses its line without being told. */
  step(dt: number) {
    if (this.done || (this.quiet += dt) < SILENCE) return;
    this.drop();
    this.ws.close(4000);
  }
  close() {
    this.done = true;
    this.ws.close(1000);
  }
}
