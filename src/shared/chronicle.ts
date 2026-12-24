import { pick, type Rng, rng } from "./math.ts";
import type { NightRecord } from "./protocol.ts";
import type { StrangerId } from "./strangers.ts";

/**
 * The story of a night, as told by the mouse, who was under the table for all of it
 * and thinks best of the people who drop things.
 *
 * The same record always gives the same words, so everybody at the table reads the same story.
 */
export interface Chronicle { title: string; lines: string[] }

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const num = (n: number) => WORDS[n] ?? String(n);
const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${num(n)} times`);
const spoonfuls = (n: number) => `${num(n)} ${n === 1 ? "spoonful" : "spoonfuls"}`;
const Cap = (s: string) => s[0].toUpperCase() + s.slice(1);

const OPENERS = [
  "I was under the table for all of this.",
  "This is a true account. I was on the floor the whole time.",
  "The spoons were too long again. Nobody has looked into it.",
  "Six sat down to supper. Seven, counting me. Nobody counted me.",
  "It snowed. There was soup. I will come to the soup.",
  "Let it be written that I was not offered a chair.",
  "Nobody has ever asked me to sit down. I am easy to ask. I am right there on the tablecloth.",
];
/** For the nights he did get one. */
const SEATED = ["I saw most of this from under the table. The rest I saw from a chair.", "This is a true account, and some of it was written sitting down."];

const FED: Record<StrangerId, string[]> = {
  moon: ["The Moon came in thin and left round.", "They filled up the Moon. I can now see how dusty it is under here.", "The Moon ate until she shone. I had to move to a darker corner."],
  wolf: ["A wolf came in. They fed him. He fell asleep across my front door.", "The Wolf ate everything and then said grace, in that order.", "A wolf came in and was fed. He called everybody sir."],
  ghost: ["A ghost came. Her food fell straight through to me, until they learned to use two spoons. I was sorry to see it.", "The Ghost ate two spoonfuls at a time. She has some catching up to do."],
  king: ["The King came and said thank you. I had him say it twice, for the record.", "The King had hot food for the first time in his life. Usually somebody tastes it first."],
  wind: ["Somebody let the Wind in. They fed him until he died down.", "The Wind sat down to eat, which nobody has seen before, or strictly speaking saw."],
  death: ["Death had cake. He looked at me, I looked at him, and we left it at that.", "Death came, off duty, and had seconds. Nobody hurried him.", "Death ate honey and told a joke. It was a good joke. It went on forever."],
  baby: ["Somebody left a baby. It ate, and slept, and nobody has moved since.", "The Baby wanted the spoon to dance. Grown people danced their spoons.", "The Baby ate for as long as the spoon was a boat."],
  mouse: ["Somebody pulled out a chair, and it was for me. I am writing this from the chair.", "Tonight I was a guest. Everybody spilled things on purpose. I had to stop writing for a moment.", "They gave me a chair. I had prepared some words in case this ever happened, but I ate instead."],
  sun: ["Then everybody fed the Sun, and she got up.", "Then they all fed the Sun at once. That is all a morning is.", "At the end the Sun had her breakfast, and it was morning, and nobody had fed themselves."],
};
const UNFED: Record<StrangerId, string[]> = {
  moon: ["The Moon went home half empty. I walked into a chair leg.", "Nobody finished the Moon. She went home as a slice."],
  wolf: ["A wolf came in and left hungry. I did not breathe for some time.", "The Wolf left hungry. There are five spoons now."],
  ghost: ["A ghost came. Most of her supper fell straight through to me. I hope she visits again.", "The Ghost left hungry. I left full. It was the same food."],
  king: ["The King left in a sulk. Expect a tax on spoons.", "Nobody could eat until the King did, and the King did not. It was a quiet hour."],
  wind: ["Somebody let the Wind in. He took two hats and most of the soup.", "The Wind left in a temper. My front door is now at the back."],
  death: ["Death left hungry. We are all being careful on the stairs.", "Death went without his cake. He wrote something down."],
  baby: ["Somebody left a baby. It would not eat. I have moved house.", "The Baby would not open its mouth, except in the other way."],
  mouse: ["They gave me a chair, and then they were careful. Of all the nights to be careful.", "I had a chair for a while. I know the way back down."],
  sun: ["They nearly fed the Sun. She got up on one elbow. It was a grey morning.", "The Sun stayed in bed, so the morning came without her."],
};
/** For the nights he had a chair and got some of what he hoped for. */
const NEARLY = {
  lines: ["They gave me a chair, and spilled nearly enough. I have nearly no complaints.", "Tonight I was a guest. I could have managed a little more, but I did not like to say."],
  titles: ["The Night I Went Back Under", "The Night I Was Nearly Full"],
};
const NIGHTS: Partial<Record<StrangerId, [fed: string[], unfed: string[]]>> = {
  moon: [["The Night the Moon Got Round", "The Night of the Second Helping"], ["The Night of Half a Moon", "The Night of the Thin Moon"]],
  wolf: [["The Night the Wolf Stayed", "The Night the Wolf Fell Asleep", "The Wolf's Good Manners"], ["The Night of the Missing Spoon", "The Night We Counted the Spoons", "The Night the Wolf Left Hungry"]],
  ghost: [["The Night the Ghost Had Seconds", "The Night of Two Spoons", "The Ghost Who Came to Supper"], ["The Night Supper Fell Through", "The Night of the Hungry Ghost"]],
  king: [["The Night the King Said Thank You", "The King's First Hot Supper", "The Night the King Behaved"], ["The Night of the Royal Sulk", "The Night of the Spoon Tax"]],
  wind: [["The Night the Wind Sat Down", "The Night the Wind Was Polite"], ["The Night We Lost Two Hats", "The Night the Door Would Not Shut"]],
  death: [["The Night Death Had Cake", "Death's Night Off", "The Night Death Told a Joke"], ["The Night Death Checked His List", "The Night Nobody Used the Stairs"]],
  mouse: [["The Night I Had a Chair", "The Night of the Seventh Chair", "The Night I Was Invited"], ["The Night I Went Back Under", "The Night Everybody Was Careful"]],
  baby: [["The Night Nobody Dared Move", "The Night of the Dancing Spoon", "The Night the Spoon Was a Boat"], ["The Night Nobody Slept", "The Night of the Unhappy Baby"]],
};

interface Line { weight: number; about: string; text: string }

export function chronicle(n: NightRecord): Chronicle {
  const r = rng(n.seed ^ 0x6d6f7573);
  const seats = n.seats.map((s, i) => ({
    ...s, i, a: s.name, A: /^(Friend|Keeper)/.test(s.epithet) ? `${s.name}, ${s.epithet},` : s.epithet ? `${s.name} ${s.epithet}` : s.name,
    gave: n.gave[i].reduce((x, y) => x + y, 0), got: n.gave.reduce((x, row) => x + row[i], 0),
  }));
  const fed = (id: StrangerId) => (n.strangers.find((s) => s.id === id)?.fed ?? 0) > 0.99;
  // What people spill for him while he has a chair is not in anybody's count of drops.
  const seated = n.strangers.some((s) => s.id === "mouse"), treat = n.strangers.find((s) => s.id === "mouse")?.fed ?? 0, nearly = treat >= 0.25 && treat <= 0.99;
  const all = seats.map((s) => s.gave), mean = all.reduce((x, y) => x + y, 0) / seats.length || 1;
  const guests: Line[] = [], names: Line[] = [];
  const say = (weight: number, about: number, ...texts: string[]) => guests.push({ weight: weight + (seats[about].person ? 3 : 0) + r() * 2, about: String(about), text: pick(r, texts).replace(/,([.,])/g, "$1") });

  for (const s of seats) {
    const { A, a, i, gave, got, dropped } = s, best = Math.max(...n.gave[i].slice(0, 6)), b = seats[n.gave[i].indexOf(best)];
    if (gave === Math.max(...all) && gave >= 8) {
      if (dropped === 0 && !treat) say(6, i, `${A} gave away ${spoonfuls(gave)} and dropped none. I do not care for ${a}.`);
      else say(5, i, `${A} gave away ${spoonfuls(gave)}. A saint. Saints are hard on mice.`, `${A} fed somebody else ${times(gave)}, on purpose.`, `${A} gave away ${spoonfuls(gave)} and was seen to enjoy it.`);
      if (got < gave * 0.45) say(6, i, `${A} gave away ${spoonfuls(gave)} and got ${num(got)} back. Nobody did the sums but me.`);
      if (gave >= 24 && gave > mean * 1.45) names.push({ weight: 5, about: "", text: `The Night ${a} Fed Everyone` });
    }
    if (gave === 0) {
      say(7, i, `${A} fed nobody. ${a} had a lovely evening.`, `${A} fed nobody all night. I looked twice.`);
      names.push({ weight: 3, about: "", text: `The Night ${a} Watched` });
    } else if (gave <= 4 && gave < mean * 0.5) say(4, i, `${A} gave away ${spoonfuls(gave)}, and looked round each time to see who had noticed.`, `${A} fed somebody ${times(gave)}. It has come up in conversation since.`);
    if (dropped >= 4 && dropped === Math.max(...seats.map((q) => q.dropped))) say(8, i, `${A} dropped ${spoonfuls(dropped)}. ${a} is my favourite.`, `${A} dropped ${spoonfuls(dropped)} near me. I believe they were gifts.`, `${A} has hands like butter. Some of it was butter.`);
    if (best >= 7 && best > gave * 0.45) {
      say(5, i, `${A} fed ${b.a} ${times(best)}. Nobody else has said anything, so I am.`, `${A} fed ${b.a} ${times(best)}. ${b.a} says they are only friends.`);
      if (n.gave[b.i][i] >= 5) names.push({ weight: 2.5, about: "", text: `The Night of ${a} and ${b.a}` });
    }
    if (got === 0) say(7, i, `Nobody fed ${A}. Not once. I would have said something, but I am a mouse.`);
    else if (got <= 4 && n.spilled > got) say(6, i, `${A} was fed ${times(got)}. I was fed more than that, and I ${seated ? "am a mouse" : "was not invited"}.`);
    else if (got === Math.max(...seats.map((q) => q.got)) && got >= 12) say(3, i, `${A} was fed ${times(got)}. There was a queue.`, `${A} ate ${spoonfuls(got)} and gave thanks for some of them.`);
  }

  if (n.toast) {
    const [i, j, k] = n.toast, [one, two] = seats[i].person ? [seats[i], seats[j]] : [seats[j], seats[i]];
    say(5 + Math.min(4, k), one.i, `${one.a} and ${two.a} knocked their spoons together ${times(k)}. I took cover each time.`, `${one.a} and ${two.a} drank to each other ${times(k)}, with spoons. There was nothing in them. I checked.`, `${one.a} and ${two.a} said cheers ${times(k)}. Nothing fell. I was ready.`);
    if (k >= 5) names.push({ weight: 4, about: "", text: `The Night ${one.a} Toasted ${two.a}` });
  }

  const visits = n.strangers.filter((s) => s.id !== "sun").map((s) => ({ weight: (s.id === "moon" ? 0 : 3) + r() * 2, about: s.id, text: pick(r, s.id === "mouse" && nearly ? NEARLY.lines : (fed(s.id) ? FED : UNFED)[s.id]) }));
  for (const s of n.strangers) {
    const t = NIGHTS[s.id];
    if (t) names.push({ weight: s.id === "moon" ? 1 : fed(s.id) ? 3.4 : 3, about: s.id, text: pick(r, s.id === "mouse" && nearly ? NEARLY.titles : t[fed(s.id) ? 0 : 1]) });
  }
  const sun = n.strangers.find((s) => s.id === "sun")?.fed ?? 0;
  if (sun < 0.99) names.push({ weight: 3, about: "", text: sun > 0.5 ? "The Grey Morning" : "The Morning Without the Sun" });
  if (n.strangers.length && n.strangers.every((s) => s.fed > 0.99)) names.push({ weight: 4.5, about: "", text: "The Night Everybody Ate" });
  if (n.spilled >= 23) names.push({ weight: 5, about: "", text: "The Night of the Enormous Mouse" });
  if (n.spilled === 0 && !treat) names.push({ weight: 4, about: "", text: "The Night the Mouse Went Hungry" });

  const top = (list: Line[], count: number) => {
    const seen = new Set<string>();
    return list.sort((a, b) => b.weight - a.weight).filter((l) => !seen.has(l.about) && seen.add(l.about)).slice(0, count).map((l) => l.text);
  };
  const title = draw(r, names);
  // If the night is named after a visitor, the story has to mention them.
  for (const v of visits) if (v.about === title?.about) v.weight += 9;
  const people = top(guests, 2), lines = [...(people.length < 2 || r() < 0.4 ? [pick(r, seated ? SEATED : OPENERS)] : []), ...people, ...top(visits, 1)];
  lines.push(sun > 0.99 ? pick(r, FED.sun) : UNFED.sun[sun > 0.5 ? 0 : 1]);
  const S = Cap(spoonfuls(n.spilled));
  lines.push(
    n.spilled === 0 ? (treat ? "Nothing else fell all night. For once I did not mind." : "Nothing fell on the floor. I have never been so insulted.")
    : n.spilled < 5 && fed("mouse") ? `${S} more reached the floor. That is tomorrow's supper.`
    : n.spilled < 5 ? `${S} reached the floor. A light supper.`
    : n.spilled < 12 ? `${S} reached the floor. I have loosened my belt.`
    : n.spilled < 23 ? `${S} reached the floor. I no longer fit through my door.`
    : `${S} reached the floor. I am now the largest guest.`);
  return { title: title?.text ?? "The Longest Night", lines };
}

/** Pick one, more often the heavier ones. */
function draw(r: Rng, list: Line[]): Line | undefined {
  let at = r() * list.reduce((a, l) => a + l.weight ** 1.5, 0);
  return list.find((l) => (at -= l.weight ** 1.5) <= 0) ?? list[0];
}
