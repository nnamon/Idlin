# 0043: Experience by the kill, split by damage

Date: 2026-11-28. Decided on #454, open to veto. A kill's experience is
plan.md's, section 2.3, shared among the citizens who damaged the monster
(`killShares` in `packages/sim/src/world.ts`, `killXp` and `splitByDamage` in
`skills.ts`). It replaces 4 experience per hitpoint struck or taken, which
0041 kept for piece 5.

| Decision                                                                                                                                                                                  | Rejected                                                          | Why                                                                                                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Each monster keeps `dealt`: the hitpoints each citizen's blows, arcs and burns took off it, in id order. A blow that finishes it counts only the hitpoints it had left.                   | Splitting by blows landed; or keeping only the last striker.      | Plan.md splits by damage. Counting what was taken, not what was swung, means a heavy last blow on a nearly dead monster buys no more than its last few hitpoints.                           |
| The parts are `kill * damage / all damage`, rounded down, and what that leaves goes one at a time to the largest remainders, then to more damage, then to the lower id.                   | Everything left to whoever did most damage; or to the killer.     | The parts always add up to the kill and nobody is more than one off its exact share. Most-damage takes the whole remainder even when someone else's share was nearer the next whole number. |
| The quarter for a monster ten or more levels under is judged for each citizen against its own Arms, after the split. A den's elite still always pays.                                     | The quarter judged on the killer and applied to the whole kill.   | A veteran who helps a newcomer with a pack should not cut the newcomer's part, and the newcomer should not lift the veteran's.                                                              |
| Each part is gained in Melee and the same again in Hitpoints, and being hit gives no Hitpoints.                                                                                           | Hitpoints from damage taken, as before.                           | Plan.md, section 2.3, and slice.md, section 4.3, give Hitpoints the kill's experience so the two levels keep step.                                                                          |
| A hit event no longer carries experience; an `experience` event per citizen with a part says how much it got from which monster.                                                          | A list of parts on the `down` event.                              | Readers that count experience by citizen, such as `landing-metrics.ts`, read one event per citizen, like `level`.                                                                           |
| Snapshot version 15 stores and hashes `dealt`. A version 14 snapshot is refused with a message saying so, and the server sets it aside and starts a new city, as 0041 did for version 13. | Reading a version 14 snapshot with every monster's `dealt` empty. | That needs the version 14 hash kept alongside to check it. Nothing is deployed, and the only cities lost are local test cities.                                                             |
| `adopt` drops the parts of citizens it removes; `readState` refuses a `dealt` on a citizen, out of id order, at 0, or naming anyone who is not a citizen in the world.                    | Leaving stale ids for the kill to skip.                           | Citizens never leave the world otherwise, so a stale id can only be damage or forgery.                                                                                                      |

## What it does to the pace

`landing-metrics.ts` with 3 seeds of each size and crowd now gives each
tier's Melee experience a landing and its Arms at lift-off. On #455's
build a citizen that began a landing at Arms 6 ended it at 44. Now every
tier ends within 0.2 of the Arms it began at. On the second city's level-23
landings, against plan.md's "A landing gives" (124, 180, 473 and 775), with
no gear and no siege:

| Landing, awake | Arms 6    | Arms 23   | Arms 40   | Arms 58   |
| -------------- | --------- | --------- | --------- | --------- |
| 80 by 45, 15   | 108 (87%) | 147 (82%) | 99 (21%)  | 44 (6%)   |
| 80 by 45, 150  | 47 (38%)  | 112 (62%) | 278 (59%) | 281 (36%) |
| 68 by 38, 15   | 107 (86%) | 138 (77%) | 273 (58%) | 88 (11%)  |
| 68 by 38, 150  | 67 (54%)  | 108 (60%) | 214 (45%) | 339 (44%) |

The shortfall follows what each tier kills of what was laid for it, which
this change does not touch: at 15 on 80 by 45 the Arms-58 citizen kills 1%
of its share and Arms 40 13%. #455's review puts that down to the crowd
having no gear for the ground laid at 59 and 68, and to the plate emptying
at 150 (#459).
