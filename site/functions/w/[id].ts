import { chronicle } from "../../../src/shared/chronicle.ts";
import type { NightRecord } from "../../../src/shared/protocol.ts";
import { dress } from "../card.ts";

/** A finished window. Its preview tells the story of that night. */
export const onRequest: PagesFunction<{ PLAY: Fetcher }> = async ({ request, env, params, next }) => {
  const page = await next(), id = String(params.id);
  if (!/^[a-z0-9]{6,12}$/.test(id) || !page.headers.get("content-type")?.includes("text/html")) return page;
  try {
    const kept = await env.PLAY.fetch(new URL(`/api/window/${id}`, request.url));
    if (!kept.ok) return page;
    const { title, lines } = chronicle((await kept.json()) as NightRecord);
    return dress(page, { title: `${title} · Long Spoons`, text: lines.join(" ") }, request.url);
  } catch {
    return page;
  }
};
