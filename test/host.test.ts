import { describe, expect, test } from "vitest";
import { ASLEEP, Host, RATE } from "../src/shared/host.ts";
import { clean, rude } from "../src/shared/names.ts";
import { type Act, encodeMove, type Msg, Who } from "../src/shared/protocol.ts";
import { mouthOf, STRANGER } from "../src/shared/table.ts";

const DT = 1 / RATE;
function party(names: string[], seed = 7) {
  const host = new Host(seed, "test", () => 0), heard = new Map<string, Msg[]>();
  const come = (name: string, extra: Partial<Extract<Act, { t: "sit" }>> = {}, id = name) => {
    heard.set(id, []);
    host.join(id, { say: (m) => void heard.get(id)!.push(m), show: () => {} });
    host.act(id, { t: "sit", name, guest: "cat", fresh: false, key: `key-${name}`, ...extra });
  };
  for (const n of names) come(n);
  const said = <T extends Msg["t"]>(id: string, t: T) => heard.get(id)!.filter((m): m is Extract<Msg, { t: T }> => m.t === t);
  return { host, come, said, seat: (n: string) => host.table.seatOf(n), run: (s: number) => { for (let i = 0; i < s * RATE; i++) host.step(DT); } };
}

describe("a table with company", () => {
  test("seats six and tells the seventh it is full", () => {
    const p = party(["A", "B", "C", "D", "E", "F", "G"]);
    expect(new Set(["A", "B", "C", "D", "E", "F"].map(p.seat)).size).toBe(6);
    expect(p.said("G", "full")).toHaveLength(1);
    expect(p.host.table.seats[STRANGER].who).not.toBe(Who.PERSON);
  });
  test("gives you your own chair back when the line drops", () => {
    const p = party(["A", "B", "C"]), mine = p.seat("B");
    p.host.leave("B");
    expect(p.host.table.seats[mine].who).toBe(Who.VILLAGER);
    p.come("B", {}, "B2");
    expect(p.seat("B2")).toBe(mine);
  });
  test("waits for someone who was alone and dropped out", () => {
    const p = party(["A"]), t = p.host.table, mine = p.seat("A");
    p.run(40);
    const { clock, hour } = t, record = [...t.seats[mine].got];
    expect(hour).toBe(1);
    p.host.leave("A");
    p.run(20);
    p.come("A", {}, "A2");
    expect([p.seat("A2"), t.phase, t.hour]).toEqual([mine, "supper", 1]);
    expect(t.clock - clock).toBeLessThan(0.1);
    expect(t.seats[mine].got).toEqual(record);
    // But somebody new starts a new night.
    p.host.leave("A2");
    p.come("B");
    expect([t.phase, t.hour]).toEqual(["supper", 0]);
  });
  test("lets a new line replace a dead one", () => {
    const p = party(["A", "B"]), mine = p.seat("B");
    p.come("B", {}, "B2");
    expect(p.seat("B")).toBe(-1);
    expect(p.seat("B2")).toBe(mine);
    expect(p.host.table.people).toBe(2);
  });
  test("ignores a spoon that is nowhere near the mouth", () => {
    const p = party(["A", "B"]), a = p.seat("A"), b = p.seat("B"), m = mouthOf(b), food = p.host.table.seats[b].want;
    p.host.table.seats[b].full = 0.2;
    p.host.bytes("A", encodeMove(0, 0, food));
    p.host.act("A", { t: "feed", to: b, food, wiggle: false });
    expect(p.host.table.seats[a].gave[b]).toBe(0);
    p.host.bytes("A", encodeMove(m.x, m.y, food));
    p.host.act("A", { t: "feed", to: b, food, wiggle: false });
    expect(p.host.table.seats[a].gave[b]).toBe(1);
  });
  test("survives nonsense", () => {
    const p = party(["A"]);
    for (const a of [null, {}, { t: "feed" }, { t: "feed", to: 99, food: -1 }, { t: "spill", food: 3, x: "x", y: null }, { t: "thank", to: "me" }, { t: "ready" }, { t: "sit" }]) p.host.act("A", a as unknown as Act);
    p.host.bytes("A", new ArrayBuffer(3));
    p.host.bytes("A", encodeMove(Number.NaN, 9e9, 77));
    p.run(2);
    expect(Number.isFinite(p.host.table.seats[p.seat("A")].x)).toBe(true);
  });
  test("cannot be flooded", () => {
    const p = party(["A", "B"]);
    for (let i = 0; i < 500; i++) p.host.act("A", { t: "thank", to: p.seat("B") });
    expect(p.said("B", "thank").length).toBeLessThan(40);
  });
  test("lets sleepers go, and only sleepers", () => {
    const p = party(["A", "B"]);
    for (let s = 0; s < ASLEEP + 3; s++) {
      p.host.bytes("B", encodeMove(Math.sin(s) * 0.5, 0, 255));
      p.run(1);
    }
    expect(p.said("A", "bye")).toHaveLength(1);
    expect(p.seat("A")).toBe(-1);
    expect(p.seat("B")).toBeGreaterThanOrEqual(0);
  });
});

