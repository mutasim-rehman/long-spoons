# 08. The night nobody could move

This is the worst mistake of the project, and it was live for about an hour.

**On the public site, no player's spoon had ever moved.** You saw your own spoon move,
because your browser draws that itself. Nobody else saw it. When you fed somebody, the
server said no, because as far as it knew your spoon was still lying on the table.

People could sit down together. They could not feed each other. In this game that means
there was no game.

## Why

Movements travel as six bytes, about eleven times a second. Newer versions of the hosting
platform wrap those bytes in a different kind of parcel. My code could not open the parcel
and threw an error.

I had written a line that ignores nonsense from strangers. It ignored the error too.

The fix is one line that asks for the old parcel. The safety net now catches bad text only,
and the server reports anything it does not recognise.

## Why my tests said it was fine

I had tested three people at one live table and written "everyone agrees on mouthfuls". They
did agree. Villagers were doing all the feeding.

I had tested that everybody saw the same thing. I had not tested that anybody could **do**
anything.

What caught it was playing one whole night on the live site. After 70 seconds the server sent
all three players home for falling asleep.

## What I changed about testing

- `scripts/guests.ts` connects people to the real server without browsers. It checks that
  each spoon is seen where its owner put it, and that people can feed people. It fails on the
  old server and passes on the new one.
- It can play a whole live night. The last one: 301 mouthfuls, 19 from each person to
  another person, one window shared by all three.
- The browser test now checks the same two things.

The same test on the live server, three people for 14 seconds:

| | Before | After |
| --- | --- | --- |
| Spoons seen in the right place | 14 of 69 looks | 69 of 69 looks |
| Mouthfuls the three of them gave | 0 | 9 |

**The lesson:** test the thing the game is about, on the server people use, before anything
else.
