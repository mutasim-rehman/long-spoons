# 03. The cast, and how the spoon feels

## Eighteen faces

Ten guests you can be, and eight strangers who may knock.

![The eight strangers in the last chair: Moon, Wolf, Ghost, King, Wind, Death, Baby, Sun](img/03-strangers.jpg)

Each face is drawn by code: head, jaw, pupils and eyelids are separate pieces so they can
chew, blink and look at food as it goes past.

Waiting for luck to send the baby was a bad way to check the baby. So the game has a
rehearsal switch. Add `?rehearse=wolf,sun` to the address and those two will visit.

## The spoon

The spoon is the whole game, so it needs weight. Its tip chases your hand like a ball on a
spring, and food slides about in the bowl. Move smoothly and it stays. Jerk and it falls.

I can't hold a mouse. So `scripts/feel.ts` moves the spoon along the curves that real arms
make, at different speeds, and reports what falls off.

| Crossing the table in | Bread, honey, pie | Egg, soup, cherries |
| --- | --- | --- |
| 0.9 seconds or slower | Safe | Safe |
| 0.7 seconds or faster | Safe | Falls |

**What went wrong.** The first version never spilled anything. It was safe and it was
boring. I loosened it twice.

## The lesson

![Three moments from the first minute: hungry, too long, fed](img/04-lesson.jpg)

There is no tutorial screen. You start hungry. You pick up food. You try to eat it, and the
spoon is too long. So you feed somebody else, and they feed you straight back. It takes
about 25 seconds, and by the end you know the whole game.
