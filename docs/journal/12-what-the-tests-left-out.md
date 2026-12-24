# 12. What the tests left out

I thought I was done. I only wanted to correct one sentence, and it led me to the worst faults
since [the night nobody could move](08-the-night-nobody-could-move.md).

![A small phone held sideways, before and after](img/12-sideways.jpg)

## The network that says no

In some offices, hotels and schools, web pages work but live connections are blocked. I tried four
such networks and three ways to sit down.

- **On half of them nobody ever ate.** The page flipped between "Finding your chair again…" and
  "There you are." for ever, and knocked on the server's door about twice a second. It said "There
  you are" when the line opened, not when there was a chair.
- **On the others the game told a lie.** "Your table is ready. Use the top button to invite
  people." There was no table, and no button.
- **On a slow one it looked broken.** Six seconds of black window, and not a word.

Now the villagers come at once and the words are true. The game looks for a lost chair with more
and more patience, and stops after a minute. The same will help on the day the free plan runs out.

## Half a second of nothing

While I traced that fault, I saw a gap of 450 milliseconds between the click on "Sit down" and
anything at all. The page was busy starting the band. Now it answers at once, the lights go out,
and the band starts in the dark.

## The strip

Then I squeezed the window into odd sizes, looking for a loop that never ends. At 640 by 120
pixels the page froze for good.

That is not an odd size. It is a phone held sideways, inside another app, with the keyboard open.
Somebody has tapped their name to change it. The table had got a negative height, and the game drew
the handle of a spoon in steps of negative length, for ever.

The same photos showed a blind spot. All my phones held sideways had been full screens. A real one
loses up to eighty pixels to the browser's own bars, and on a small one that left no table at all.

Low windows now have their own seating. The two guests furthest away sit beside the words and not
below them, so the table is twice as high. While you type, the picture stays as it is.

**The lesson:** I had tested the game, and not the things around it. The network, the keyboard and
the browser's own bars are part of it too.
