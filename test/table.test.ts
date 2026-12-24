import { describe, expect, it } from "vitest";
import { epithets } from "../src/shared/epithets.ts";
import { FOODS, NONE } from "../src/shared/foods.ts";
import { rng } from "../src/shared/math.ts";
import { type Msg, Who } from "../src/shared/protocol.ts";
import { ANIMALS, mouthOf, SEATS, STRANGER, Table } from "../src/shared/table.ts";

const run = (t: Table, seconds: number, each?: (log: Msg[]) => void) => {
  const log: Msg[] = [];
  for (let i = 0; i < seconds * 12; i++) {
    t.step(1 / 12);
    const got = t.out.splice(0);
    log.push(...got);
    each?.(got);
    for (const s of t.seats) s.idle = 0;
  }
  return log;
};
const seated = (seed = 5, fresh = false) => {
  const t = new Table(seed, () => 1234);
  const me = t.sit("me", "Sam", "", "cat", fresh);
  t.out.length = 0;
  return { t, me };
};

describe("the one rule", () => {
  it("never lets anyone feed themselves", () => {
    const { t, me } = seated();
    const before = t.seats[me].full;
    t.feed(me, me, t.seats[me].want, true);
    expect(t.seats[me].full).toBe(before);
    expect(t.mouthfuls).toBe(0);
  });

  it("fills a guest most when they get what they asked for", () => {
    const { t, me } = seated();
    const to = (me + 2) % STRANGER, other = (me + 3) % STRANGER;
    for (const i of [to, other]) t.seats[i].full = 0.2;
    t.feed(me, to, t.seats[to].want, true);
    t.step(0.5);
    const wrong = t.dishes.find((d) => d !== t.seats[other].want)!;
    t.feed(me, other, wrong, true);
    expect(t.seats[to].full).toBeGreaterThan(t.seats[other].full + 0.1);
    expect(t.seats[me].wrong).toBe(1);
  });

  it("turns away food from someone who is stuffed", () => {
    const { t, me } = seated();
    const to = (me + 1) % STRANGER;
    t.seats[to].full = 1;
    t.feed(me, to, t.seats[to].want, true);
    expect(t.out.at(-1)).toMatchObject({ t: "refuse", why: "stuffed" });
    expect(t.mouthfuls).toBe(0);
  });
});

describe("a night", () => {
  it("runs dusk to dawn, ends with a window, then starts again", () => {
    const { t } = seated(11);
    const log = run(t, 290);
    expect(log.filter((m) => m.t === "hour").map((m) => m.t === "hour" && m.n)).toEqual(expect.arrayContaining([1, 2, 3, 4]));
    const w = log.find((m) => m.t === "window");
    expect(w).toBeTruthy();
    if (w?.t !== "window") return;
    expect(w.record.strangers.map((s) => s.id).at(0)).toBe("moon");
    expect(w.record.strangers.map((s) => s.id).at(-1)).toBe("sun");
    expect(w.record.strangers).toHaveLength(4);
    expect(w.record.gave.flat().reduce((a, b) => a + b, 0)).toBe(w.record.mouthfuls);
    expect(new Set(w.record.seats.map((s) => s.epithet)).size).toBe(STRANGER);
    expect(log.some((m) => m.t === "begin")).toBe(true);
  });

  it("keeps every number sane for a whole night with every stranger", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { t } = seated(seed);
      const odd = new Set<string>();
      run(t, 215, () => {
        for (const s of t.seats) {
          if (!(s.full >= 0 && s.full <= 1)) odd.add(`fullness ${s.full}`);
          if (!Number.isFinite(s.x + s.y)) odd.add("lost a spoon");
          if (s.want !== NONE && s.want >= FOODS.length) odd.add(`wants ${s.want}`);
        }
      });
      expect([...odd]).toEqual([]);
    }
  });

  it("only craves food that is on the table", () => {
    const { t } = seated(3);
    let missing = 0;
    run(t, 200, () => {
      if (t.phase !== "supper") return;
      for (let i = 0; i < STRANGER; i++) if (!t.dishes.includes(t.seats[i].want)) missing++;
    });
    expect(missing).toBe(0);
  });

  it("goes quiet and stops the clock when the last person leaves", () => {
    const { t } = seated();
    run(t, 5);
    t.leave("me");
    expect(t.phase).toBe("idle");
    const clock = t.clock;
    run(t, 5);
    expect(t.out).toHaveLength(0);
    expect(t.clock).toBe(clock);
  });
});

