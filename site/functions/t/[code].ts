import { dress } from "../card.ts";

/** An invitation to somebody's table. */
export const onRequest: PagesFunction = async ({ request, next }) => {
  const page = await next();
  if (!page.headers.get("content-type")?.includes("text/html")) return page;
  return dress(page, { title: "Come to supper. There is a chair for you.", text: "Your spoon is too long to feed yourself, so we will have to feed each other. Nothing to install." }, request.url);
};
