import { DurableObject } from "cloudflare:workers";

export interface Env {
  ASSETS: Fetcher;
  TABLE: DurableObjectNamespace<Table>;
}

/** One table in the dining room. For now it only repeats what it hears. */
export class Table extends DurableObject<Env> {
  override async fetch(): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair();
    server.accept();
    server.addEventListener("message", (e) => server.send(e.data as string));
    return new Response(null, { status: 101, webSocket: client });
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/api/echo") {
      return env.TABLE.get(env.TABLE.idFromName("echo")).fetch(req);
    }
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