describe("chairs", () => {
  it("seats six people, never in the stranger's chair, and turns away a seventh", () => {
    const t = new Table(2);
    const got = Array.from({ length: 6 }, (_, i) => t.sit(`p${i}`, `P${i}`, "", "cat", false));
    expect(new Set(got).size).toBe(6);
    expect(got).not.toContain(STRANGER);
    expect(t.sit("p6", "Late", "", "cat", false)).toBe(-1);
    t.leave("p2");
    expect(t.seats[got[2]].who).toBe(Who.VILLAGER);
    expect(t.sit("p6", "Late", "", "cat", false)).toBe(got[2]);
  });

  it("gives you the same chair if you sit twice", () => {
    const { t, me } = seated();
    expect(t.sit("me", "Sam", "", "cat", false)).toBe(me);
    expect(t.people).toBe(1);
  });

  it("repays a newcomer's first kindness within seconds", () => {
    let repaid = 0;
    for (let seed = 0; seed < 40; seed++) {
      const { t, me } = seated(seed, true);
      run(t, 4);
      t.seats[me].got.fill(0);
      const to = (me + 2) % STRANGER;
      t.seats[to].full = 0.3;
      t.feed(me, to, t.seats[to].want, true);
      const log = run(t, 6);
      if (log.some((m) => m.t === "fed" && m.to === me && m.from === to)) repaid++;
    }
    expect(repaid).toBe(40);
  });
});

describe("strangers", () => {
  const until = (who: string) => {
    for (let seed = 1; seed < 80; seed++) {
      const { t, me } = seated(seed);
      if (!t.hours.some((h) => h.stranger === who)) continue;
      for (const s of t.seats) if (s.brain) s.brain.wait = 1e9;
      for (let i = 0; i < 230 * 12 && t.stranger !== who; i++) {
        t.step(1 / 12);
        for (const s of t.seats) if (s.brain) Object.assign(s.brain, { state: "rest", wait: 1e9 });
      }
      if (t.stranger === who) {
        t.out.length = 0;
        return { t, me };
      }
    }
    throw new Error("never came");
  };

  it("the ghost needs two spoons together", () => {
    const { t, me } = until("ghost");
    t.feed(me, STRANGER, 0, true);
    expect(t.seats[STRANGER].full).toBe(0);
    run(t, 3);
    expect(t.seats[STRANGER].full).toBe(0);
    t.feed(me, STRANGER, 0, true);
    t.step(0.3);
    t.feed((me + 1) % STRANGER, STRANGER, 1, true);
    expect(t.seats[STRANGER].full).toBeGreaterThan(0);
  });

  it("nobody eats before the King", () => {
    const { t, me } = until("king");
    const to = (me + 1) % STRANGER;
    t.seats[to].full = 0.2;
    t.feed(me, to, t.seats[to].want, true);
    expect(t.out.at(-1)).toMatchObject({ t: "refuse", why: "king" });
    t.step(0.3);
    t.feed(me, STRANGER, t.seats[STRANGER].want, true);
    t.step(0.3);
    t.feed(me, to, t.seats[to].want, true);
    expect(t.out.at(-1)).toMatchObject({ t: "fed", to });
  });

  it("the Mouse eats only what falls", () => {
    const { t, me } = until("mouse"), dropped = t.spilled;
    t.feed(me, STRANGER, 0, true);
    expect(t.out.at(-1)).toMatchObject({ t: "refuse", why: "shut" });
    expect(t.seats[STRANGER].full).toBe(0);
    t.step(0.4);
    t.spill(me, 0, 0, 0);
    expect(t.seats[STRANGER].full).toBeGreaterThan(0);
    expect(t.out.slice(-2)).toMatchObject([{ t: "spill", from: me }, { t: "fed", from: me, to: STRANGER }]);
    // Nobody is told off for it, and once he has had enough a spill is a spill again.
    expect([t.spilled, t.seats[me].spilled]).toEqual([dropped, 0]);
    for (let i = 0; i < 30; i++) { t.step(0.4); t.spill(me, 0, 0, 0); }
    expect(t.seats[STRANGER].full).toBe(1);
    expect(t.spilled).toBeGreaterThan(dropped);
  });

  it("villagers know how to feed the Mouse", () => {
    const { t } = until("mouse");
    for (const s of t.seats) if (s.brain) s.brain.wait = 0.5;
    run(t, 30);
    expect(t.seats[STRANGER].full).toBeGreaterThan(0.1);
  });

  it("the baby only opens for a wiggled spoon", () => {
    const { t, me } = until("baby");
    t.feed(me, STRANGER, 0, false);
    expect(t.out.at(-1)).toMatchObject({ t: "refuse", why: "shut" });
    t.step(0.3);
    t.feed(me, STRANGER, 0, true);
    expect(t.seats[STRANGER].full).toBeGreaterThan(0);
  });
});

