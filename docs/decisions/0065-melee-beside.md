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
  lies on the tile it was leaving when that has room. When that tile is
  full too, it sets off at once for the nearest tile with room (#803).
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
retune left to a follow-up above is where this one belongs. The rules in
0069 (#820) get it home, and the ceiling is back to none.

## Retune for side-by-side fights (#794)

Monster blows are cut and melee blows made quicker. Pack, brute and elite
shares in `RANKS` go from 4%, 25% and 40% to 1.6%, 10% and 16% (two
fifths), with fodder at 1% and every monster's timing unchanged. The blade
goes from 2 + 3 ticks to 2 + 2, the maul from 5 + 5 to 4 + 4 and the spear
from 3 + 3 to 2 + 2. Damage per blow and reach are unchanged.

Measured on `main` with 0069's rules for getting home (4965e19a), with and
without the retune. The raid is the transit raid of a home-ahead crew of
150 on city 2 small. The full deck is 150 level-1 chatters joining ten a
tick on city seeds 1, 2, 3, 5, 9 and 16, run to the sighting, with raid
downs counted to the ramp coming down. Tiers earned are from
`landing-metrics.ts 10 --only 1m,2m`.

| Measure                                         | Before #760            | `main`                       | Retune                 |
| ----------------------------------------------- | ---------------------- | ---------------------------- | ---------------------- |
| Raid downs at 150, city 2 small, seeds 1 to 6   | 27, 32, 40, 29, 27, 34 | 249, 210, 177, 208, 228, 176 | 23, 50, 30, 65, 50, 58 |
| Citizens downed at least once in that raid      | 11 to 17               | 65 to 91                     | 14 to 28               |
| Most downs for one citizen in that raid         | 5 to 7                 | 7 to 8                       | 4 to 6                 |
| Salvage stolen in that raid                     | 0 to 20                | 65 to 100                    | 20 to 100              |
| Full deck, raid downs                           | not measured           | 350                          | 298                    |
| Full deck, landing downs                        | not measured           | 1,511                        | 722                    |
| Full deck, landing kills                        | not measured           | 18,362                       | 21,740                 |
| Median tier earned, 128 by 72 at 150 (10 seeds) | 73%                    | 48%                          | 63%                    |
| Tiers earned, 128 by 72 at 15                   | 40, 75, 108%           | 32, 61, 110%                 | 43, 73, 118%           |
| Tiers earned, 160 by 90 at 150                  | 33, 32, 29, 19%        | 28, 24, 18, 10%              | 34, 29, 29, 19%        |
| Tiers earned, 160 by 90 at 15                   | not measured           | 77, 40, 16, 4%               | 96, 53, 37, 13%        |

The first table in this decision counts the full deck another way (610
landing downs before #760, 1,443 after), so its numbers are not set beside
these. The raid's level-1 chatters on a full deck go down to a boarder's
blow even at two fifths of it, which is why raid downs there fall by a
seventh where the home-ahead crew's fall by four fifths.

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

With fewer downs, fewer struggling citizens were carried home before the
sighting, and those still standing were caught by the black. Alone the
retune missed 20 landings and 25 citizens over the long home-ahead sweep's
200 landings. 0069 (#820) changed how Deckhand gets home ahead of the black,
and on top of it the retune missed one landing and one citizen: spoonfedsam
on city 1 small at 150, seed 90, in a pocket whose only way out runs along
the sighting's band and is cut off before the sighting. That was the
landing's doing (#830). With #832 the generator lays no packs there, and
the retune misses none over the 200 landings.

## Worn gear in fights (#818)

Worn gear now counts in a hit: a citizen's weapon, coat and charm put their
lines into its blows, and its coat's armour and its resist lines into the
blows on it. Nothing was retuned for it. Measured with the same sweep as
the retune above, `main` before #818 against #818:

| Measure                                         | Before #818            | #818                   |
| ----------------------------------------------- | ---------------------- | ---------------------- |
| Raid downs at 150, city 2 small, seeds 1 to 6   | 23, 50, 30, 65, 50, 58 | 21, 49, 26, 64, 40, 58 |
| Full deck, raid downs                           | 298                    | 178                    |
| Full deck, landing downs                        | 737                    | 647                    |
| Full deck, landing kills                        | 23,501                 | 23,364                 |
| Median tier earned, 128 by 72 at 150 (10 seeds) | 60%                    | 71%                    |
| Tiers earned, 128 by 72 at 15                   | 44, 73, 120%           | 43, 75, 120%           |
| Tiers earned, 160 by 90 at 150                  | 36, 31, 28, 19%        | 34, 30, 28, 19%        |
| Tiers earned, 160 by 90 at 15                   | 96, 52, 35, 13%        | 101, 57, 46, 12%       |
| Long home-ahead sweep, landings and citizens    | none                   | 2 and 2                |

The home-ahead crews start bare, so only what they bank and put on during
the landing changes their fights; the full deck's level-1 chatters put on
what they pick up in the raid. The two citizens the long sweep missed, both
on city 1 medium at 150, wore nothing: the landing took another course
round them, and each met a weakness in Deckhand's way home. With the way
home from #860 (#865) on `main` as well, the sweep misses none.

`packages/sim/scripts/gear-probe.ts` measures the raid and the full deck,
and the crowd of 15 on city 2's medium landing over seeds 1 to 6, bare and
with each citizen in a rare weapon and a magic coat of its own Arms: 3,029
kills, 86 downs and 5.90 blows a kill bare, against 3,471, 53 and 4.47.

## The hold door in a raid (#803)

The retune left raiders taking far more salvage than before #760. The
crowd round the hold was the same size (43 citizens within 3 steps of it
before, 44 after), but fewer of them were fighting. From 1:30 to 2:40 of
the raid at 150 on city 2 small, seeds 1 to 6, 93 citizens a tick were in a
swing before #760 and 41 after, while 98 walked towards a boarder they
could not yet strike, against 49. Boarders lived longer (a median of 28
ticks aboard before, 40 to 103 after), gathered round the hold, and took a
crate as soon as one stood beside the door: 45 to 86 crates a raid against
0 to 5.

A boarder now takes a crate only standing in the hold door, and not while
a citizen stands in it too (`runRaid` in `raid.ts`). Measured on city
seeds 1 to 12 with a crowd of 150, raid downs counted to tick 2,000. For
seeds 1 to 6 these are the raid figures `landing-metrics.ts 6 --only 1s,2s`
prints, which counts downs to legs-plant.

|                               | Before #760 | Retune     | Door rule  |
| ----------------------------- | ----------- | ---------- | ---------- |
| Stolen, city 2 small          | 0 to 20     | 20 to 110  | 0 to 20    |
| Stolen, city 1 small          | 0 to 30     | 30 to 115  | 0 to 15    |
| Raid downs, city 2 small      | 27 to 56    | 14 to 65   | 9 to 28    |
| Raid downs, city 1 small      | 0 to 4      | 2 to 18    | 0 to 7     |
| Boarders killed, city 2 small | 581 to 590  | 347 to 544 | 527 to 579 |

Raid downs on city 2 come out under the count before #760 because the
retune cut monster blows to two fifths. At 15 awake nothing changes.

Those figures are from the 22 by 8 and 26 by 8 hulls. On the 26 by 8 and
30 by 8 hulls of #859, with worn gear counting in fights (#818), the raid
steals less to begin with, and the door rule still takes most of what is
left. Seeds 1 to 6, small landings, counted the way `landing-metrics.ts`
counts them:

|                                 | Without the rule | Door rule  |
| ------------------------------- | ---------------- | ---------- |
| Stolen, city 2 small at 150     | 0 to 15          | 0 to 10    |
| Stolen, city 1 small at 150     | 15 to 60         | 0 to 15    |
| Raid downs, city 2 small at 150 | 4 to 8           | 1 to 10    |
| Raid downs, city 1 small at 150 | 0 to 4           | 0 to 8     |
| Boarders killed, city 2 at 150  | 169 to 289       | 289 to 496 |
| Stolen at 15, either city       | 0 to 5           | 0          |

More boarders stay aboard to fight instead of leaving with a crate, so
raid downs go up a little on city 1.

The rule changes the deck each landing starts from, and the long crowding
sweep found a citizen downed mid-step between two full deck tiles lying a
third on one (city seeds 11 and 14 on the old hulls). The fall-back above
had no room on either tile, and the citizen waited for its next decision,
one to three ticks, to walk off. It now sets off for the nearest tile with
room as it goes down.

| Tried                                                      | Why not                                                                                                                               |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Boarders within 2 of the hold ranked first in `raidTarget` | City 2, seeds 1 to 6: 20 to 50 stolen, but citizens left the hatches, the guns cut every line, and about 200 of 590 boarders crossed. |
| The door rule alone, with no guard                         | 0 to 60 stolen on city 2 and 15 to 65 on city 1.                                                                                      |
| No crate while any citizen stands beside the boarder       | City 2, seeds 1 to 6: nothing stolen on any seed, and raid downs 8 to 20.                                                             |
