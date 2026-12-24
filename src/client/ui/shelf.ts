import { STRANGERS, type StrangerId } from "../../shared/strangers.ts";
import { C } from "../glass/palette.ts";
import { portrait } from "../glass/portrait.ts";
import { h, keep, note } from "./dom.ts";

/** In the order they usually turn up. */
const ALL: StrangerId[] = ["moon", "wolf", "ghost", "king", "wind", "death", "baby", "mouse", "sun"];
const GROUND: Record<StrangerId, string> = { moon: C.cobalt, wolf: C.wine, ghost: "#1a6a70", king: "#a85a10", wind: "#3a78b0", death: C.plum, baby: "#b04a78", mouse: "#8a5a2c", sun: "#b8501c" };
const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);

/** Every visitor you have helped to fill up, on this device, and how often. */
export const friends = {
  all(): Partial<Record<StrangerId, number>> {
    try {
      const kept = JSON.parse(keep.get("fed") ?? "{}") as Record<string, unknown>;
      return Object.fromEntries(ALL.filter((id) => Number(kept?.[id]) > 0).map((id) => [id, Math.floor(Number(kept[id]))]));
    } catch { return {}; }
  },
  /** Returns how many different visitors that makes, or 0 if you had fed this one before. */
  add(id: StrangerId): number {
    const fed = this.all(), first = !fed[id];
    fed[id] = (fed[id] ?? 0) + 1;
    keep.set("fed", JSON.stringify(fed));
    return first ? Object.keys(fed).length : 0;
  },
};

/** Their portraits, for the front door. The ones you have not met are only shapes in the dark. */
export function shelf(): HTMLElement | null {
  const fed = friends.all(), known = Object.keys(fed).length;
  if (!known) return null;
  return h("div", { class: "shelf", role: "group", "aria-label": `Visitors you have fed: ${known} of ${ALL.length}` }, ...ALL.map((id) => {
    const n = fed[id] ?? 0, about = n ? `${STRANGERS[id].name}. Fed ${times(n)}.` : id === "mouse" ? "Nobody has ever offered him a chair." : "Somebody you have not fed yet.";
    return h("button", { class: n ? "" : "dark", title: about, "aria-label": about, onclick: () => note(about) }, portrait(id, Math.round(38 * Math.min(3, Math.max(2, devicePixelRatio))), GROUND[id]));
  }));
}