describe("a chair for the mouse", () => {
  const at = (hour: number) => {
    const { t, me } = seated(21);
    t.hours = t.hours.map((h) => (h.stranger === "mouse" ? { ...h, stranger: "wolf" as const } : h));
    for (let i = 0; i < 250 * 12 && t.hour < hour; i++) t.step(1 / 12);
    t.out.length = 0;
    return { t, me };
  };
  it("he takes the next one free, tonight if he can", () => {
    for (const [hour, chair] of [[0, 2], [1, 2], [2, 3]]) {
      const { t, me } = at(hour);
      t.invite(me);
      expect(t.out).toEqual([{ t: "invited", from: me, hour: chair }]);
      expect(t.hours.map((h) => h.stranger).indexOf("mouse")).toBe(chair);
      expect([t.hours[1].stranger, t.hours[4].stranger]).toEqual(["moon", "sun"]);
      // Asking twice is polite, but it changes nothing.
      t.invite(me);
      expect(t.out).toHaveLength(1);
    }
  });
  it("he says yes even if he was coming anyway", () => {
    const { t, me } = at(0);
    t.hours[3] = { ...t.hours[3], stranger: "mouse" };
    t.invite(me);
    expect(t.out).toEqual([{ t: "invited", from: me, hour: 3 }]);
    expect(t.hours[2].stranger).not.toBe("mouse");
  });
  it("he comes tomorrow if tonight is full", () => {
    const { t, me } = at(3);
    t.invite(me);
    t.invite(me);
    expect(t.out).toEqual([{ t: "invited", from: me, hour: -1 }]);
    for (let i = 0; i < 200 * 12 && t.hour; i++) t.step(1 / 12);
    expect(t.hours[2].stranger).toBe("mouse");
  });
  it("villagers never ask him, and he never surprises a newcomer", () => {
    let came = 0;
    for (let seed = 0; seed < 200; seed++) {
      const { t, me } = seated(seed, true);
      t.invite((me + 1) % STRANGER);
      expect(t.hours.some((h) => h.stranger === "mouse")).toBe(false);
      if (seated(seed).t.hours.some((h) => h.stranger === "mouse")) came++;
    }
    expect(came).toBeGreaterThan(8);
    expect(came).toBeLessThan(45);
  });
});

