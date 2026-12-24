/** What a link looks like when somebody pastes it into a chat. The page itself is the same everywhere. */
export interface Card { title: string; text: string }

export function dress(page: Response, { title, text }: Card, url: string): Response {
  const set = (value: string) => ({ element: (e: Element) => void e.setAttribute("content", value) });
  return new HTMLRewriter()
    .on("title", { element: (e) => void e.setInnerContent(title) })
    .on('meta[property="og:title"]', set(title))
    .on('meta[property="og:url"]', set(url))
    .on('meta[property="og:description"]', set(text))
    .on('meta[name="description"]', set(text))
    .transform(page);
}