describe("after the window goes up", () => {
  const finish = (names: string[]) => {
    const p = party(names);
    while (p.host.table.phase === "supper") {
      for (const n of names) p.host.table.seats[p.seat(n)].idle = 0;
      p.host.step(DT);
    }
    return p;
  };
  test("the next night waits for everybody", () => {
    const p = finish(["A", "B"]), t = p.host.table;
    p.host.act("A", { t: "ready" });
    p.run(2);
    expect(t.phase).toBe("window");
    p.host.act("B", { t: "ready" });
    p.run(2);
    expect(t.phase).toBe("supper");
    expect(p.said("A", "ready").map((m) => m.from)).toEqual([p.seat("A"), p.seat("B")]);
  });
  test("but not forever", () => {
    const p = finish(["A", "B"]);
    p.run(42);
    expect(p.host.table.phase).toBe("supper");
  });
  test("the record knows who dropped what", () => {
    const p = party(["A"]), t = p.host.table;
    for (let i = 0; i < 3; i++) p.host.act("A", { t: "spill", food: 2, x: 0, y: 0 });
    while (t.phase === "supper") { t.seats[p.seat("A")].idle = 0; p.host.step(DT); }
    expect(t.record!.seats[p.seat("A")].dropped).toBe(3);
    expect(t.record!.spilled).toBe(3);
  });
});

describe("names", () => {
  test("real people get in under their own name", () => {
    const real = ["Harshit", "Nazir", "Siriporn", "Kike", "Cassandra", "Scunthorpe", "Dick", "Fanny", "Wang", "Gaylord", "Titus", "José", "Åsa", "李小龙", "محمد", "O'Neil", "Anna-Lena"];
    expect(real.filter((n) => clean(n) !== n)).toEqual([]);
  });
  test("rude ones become turnips", () => {
    expect(["fuck", "F u c k", "sh1t", "bullshit", "b1tch", "a$$hole", "fuuuuck", "FUCKER", "xXcuntXx"].filter((n) => !rude(n))).toEqual([]);
    expect(clean("fuck")).toBe("Turnip");
  });
  test("long, empty and invisible names are tidied", () => {
    expect(clean("   ")).toBe("Nobody");
    expect(clean("\u200b\u202e")).toBe("Nobody");
    expect([...clean("A name that goes on and on")].length).toBeLessThanOrEqual(14);
    expect(clean("<b>Bo</b>")).toBe("bBo/b");
    expect([...clean("👩‍👩‍👧‍👦👩‍👩‍👧‍👦👩‍👩‍👧‍👦👩‍👩‍👧‍👦")].length).toBeLessThanOrEqual(14);
  });
});
