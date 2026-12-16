# Roadmap

## Idlin 3.0

Start with the [Orchard runtime](stack.md#orchard-lock) and the
[art handoff](../orchard/HANDOFF.md). The playable reference is a painted
tracked city with a fixed elevated view. The local owner admits up to 64
citizens. The circuit has six stops, including two visits to Rimewater.
Alder Basin tests longer expeditions and a siege. A hunter can program
the decision to stay after a kill, earn XP and bring home rolled gear.

### Remaining milestones

Work in this order. Each exit test needs a saved run that a second
developer can reproduce. Keep the approved landing, deck and portrait
studies available for comparison throughout.

1. **Persistent citizens.** Give citizens durable keys independent of
   names. Connect an authenticated, read-only chat adapter. Exercise a
   rename followed by another account taking the old name, disconnect,
   rejoin and duplicate delivery across an owner restart. Preserve gear
   and Following. Show more than 15 people aboard, ashore and in the Basin
   without dropping anyone from view. Verify that only the streamer can
   issue city orders.
2. **World state.** Separate durable records from what the viewer reads.
   Move route timing to integer units. Circuit stops, engines and guards
   already have stable IDs in [content.ts](../orchard/content.ts). Assign
   stable IDs to Basin sites, encounters and recipes. Define a route with
   shared points and a recipe in data. Load an older save and compare
   state hashes through a full circuit, including a restart during the
   siege. Check that the broadcast reveals no account IDs and that a
   slow viewer cannot affect outcomes.
3. **Work and combat.** Extend the bounded Tactics VM to occupations,
   expedition parties and adversaries. Follow raw materials from a landing
   through a powered workshop to a fitted upgrade. Show what stalls when
   energy runs out. Replay a fight with different orders and explain the
   change from the recorded actions. Exercise melee, archery, muskets and
   magic. Verify a faulty program cannot stop the city.
4. **Equipment and loss.** Bring existing fittings into the same inventory
   as rolled drops. Demonstrate a transfer, an XP threshold and a change
   in combat outcome from an affix. Show the worn item across directions,
   with the same citizen recognisable in their portrait. Compare death and
   missed departure against a safe return. Both losses must remove the haul
   and worn gear while preserving identity, skills and stored goods.
5. **Regions and threats.** Traverse pastoral, frozen, industrial, ancient
   and supernatural terrain. Record how geography changes a route or a
   decision at each stop. Demonstrate wildlife, predators, intelligent
   enemies, a dragon, a supernatural threat and a feral machine with
   distinct behaviour and rewards. Show the city’s working districts and
   the effect of an upgrade during a horde attack. Check the largest
   expedition from its opening view through recall and boarding.
6. **Motion and broadcast.** Start with the dragon. Inspect moving footage,
   quarter speed and individual frames for anatomy, contact, texture slip
   and recovery. Repeat for citizens, machines and other creatures. Compare
   lighting, scale and materials against the [catalogue](../orchard/CATALOGUE.md)
   and [reference scenes](../orchard/baseline.html). At desktop size, find
   a citizen in a crowd, follow danger, inspect intentions and rewards and
   return to the 35% Following wash without obscuring the action.

### Handoff check

From a clean checkout, run the gate and both
[portable and full reference checks](../orchard/README.md#build-and-verify).
Record the commit, seed or fixture, inputs, capture ticks and crew count.
Compare frame times, memory and save size with the 15-person reference
over repeated voyages. Report any growth and the worst scene. The portable
tests verify startup, controls and reconnection. Inspect motion and the
live broadcast separately.

Before parallel development resumes, have a fresh contributor follow the
documented contracts to add a content entry and an equipment layer, rebuild
the assets and replay an old save. Record any undocumented dependency as
remaining work. Keep source art, capture instructions and ownership of
shared files together in the handoff.

## Earlier milestone queue

The sections below describe the earlier package game. Its completion
claims apply to that implementation.

The issue tracker is where the actual work is listed. This page says what
exists, what is being built now, and how to tell when it is finished.
[slice.md](slice.md) has the rules and the numbers.

## What exists

The code was the camp prototype, a fixed camp with four regions round it,
until [#361](https://github.com/nnamon/Idlin/issues/361) turned the team to
the walking city ([design.md](design.md)). The world is now the city's deck
and its cycle, and the rest is built from the camp's parts.

| Part                                       | State                                                                                                                                                                                                                                      | In the slice                                                                                                                                                                  |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Simulation core: map, movement, snapshots  | done                                                                                                                                                                                                                                       | kept                                                                                                                                                                          |
| Bot VM, Tactics and its compiler           | done, with `param` and the `lift_eta`, `way_home` and pack sensors                                                                                                                                                                         | kept                                                                                                                                                                          |
| Server: real time, snapshots, WebSocket    | done; a content change keeps the world; an input log is saved beside each snapshot                                                                                                                                                         | kept                                                                                                                                                                          |
| Capture tool, metrics and the watch rubric | a 12-moment storyboard of the cycle with 15 chatters, its metrics, and the look-development, citizen and landing sheets                                                                                                                    | rebuilt with the viewer                                                                                                                                                       |
| The deck and the cycle                     | the first city's deck, the beats on their ticks, the raid, a generated landing at legs-plant; the break is a stand-in (`PLACEHOLDER_SIEGE`) because the shield is not built                                                                | the shield and siege are [#608](https://github.com/nnamon/Idlin/issues/608)                                                                                                   |
| Combat                                     | blows telegraphed by a wind-up and recovery set by weapon family and Arms (by rank for monsters); fodder, pack, brute and elite monsters in laid packs; blow and hitpoints grow with level                                                 | kept                                                                                                                                                                          |
| Skills, the bag and the bank               | experience in Melee, Hitpoints, woodcutting, fishing and cooking sets levels, and Melee stands in for Arms; a citizen carries a haul of 4 slots and banks it on the ramp                                                                   | Arms of its own once the deck's citizens have them                                                                                                                            |
| Items                                      | section 3.1's tables; kills drop by 3.2's rules; citizens pick drops up, carry them home, bank them and equip improvements, and worn gear counts in a hit; the chat commands `wear`, `stash`, `scrap` and `bench` are heard but do nothing | the bench tools                                                                                                                                                               |
| Viewer                                     | the landing from the reveal through the march is drawn live in direction C (#753); the look target's renderer draws the deck, lift-off, bags and loot poles; the shield is not drawn                                                       | direction C live ([#753](https://github.com/nnamon/Idlin/issues/753), [#754](https://github.com/nnamon/Idlin/issues/754), [#807](https://github.com/nnamon/Idlin/issues/807)) |

## The slice

One cycle of the city, 13 minutes, looping, at the quality of a finished
game: a landing with its seven phases, from the peace to the siege of the
city's shield, and the first two of four city sizes, so that a city left
running grows. Nothing else is built until it is done.

1. [#362](https://github.com/nnamon/Idlin/issues/362) the look target,
   [#363](https://github.com/nnamon/Idlin/issues/363) the sim at scale,
   [#364](https://github.com/nnamon/Idlin/issues/364) the landing generator,
   with [#415](https://github.com/nnamon/Idlin/issues/415) and
   [#416](https://github.com/nnamon/Idlin/issues/416) for its city sizes and
   its open yard, and [#365](https://github.com/nnamon/Idlin/issues/365) the
   spec.
2. The thirty-three build pieces in [slice.md](slice.md), section 11, in
   that order, each filed as one issue when the one it depends on is in
   review.
3. The watch judge playtests the running slice once a day, and what it files
   goes ahead of the next piece.

The slice is finished when all of these hold:

1. `docker compose up server client` shows the city walking its cycle at
   `localhost:4310`, and restarting the server doesn't lose progress.
2. A headless run of 100 cycles with 15 scripted chatters, and of 20 cycles
   with 150, finishes with no error and no actor stuck. The run at 15 starts
   on the first city and ends on the second, and in both runs every
   lift-off is 30 seconds after the shield breaks.
3. The determinism tests pass: the same seed and inputs give the same hash,
   and a snapshot with its input log replays to the live world's hash.
4. A tick averages 4 ms or less and none takes over 25 ms, and the viewer
   holds 60 frames a second, with 150 citizens, 700 monsters and 150
   things in the air.
5. The drop rules of [slice.md](slice.md), section 3.2, pass their tests:
   every value of the drop roll and the kind roll counted exactly against
   the weights for each rank and bonus; a level-23 citizen's share exactly
   7.67 packs, 60 fodder, 15 pack monsters and 6 brutes to every 10, and the
   laid weight of each share times its pay equal to its whole weight, or to
   5 times its laid weight where the pay is held at 5; and on a fixed seed,
   1,000,000 fodder kills giving 40,000 drops, give or take 784 (4 standard
   deviations).
6. On an hour's capture at 15 chatters, the watch judge's verdict from a
   player's seat has no "no" and no hard fail, the art director signs it
   off against the look target, and the playtester's list has nothing above
   polish.
7. A judge playing one chatter through the local chat page joins, finds
   their citizen, sends it to a den, brings a rare home, wears it and uses a
   tool on it, and can say what each command did.

## After the slice

Planned when the slice closes, as at most twelve issues, with the plan
recorded in `docs/decisions/`:

- Transit meets other things than raiders, and then another streamer's city.
- City sizes 3 and 4 and their landings, up to 184 by 104 tiles
  ([#418](https://github.com/nnamon/Idlin/issues/418)), more to do in the
  peace, biomes, bosses, deeper landings.
- A site for chatters once there is single sign-on.

Players are a scripted crowd behind a local chat page, and nothing is
deployed.
