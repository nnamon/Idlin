# 0048: A citizen counts where it stops before its step there is done

Date: 2026-12-03. Decided on #522, open to veto. After 0044 and 0046, the
150 crowd in `cycle.test.ts` still had three citizens with no walk left on
one ground tile on 24 of 120 runs (city seeds 1 to 60 at the default margin
and at margin 0, the first city's small landing 52 by 30). When each pile
was counted, monsters had shut it in, the case 0044 leaves. But the third
had walked in at a moment when the rules could have held it back.

| Decision                                                                                                                                                                                                                                                                             | Rejected                                                                                                                                                                              | Why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A citizen on the last step of its walk counts as standing on the tile it is stepping onto (`stillOn`, and so `full` and `settle`).                                                                                                                                                   | Keeping a walk's end in the `ending` tally until the step is done.                                                                                                                    | `stepOff` takes the walk's end off the tally when the last step starts, so for a step's 4 ticks that citizen was counted nowhere. Two `walk_to`s ended on a tile one stood on and one was stepping onto, and a `step_clear` ended on a tile two were stepping onto. `standing` already counts it in `wayToRoom` and `makeWay`, so keeping it in the tally would count it twice there.                                                                                                                                                                                                                                                                                   |
| A citizen stepping onto a tile counts as waiting there (`waitingOn`, and so `heldAt` and `makeWay`) if someone stands on its next tile.                                                                                                                                              | Counting every citizen stepping onto the tile.                                                                                                                                        | Two walkers stepped onto a tile on the same tick where one already waited behind a monster. Each saw one waiting and was not held back. One whose next tile is clear may walk on through, and counting it would hold others back from a tile they can pass, which 0044 rules out. Not measured.                                                                                                                                                                                                                                                                                                                                                                         |
| A walk does not end on a tile where two wait, standing or held up (`crowded` counts `waitingOn`). A citizen with a blow coming on its own tile is still let past a queue of full tiles, but no longer onto a full tile where its walk ends or a monster stands on the step after it. | Keeping 0046's rule that such a citizen is never held. Holding it back at a monster anywhere up the queue. Holding it only at a monster, and still letting it on where its walk ends. | Under 0046 a held walker with a blow coming stepped forward into a dead end as a third, onto a tile the same blow covered, and a pack closed in behind. Holding it at the walk's end alone kept 0046's `step_clear` in the blow, because `crowded` let that walk end on a tile two held walkers wait on. With `crowded` counting them, the `step_clear` goes past them. Holding it anywhere up the queue, measured on the 52 by 29 landing over seeds 1 to 40 at both margins, put up to 12 citizens not mid-step on one ground tile where main had 7. Letting it on at the walk's end, over seeds 1 to 60 on 52 by 30, had three on a tile on 6 runs where this has 2. |

Two things 0046 decided change with this. Its rejected `step_clear` that
passes over a tile where two held walkers wait is now what happens: where
that tile is the only way out of the blow, the citizen stays in it, as it
already did behind two who stand still. And a `walk_to` or `step_to` behind
two held walkers now stops short of them and finds nowhere to go at its next
decision, so it counts as `stalled` and goes round however far, which 0046
kept for two who stand still.

The 150 crowd through the first landing, the lift and into the second, on
main before a kill's experience was held in hundredths (#503) and packs
kept citizens out of their pockets (#508), and on this change:

|                                                                              | main      | 0048     |
| ---------------------------------------------------------------------------- | --------- | -------- |
| runs with 3 or more with no walk left on a tile, seeds 1 to 60, both margins | 24 of 120 | 2 of 120 |
| tile-ticks with 3 or more, the same runs                                     | 213       | 10       |
| most citizens on a ground tile not mid-step, the same runs                   | 10        | 8        |
| runs with 3 or more, margin 0, seeds 1 to 264                                | 50        | 6        |
| stripped at lift-off, margin 0, seeds 1 to 264                               | 18,300    | 18,377   |
| stripped at lift-off, default margin, seeds 1 to 60                          | 0         | 0        |
| downs, margin 0, seeds 1 to 264                                              | 34,148    | 31,955   |

At about 15 a seed between versions, the strip sum over 264 seeds moves by
about 240 by chance, so the two are level. On main with #503 and #508,
over seeds 1 to 30 at both margins, three stood on a tile on 11 of 60 runs
(39 tile-ticks), and on 1 run (8 tile-ticks) with this change.

What is left is a race no rule that looks only at the present tick can see:
a citizen passes over a full tile with the next tile clear, as 0044 allows
so that nobody can block a narrow way, and a pack steps onto the tiles
ahead and behind before it is through. Which seeds it falls on moves with
any change to who fights where. `cycle.test.ts` runs city seed 5 in the
gate, where main had three on a tile for 4 tile-ticks at each margin, and
city seeds 1 to 10 under `IDLIN_LONG=1`, where a third may stop by two
others only where none of them can reach a tile with room.