describe("spoons that meet", () => {
  const two = () => {
    const t = new Table(4, () => 1234), a = t.sit("a", "Ada", "", "cat", false), b = t.sit("b", "Bo", "", "frog", false);
    t.out.length = 0;
    /** Hold the two spoons this far apart, this long, around this spot. */
    const hold = (gap: number, seconds: number, y = 0.1, food = NONE) => {
      for (let i = 0; i < seconds * 12; i++) {
        t.move(a, -gap / 2, y, food);
        t.move(b, gap / 2, y, NONE);
        t.step(1 / 12);
      }
      return t.out.splice(0).filter((m) => m.t === "cheers" && m.a === Math.max(a, b) && m.b === Math.min(a, b));
    };
    return { t, a, b, hold };
  };
  it("once is an accident, and so is resting against each other", () => {
    const { hold } = two();
    expect([...hold(0.8, 0.5), ...hold(0.1, 0.3), ...hold(0.8, 3), ...hold(0.1, 0.3), ...hold(0.8, 3), ...hold(0.05, 6)]).toEqual([]);
  });
  it("so is passing on the way to somewhere else, or reaching for the same plate", () => {
    const { hold } = two();
    expect([...hold(0.8, 0.3), ...hold(0.1, 0.2, -0.5), ...hold(0.8, 0.3), ...hold(0.1, 0.2, 0.4), ...hold(0.8, 3)]).toEqual([]);
    expect([...hold(0.1, 0.2), ...hold(0.8, 0.3), ...hold(0.1, 0.2, 0.1, 2), ...hold(0.8, 0.3)]).toEqual([]);
  });
  it("twice in one place is a toast, and the window remembers", () => {
    const { t, a, b, hold } = two();
    const clink = () => [...hold(0.8, 0.4), ...hold(0.1, 0.2), ...hold(0.8, 0.4), ...hold(0.1, 0.2), ...hold(0.8, 0.4)];
    expect(clink()).toHaveLength(1);
    hold(0.8, 3);
    expect(clink()).toHaveLength(1);
    while (t.phase === "supper") {
      t.move(a, -1, 0.1, NONE);
      t.step(1 / 12);
      for (const s of t.seats) s.idle = 0;
    }
    expect(t.record!.toast).toEqual([Math.max(a, b), Math.min(a, b), 2]);
  });
});

describe("names earned", () => {
  const plain = () => ({ gave: Array(SEATS).fill(2), got: Array(SEATS).fill(2), wrong: 1, spilled: 1, thanked: 0, starved: 5 });
  it("are never shared at one table", () => {
    for (let i = 0; i < 40; i++) expect(new Set(epithets(Array.from({ length: 6 }, plain), rng(i))).size).toBe(6);
  });
  it("notice someone who fed no one, and someone who drops everything", () => {
    const all = Array.from({ length: 6 }, plain);
    all[2].gave = Array(SEATS).fill(0);
    all[4].spilled = 12;
    const names = epithets(all, rng(4));
    expect(["Who Fed No One", "the Observer", "the Decorative"]).toContain(names[2]);
    expect(["the Spiller", "the Catastrophe", "Friend of Mice"]).toContain(names[4]);
  });
});

it("puts mouths outside the rim", () => {
  for (let i = 0; i < SEATS; i++) expect(Math.hypot(mouthOf(i).x, mouthOf(i).y)).toBeCloseTo(1.5);
});

describe("finding yourself", () => {
  const twins = (t: Table, i: number) => t.seats.filter((s, j) => j !== i && s.who === Who.VILLAGER && (s.guest === t.seats[i].guest || s.name === t.seats[i].name)).length;

  it("never seats you with a villager who looks or is called like you", () => {
    for (let seed = 1; seed <= 60; seed++) for (const animal of ANIMALS) {
      const t = new Table(seed), a = t.sit("a", "Etta", "", animal, true);
      expect(twins(t, a)).toBe(0);
      // Nor does company arriving, or somebody leaving, bring one back.
      const b = t.sit("b", "Kofi", "", "bear", false);
      expect(twins(t, a) + twins(t, b)).toBe(0);
      t.leave("b");
      expect(twins(t, a)).toBe(0);
      expect(t.seats.slice(0, STRANGER).every((s) => s.who)).toBe(true);
    }
  });

  it("lets two people be the same animal if they both want to", () => {
    const t = new Table(3), a = t.sit("a", "Ada", "", "cat", false), b = t.sit("b", "Bo", "", "cat", false);
    expect([t.seats[a].guest, t.seats[b].guest]).toEqual(["cat", "cat"]);
  });
});
