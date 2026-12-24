/** Longest name that fits on a scroll. */
export const NAME = 14;

const flip = (list: string) => list.split("|").map((w) => [...w].reverse().join(""));
// Written backwards so nobody has to read a page of slurs to work on this file.
const ANYWHERE = flip("kcuf|tnuc|hctib|reggin|aggin|toggaf|eromohw|erohw|reltih|daehkcid|yssup|sinep|anigav|tuls|dratsab|elosni|elihpodep|tsipar|epar uoy|delohssa|elohssa|ylf nev");
/** Rude alone, but found inside real names such as Nazir, Siriporn, Harshit and Cassandra. */
const ALONE = new Set(flip("tihs|gaf|epar|izan|kcoc|nrop|knihc|cips|odep|muc|tit|stit|ssa|sua|kkk"));
const FALSE_ALARM = /scunthorpe/g;
const LOOKS: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "@": "a", $: "s", "!": "i", "|": "i", "+": "t" };

export function rude(name: string): boolean {
  const plain = name.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g, "").replace(/[0-9@$!|+]/g, (c) => LOOKS[c] ?? c);
  const words = plain.split(/[^a-z]+/);
  const letters = plain.replace(/[^a-z]/g, ""), run = letters.replace(/(.)\1{2,}/g, "$1$1").replace(FALSE_ALARM, "");
  // Stretching a word out does not hide it.
  const short = letters.replace(/(.)\1{2,}/g, "$1");
  // "bullshit" is rude and "Harshit" is a name. What comes before it tells them apart.
  if (/(^|[^kriaou])shit/.test(run)) return true;
  return ANYWHERE.some((w) => run.includes(w) || (short !== run && short.replace(FALSE_ALARM, "").includes(w))) || ALONE.has(run) || words.some((w) => ALONE.has(w));
}

/** Tidy a name someone typed: printable, short, and fit for a dinner table. */
export function clean(name: unknown, max = NAME): string {
  const s = String(name ?? "").replace(/[\p{C}\p{Zl}\p{Zp}<>]/gu, "").replace(/\s+/g, " ").trim();
  const cut = [...s].slice(0, max).join("").trim();
  if (!cut) return max === NAME ? "Nobody" : "";
  return rude(cut) ? "Turnip" : cut;
}
