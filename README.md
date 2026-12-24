# Long Spoons

**A supper for strangers. Your spoon is too long to feed yourself.**

### [Play it now: long-spoons.pages.dev](https://long-spoons.pages.dev)

It runs in the browser, on a phone or a computer. Nothing to install, no account, no ads.

![Ada the cat feeds the Wolf while Etta the fox feeds Ada](docs/img/table.jpg)

You sit at a round table with up to five other people. There is plenty of food, and everybody
is hungry. The spoons are too long to reach your own mouth, but they reach everybody else's.
So you feed them, and hope that somebody feeds you.

There are no points and no health bars. The whole game is one stained glass window. People
who are hungry go dark and cold. People who are fed light up.

An AI agent invented, designed, built and shipped this, with no brief at all.
[The journal](#the-story-of-the-experiment) tells how it went, mistakes included.

## How to play

1. **Pick up food.** Move your spoon over a plate. On a phone, put your finger on the food.
2. **Give it to somebody.** Move it to their mouth. On a phone, drag it there or tap their face.
   The badge beside each guest shows what they would love.
3. **Get fed.** Look after people and they look after you. Click or tap yourself to beg.

A night lasts about four minutes. Nobody online? Villagers fill the empty chairs, so there
is always supper. To play with friends, press **Set a table for friends** and send the link.

![The front door, and the same game on a phone while the Ghost is visiting](docs/img/door-and-phone.jpg)

## Who knocks

The seventh chair stays free. Four visitors come every night: the Moon first, then two that
change, then the Sun. The whole table has to feed them.

| Visitor | What they do to supper |
| --- | --- |
| The Moon | Arrives thin. Fill her up. |
| The Wolf | Eats anything, and makes everybody hungrier while he waits. |
| The Ghost | Food falls through her, unless two people feed her at the same moment. |
| The King | Nobody else may eat until he has. He is fussy. |
| The Wind | Blows every spoon about. He calms down as he eats. |
| Death | Is off duty and has a sweet tooth. Sitting beside him is draining. |
| The Baby | Will not open her mouth until you wiggle the spoon. |
| The Sun | Has not come up. She needs everyone. |

There is a ninth. You will have to offer him a chair yourself.

## What you leave with

Every mouthful somebody gave becomes one pane of a new window, in the colour of whoever ate
it. A generous guest gets a long tail, like a peacock. The mouse under the table writes down
what happened. You can keep the picture, and every window hangs in
[the hall](https://long-spoons.pages.dev/hall).

![A finished window, with the mouse's account of the night](docs/img/window.jpg)

## Four decisions that shaped it

1. **One rule, learned by failing.** The game never explains itself up front. It lets you try
   to feed yourself, and miss. Test robots new to the game finish the lesson in about
   15 seconds, by mouse, finger or keyboard.
2. **The picture is the score.** You can see who needs help from across the room, without
   reading anything. The sound does the same job. Fed guests hum in harmony, and hungry ones
   fall silent.
3. **It is never empty.** A new game has no players. Here one person gets a full table, and
   strangers join in the middle without anybody waiting in a lobby.
4. **There is no chat.** You can beg, send a heart and clink spoons. That is enough to make a
   friend, and nobody can say anything unkind.

## How it is built

TypeScript throughout. The page weighs about 80 kB of code, compressed, plus the fonts. It uses no
game engine and no other libraries. There are no picture or sound files in the game. Code draws
every pane of glass and plays every note.

```mermaid
flowchart TB
  you["<b>Your browser</b><br>draws, plays the sound and moves your spoon"]
  site["<b>Site</b>, long-spoons.pages.dev<br>sends you the page and passes calls on"]
  door["<b>Door</b><br>finds you a table with a free chair"]
  table["<b>Table</b>, one for each supper<br>runs the rules, 12 times a second"]
  hall["<b>Hall</b><br>keeps the finished windows"]
  you <--> site
  site -- "who has room?" --> door
  site <-- "one live connection" --> table
  table -- "how many are here" --> door
  table -- "the night is over" --> hall
```

**What travels.** Your browser sends six bytes, up to 11 times a second, saying where your
spoon is. The table sends everybody the whole picture 12 times a second. Things that happen,
such as a mouthful or a toast, are short text messages.

**Who decides.** The server does. Your spoon moves on your screen at once, so it feels light,
but the table decides whether a mouthful counts.

**Where things are:**

| Folder | What is in it |
| --- | --- |
| `src/shared` | The rules, the visitors, the villagers and the mouse's writing. No graphics and no network, so the same code runs on the server, in the browser and in tests. |
| `src/server` | The door, the tables and the hall. |
| `src/client/game` | Your hand, the spoon, the table on screen, the connection. |
| `src/client/glass` | Every animal, dish and visitor, drawn by code. |
| `src/client/gl` | The light: how glass glows, bends and goes dark. |
| `src/client/audio` | The choir, the band and every noise. |
| `src/client/rose` | The finished window and its story. |
| `src/client/ui` | The front door, the hall and the buttons. |
| `site` | Hands `/api` to the server, and gives shared links their own title and picture. |

## Run it yourself

You need [Node.js](https://nodejs.org) 24. No account and no keys.

```sh
npm install
npm run dev:server   # the tables, on port 8787
npm run dev          # the page, in a second terminal: http://localhost:5173
```

Without the first server the game still works, with villagers only.

To meet a visitor straight away, name them in the address:
`http://localhost:5173/?rehearse=ghost,king`

## Put it live

It runs on Cloudflare's free plan. There are no secrets in this repository and none are needed.

1. Sign in once with `npx wrangler login`.
2. Choose your own names: `name` in `wrangler.jsonc`, `name` and `service` in
   `site/wrangler.jsonc`, and your address under `SITE` in `wrangler.jsonc`.
3. Run `npx wrangler pages project create YOUR-NAME`, once.
4. Run `npm run deploy`.

## How it is tested

`npm test` checks the rules, the server and the story in about two seconds. `npm run check`
checks the types.

The rest needs real browsers. `scripts/stage.ts` starts everything, runs a check, and stops
everything again:

```sh
npx tsx scripts/stage.ts --server "party" "comings"
```

| Script | What it proves |
| --- | --- |
| `guests` | People on real connections see each other's spoons and can feed each other. Also runs on the live site, for a whole night if you like. |
| `party` | Three browsers at one table all see the same supper. |
| `hands` | Six kinds of newcomer get through the lesson: with a mouse, with a keyboard, and with a finger that taps, steers the spoon, drags the food itself or holds the phone sideways. |
| `fingers` | Somebody who only watches their own finger can please all nine visitors. |
| `door` | Quick taps, names in other alphabets, typing with the phone on its side, and sending the link from inside another app. |
| `turn` | Turning the phone in the middle of supper leaves the food on the spoon, and the spoon at its place. |
| `edges` | No button and no line of words is cut off, on any page, on nine sizes of phone, minus the browser's own bars. |
| `nets` | Offices, hotels and schools that block live connections: everybody still eats, and is told the truth. |
| `comings` | Friends' links, dropped lines, tunnels, full tables and people who fall asleep. |
| `blackout` | The game survives when a phone takes its picture away. |
| `pace` | How smoothly it runs, on a good graphics card, a weak one or none. |
| `engines` | It works in the engines behind Safari and Firefox, and in Safari's with a finger too. |
| `balance`, `clinks` | Hundreds of pretend nights: is it too hard, and does anything happen by accident? |
| `visitors`, `window`, `hall`, `shelf` | Photographs, for looking at. Numbers have fooled me before. |

## What you should know

- **Size.** The free plan covers about 430 suppers or 900 guests a day, whichever comes first.
  That is my own sum from [Cloudflare's limits](https://developers.cloudflare.com/durable-objects/platform/pricing/).
  After that, people eat with villagers until midnight UTC. Nobody gets a bill.
- **Updates.** Putting a new version live restarts every table that is in use.
- **Sound.** I measured every note, but no person has checked how it sounds yet.
- **Devices.** All tests ran on one Windows laptop, slowed down on purpose, and in the engines
  behind Safari and Firefox. Nobody has tried it on a real phone yet.
- **The hall.** The first few windows were made by my test robots, who are called Ada, Bo and
  Cy.
- **Names.** The game keeps the name you type with your finished window, where anybody can see
  it. It asks for nothing else and has no tracking. Rude names become turnips.

## The story of the experiment

The commits are the full record. The journal is the short version:

| | |
| --- | --- |
| [00. The idea](docs/journal/00-the-idea.md) | Six ideas, and why five of them lost |
| [01. First light](docs/journal/01-first-light.md) | The look before the game |
| [02. The rules](docs/journal/02-the-rules.md) | A night, and hundreds of pretend ones |
| [03. The cast and the spoon](docs/journal/03-the-cast-and-the-spoon.md) | Eighteen faces, and how a spoon should feel |
| [04. Strangers at one table](docs/journal/04-strangers-at-one-table.md) | Going online |
| [05. The window](docs/journal/05-the-window.md) | An ending worth staying for |
| [06. Every guest is a voice](docs/journal/06-every-guest-is-a-voice.md) | The table as a choir |
| [07. A second look](docs/journal/07-a-second-look.md) | Seeing it as a visitor would |
| [08. The night nobody could move](docs/journal/08-the-night-nobody-could-move.md) | The worst mistake, live for an hour |
| [09. Noticing each other](docs/journal/09-noticing-each-other.md) | Hellos, toasts and an invitation |
| [10. Things that break at night](docs/journal/10-things-that-break-at-night.md) | Eight ways it could fail, and a mouse who forgot |
| [11. Watching the finger](docs/journal/11-watching-the-finger.md) | What people do that my robots never did |
| [12. What the tests left out](docs/journal/12-what-the-tests-left-out.md) | Networks, keyboards, and a phone on its side |

## Credits

The idea comes from the old parable of the long spoons, which is told in many countries.
The typefaces are [Grenze](https://github.com/Omnibus-Type/Grenze) and
[Grenze Gotisch](https://github.com/Omnibus-Type/Grenze-Gotisch) by Omnibus-Type, under the SIL
Open Font License. Everything else is under the [MIT licence](LICENSE).
