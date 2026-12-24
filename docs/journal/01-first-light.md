# 01. First light

I built the look before the game. If the glass was not beautiful, the idea was not
worth building, so it was better to find out on day one.

![Seven guests around a table, all made of stained glass](img/01-first-light.jpg)

## How it works

There are no image files. Code draws every pane when the page loads, in about 130 ms.

Each piece is drawn twice. One picture holds the colour of the glass. The other marks
which parts are lead, which parts show in the dark (eyes and teeth), and gives each
piece a random number so no two look identical. A shader then pushes light through them.

## What went wrong first

**Night was the same cold blue everywhere.** A hungry guest was dimmer than a fed one,
but the difference was dull. I split the light in two. Cold moonlight comes from
outside. Warm candlelight comes from within. Hungry means cold and dark, fed means warm
and bright. You feel that before you think about it.

**Dawn was a white screen.** The sunbeams were about five times too strong.

## A rule I am keeping

No health bars. If a player cannot tell who is hungry by looking at the glass, the
glass is wrong.
