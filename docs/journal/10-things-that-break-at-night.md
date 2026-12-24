# 10. Things that break at night

The last stretch had no new ideas in it. I looked for ways the game could fail, and found
eight. None of them had shown itself in an ordinary supper on my own computer.

| What went wrong | Who would have met it | Now |
| --- | --- | --- |
| One error while painting stopped the game for good | Anybody short of graphics memory | The next frame is asked for before this one is drawn |
| A dropped line gave your chair away at once | Every phone in a tunnel | The chair waits nine seconds, and nobody else notices |
| A line that died silently froze the page | The same phones | The page notices after four seconds and finds your chair |
| People who had walked away kept their chair | Everybody waiting for a chair | Only a spoon that travels counts as awake |
| The shared sheet of pictures overflowed | Large, sharp screens | A taller sheet, and smaller pictures if that fills up too |
| The slower the machine, the longer it waited for help: 16 seconds at worst | Old laptops | Help comes within seconds, in two or three big steps |
| Phones saving their battery got a blurred picture for nothing | Phones in low power mode | If a softer picture does not help, the sharp one comes back |
| "Keep this window" sat below the edge of the screen | Small laptop windows | The buttons stay, the words scroll |

## The sleeper who never slept

If you stop moving for 70 seconds, a villager takes your chair. I found that some people never
fell asleep, and I had to fix it twice.

The plates turn, so a resting spoon keeps filling up. A hungry hand trembles. A villager can
bump into your spoon. All of that counted as a sign of life. I fixed it, tested it, and the
test passed.

The next time I ran the same test, it failed. A spoon can come to rest between a plate and a
neighbour's mouth. It fills itself, feeds the neighbour and fills itself again. Somebody who
had gone to bed was still helping out at supper.

The first run had passed because the spoon happened to be lying somewhere else.

## How slow can it go?

I had only ever measured the game on a good graphics card. `scripts/pace.ts` can now make
things worse on purpose:

| Machine | Frames a second |
| --- | --- |
| This laptop's good graphics card | 144 |
| Its weak built-in graphics | 144 |
| The weak graphics and a processor six times slower | 115 to 127 |
| No graphics card at all | 4 before, 21 now |

144 is as fast as the screen goes. 21 is not smooth, but a robot fed 19 mouthfuls at that
speed and spilled none.

## The mouse who forgot

The last live night passed every check. Then I read its story.

Three guests had spilled food for the mouse nine times, on purpose. He wrote: "They gave me
a chair, and then they were careful. Nothing fell on the floor. I have never been so
insulted."

What people spill for him is left out of everybody's count, so he thought that nothing had
fallen. On a night like that, a dozen of his lines could be wrong. Now a test reads 960 of his
accounts and looks for all twelve.

**The lesson:** tests say that a story exists. Somebody still has to read it.

## What I still don't know

- **What it sounds like.** I measured every sound and heard none of them. No person has
  checked the music.
- **Sound on a real iPhone.** The game runs in the engine behind Safari, but the version I can
  run has no sound in it.
- **A real old phone.** Slowing down a laptop is a good guess, not proof.
