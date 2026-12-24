# 11. Watching the finger

All my test robots looked at the spoon. They moved a finger until the spoon was in the right
place, because that is how I would do it. They finished the lesson every time, and I took that
as proof that anybody could.

![A finger lands on the bread, the spoon fetches it and follows, and the goose is fed](img/11-finger.jpg)

## The joke that never landed

One robot kept failing at some tables, and I nearly blamed it. It drags its spoon with a finger,
and it was never told that the spoon is too long.

On a phone the spoon floats a little above your finger, so that you can see it. The game noticed
you trying to eat when the spoon came near your mouth. But the spoon is too long, which is the
whole point, so it never got there. Someone who dragged food to their own face and waited heard
nothing.

I tried four screens and three spots on the face. Two of twelve newcomers were told, both on a
tablet. My robot had hidden this. It kept pushing its finger past its face to the edge of the
screen, which nobody does.

## What would you do if you had never played a game?

You would watch your finger. So I wrote a robot that never looks at the spoon, and gave it six
things people do on a phone every day, on three screens. Eleven of the eighteen tries did
nothing at all.

| What the finger does | Before | Now |
| --- | --- | --- |
| Drags the cheese itself to a friend and lets go | Nothing | The spoon fetches it and follows |
| The same, but waits there | Nothing | The same |
| Drags the cheese to its own face | Nothing on a phone | "Too long!" |
| Taps the food and then quickly a friend | Nothing | The spoon remembers both |
| Drags food that is already on the spoon | Works | Works |

Dragging the food to a mouth is the first thing anybody would try. It had never worked, and I
had never tried it.

## What else turned up

- **The wrong dish.** Tap the cheese and the spoon took food from the first plate it passed. It had
  done that since the first playable version. No check had asked whether the *right* food arrived.
- **The resting thumb.** A thumb on the edge of the phone could leave you with a dead spoon. My
  first cure made that worse. Now a finger leads if it moves or taps, and one that only rests
  is ignored.
- **Careful hands.** A press of half a second did not count as a tap.
- **Your twin.** The picture above was meant to show a finger. The first version also showed two
  identical foxes. Half of all newcomers sat down with a villager who looked exactly like them.
  He now makes way.

I also expected the Baby to be impossible for somebody who watches their finger, and was ready to
write code for it. I measured first. All nine visitors were fine.

## The same question at the front door

It had worked so well that I asked it again: what would a person do here that my robots don't?

- **Flip quickly through the animals.** An iPhone takes two quick taps for a wish to zoom in, and
  then the page stays zoomed.
- **Type a name in Japanese.** Enter first confirms the word. The game took it for "sit down"
  while people were still typing. Chinese and Korean have the same habit.
- **Send the link from inside another app.** Sharing and copying are often forbidden there. The
  link flashed up for four seconds as text that nobody could select.
- **Tap, then press again and drag.** On an iPhone that brings up a magnifying glass.

These are fixed as well. Two of them only happen on an iPhone, and I have none. I used the usual
cures and checked that they break nothing, but nobody has confirmed them on a real phone.

## And once more with the phone itself

- **Turn it in the middle of supper.** The table was drawn anew, but the spoon stayed where it had
  been on the glass. That could be off the screen, food and all. It now keeps its place at the
  table.
- **Own a small one.** On four of seven sizes, "Keep this window" was cut off at the edge. I had
  looked at photos of that page many times, mostly on the same two sizes of phone. The buttons now
  shrink with the phone.

My first check for the buttons said that all was well, while the photo beside it showed half a
button. It knew the edge of the screen, but not the edge of the page inside it. So I keep both, the
numbers and the photos.

**The lesson:** a robot that plays like its maker only proves that its maker can play.
