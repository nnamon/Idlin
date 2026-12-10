# 0074: The walk home from the sighting keeps clear of monsters

Date: 2026-12-10. Decided on #870, open to veto. On `main` after #858
(1fd87518), sleepy_sloth_ and lavender_lu (city 2 large, 150, seed 89) were
still out on the black at the home-ahead check. Both turned back on the first
tick of the sighting, walked about 160 steps round the west side of the
landing with about 220 ticks of waiting in the crowd, and at about 780 ticks
before the siege walked into a den's pocket where 12 pack monsters and an
elite were awake on the citizens ahead of them. They went down there. The
case does not happen on `main` since #872, but nothing kept the walk off
that pocket.

| Decision                                                                                                                                                                                                                                                                                                                                                            | Rejected                                                                                                                                                                  | Why                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| From the sighting, when the way through monsters (`roundOrThrough` in brain.ts) passes within 2 tiles of one, `wayTo` first looks for a way to the deck that steps on no tile within 2 tiles of a monster (`CLEAR_TILES`), at most 24 steps longer than the way through (`CLEAR_STEPS`). It takes that way when there is one. Otherwise the walk goes on as before. | An estimate of the walk home that adds the packs on the way, read by "turn back" through `way_home`, so a citizen with packs between it and the deck starts home earlier. | The two citizens already turned back on the first tick of the sighting, when `lift_eta` stops reading 9999, so no estimate could start them sooner. Built and run over the 200 landings of the long sweep, routing plus the estimate missed nobody, as routing alone did, but downed 3 more citizens on the way home, killed 242 fewer monsters and banked 78 fewer items. On 1fd87518 it still lost lilsprout_ on seed 89, where routing alone lost nobody. |
| The clear way is looked for only from the sighting and only on the way to the deck.                                                                                                                                                                                                                                                                                 | Keeping clear only of awake monsters.                                                                                                                                     | A sleeping pack wakes on a citizen inside its pocket within 9 tiles, so by the time it is awake the walk is in it. Run over the sweep it changed nothing against keeping clear of every monster.                                                                                                                                                                                                                                                             |

The search is the same bounded A\* as the way round (`searchRound`), capped
at the way through plus 24 steps, so it costs at most one more search of
that size each time a homeward walk is planned, which from the sighting is
at each tile. A citizen with a monster next to it
gets no clear way, since every first step is within 2 tiles of that
monster; Deckhand's "clear the way home" deals with it.

## Results

Long home-ahead sweep (`IDLIN_LONG=1`, 200 landings), `main` (93379429)
against this change, from `packages/sim/scripts/home-cost.ts`:

| Measure                                    | `main`  | This change |
| ------------------------------------------ | ------- | ----------- |
| Citizens missed                            | 0       | 0           |
| Downs from legs-plant to the siege         | 5273    | 5274        |
| Downs from the sighting                    | 539     | 540         |
| Monsters killed                            | 271 668 | 271 548     |
| Items banked                               | 167 183 | 167 167     |
| Least ticks to spare before the 30 s check | 90      | 194         |

On 1fd87518, city 2 large at 150 over its 16 landings went from 1 landing
and 2 citizens missed to none, with at least 172 ticks to spare.

## Cost

Over the 100 crowd-150 landings of the sweep, from the sighting to the siege
(165 000 ticks), the citizens' own searches took 228.5 million tiles on
`main` and 243.0 million with this change, 6% more: 1385 tiles a tick on
average against 1473, and at most 70 023 in one tick against 76 901. The
nearness test is a 5 by 5 look at the grid's tally per tile the clear search
takes. A tick averaged 1.27 ms on `main` and 1.26 ms with this change, run
side by side, which is inside the noise.
