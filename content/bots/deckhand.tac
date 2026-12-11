bot "Deckhand"

# The shipped program, which every chatter's citizen runs (docs/chat.md,
# section 9; docs/slice.md, section 5). It goes home to the hold by `front_eta`
# and `way_home`, or when the horde's black comes near (docs/tactics.md). At
# the siege it goes back out and holds the wall on its side of the shield
# until `lift_eta` says the shield is about to break (`ramp`). On a landing
# it goes for the packs of its
# range, from 9 under its Arms to `over` above it, near ones first, and then
# waits at a den of that range for the next pack out. It picks up its own
# drops within 15 tiles before it goes on to the next pack, and with a full
# bag goes home over the ramp, where the bag is banked, and out again. A flag
# on a tile on a landing is a place to work: it takes the packs by the flag.
# After a fight it works the pocket's piles, seams and unlocked chests.
# On gather it goes for seams and piles first. With nothing left it goes home.
# On the deck it stands its post and fights raiders.

# Each param is a chat command: !gather, !fight, !careful, !margin 150 and so on.
param stance = fight of gather, fight, careful
# Seconds it wants to be inside the shield's bubble before the horde's front reaches it.
param margin = 30 from 0 to 240
# The least of its own drops it walks to and keeps: the drop sensors read it,
# and tools are always kept (docs/tactics.md).
param keep = any of any, magic, rare
# The work sensors and pack rules read over. The other two are for downs and the ramp.
param over = 10 from 0 to 30
param aid = 9 from 0 to 20
# At the siege: board stays aboard, wall fights at the wall until the shield
# is about to break, guard fights there until its walk to the ramp would end
# at the break and then guards the ramp.
# (The value is not "hold": that is the deck's hold, which every program knows.)
param ramp = wall of board, wall, guard

when raid_gun as "work the gun" -> man

# Standing on the black, most often the rim it takes at the sighting, it
# steps off towards home before it dodges, drinks or strikes: from 3 seconds
# on the black takes a tenth of its life each second.
when horde_distance == 0 and not aboard and stalled < 2 as "off the black" ->
  step_to(hold)

# At the sighting, an away citizen tries the next step home before dodging again.
when heard >= 12000 and lift_eta < 9999 and not aboard and
  stalled == 0 and (hp * 3 >= max_hp or flask == 0) as "head home first" ->
  step_to(hold)

# A blade, a maul or a spear strikes any of the eight tiles beside the
# citizen, and nothing farther, so "step out", "cut a way home" and "strike"
# also count a monster on a diagonal beside it, where `threat_distance`,
# which counts a diagonal step as two, reads 2. A bow's line reaches only
# along it (docs/tactics.md).
# It steps out of a blow coming, but not of a third in a row with no blow of
# its own between them and a monster in reach: then it stands and strikes,
# below. A pack whose monsters take turns at a citizen, or one that keeps its
# tile while the citizen steps out of reach and back, has a blow coming
# every time the citizen could strike, and it would go back and forth at
# them and never strike (#631). `dodged` counts the blows stepped out of
# since its last.
when danger_here > 0 and (dodged < 2 or not (threat_distance <= weapon_reach or
  weapon_reach == 1 and threat_distance < 9999 and
  threat_x - self_x <= weapon_reach and self_x - threat_x <= weapon_reach and
  threat_y - self_y <= weapon_reach and self_y - threat_y <= weapon_reach)) as "step out" ->
  set dodged = dodged + 1; step_clear
when hp * 3 < max_hp and flask > 0 as "drink" -> drink
when aboard and boarder_in_reach as "strike a boarder" ->
  set dodged = 0; attack(boarder_x, boarder_y)
when aboard and boarder_distance == 0 as "step back from a boarder" ->
  step_to(boarder_x, boarder_y)
# At the siege, on wall or guard, it goes out to the wall where it last came
# in and fights the swarm `siege_distance` finds there, the darkest or weakest
# arc of its side first (`hold_wall`). On wall it goes aboard once the shield
# would break within 20 seconds and the walk to the ramp if nothing more were
# killed; `lift_eta` never reads past the real break, so it is aboard in time.
# On guard it fights until its walk to the ramp would end at the break, and
# then stands at the ramp's foot until 5 seconds before the lift. A guard on
# the far side of a wide bubble has more walk than the 300 ticks from the
# break to the lift: one of 50 guards in 150 stood 54 steps from the foot at
# the break (city 1, seed 4), and 22 of the 50 were stripped when all fought
# to the break. Leaving with 15 seconds to spare left 19 stripped, queued
# behind the crowd going up the ramp.
when ramp_phase == 1 and shield > 0 and ramp != board and heard < 12000 and
  (ramp == guard and lift_eta >= 300 + way_home or
  lift_eta >= 500 + way_home) as "hold the wall" -> hold_wall
