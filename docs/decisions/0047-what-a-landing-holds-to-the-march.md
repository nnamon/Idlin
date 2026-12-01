# 0047: Dens owe their last pack by 9:00, a landing gets a den at its own level, and the first city's smallest landing is 52 by 30

Date: 2026-12-01. Decided on #467, with #446 and #485, open to veto. Three
questions about how many monsters a landing has on it, and when, all in
[slice.md](../slice.md), section 1: what is laid at 15 awake, where the
crowd killed everything well before the march (#467); the plate from the
sighting to the march at 150, thin since 0045's owed turns (#485); and the
first city's smallest landing, whose pockets north of the yard had no room
for a post (#446).

Every choice was measured in the simulation as a throwaway change, with
the held walkers of 0046, by a script that runs `landing-metrics.ts`'s
landings and counts the plate every tick, as #490 does: ten seeds of each
of the five sizes, at 15 and at 150 awake, from 4:00 to 9:30, where the
simulation marches the front while it has no scouts. "Nothing in range" is
the part of the citizens, counted every tick, with no laid monster on the
plate from 9 levels under their Arms to 10 over. "Earned" is the weight a
tier killed by 9:30 times its pay over its share's weight, unrounded.
Slice.md, section 1, "To the march", has the table.

| Decision                                                                                                                                                                                                | Rejected                                                                                                                                                                                                                                                           | Why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A den owes its last pack by 9:00: its clock is 3,600 ticks over the packs inside after its first two.                                                                                                   | Owing it by the sighting, as 0045 had; owing it by 9:30, the latest march (3,900 ticks), which #480's review tried.                                                                                                                                                | By the sighting, the low dens had let everything out by 8:00, and from 8:00 to 9:30 18% to 60% of the citizens at 15 had nothing in range on every size, and at 150 9% to 19% on three sizes and 44% on 80 by 45. By 9:00 it is 10% or less everywhere but 68 by 38 at 15 (below), and 2% or less at 150, for 7 monsters or fewer off the mean through the peace. Against 9:30: the march with nothing changed is at 9:00, so a clock to 9:30 would leave a thirteenth of each den's packs never owed on an ordinary landing. The runs lean the same way. With 9:30, 80 by 45 at 150 holds 203 through the peace against 212, its median seed's lowest is 112 against 126, its dens end with 1,026 inside against 882, and Arms 23 earns 87% against 93%; the median tier elsewhere earns the same or up to 7 points less. Piece 5's bar does not decide it: two seeds of ten on 80 by 45 at 150 fall under 100 with either clock.                                                                       |
| Piece 5's bar is a seventh of the room, 85, on seed 1 of 80 by 45 at 150.                                                                                                                               | Keeping a sixth, 100.                                                                                                                                                                                                                                              | The held walkers changed no den and took seed 1 from 135 to 104 with the sighting's clock. With the new clock it reads 116, so 100 kept 16, less than one change to walking has moved it. 85 keeps 31 and still fails #455's rule (64 before the held walkers) and a reach cut to the den's own pocket (58).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| A landing with no den within 5 levels of its own level whose pocket has a post, once the size's own dens and the roster's stand, gets one den more, in a pocket at the nearest level that keeps a post. | Aiming one of the size's own dens at the landing's level, after the far level; laying more instead (below).                                                                                                                                                        | The size's own dens are aimed at ring 3 and the near den stands in ring 1, so at 15 nothing took the median's packs on the second city's landings: on 68 by 38 its tier at Arms 23 had nothing in range for 35% of the peace with the clock to 9:00. With the den it is 0%, and on every size 1% or less of the citizens at 15 have nothing in range through the peace. Without the post clause the den stood in a pocket with no post on 9 of seeds 1 to 100 of the five sizes at 15 (7 of them on 68 by 38), where it takes no packs; with it, none of 500. Aiming an own den there takes one off ring 3: on the first city it dropped the den at 15, and on 80 by 45 at 150 it took the mean through the peace from 212 to 201 and the median seed's lowest from 126 to 117, with three seeds under 100. The extra den is never added at 150, where the roster's dens already stand at the landing's level.                                                                                           |
| The first city's smallest landing is 52 by 30, at 34 px a tile.                                                                                                                                         | Keeping 52 by 29 and calling the two-row pockets north of the yard ways through; 52 by 31.                                                                                                                                                                         | Ways through leave the city with no pockets to its north and the landing at 150 with 33 laid monsters through the peace for 150 citizens. One row more gives three rows of pocket north and south of the strip: 18 posts at 150 where 52 by 29 has 13, 210 standing at legs-plant where 180 stood, and 43 through the peace where 33. 52 by 31 has as many posts as 52 by 30, within half a post on the mean of ten seeds at 15 and at 150, and would be the same 33 px a tile as 56 by 31. The hull is 24% of the frame's width at 34 px.                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| A kill's experience after its pay is held in hundredths of a point, and each citizen keeps the hundredths its parts leave over.                                                                         | Rounding each kill down after its pay, as section 1 had.                                                                                                                                                                                                           | #468's review found that rounding left what stood at legs-plant paying 92% to 97% of its share on the five landings, and fodder 71% to 92%: a fodder kill at a pay of 1.83 gave 1. Section 1 already said a share's laid part pays out its whole weight; this makes it so.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| What a landing lays stays its shares, with the floor as it was.                                                                                                                                         | A share laid whole laying past its whole at a pay under 1 (#467's first choice); the floor through the peace, the map's own packs in dens paying as written (second); a share's monster at its pay times its life (third); longer life for every monster (fourth). | Laid to twice its weight at a pay down to a half, with the clock and the den as well, a share fills the plate at 15 with 26 to 76 more monsters through the peace, but every tier earns 4 to 31 points less by 9:30, since nobody kills twice its share in the time: the median on 80 by 45 falls to 82% at 15 where 150 earn 93%. #467's review also tried one and a half times the share at a pay down to two thirds: 25 to 60 more on the plate, the median 3 to 11 points down. With the clock and the den nobody at 15 is left with nothing in range through the peace, which was the reason to lay more. At 150 it moves the mean through the peace by 3 or less, since hardly any share there is laid whole. The floor through the peace pays as written, so a crowd of 15 would earn past its shares while one of 150 earns under them. Life times pay cuts what Arms 40 and 58 earn at 150 (0045). Longer life everywhere takes fodder of a citizen's own level past one blow in ordinary gear. |

## What it costs

With the clock alone, the tiers earn up to 11 points less by 9:30 at 15
and 5 at 150, since fewer packs come out before 8:00. With the den at the
landing's level as well, the median tier earns within 9 points of what it
did before on every size. Three tiers earn less than before at 15: the
first city's Arms 15, which kills more than its share, from 142% to 167%
down to 133% to 144%; the newcomers at Arms 3 on 56 by 31, from 85% to
67%; and the two citizens at Arms 40 on 68 by 38, from 57% to 39%. The
newcomers' packs can now go into the den at 8, where the median fights
them too; that is the likeliest reason for the first two, and none of it
was traced further.

Those figures count kills to 9:30, the latest march. Counted to 9:00 they
are the same within 2 points. Counted to 8:30, the march with no caller
stopped, the clock costs more, since a twelfth of a den's turns are never
owed: the median tier at 15 has earned 87% to 93% with these rules against
95% to 103% before, 5 to 16 points less on every size, and on 80 by 45 at
150 Arms 6 and Arms 23 have 72% and 86% against 83% and 96%. That is the
price of letting the callers bring the march forward.

At 15, 52 by 30 stands more at legs-plant and keeps less in its dens than
52 by 29 did, so with the clock alone its plate is thinner (44 through
the peace against 49). The den at the landing's level more than makes up
for it: 67.

## Left open

- The newcomers on the second city at 15 still run out after the
  sighting: Arms 6 has nothing in range for 36% of 8:00 to 9:30 on 68 by 38
  and 29% on 80 by 45, its ring 1 cleared. Laying past the share takes that
  to 3% on both, at the cost above. #515.
- The first city's plate at 15 holds 26% to 36% of its room through the
  peace. Nobody is left with nothing in range, but the crowd would kill
  more if there were more. Slice.md's "Known to be thin" has the numbers.
- The first city's smallest landing at 150 holds 43 laid monsters for 150
  citizens. What holds it back is posts: its dens still hold 1,150 at
  8:00, and the things on it, with the roster's dens and chests, take
  about half its posts. #498 has the numbers and the question.
- With a sixth of a den's turns after the sighting, more packs come up
  just ahead of the black. In `plate.ts --peace --generator`, at 150 on 80
  by 45, about 18 a landing are covered within 30 seconds, where the
  sighting's clock gave 5. How that reads is #473's.
- "Through the peace" in section 1 is still the estimate under the
  sighting's clock, which chose 0045's rule. The build of the clock moves
  `plate.ts --peace` with it.
- The siege's estimate places the stand-ins' 45 stations; the generator
  places 51 on 80 by 45 and 39 on the first city's. With 51 the holds move
  by 4 seconds at most and the longest by 16. #499.

## Built by

#502 (the clock and piece 5's bar), #501 (the den at the landing's level),
#500 (52 by 30) and #503 (experience in hundredths).
