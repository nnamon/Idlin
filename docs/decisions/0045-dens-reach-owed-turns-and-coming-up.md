# 0045: A den's pack reaches every pocket at its level, comes up at its post, and a turn it cannot take is owed

Date: 2026-11-28. Decided on #459, from the Mythos review of #455, open to
veto. It changes the dens of [slice.md](../slice.md), section 1, which #455
built: there a den let a pack out only to a free post of its own pocket,
the pack walked there from the mouth, and a turn with no free post passed
and was gone. At 150 awake on 80 by 45 the plate fell from about 575 at
legs-plant to about 250 at 4:00 and to 148 to 225 after that, on three
landings, and the review counted 254 packs still inside the dens at
lift-off. It also replaces 0041's rule for where a den's pack comes out
(the free tiles within 3 steps of the mouth, or its places round its post).

The plate figures are `plate.ts --peace --generator`, 20 landings a size,
monsters at their posts, the lowest from 4:00 to the sighting counted every
5 ticks, at the median. For every rule a den takes a post only while the
black holds none of its nine tiles and no citizen stands on or beside
them. "#455's rule walking apart" is #455's reach and lost turns with a
walk nobody can touch; #455 as built, whose packs walk as packs anyone can
fight, is the estimate's poorest case and reads 7% of the room on 80 by 45
at 150.