when ramp_phase == 1 and ramp == guard and heard < 12000 as "guard the ramp" -> guard_ramp
# It goes home by its margin, or sooner when the horde's black comes within 9
# steps. From the sighting a citizen whose chatter is away (nothing typed in
# 20 minutes, docs/chat.md) goes home and stays aboard (docs/slice.md,
# section 5).
# While a monster bars the way home, cutting through wins over walking: a
# walk home that would go up to a monster on the next step and stop there
# (`bar_distance`, with no short way round it) strikes that monster, and
# only that one, until it falls or moves aside. A walk tried in between gets
# nowhere and costs a pause, and the nearest monster, which "cut a way home"
# below strikes, need not be the one in the way: one ringed by a pack struck
# once in ten ticks, at whichever stood nearest, until it went down (city 1
# medium, seed 61), and one struck a brute for 500 ticks while a pack
# monster held the tile on its way (city 2 large, seed 89).
when (ramp_phase > 0 or front_eta < margin * 10 + way_home or horde_distance < 9 or
  heard >= 12000 and lift_eta < 9999) and bar_distance == 1 as "clear the way home" ->
  attack(bar_x, bar_y)
# A walk home that got nowhere with a monster in reach: one blocks the way.
# A blow struck here leaves `dodged` as it was, so once it has stepped out
# of two blows on the way home it stands and cuts through. Each step out
# took it off its way and the next walk home back beside the monster, one
# blow struck for every two stepped out of: one spent 400 ticks so at a brute
# by the rim until the black came (city 2 small, seed 69).
when (ramp_phase > 0 or front_eta < margin * 10 + way_home or horde_distance < 9 or
  heard >= 12000 and lift_eta < 9999) and stalled > 0 and
  (threat_distance <= weapon_reach or weapon_reach == 1 and threat_distance < 9999 and
  threat_x - self_x <= weapon_reach and self_x - threat_x <= weapon_reach and
  threat_y - self_y <= weapon_reach and self_y - threat_y <= weapon_reach) as "cut a way home" ->
  attack(threat_x, threat_y)
# Home and on the deck, it takes its place aboard (docs/tactics.md, `man`).
when (ramp_phase > 0 or front_eta < margin * 10 + way_home or horde_distance < 9 or
  heard >= 12000 and lift_eta < 9999) and aboard as "home for the march" -> man
# Away citizens reassess each step on the way back as packs and the front move.
when heard >= 12000 and lift_eta < 9999 as "head home" -> step_to(hold)
when ramp_phase > 0 or front_eta < margin * 10 + way_home or horde_distance < 9 as "turn back" ->
  walk_to(hold)
when stance == careful and threat_distance <= 4 as "keep clear" -> flee(threat_x, threat_y)
when boarder_distance == 9999 and (threat_distance <= weapon_reach or
  weapon_reach == 1 and threat_distance < 9999 and
  threat_x - self_x <= weapon_reach and self_x - threat_x <= weapon_reach and
  threat_y - self_y <= weapon_reach and self_y - threat_y <= weapon_reach) as "strike" ->
  set tries = 0; set dodged = 0; attack(threat_x, threat_y)
# Drops come ahead of everything but staying alive, turning back and the
# fight in hand (docs/slice.md, section 3.4): one within a step is picked up,
# and it walks to one of its own within 15 tiles, then to one it may carry
# home for another or keep. A walk that got nowhere twice leaves the drop to
# the rules below for a while. So does a third walk to the same drop with no
# pick-up and no blow struck since the first. A drop beside a monster is one
# such: the walk ends in its reach, "step out" takes the citizen back before
# it can strike or pick up, and each walk moves, so `stalled` never counts.
# Given up, the drop waits for the citizen's next blow or pick-up, and the
# pack rules below send it at the monster. `tries` counts the walks, to the
# drop at `tried_x`, `tried_y`. A drop 15 tiles off can be a walk of a
# hundred steps round walls, so, as with a pack, the walk there and back
# (`way_drop`) has to fit inside the margin.
when drop_distance(mine) == 0 or drop_distance(theirs) == 0 as "pick up" ->
  set tries = 0; pick_up
when drop_distance(mine) <= 15 and stalled < 2 and
  (tries < 3 or drop_x(mine) != tried_x or drop_y(mine) != tried_y) and
  front_eta > margin * 10 + way_home + 2 * way_drop(mine) as "a drop of its own" ->
  set tries = tries * (drop_x(mine) == tried_x and drop_y(mine) == tried_y) + 1;
  set tried_x = drop_x(mine); set tried_y = drop_y(mine); walk_to(drop_x(mine), drop_y(mine))
when drop_distance(theirs) <= 15 and stalled < 2 and
  (tries < 3 or drop_x(theirs) != tried_x or drop_y(theirs) != tried_y) and
  front_eta > margin * 10 + way_home + 2 * way_drop(theirs) as "another's drop" ->
  set tries = tries * (drop_x(theirs) == tried_x and drop_y(theirs) == tried_y) + 1;
  set tried_x = drop_x(theirs); set tried_y = drop_y(theirs); walk_to(drop_x(theirs), drop_y(theirs))

when aid > 0 and down_distance < 9999 and stalled < 2 as "get them up" -> revive

