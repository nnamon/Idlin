# 0046: Citizens held up with a walk left count towards a tile's two

Date: 2026-11-29. Decided on #472, open to veto. After 0044, citizens with no
walk left stood at most two to a tile, but those held up with a walk left,
most of them behind a monster on their next tile, still waited together, up
to 17 on one ground tile in cycle.test.ts's 150 crowd over city seeds 1 to
22.

| Decision                                                                                                                                                                                                                                                                                           | Rejected                                                                                                                      | Why                                                                                                                                                                                                                                                                   |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A citizen held up with a walk left (not mid-step, `blocked` above 0) counts as waiting on its tile, as one standing still does. A walker does not step onto a tile where two wait if it could not walk on from there, looking up to 8 full tiles ahead, so a held crowd queues back two to a tile. | Looking one tile ahead only.                                                                                                  | In a corridor the walker at the back stepped onto the last full tile, was held there as a third and stepped back, again and again.                                                                                                                                    |
| A crowd that walks in step reaches the tile in front of the monster on one tick. The third held up there, in update order, walks to the nearest tile with room no more than 3 steps off, round monsters, and its walk comes back the same way and goes on.                                         | Sending it to the nearest tile with room anywhere, as a citizen with no walk left goes (tried on #472).                       | Walkers that went far aside lost the ticks to come back: 869 stripped at margin 0 over seeds 1 to 22, where main stripped 776. Within 3 steps the branch strips 4,624 over seeds 1 to 132, where main strips 4,632.                                                   |
| The walk made way with keeps going after the trip aside.                                                                                                                                                                                                                                           | Ending the walk on the tile made way to, so the program decides again there.                                                  | Over seeds 1 to 132 at margin 0 that stripped 4,646, and at the default margin it stripped 1 over seeds 1 to 200. On seed 3 it also walked a crowd into a pocket where monsters shut three in on one tile.                                                            |
| One held back by a queue, or by others held up with a walk left, does not count as `stalled` when it gives the walk up. Only 0044's case does: two standing still on the next tile, and a monster beyond or the walk's end there.                                                                  | Counting every walker held back by citizens as stalled.                                                                       | These wait on a monster as the ones at the front do, and a stalled walk goes round however far.                                                                                                                                                                       |
| A citizen with an enemy's blow about to land on its own tile is never held back by waiting citizens.                                                                                                                                                                                               | Having `step_clear` pass over tiles where two held walkers wait; letting the citizen on only when its walk ends on that tile. | Held back, a `step_clear` stood in the blow for 10 ticks. Passing over the tile left it in the blow when that tile was its only way out. Letting it on only at a walk's end stripped 8,043 at margin 0 over seeds 1 to 132, against 8,046, so the simpler rule stays. |

Over the same runs as #472 (the 150 crowd through two landings, seeds 1 to 22
at the default margin and at margin 0, 1 to 11 at margin 30 and with
`stance fight`), the most citizens on one ground tile not mid-step went from
14 to 18 by margin to 6 to 7, and the tile-ticks with five or more from 9,863
to 102. Crowds that monsters shut in with no room within 3 steps still wait
together, as 0044 leaves them.

The strip counts in the table above, other than the last row's, were taken
before dens let their packs out in any pocket at their level (0045), which
strips more at margin 0. Measured again after it, over seeds 1 to 132 at
margin 0: main strips 8,033, this change without the blow rule 8,158, and
with it 8,046. A seed moves by about 15 between versions, so the sum moves
by about 170 by chance, and these three are level. At the default margin
nobody is stripped over seeds 1 to 44.

[0048](0048-counting-the-step-under-way.md) narrows the blow rule: a citizen
with a blow coming is still held back from a full tile where its walk ends
or a monster stands on the step after it, and no walk ends on a tile where
two held walkers wait.
