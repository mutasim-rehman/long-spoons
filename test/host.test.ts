import { describe, expect, test } from "vitest";
import { GUEST_IDS } from "../src/client/glass/guests.ts";
import { ASLEEP, Host, RATE, STANDING, WARM } from "../src/shared/host.ts";
import { clean, rude } from "../src/shared/names.ts";
import { type Act, encodeMove, type Msg, Who } from "../src/shared/protocol.ts";
import { ANIMALS, mouthOf, STRANGER } from "../src/shared/table.ts";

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
  test("keeps the chair warm when a line drops, and nobody else notices", () => {
    const p = party(["A", "B"]), mine = p.seat("B"), seats = () => p.said("A", "seat").length, before = seats();
    p.host.table.seats[mine].got[p.seat("A")] = 5;
    p.host.lost("B");
    p.run(WARM - 2);
    expect(p.host.table.people).toBe(2);
    p.come("B", {}, "B2");
    p.run(WARM + 2);
    expect([p.seat("B2"), p.host.table.seats[mine].got[p.seat("A")], p.host.guests.size, seats()]).toEqual([mine, 5, 2, before]);
  });
  test("gives a warm chair to a villager if nobody comes back", () => {
    const p = party(["A", "B"]), mine = p.seat("B"), gone: string[] = [];
    p.host.onLeave = (id) => { gone.push(id); p.host.leave(id); };
    p.host.lost("B");
    p.run(WARM + 1);
    expect([gone, p.host.table.seats[mine].who, p.host.table.people]).toEqual([["B"], Who.VILLAGER, 1]);
    // Somebody who never sat down has no chair to keep.
    p.host.join("lurker", { say: () => {}, show: () => {} });
    p.host.lost("lurker");
    expect([gone, p.host.guests.size]).toEqual([["B", "lurker"], 1]);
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
  test("passes on an invitation to the mouse", () => {
    const p = party(["A", "B"]);
    p.host.act("B", { t: "invite" });
    p.host.act("B", { t: "invite" });
    p.run(1);
    expect(p.said("A", "invited")).toMatchObject([{ from: p.seat("B") }]);
    expect(p.host.table.hours.some((o) => o.stranger === "mouse")).toBe(true);
  });
  test("cannot be flooded with hearts or crumbs", () => {
    const p = party(["A", "B"]);
    for (let i = 0; i < 500; i++) {
      p.host.act("A", { t: "thank", to: p.seat("B") });
      p.host.act("A", { t: "spill", food: 1, x: 0, y: 0 });
      p.host.step(0.002);
    }
    expect(p.said("B", "thank").length).toBeLessThan(8);
    expect(p.said("B", "spill").length).toBeLessThan(8);
  });
  test("cannot be cheated with numbers written as words", () => {
    const p = party(["A", "B"]), a = p.seat("A"), b = p.seat("B"), t = p.host.table;
    const feed = (to: unknown, food: unknown) => { p.run(1); p.host.act("A", { t: "feed", to, food, wiggle: true } as unknown as Act); };
    const stand = (at: number) => { const m = mouthOf(at); p.host.bytes("A", encodeMove(m.x, m.y, 1)); t.seats.forEach((s) => { s.full = 0.3; }); };
    stand(a);
    feed(a, 1);
    feed(String(a), 1);
    expect(t.seats[a].gave[a]).toBe(0);
    stand(b);
    for (const food of [-1, 1.5, "1", null, 99, Number.NaN]) feed(b, food);
    expect(t.seats[a].gave[b]).toBe(0);
    stand(b);
    feed(b, 1);
    expect(t.seats[a].gave[b]).toBe(1);
    expect(p.said("B", "fed").every((m) => Number.isInteger(m.food) && m.food >= 0)).toBe(true);
  });
  test("only lets in animals it knows, with titles they earned", () => {
    const p = party([]);
    p.come("A", { guest: "constructor", epithet: "the Rude Words" });
    p.come("B", { guest: "ghost", epithet: "the Generous" });
    p.come("C", { guest: "frog", epithet: { toString: () => "the Generous" } as unknown as string });
    const [a, b, c] = ["A", "B", "C"].map((n) => p.host.table.seats[p.seat(n)]);
    expect([a.guest, a.epithet, b.guest, b.epithet, c.guest, c.epithet]).toEqual(["cat", "", "cat", "the Generous", "frog", ""]);
    expect([...ANIMALS].sort()).toEqual([...GUEST_IDS].sort());
  });
  test("hangs up on anybody without a chair, once", () => {
    const p = party(["A"]), gone: string[] = [];
    p.host.onLeave = (id) => void gone.push(id);
    p.host.join("lurker", { say: () => {}, show: () => {} });
    for (let s = 0; s < STANDING + 3; s++) {
      p.host.bytes("A", encodeMove(Math.sin(s) * 0.5, 0, 255));
      p.run(1);
    }
    expect(gone).toEqual(["lurker"]);
  });
  test("lets sleepers go, and only sleepers", () => {
    const p = party(["A", "B"]), beside = (p.seat("A") + 1) % STRANGER, rest = mouthOf(beside);
    let fed = 0;
    for (let s = 0; s < ASLEEP + 3; s++) {
      p.host.bytes("B", encodeMove(Math.sin(s) * 0.5, 0, 255));
      // A is asleep. The hand trembles from hunger, the plates go round under the spoon and keep filling it, and a neighbour eats from it.
      p.host.bytes("A", encodeMove(rest.x * 0.7 + Math.sin(s * 5) * 0.03, rest.y * 0.7 + Math.cos(s * 3) * 0.03, s % 8));
      if (s % 6 === 0) p.host.act("A", { t: "feed", to: beside, food: s % 8, wiggle: false });
      p.run(1);
      fed = Math.max(fed, p.host.table.seats[beside].got.reduce((a, b) => a + b, 0));
    }
    expect(fed).toBeGreaterThan(3);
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
  test("a newcomer doesn't cut the story short", () => {
    const p = finish(["A"]), t = p.host.table;
    p.run(1);
    p.come("New", { fresh: true });
    p.run(19);
    expect(t.phase).toBe("window");
    p.run(3);
    expect(t.phase).toBe("supper");
  });
  test("but not forever", () => {
    const p = finish(["A", "B"]);
    p.run(42);
    expect(p.host.table.phase).toBe("supper");
  });
  test("the record knows who dropped what", () => {
    const p = party(["A"]), t = p.host.table;
    for (let i = 0; i < 3; i++) {
      p.host.act("A", { t: "spill", food: 2, x: 0, y: 0 });
      p.run(1);
    }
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
