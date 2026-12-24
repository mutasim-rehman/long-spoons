type Child = Node | string | false | null | undefined;
type Props = Record<string, unknown>;

/** Make an element. `on…` props are listeners, the rest are attributes or properties. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v as EventListener);
    else if (k === "class") el.className = String(v);
    else if (k in el && k !== "list") (el as unknown as Props)[k] = v;
    else if (v !== false && v != null) el.setAttribute(k, String(v));
  }
  for (const c of kids) if (c) el.append(c);
  return el;
}
export function svg(paths: string): SVGSVGElement {
  const t = document.createElement("template");
  t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
  return t.content.firstElementChild as SVGSVGElement;
}

/** localStorage, for browsers that allow it. */
export const keep = {
  get(k: string): string | null {
    try { return localStorage.getItem(k); } catch { return null; }
  },
  set(k: string, v: string) {
    try { localStorage.setItem(k, v); } catch { /* private window */ }
  },
};

let gone = 0;
/** A short message near the bottom of the screen. */
export function note(text: string, seconds = 3.2) {
  document.getElementById("note")?.remove();
  document.body.append(h("div", { id: "note", role: "status" }, text));
  clearTimeout(gone);
  gone = window.setTimeout(() => document.getElementById("note")?.remove(), seconds * 1000);
}