| Decision                                                                                                                                                                                                                                                                                                                                                             | Rejected                                                                                                                                                      | Why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A den's pack may take a free post in any pocket whose ground is within 5 levels of it and none of whose nine tiles the black holds.                                                                                                                                                                                                                                  | The pockets joined to the den's by a passage, as the review proposed; the den's own pocket alone, as #455.                                                    | Ring 3's steps are 9 levels apart, so a ring-3 den has no neighbour within 5 of its packs, and the yard's pockets join each other only across the strip. On 80 by 45 at 150, dens can fill 61% of the posts at legs-plant from their own pocket, 73% with the pockets beside it, 100% with this reach. With packs coming up, the lowest there is 24% of the room with the den's own pocket, 30% with the pockets beside it and 38% with this reach.                                                                       |
| The pack goes down into the den and comes up at its post on the tick it is let out. Nothing of it stands on the plate between.                                                                                                                                                                                                                                       | Walking from the mouth as a pack nobody can touch (this decision's first draft); walking as an ordinary pack, over any ground or kept to ground at its level. | A walking pack holds its post empty: with packs that walk apart to any pocket the lowest is 33% against 38%, and 154 monsters are on their way at 6:00, a swarm nobody can hurt standing in gates and on the strip. An ordinary walker is met at the mouth by citizens waiting there (9% of the room at posts in the estimate, which reads about 100 low for packs a citizen can take on their way, so this is direction, not size), and it crosses ground of other levels: kept to its own, it reaches 77% of the posts. |
| The post is the free one farthest by the walk from the nearest citizen, and a post with a citizen on or beside its nine tiles is not free. The pack holds it from the tick it comes up.                                                                                                                                                                              | The free post nearest the mouth.                                                                                                                              | The farthest post is ahead on three of four: 38% against 29% on 80 by 45 at 150, 20% against 18% on 80 by 45 at 15, 18% against 15% on 60 by 33 at 15. On 60 by 33 at 150 the nearest is ahead, 35% against 33%. The farthest keeps a pack from coming up beside anyone, which matters more on screen than 2% of the smallest landing's room, and holding the post on the tick keeps two dens off one post.                                                                                                               |
| A turn a den cannot take is owed, and the pack comes out on the first tick a post in its reach is free and the plate is under the gate; one a tick at most, never more than the clock has owed.                                                                                                                                                                      | A turn that passes is lost, as #455.                                                                                                                          | With the reach and packs coming up, the lowest on 80 by 45 at 150 is 38% owed and 34% lost, and the dens hold 659 monsters at the march where lost turns leave 1,133; at 15 on 80 by 45 the lowest goes from 16% to 20%. The clock still sets when each pack is owed, so a kill never brings a pack before its time.                                                                                                                                                                                                      |
| A den keeps letting owed packs out after the sighting.                                                                                                                                                                                                                                                                                                               | Stopping the dens at the sighting.                                                                                                                            | At 150 about 12 packs a landing come up after the sighting on 80 by 45 and 39 on 60 by 33. The black covers the post of about 5 and 7 of them within 30 seconds; the rest are something to fight in the last minute.                                                                                                                                                                                                                                                                                                      |
| A share's monster keeps its life as written.                                                                                                                                                                                                                                                                                                                         | Its life times its pay, the review's second proposal.                                                                                                         | It adds 13 to the lowest on 80 by 45 at 150 and 4 on 60 by 33, and cuts what Arms 40 and Arms 58 earn by the march from 78% to 61% and 60% to 45%. It would make fodder at 150 take two blows from a citizen in gear of its level. It helps most at 15, which is the budget question below.                                                                                                                                                                                                                               |
| The build's test asks a quarter of the room, 150, on 80 by 45 at 150, counted every tick from 4:00 to the sighting, on a seed picked on `main` before the change on which #455's rule falls under it, and the pull request gives #455's lowest on that seed. It counts the laid monsters on the plate and leaves out the horde's; with this rule none is on its way. | A third of the room, as the first draft asked.                                                                                                                | In the simulation on `main`, #455's rule has its lowest minute at 125, 161 and 181 on `landing-metrics.ts` seeds 1 to 3, so seed 1 already fails a quarter. A throwaway change on #455's build that put a den's pack straight onto its post held 245 to 262 at its lowest minute on three landings, and the estimate puts this rule's lowest, every 5 ticks, at 176 to 268 over 20 landings. Counted every tick, a third would fail on some seeds of this rule, and a quarter separates the two.                          |

On 60 by 33 at 150 this rule gives a plate a little fuller than the others
in the estimate: its lowest is 33% of the room, against 30% for #455's rule
walking apart (36% with no check for citizens at the post, which #455 as
built makes at the mouth) and 32% and 29% for walking to the den's own
pocket or the pockets beside it with owed turns. Those end the peace with
2,196 to 2,532 monsters in the dens, and this rule with 1,047, and every
tier earns more with it (116%, 76% and 46% of its share at Arms 3, 8 and
15, against 82%, 46% and 22% with #455's rule walking apart). In the
simulation with the pack put onto its post, that landing's plate was
fuller than #455's at every minute.

A den's packs come up away from whoever stands at the den, so `!go den b`
gets a citizen the den's elite, and a den fight in slice.md means a fight
with the elite. Deckhand still waits at a den when nothing is in range:
the den is the one place sure to send more packs of its range, and the
citizen walks to the next one when it comes up elsewhere.

## Measured

`plate.ts --peace --generator` (a flow estimate) and `landing-metrics.ts`
on #455's build with a throwaway change to `packs.ts` (3 landings a size, a
den's pack put straight onto a post in another pocket, its own pocket's
packs still walking out of the mouth). Both are in slice.md, section 1,
"Through the peace". That build's citizens took experience by the blow,
before #454 made it by the kill, so they levelled and killed faster than
they do on `main` now; the estimate's citizens are never downed, so it
kills faster at 15 than the simulation, where the Arms-58 citizen cannot
kill its far ground. The estimate's citizens stand at a pack from the tick
they pick it, so where they stand, and so which posts are free, is rough.

## Built

#470 built the rule in the simulation, where the plate came out lower
than the estimate, so the test's bar is a sixth of the room, 100, not a
quarter. On 80 by 45 at 150, counted every tick from 4:00 to the
sighting, the laid monsters' lowest is 135 on seed 1 (69 with #455's
rule) and 92 to 165 on seeds 1 to 10 (31 to 108 with #455's rule), with
#460's ground stacking in both. #460 touched no den code and moved single
seeds by up to 25, so the bar keeps about 35 either side on seed 1: it
still fails #455's rule there, and a reach cut to the den's own pocket
(58, measured before #460).
Seed 1's lowest minute is 170, against the 245 to 262 of the throwaway
change above. The low dens owe one pack at a time and let each out on
its tick, one every 50 ticks, and the citizens kill what comes up about
as fast as it comes; those dens are down to their last pack at the
sighting, so the plate thins after it. Nearly everything still owed at
the sighting is in two dens, at levels 59 and 32, whose reach is posts
held by packs nobody there kills. No turn waited on the cap. The simulation has no front yet, so its
dens see no black. `landing-metrics.ts` has the turns taken late and the
every-tick lowest for each size.

## Left open

How the viewer shows a pack coming up at its post, and one coming up just
ahead of the black: #473. Until it lands, the pack is drawn as any pack
from the tick it comes up.

At 15 awake no rule for dens keeps the plate full to the march: the crowd
kills what was laid for it. A citizen's whole share is 104 seconds of
swinging at Arms 23 with no gear, 72 in ordinary gear, against 340 seconds
from ramp-down to the march. More laid than the shares, or a monster that
lasts longer, changes what a landing pays and plan.md's pace: #467. At 150
the dens still hold 659 monsters at the march on 80 by 45 and 1,047 on 60
by 33, so there the plate is held back by posts with citizens near them,
not by what was laid, and #467 need not lay more for 150.

## Changed since

Decision 0047 (#467, #485) changes the clock: a den owes its last pack by
9:00, 3,600 ticks after legs-plant, not by the sighting. With the last
pack owed by the sighting the low dens had let everything out by 8:00, and
at 150 awake 44% of the citizens on 80 by 45 had nothing in range from
8:00 to 9:30.

The bar moves to a seventh of the room, 85. #472's held walkers (0046)
touched no den and took seed 1 from 135 to 104 with the sighting's clock,
and 92 to 165 over seeds 1 to 10 to 104 to 187. With the new clock seed 1
reads 116, and 91 to 164 over seeds 1 to 10. At 100 the bar kept 16 on
seed 1, less than one change to how citizens walk has moved it. At 85 it
keeps 31 and still fails #455's rule (64 there before the held walkers)
and a reach cut to the den's own pocket (58).

In the
estimate about 18 packs a landing now come up after the sighting on 80 by
45 at 150 and are covered by the black within 30 seconds, where the row
above gives 5. 0047 also settles #467 without laying more: a landing with
no den within 5 of its own level gets one there.

Decision 0049 (#523) changes the pick on the larger landings: a den's pack
comes up at the free post nearest the mouth with no citizen within the wake
of where the pack will stand, and at the farthest only when none is clear.
On those maps the farthest post is often across the map, and in the
estimate the new pick raises what every tier earns by the march on all six
landings at 15 and 150. The same decision makes the dens' gate grow with
the roster.
