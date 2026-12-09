# 0069: Getting home ahead of the black when fights run long

Date: 2026-12-09. Decided on #820, open to veto. With melee at reach 1
(0065), fights take longer, and #794's retune makes them longer again by
cutting monster blows. On top of the retune the long home-ahead sweep
missed 20 landings and 25 citizens, against ceilings that sum to 1 and 1.
These rules come from traced misses, each fixed at the tick where it went
wrong. Without the retune the sweep now misses none. With it, it misses one,
and that one is the landing's fault (below).

| Decision                                                                                                                                                                                                                                                                                                                        | Rejected                                                                       | Why                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| From the sighting, while its way home is open, a walk keeps off tiles it would reach after the last tick it could set out from there for home (`cutOff`), counting twice its pace and 30 ticks in hand (`CUT_PACE`, `CUT_SPARE`). With no such way it counts its own pace, and with none even then it walks as near as it gets. | Keeping off only the tiles the black holds by the time the citizen gets there. | Citizens walked into pockets whose way out the black took before they came back. A plain fallback walked them back into the pocket (p0tatoqueen, city 1 small, seed 36).                                                                          |
| Beside a laid monster on a landing, a citizen takes a tile off the band the sighting takes before one on it, and steps out of blows onto such tiles (`sightingBand`). Stepping out keeps to the walk's ground and never onto the black, and a blow never knocks a citizen off the black onto it.                                | Leaving the tile beside a monster to the walk.                                 | Citizens caught fighting on the rim when the band went black were the largest group of misses. MarbleMika (city 1 small, seed 18) stepped out of a blow onto rim ground 15 ticks before it went.                                                  |
| Deckhand standing on the black steps towards home before it dodges, drinks or strikes. A citizen cut off but not on the black may cross ground taken less than 3 seconds before. Work stops when the black takes the tile.                                                                                                      | Dodging and drinking first, and finishing work in hand.                        | wildberry_wren (city 1 small, seed 60) went on opening a chest on the band 38 ticks after the black took its tile.                                                                                                                                |
| `way_pack`, `way_den` and `way_node` count how much sooner the black cuts the target off from home than the citizen's own tile.                                                                                                                                                                                                 | Counting only the walk there and back.                                         | Six citizens on seed 136 walked from the hold to a pack 56 steps out and got there with 100 ticks in hand.                                                                                                                                        |
| At the sighting every present citizen with a walk decides again.                                                                                                                                                                                                                                                                | Only those whose walk does not end nearer home (0064).                         | honk_honk_ (city 2 large, seed 47) kept a 138-step "bank" walk chosen before the sighting, which ran towards the rim.                                                                                                                             |
| Deckhand walks to a drop only while `lift_eta > margin * 10 + way_home + 2 * way_drop(...)`. `way_drop` is a new sensor, counted as `way_pack` is.                                                                                                                                                                              | Leaving drops to the 15-tile radius.                                           | Rufus_Rides (city 1 small, seed 42) set out after the sighting on a 124-step walk to a drop 15 tiles off.                                                                                                                                         |
| A walk home keeps the time it has in hand: its first step takes no tile the black cuts off from home sooner than its own, and later steps spend at most 30 ticks of it.                                                                                                                                                         | The 30-tick rule above for walks home too.                                     | Away citizens decide again at every step, and each new walk could spend another 30 ticks. sleepy_sloth_ (city 1 small, seed 168 at 150) went from 867 ticks in hand to 138 skirting the rim; crumpet_cora (city 2 large, seed 95) from 955 to 59. |
| On the way home a citizen goes round a monster only when the way round is at most 8 steps (`DETOUR_STEPS`) longer than the way through; otherwise the walk ends beside the first monster on the way through, and Deckhand cuts through.                                                                                         | Always going round, as before.                                                 | tadpole_ted (city 2 large, seed 17) set off on ways round rooms 160 to 200 steps long and came back.                                                                                                                                              |
| A blow struck in "cut a way home" no longer resets Deckhand's `dodged` count.                                                                                                                                                                                                                                                   | Resetting it, as every other blow does.                                        | Rufus_Rides (city 2 small, seed 69, with the retune) stepped out of a brute's blows, struck once and stepped out again, and never got past it.                                                                                                    |
| From the sighting to the siege a citizen takes the first step of a walk on the tick it decides on it. From the siege the ramp's guards and boarders keep the old timing, which the ramp tests pin.                                                                                                                              | Stepping on the next tick, as before.                                          | sockpuppet_sid (city 2 medium, seed 22, with the retune) decided again at each step and so walked one step every 6 ticks, against the 5 its walk was counted at.                                                                                  |

## Results

Landings and citizens missed over the long sweep's 200 landings
(`IDLIN_LONG=1`, the six `home-ahead-*.test.ts` files):

| Branch                     | Without the retune | With #794's retune |
| -------------------------- | ------------------ | ------------------ |
| `main`                     | 1, 1               | 20, 25             |
| Rounds 2 and 3 (from #794) | 3, 3               | 7, 8               |
| All the rules              | 0, 0               | 1, 1               |

Seeds 101 to 200 of city 1 small and large at 150, 34 landings (the
rows marked #794 were measured there, on 33 landings and an older `main`):

| Branch                     | Without the retune | With #794's retune |
| -------------------------- | ------------------ | ------------------ |
| `main`                     | 1, 3               | 7, 10 (#794)       |
| Rounds 2 and 3 (from #794) | 2, 3 (#794)        | 1, 2 (#794)        |
| All the rules              | 0, 0               | 0, 0               |

The one miss left with the retune is spoonfedsam on city 1 small, seed 90.
It is fighting at (0,-25) when the front is sighted, and at that tick its
tile is already cut off from home: the pocket's only way out runs along
the band the black takes at the sighting. Nothing it does after the
sighting can get it home, so it counts as the landing's fault. #830 asks
the generator not to lay packs in such pockets.

The `home-ahead-2s.test.ts` ceiling of one landing and one citizen
(Huckleberry_H, 0065) is back to none.
