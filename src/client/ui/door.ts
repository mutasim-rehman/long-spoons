import { NAME } from "../../shared/names.ts";
import { artOf, GUEST_IDS } from "../glass/guests.ts";
import { h, keep } from "./dom.ts";
import { shelf } from "./shelf.ts";

/** For people who would rather not think of a name. All from the spice shelf, so nobody is mistaken for a villager. */
const NAMES = ["Basil", "Clove", "Sorrel", "Nutmeg", "Juniper", "Saffron", "Fennel", "Quince", "Caraway", "Ginger", "Bramble", "Tansy", "Borage", "Damson", "Anise", "Medlar", "Dill", "Sumac"];
const any = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

export interface Me { name: string; guest: string }

/** Who you are tonight. Remembered for next time. */
export function recall(): Me {
  const guest = keep.get("guest");
  return { name: keep.get("name") || any(NAMES), guest: guest && GUEST_IDS.includes(guest) ? guest : any(GUEST_IDS) };
}

/** The front door: one rule, who you are, and a way in. */
export class Door {
  private readonly el: HTMLElement;
  private readonly crowd = h("p", { class: "crowd" });
  private readonly kind = h("b");
  private readonly buttons: HTMLButtonElement[] = [];

  constructor(readonly me: Me, private readonly o: { invited: boolean; change(me: Me): void; sit(friends: boolean): void; hall(): void }) {
    const field = h("input", {
      value: me.name, maxLength: NAME, "aria-label": "Your name", autocomplete: "off", spellcheck: false, enterKeyHint: "go",
      oninput: () => { me.name = field.value.trim() || "Nobody"; o.change(me); },
      onfocus: () => field.select(),
      // In Japanese, Chinese and Korean, Enter first confirms a word. Safari says so only by the number 229.
      onkeydown: (e: KeyboardEvent) => { if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) this.go(false); },
      // An iPhone can leave the page shifted when its keyboard goes away.
      onblur: () => scrollTo(0, 0),
    });
    field.setAttribute("autocorrect", "off");
    const turn = (d: number) => {
      me.guest = GUEST_IDS[(GUEST_IDS.indexOf(me.guest) + d + GUEST_IDS.length) % GUEST_IDS.length];
      this.label();
      o.change(me);
    };
    const sit = h("button", { class: "pane", onclick: () => this.go(false) }, o.invited ? "Join the table" : "Sit down");
    const host = h("button", { class: "pane blue small", onclick: () => this.go(true) }, "Set a table for friends");
    this.buttons = [sit, host];
    this.el = h("main", { id: "door" },
      h("h1", { class: "sr", hidden: true }, "Long Spoons"),
      h("div", { class: "card" },
        h("p", { class: "rule" }, "Your spoon is too long to feed yourself."),
        h("div", { class: "me" }, "I'm", field, h("span", { class: "pick" },
          h("button", { "aria-label": "Previous guest", onclick: () => turn(-1) }, "‹"), this.kind, h("button", { "aria-label": "Next guest", onclick: () => turn(1) }, "›"))),
        h("div", { class: "go" }, sit, !o.invited && host),
        shelf(),
        this.crowd));
    this.label();
  }
  private label() {
    const a = artOf(this.me.guest);
    this.kind.textContent = `${a.article} ${a.name.toLowerCase()}`;
  }
  private go(friends: boolean) {
    for (const b of this.buttons) b.disabled = true;
    keep.set("name", this.me.name);
    keep.set("guest", this.me.guest);
    this.o.sit(friends);
  }
  open(parent: HTMLElement) {
    parent.append(this.el);
  }
  /** How many people are eating now, and how many nights have ended. */
  tell(eating: number, windows: number) {
    const link = h("a", { href: "/hall", onclick: (e: Event) => { e.preventDefault(); this.o.hall(); } }, windows > 1 ? `the hall of ${windows.toLocaleString()} windows` : "the hall of windows");
    const now = eating > 1 ? `${eating} people are at supper. ` : eating ? "Somebody is at supper. " : "";
    this.crowd.replaceChildren(...(now ? [h("span", { class: "now" }, now)] : []), h("span", { class: "see" }, "See ", link, "."));
  }
  close() {
    this.el.remove();
  }
}
