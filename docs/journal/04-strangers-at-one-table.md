# 04. Strangers at one table

The same rules file now runs on a server, twelve times a second, one copy per table.

- **The door** shows you to the busiest table with a free chair.
- **The table** runs the supper. It sleeps when nobody is there, which keeps it free.
- **The hall** keeps every finished night.

If a phone loses its connection, the game quietly gets the same chair back.

`scripts/party.ts` opens three real browsers, sits them at one table and checks that they
all see the same supper: same names, same count of mouthfuls, everyone in their own chair.

> **Correction, added later.** That check passed, and the live game was still broken. Nobody
> could feed anybody. See [entry 08](08-the-night-nobody-could-move.md).

## Three wrong turns with the address

**The first address did not always load.** The game was live on `workers.dev`, and simple
checks said it was fine. Chrome disagreed. I opened it 28 times each way, under the same load.

| Address | Loaded |
| --- | --- |
| `workers.dev` | 22 of 28 |
| `pages.dev` | 28 of 28 |
| `github.io` | 28 of 28 |

One visitor in five would have seen an error page. So the front door moved to
`long-spoons.pages.dev`, and it passes live play to the game server behind it.

**The command to create the new address made the wrong thing.** It put a second, empty copy
of the game server on the address I was leaving. I removed that copy and set the site up properly.

**I tested the wrong way first.** A quick check with `curl` passed 16 times out of 16 while
real browsers were failing. Test with what people use.