# The flag rules, together under the ones allowed to hold an order. One sent
# home takes it home, and one sent to a citizen keeps by them.
when flagged == 3 and aboard as "home as called" -> man
when flagged == 3 as "called home" -> walk_to(hold)
when flag_down as "to them" -> walk_to(flag)
when flagged == 2 and distance(flag) > 6 as "to the flag" -> walk_to(flag)
when flagged == 2 as "stay by them" -> walk_to(flag)
# A full bag goes home, ahead of the work by a flag on a tile, which has no
# room for its drops. The walk crosses the ramp, where the bag is banked and
# the walk ends, so it decides again there and goes back out, to its flag if
# it has one (`quiet` below).
when haul >= 4 as "bank" -> set quiet = 0; walk_to(hold)
# A flag on a tile is a place to work (docs/chat.md, section 3.2). The
# citizen goes for the packs of its range standing within 12 tiles of the
# flag, the one nearest the flag first, and from each kill to the next one
# there without going back to the flag. With none there it goes to the flag,
# whatever ends a walk on the way, and stands. From 100 ticks after it got
# there the rules below have it while a pack or den of its range is left
# anywhere, until a pack comes up by the flag. With none left anywhere, as
# in transit, where the flag is a station or post on the deck, it keeps to
# the flag; so does a careful citizen, which takes no pack. `quiet` is the
# flag's age plus 1 when it got within 6 tiles of the flag with none there,
# or as near as two walks that got nowhere took it, and 0 while it works or
# is on its way. `quiet_at` is where the flag stood then, so a flag planted
# again starts the count afresh.
when flagged == 1 and stance != careful and flag_pack_distance(-9) <= 12 as "by the flag" ->
  set quiet = 0; walk_to(flag_pack_x(-9), flag_pack_y(-9))
when flagged == 1 and distance(flag) > 6 and stalled < 2 and
  (quiet == 0 or flag_age < quiet or quiet_at != flag_x * 4096 + flag_y) as "to the flag" ->
  set quiet = 0; walk_to(flag)
when flagged == 1 and
  (quiet == 0 or flag_age < quiet or quiet_at != flag_x * 4096 + flag_y) as "at the flag" ->
  set quiet = flag_age + 1; set quiet_at = flag_x * 4096 + flag_y; wait(20)
when flagged == 1 and (flag_age < quiet + 100 or stance == careful or
  pack_distance(-9) == 9999 and den_distance(-9) == 9999) and distance(flag) > 6 and
  stalled < 2 as "to the flag" ->
  walk_to(flag)
when flagged == 1 and (flag_age < quiet + 100 or stance == careful or
  pack_distance(-9) == 9999 and den_distance(-9) == 9999) as "at the flag" -> wait(20)

when aboard and not flagged and boarder_distance < 9999 as "to a boarder" ->
  step_to(boarder_x, boarder_y)

# The packs of its range, and the dens that hold more. A careful citizen
# leaves them be. A walk_to goes all the way before it decides again, so a
# far pack, den or work tile is left alone unless its margin leaves time to
# walk there and back: the walk there round walls and water (`way_pack`,
# `way_den`, `way_node`) and
# the way home from there, which is no longer than the walk back and
# `way_home` from here.
when stance == gather and node_distance(dig) == 0 as "dig" -> work
when stance == gather and node_distance(dig) < 9999 and stalled < 2 and
  front_eta > margin * 10 + way_home + 2 * way_node(dig) as "to a seam or pile" ->
  walk_to(node_x(dig), node_y(dig))
when stance == fight and pack_distance(-9) <= 12 and
  front_eta > margin * 10 + way_home + 2 * way_pack(-9) as "a pack here" ->
  walk_to(pack_x(-9), pack_y(-9))
when stance != gather and node_distance(take) == 0 as "work" -> work
when stance != gather and node_distance(take) <= 12 and stalled < 2 and
  front_eta > margin * 10 + way_home + 2 * way_node(take) as "what is here" ->
  walk_to(node_x(take), node_y(take))
when stance == fight and pack_distance(-9) < 9999 and
  front_eta > margin * 10 + way_home + 2 * way_pack(-9) as "to a pack" ->
  walk_to(pack_x(-9), pack_y(-9))
# At a den it waits off the mouth for the next pack out, which is the one
# stand on a landing with nothing in sight.
when stance == fight and den_distance(-9) <= 6 as "at the den" -> wait(20)
when stance == fight and den_distance(-9) < 9999 and
  front_eta > margin * 10 + way_home + 2 * way_den(-9) as "to a den" ->
  walk_to(den_x(-9), den_y(-9))
when stance != gather and node_distance(take) < 9999 and stalled < 2 and
  front_eta > margin * 10 + way_home + 2 * way_node(take) as "to what is left" ->
  walk_to(node_x(take), node_y(take))
# With nothing left to go for it goes home and takes its place aboard (`man`):
# its post in transit, the rail on a landing. It goes out again when a pack
# comes up. Nothing walks about.
when not aboard as "nothing left" -> walk_to(hold)
otherwise as "stand a post" -> man
