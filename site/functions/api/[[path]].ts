/** Everything under /api belongs to the game server. Pass it on, live connections included. */
export const onRequest: PagesFunction<{ PLAY: Fetcher }> = ({ request, env }) => env.PLAY.fetch(request);
