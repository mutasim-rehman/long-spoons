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

/** Some people get dizzy. If they have told their device so, nothing shakes, sweeps or assembles itself. */
export const calm = matchMedia("(prefers-reduced-motion: reduce)");

/** localStorage, for browsers that allow it. */
export const keep = {
  get(k: string): string | null {
    try { return localStorage.getItem(k); } catch { return null; }
  },
  set(k: string, v: string) {
    try { localStorage.setItem(k, v); } catch { /* private window */ }
  },
};

/** Notes to ourselves for after a reload. Read once, then forgotten. */
export const errand = {
  leave(v: unknown) {
    try { sessionStorage.setItem("errand", JSON.stringify(v)); } catch { /* private window */ }
  },
  fetch<T>(): T | null {
    try {
      const v = sessionStorage.getItem("errand");
      sessionStorage.removeItem("errand");
      return v ? (JSON.parse(v) as T) : null;
    } catch { return null; }
  },
};

let gone = 0;
/** A short message near the top of the screen. */
export function note(text: string, seconds = 3.2) {
  document.getElementById("note")?.remove();
  const el = h("div", { id: "note", role: "status" }, text);
  document.body.append(el);
  clearTimeout(gone);
  gone = window.setTimeout(() => el.remove(), seconds * 1000);
  return el;
}
