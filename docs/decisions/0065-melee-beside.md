# 0065: Melee strikes the tile beside, and standing off goes

Date: 2026-12-09. Decided on #760, open to veto. In the painted oblique
cutaway (0063, #747) a blow that landed two to four tiles off crossed a gap
a figure of about 42 px cannot be drawn spanning. Every melee blow
now lands only on the tiles beside the one who swings, and standing off
(0055) is removed.

| Decision                                                                                                                                                                                                                                                                                                                                                                                  | Rejected                                                                 | Why                                                                                                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Blade, maul and spear reach 1 (`MELEE_REACH` in `weapons.ts`). The blade takes the three tiles facing it, the maul those three and the two at its sides, the spear the one tile it faces. Wind-ups, damage and knockback are unchanged. The bow keeps 9.                                                                                                                                  | Keeping reach 2 to 4 and having the viewer draw the attacker closing in. | A figure drawn at contact would be one to three tiles off its own tile, which is the viewer showing a state the simulation does not have.                                                   |
| Laid and horde monsters reach 1 (`LAID_REACH`), and a citizen is at a pocket on its tiles and the tiles beside them along the grid.                                                                                                                                                                                                                                                       | Leaving monsters at 2.                                                   | With citizens at 1, a monster at 2 outranges every melee citizen and wins every exchange.                                                                                                   |
| Standing off is removed: the step refusal in `updateActor`, the step back in `think` and `packThink`, the `tooClose` checks in the searches, haul.ts and landing-work.ts. A citizen sent to a laid monster stops on one of the eight tiles beside it from which its blow lands and counts, the four along the grid first. A monster closes to the tile beside its citizen along the grid. | Keeping standing off at a distance of 1.                                 | Its only job was to hold fighters two tiles apart. At reach 1 nobody could strike through it.                                                                                               |
| A citizen picks its tile beside a monster by the walk, not by where the monster's own blow cannot reach.                                                                                                                                                                                                                                                                                  | Preferring the diagonals, out of a laid monster's grid-line blow.        | Tried on six city seeds over a whole cycle, before the fixes below:   landing downs 1448 against 1516 and kills 16891 against 18540, a small change in either direction, for an extra rule. |
| A blade or a maul aboard in a raid still takes the citizen's own tile as well.                                                                                                                                                                                                                                                                                                            | Dropping it with the rest.                                               | Citizens and boarders share deck tiles two to a tile (slice.md, section 7).                                                                                                                 |

Fights are now even exchanges. Before, a citizen two tiles off a laid
monster on a slant was out of the monster's grid-line reach while its own
blow landed, which made it nearly untouchable. Over a whole cycle on city
seeds 1, 2, 3, 5, 9 and 16 with a full deck, against `main`:

|                    | Raid (ticks 0 to 2,000) | Landing (2,000 to 4,800) |
| ------------------ | ----------------------- | ------------------------ |
| Citizen downs      | 333 against 9           | 1,443 against 605        |
| Monsters killed    | 1,955 against 3,451     | 16,974 against 26,479    |
| Hits citizens took | 61,070 against 15,211   | 17,873 against 13,815    |

On the landing most of the extra downs are from brutes (619 against 250)
and elites (476 against 258). `landing-metrics.ts` on 10 seeds of each
medium landing has the median tier at 150 earning 42% against 73% on 128
by 72 and 23% against 32% on 160 by 90 (slice.md, section 1). On the deck a crowd can only engage a
boarder from the eight tiles beside it, so many citizens wait their turn.
Retuning monster blows or citizen damage for side-by-side fights is left
to a follow-up.

0064's first rule, that from the sighting a citizen passes beside monsters
and skips the stand-off step back on its way home, goes with standing off:
nobody holds anyone off any more. Its walk to the deck from the sighting
still takes the long way round (`passes` in `brain.ts`), and its other
rules stand. The cut-through test in `cycle.test.ts` walls the citizen in
with one ring again.

The long sweeps turned up three problems the change caused, each fixed with
it:

- A monster that closes to the tile beside a citizen along the grid can
  stand between an away citizen and home. The citizen's `step_to` went
  round it, the monster closed again, and the two stepped aside and back
  until the black came. A `step_to` on the ground that takes a citizen no
  nearer, with a laid monster closing on it from a tile beside it, now gets
  nowhere, so `stalled` counts it and Deckhand strikes ("cut a way home").
  A monster standing still is walked round as before.
- With more downs in a raid, a citizen downed as it stepped onto a deck
  tile two others stood still on lay a third there for ten seconds. It now
  lies on the tile it was leaving when that has room.
- A citizen winched aboard just before the sighting set out on an 89-step
  walk to a den in ground the black took before it got there, since the
  margin rules count only the time to lift-off. From the sighting
  `way_pack`, `way_den` and `way_node` read 9999 for a tile the black holds
  before the citizen could walk there and back.

One miss is left in the home-ahead sweep (200 landings), where 0064 left
none, and its ceiling is now one landing and one citizen. On city 2 small
at 150, seed 81, Huckleberry_H is at the rim fighting three packs, 16
fodder and two brutes, when the front is sighted. It cuts its way out
("cut a way home") but takes 220 ticks, and the black catches it on the
way home. Not stepping out of blows while the black is within 9 steps was
tried and got it downed sooner. The fights at reach 1 are slower, and the
retune left to a follow-up above is where this one belongs.

## Retune for side-by-side fights (#794)

Monster blows are cut and melee blows made quicker. Pack, brute and elite
shares in `RANKS` go from 4%, 25% and 40% to 1.6%, 10% and 16% (two
fifths), with fodder at 1% and every monster's timing unchanged. The blade
goes from 2 + 3 ticks to 2 + 2, the maul from 5 + 5 to 4 + 4 and the spear
from 3 + 3 to 2 + 2. Damage per blow and reach are unchanged.

| Measure                                         | Before #760            | `main` (d7384c3)             | Retune                 |
| ----------------------------------------------- | ---------------------- | ---------------------------- | ---------------------- |
| Raid downs at 150, city 2 small, seeds 1 to 6   | 27, 32, 40, 29, 27, 34 | 249, 210, 177, 208, 228, 176 | 23, 50, 30, 65, 50, 58 |
| Citizens downed at least once in that raid      | 11 to 17               | 65 to 91                     | 14 to 28               |
| Most downs for one citizen in that raid         | 5 to 7                 | 7 to 8                       | 4 to 6                 |
| Salvage stolen in that raid                     | 0 to 20                | 65 to 100                    | 20 to 100              |
| Full deck, six city seeds, raid downs           | 0                      | 287                          | 105                    |
| Full deck, six city seeds, landing downs        | 610                    | 1,508                        | 649                    |
| Full deck, six city seeds, landing kills        | 25,714                 | 18,503                       | 22,078                 |
| Median tier earned, 128 by 72 at 150 (10 seeds) | 73%                    | 42%                          | 63%                    |
| Tiers earned, 128 by 72 at 15                   | 40, 75, 108%           | 29, 64, 108%                 | 39, 71, 119%           |
| Tiers earned, 160 by 90 at 150                  | 33, 32, 29, 19%        | 29, 23, 17, 11%              | 34, 30, 28, 17%        |

Against one target a spear now deals the most: 120% every 4 ticks is 30
hundredths of a blow a tick at Arms 1, against the maul's 27.5 and the
blade's 25 (`weapons.test.ts`, "one target"). At Arms 23 against level-20
to 26 packs on 24 seeds, a spear kills a lone brute in 161 ticks losing 102
life, against the blade's 197 and 148 and the maul's 240 and 261. The blade
still wins against elites and the maul against swarms.

| Tried                                           | Why not                                                                                                                                               |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Melee hit up by half, monsters unchanged        | Similar numbers (median 66%, raid downs 21 to 47, landing downs 553), but every worked example of a citizen's blow and the stagger thresholds change. |
| Monster recovery only, or shares only           | Neither alone brings raid downs under 100.                                                                                                            |
| Timing only (slower monsters, quicker citizens) | Raid downs stay near 100 and a brute swings once in 48 ticks.                                                                                         |

**Not merged: the home-ahead sweep fails.** Over the long sweep's 200
landings the retune misses 20 landings and 25 citizens, against ceilings
that sum to 1 and 1. On the 33 landings of city 1 small and large at 150:

| Constants           | Sweep seeds: landings, citizens | Seeds 101 to 200 of the same sets |
| ------------------- | ------------------------------- | --------------------------------- |
| `main`              | 0, 0                            | 2, 2                              |
| Weapon times only   | 4, 4                            | not run                           |
| Monster shares only | 9, 26                           | not run                           |
| Retune              | 8, 12                           | 7, 10                             |

Either lever on its own breaks it. `main`'s zero is partly fitted to the
sweep's seeds, but the retune is worse on fresh seeds too. With
fewer downs, fewer struggling citizens are carried home before the
sighting: from the sighting to the siege on 16 seeds of city 1 small at 150
there are 418 present downs on `main` and 205 with the retune. Those still
standing are caught. One fought on at the rim with 100 life when the black
took the band it stood in. An away citizen spent 600 ticks cutting through
fodder and then followed the rim into a dead end whose only exit the black
held.

### Getting home ahead of the front with the retune (still not merged)

These go with the retune, each from a traced miss:

- While its way home is open, a citizen's walk keeps off ground it would
  reach after that tile's last tick to set out for home (`cutOff`),
  counting twice its pace and 30 ticks in hand (`CUT_PACE`, `CUT_SPARE`).
  With no such way it counts its own pace, and with none even then it keeps
  the way that gets nearest, so a monster in the way is cut through. A plain
  fallback walked citizens back into the pocket (p0tatoqueen, city 1 small,
  seed 36).
- Stepping out of a blow keeps to that ground and never onto the black
  (MarbleMika, seed 18, stepped onto rim ground 15 ticks before it went).
- Beside a laid monster on a landing, a citizen takes a tile off the band
  the sighting takes before one on it, and steps out onto one off it too
  (`sightingBand`). Then the black takes the monster at the rim, not the
  citizen. Citizens caught there fighting were the largest group of misses.
- Deckhand's "off the black" steps towards home before it dodges, drinks or
  strikes. The way off the black goes round tiles others stand on.
- One cut off but not on the black crosses ground the black took less than
  3 seconds before it would be there.
- `way_pack`, `way_den` and `way_node` count how much sooner the black cuts
  the target off from home. Six citizens on seed 136 went from the hold to
  a pack 56 steps out and got there with 100 ticks in hand, not 120 s.

Landings and citizens missed over the long sweep's 200 landings, and over
seeds 101 to 200 of city 1 small and large at 150 (33 landings):

| Branch                                                           | Sweep  | Seeds 101 to 200 |
| ---------------------------------------------------------------- | ------ | ---------------- |
| `main`                                                           | 1, 1   | 2, 2             |
| Retune alone                                                     | 20, 25 | 7, 10            |
| With the walk's cut-off rule and "off the black"                 | 15, 17 | not run          |
| And 30 ticks in hand, stepping out by it, and the rim band       | 13, 15 | 6, 12            |
| And the close fallback, the 3-second crossing and `way_pack`     | 15, 17 | 3, 3             |

On fresh seeds the last row is level with `main`, and city 2 small at 150,
seed 81 (the gate's test) gets its away crowd home. The sweep still misses 15
landings against ceilings that sum to 1. Each change cleared the landings it
was traced on and moved a few misses to other landings. The ones left
are single cases: a citizen knocked by a blow onto the band 31 ticks after it
went black (seed 112), a pocket whose only way out is 8 tiles along the band
(spoonfedsam, seed 90), and ones not traced yet. The median tier at 150 on
128 by 72 is 62% and the 160 by 90 tiers 34, 29, 28 and 18%, as with the
retune alone. The raid is not changed by any of these.
