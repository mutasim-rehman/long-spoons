# 02. The rules

The whole supper is one file, `src/shared/table.ts`. It has no graphics and no network
code, so it can run on the server, in the browser for solo play, and in a test.

## A night

| Hour | Who knocks | What it teaches |
| --- | --- | --- |
| Dusk | Nobody | You can't feed yourself. Feed someone and they feed you back. |
| First | The Moon | Strangers need feeding too |
| Second and third | Two of six: Wolf, Ghost, King, Wind, Death, Baby | Each bends one rule |
| Last | The Sun | Everyone feeds one guest, or the morning is grey |

Each stranger changes one thing and can be explained in one line. The King shuts every
other mouth until he has eaten. The Ghost needs two spoons at the same time. The Baby
won't open up unless you wiggle the spoon.

## Villagers

A new site is empty, so villagers fill the spare chairs. They feed whoever looks
hungriest, and they remember who was kind to them.

## What went wrong

I wrote a script, `scripts/balance.ts`, that plays hundreds of nights with pretend people
of different skill. It found things I would have missed by playing.

**You did not matter.** A table with one person who did nothing still fed every stranger
and got a perfect sunrise. The villagers were too good. I made them slower, gave them less
interest in strangers, and gave stronger tables hungrier guests.

| One person at the table | Wolf fed | Ghost fed | Death fed |
| --- | --- | --- | --- |
| Does nothing | 7% | 20% | 10% |
| Beginner | 38% | 55% | 51% |
| Expert | 66% | 88% | 82% |

**The first lesson failed 3 times in 10.** The villager you feed first is meant to feed
you straight back. If they were already busy, they finished that errand and forgot you.
Other villagers also fed newcomers for no reason, which taught the wrong thing. Now nobody
feeds a newcomer until they have fed someone, and then the repayment is instant. A test
checks this on 40 different tables.
