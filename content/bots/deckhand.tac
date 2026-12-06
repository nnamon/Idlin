bot "Deckhand"

# The shipped program, which every chatter's citizen runs (docs/chat.md,
# section 9; docs/slice.md, section 5). It goes home to the hold by `lift_eta`
# and `way_home` (docs/tactics.md). On a landing it goes for the packs of its
# range, from 9 under its Arms to `over` above it, near ones first, and then
# waits at a den of that range for the next pack out. Nothing on a landing can
# be worked until slice piece 14, so with no pack or den left it walks about,
# and once the front is sighted it goes home. On the deck it stands its post.

# Each param is a chat command: !gather, !fight, !careful, !margin 150 and so on.
param stance = gather of gather, fight, careful
# Seconds it wants to be home before the horde reaches the hull.
param margin = 120 from 0 to 240
# Kept for the pieces that read them (drops, ground levels, downs, the ramp).
# No rule reads them yet.
param keep = any of any, magic, rare
param over = 10 from 0 to 30
param aid = 9 from 0 to 20
param ramp = board of board, guard

when danger_here > 0 as "step out" -> step_clear
when hp * 3 < max_hp and flask > 0 as "drink" -> drink
# A blade's or a maul's blow takes in every tile up to its reach, a diagonal
# step counting one, so "cut a way home" and "strike" also hit a monster in
# that square, as they must to strike from where a citizen stands off it, two
# steps from it. `threat_distance` counts a diagonal step as two, and a
# spear's or a bow's line reaches only along it (docs/tactics.md).
# A walk home that got nowhere with a monster in reach: one blocks the way,
# and out on a landing nobody passes beside it.
when lift_eta < margin * 10 + way_home and stalled > 0 and
  (threat_distance <= weapon_reach or weapon_reach < 4 and threat_distance < 9999 and
  threat_x - self_x <= weapon_reach and self_x - threat_x <= weapon_reach and
  threat_y - self_y <= weapon_reach and self_y - threat_y <= weapon_reach) as "cut a way home" ->
  attack(threat_x, threat_y)
# Home and on the deck, it takes its place aboard (docs/tactics.md, `man`).
when lift_eta < margin * 10 + way_home and aboard as "home for the march" -> man
when lift_eta < margin * 10 + way_home as "turn back" -> walk_to(hold)
when stance == careful and threat_distance <= 4 as "keep clear" -> flee(threat_x, threat_y)
when threat_distance <= weapon_reach or weapon_reach < 4 and threat_distance < 9999 and
  threat_x - self_x <= weapon_reach and self_x - threat_x <= weapon_reach and
  threat_y - self_y <= weapon_reach and self_y - threat_y <= weapon_reach as "strike" ->
  attack(threat_x, threat_y)
when stance == fight and threat_distance <= 12 as "go at it" -> step_to(threat_x, threat_y)

# The flag rules, together under the ones allowed to hold an order. One sent
# to a citizen keeps by them.
when flagged == 3 and aboard as "home as called" -> man
when flagged == 3 as "called home" -> walk_to(hold)
when flag_down as "to them" -> walk_to(flag)
when flagged and distance(flag) > 6 as "to the flag" -> walk_to(flag)
when flagged == 2 as "stay by them" -> walk_to(flag)
when flagged as "at the flag" -> wait(20)

# The packs of its range, and the dens that hold more. A careful citizen
# leaves them be. A walk_to goes all the way before it decides again, so a
# far pack or den is left alone unless its margin leaves time to walk there
# and back, about 8 ticks a tile.
when stance != careful and pack_distance(-9) <= 12 as "a pack here" ->
  walk_to(pack_x(-9), pack_y(-9))
when stance != careful and pack_distance(-9) < 9999 and
  lift_eta > margin * 10 + way_home + 8 * pack_distance(-9) as "to a pack" ->
  walk_to(pack_x(-9), pack_y(-9))
when stance != careful and den_distance(-9) < 9999 and
  lift_eta > margin * 10 + way_home + 8 * den_distance(-9) as "to a den" ->
  walk_to(den_x(-9), den_y(-9))
# Once the front is sighted a wander could take it anywhere, so with nothing
# left to go for it goes home and takes its place there. On the deck, in
# transit and on a landing, it stands its post (`man`); out on a landing with
# nothing to go for it walks about.
when lift_eta < 9999 and not aboard as "nothing left" -> walk_to(hold)
when aboard as "stand a post" -> man
otherwise as "look about" -> wander; wait(20)
