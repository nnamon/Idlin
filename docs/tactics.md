# Tactics

For Orchard Lock chat commands, see [Ordered Tactics](../orchard/LOCAL.md#ordered-tactics).
That section lists the sensors and actions available at each decision,
including requests for kiln and loom shifts.

Tactics is the language every actor in Idlin is programmed in: adventurers and
monsters alike. A program is a short, ordered list of rules. Each time its actor
has nothing left to do, the rules are read from the top, and the first one whose
condition holds chooses what the actor does next.

```
bot "Early bird"

# Home to the hold once the front is sighted, and stay there.
when lift_eta < 9999 and distance(hold) > 0 as "heading home" -> walk_to(hold)
when lift_eta < 9999 -> wait(60)

# Until then: walk about, rest, walk about.
otherwise -> wander; wait(40); wander
```

Programs live in `content/bots/`, one per file, named `<name>.tac`. Every one of
them is compiled in the gate; a program that does not compile fails the build
with its file, line and column.

## Rules

A rule is `when <condition> -> <what to do>`. A condition holds when its value
is not zero. `otherwise -> …` always holds, so it goes last; nothing may follow
it. A program with no `otherwise` stands still when no rule holds.

A rule may be given a short name with `as "…"`, such as `as "turn back"`.
The name is for where a program's rules are listed with the one in charge
marked, which nothing on screen does yet. Without one, the condition itself
is used.

The first line may name the bot: `bot "Lumberjack"`.

A `#` starts a comment that runs to the end of the line. A long rule can be
wrapped after `->`, `;`, `,`, an operator, or inside brackets.

## What to do

After `->` comes an action, or several separated by `;`.

- One action: the actor does it.
- Several actions: the actor does them in order, one each time it is asked, for
  as long as this rule stays the one in charge. If another rule takes over, the
  sequence starts from the beginning the next time.
- `set name = value` before an action stores a value in the program's memory.
  A rule must end with an action.

## Values

- Whole numbers, from -2147483647 to 2147483647. Arithmetic wraps around at
  those limits. A `%` after a number is only for reading: `40%` is 40.
- `+ - * /` and `mod` for the remainder (there is no `%` operator). Division drops the remainder. Dividing by zero stops the
  decision: the actor stands confused for a moment, then tries again.
- Comparisons `< <= > >= == !=` give 1 or 0. They don't chain: write
  `a < b and b < c`, not `a < b < c`.
- `and`, `or`, `not`. The right side of `and` and `or` is only worked out when
  the left side has not already settled the answer.
- Brackets group. `*`, `/` and `mod` bind tighter than `+` and `-`, which bind
  tighter than comparisons, then `not`, then `and`, then `or`.

## Memory

`set trips = trips + 1` stores a value under a name of your choosing. Memory is
kept between decisions and starts at 0. A program can remember up to 15
things. A decision that is stopped by a mistake changes nothing in memory.

## Params

A program declares the numbers its chatter sets from chat, above its rules
and after the bot line:

```
param margin = 120 from 0 to 240
param stance = gather of gather, fight, careful
param tries = 3
```

- `from … to …` gives the range; a value typed outside it is refused. A param
  with no range takes any whole number from 0.
- `of a, b, c` names the values, which are 0, 1, 2 and on. The default is one
  of them. The names are constants in the program, so `stance == fight` reads,
  and no two params may share one.
- A program may declare 8 params. A param is read like a sensor (`margin * 10`)
  and cannot be set by the program.

Every param is a chat command for the citizens that run the program:
`!margin 150` and `!set margin 150` set a number (`!lean -2` for one whose
range goes below 0), `!stance fight` and `!fight` a named value
(docs/chat.md, section 3.3). The values are kept on the citizen and read at
each decision, so a change needs no compile. Each accepted change costs one
of the citizen's two tokens, which come back one every 200 ticks. If the
program reads the param anywhere, the change also ends what the citizen is
doing at the next tile or the end of its blow, so its program decides again;
a param no instruction reads leaves the citizen to carry on. Setting the
value it already has costs nothing.

## The flag

`!go <where>` plants a citizen's flag, `!home` plants it at home and `!free`
takes it down, at the same cost as a param. A program reads it with
`flagged`, `flag_age`, `flag_down`, `flag_pack_distance(n)` and the rest of
the flag sensors, and `flag`, which stands for the flag's place as `hold`
stands for the hold's: `walk_to(flag)`, `distance(flag)`. A flag on a
citizen is where that citizen is. Planting or taking down a flag ends what
the citizen is doing, as a param change does, only if the program reads the
flag. Every flag comes down at lift-off, and a flag on a tile or at home
also comes down as the legs plant.

`<where>` is looked up in this order, and the first step that matches wins:
`home`, which is the hold; a compass point (`north` or `n` to `northwest` or
`nw`, the walkable tile nearest a point 12 tiles from the hold that way); a
place, typed with spaces for underscores (`!go fore hatch`); a citizen by username, or `@name` for a citizen only. A
name matches whole, or by a prefix of three letters or more that only one name
in that step has. A word that matches nothing, or a prefix two names in the
step share, is refused.

After each decision the citizen keeps whether its program took the flag: it
followed it if the rule that won reads the flag or comes after one that does,
and it held it if the rule that won is above every rule that reads it. So a
program that keeps its flag rules together, under the rules allowed to
outrank an order, shows who was ordered and which rule said no.

## Places

Each map names its places. A place stands for its position, and can be given
wherever a sensor or an action wants an x and a y: `walk_to(hold)`,
`distance(guns)`. Programs are compiled with the places of the first city's
deck: `aft_hatch` and `fore_hatch`, the two hatches citizens come up
through, `hold` amidships and `guns` at the bow. A landing adds its own,
`ramp` at the foot of the ramp, `city` and its dens and caches, which `!go`
finds but a program cannot name, since a landing is only known once the legs
plant.

## The ground

The world stands on one map at a time, in world coordinates. The city's
ground is its deck while it walks and, from legs-plant to lift-off, the
landing it has set down on with the hull in its middle
(`packages/sim/src/deck.ts`). The deck keeps the same world coordinates on
both, so a place on the deck is in the same spot either way, and nobody
aboard moves when the ground changes. Positions, places, `self_x` and
`self_y` are all in world coordinates.

- The only way between the deck and the ground is the ramp: a step off the
  deck's edge onto the ground is no step, so `walk_to` goes round by the
  ramp, and a knockback stops at the edge. The ramp is up, and not walkable,
  until 3:20 of each cycle.
- `wander` picks a tile anywhere on the ground, deck or landing.
- `distance` is the straight grid line, so it says nothing about how far the
  walk is.

A world can also be made on one fixed map with no cycle (`createWorld`),
which the tests of fights, walks and programs use; the camp's maps are kept
for them in `packages/sim/src/fixtures/`.

## Posts aboard

Every tile of a city's deck has two seats, and each seat is a place one
citizen can hold (`packages/sim/src/deck.ts`). Fifteen seats are duty posts:
the two guns, two citizens each, the engine, the forge and its bellows, two
benches, the crane, the hold, the galley, the chart table, the wheel and the
lookout. The rest are places off watch (bunks, the wall, the rail and the
open deck), except the two tiles the carrier walks to, which nobody is given.

`man` takes a citizen to its place and keeps it there. The first time a
citizen calls it, the world gives it the nearest duty post nobody holds, or
when all fifteen are held, the first free place off watch, bunks first. The
post stays the citizen's through landings, so it comes back to the same one
each transit. Standing at its place, `man` waits 20 ticks before the program
decides again. The citizen on the hold's post walks a round instead: it
waits at the hold, carries to the forge or the galley (in turn), waits
there and walks back, every 12 seconds. A citizen whose post's tile is full,
with someone standing there who is not at its own place, trades posts with
that one.

From 1:30 of the transit the watch changes, one pair every 3 seconds: the
citizen longest off watch takes the duty post of the one longest on, and
that one goes to a free place off watch. With 15 aboard or fewer nobody is
off watch, and nothing changes.

During a live raid `raid_gun` reads 1 for a citizen with a gun assigned
through `man`. Both assigned citizens work the gun by standing at their
posts. `boarder_distance` gives grid steps to the raid target or 9999 when
none is aboard. `boarder_x` and `boarder_y` give its tile, or the citizen's
tile when there is no target. `boarder_in_reach` reads 1 when a blow aimed
at the target reaches its tile. Deckhand works its assigned gun unless
called away. It fights boarders in reach and walks to the next one, taking
a boarder with a crate first, then one at a hatch. For a spear or bow user
sharing a boarder's tile, `step_to` that tile takes a step to get a clear shot.

While the legs plant and the ramp is up, a citizen on the deck that walks
for a tile off it (with `walk_to` or `step_to`) goes to the free seat
nearest the head of the ramp instead and waits there. Once the ramp is down,
a citizen that comes back up it is given a place at the rail, the ramp's
side first, and `man` keeps it there until the city lifts. Off the deck, or
on a world of one map, `man` is a pause like `idle`. `aboard` says whether
the citizen stands on the deck itself.

## Sensors and actions

Sensors read the world; they go in conditions and values. Actions do something;
they go after `->`. A sensor that takes no values is written without brackets.
The camp's clock and firelight sensors are retired: their numbers stay taken,
and a program that names one does not compile.

<!-- generated: system calls -->

| Name                 | Kind   | Takes | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------- | ------ | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `self_x`             | sensor | 0     | The tile column this actor stands on.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `self_y`             | sensor | 0     | The tile row this actor stands on.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `hour`               | sensor | 0     | Retired: the camp's game hour.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `minute`             | sensor | 0     | Retired: the camp's game minute.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `walkable`           | sensor | 2     | 1 if tile (x, y) can be walked on, else 0.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `distance`           | sensor | 2     | Steps in a straight grid line from here to (x, y).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `idle`               | action | 0     | Do nothing for a moment.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `wait`               | action | 1     | Do nothing for the given number of ticks (5 to 600).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `walk_to`            | action | 2     | Walk to tile (x, y), round anyone in the way; if it is taken or cut off, as near as possible. A way round more than 8 steps longer is taken only after a move got nowhere (`stalled` above 0). Sent to a laid monster's tile, a citizen stops beside it, where its blow reaches it.                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `wander`             | action | 0     | Walk to a walkable tile chosen at random on the ground this actor stands on. A resident stops on the free tile nearest it, as `walk_to` does.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `hp`                 | sensor | 0     | This actor's hitpoints.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `max_hp`             | sensor | 0     | The most hitpoints this actor can have.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `threat_x`           | sensor | 0     | The column of the nearest enemy, or this actor's own if there is none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `threat_y`           | sensor | 0     | The row of the nearest enemy, or this actor's own if there is none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `threat_distance`    | sensor | 0     | Steps in a straight grid line to the nearest enemy, or 9999 if there is none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `threat_hp`          | sensor | 0     | The nearest enemy's hitpoints, or 0 if there is none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `danger`             | sensor | 2     | Ticks until an enemy's attack lands on tile (x, y), or 0 if none is coming.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `danger_here`        | sensor | 0     | Ticks until an enemy's attack lands where this actor stands, or 0.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `attack`             | action | 2     | Wind up and strike towards (x, y): an adventurer with its weapon, in the nearest of eight directions; a monster in a line up, down, left or right.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `step_clear`         | action | 0     | Walk to the nearest tile no enemy attack is about to land on. A citizen passes over tiles where two others wait or are walking to stop.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `flee`               | action | 2     | Walk up to three tiles along the way that leads farthest from (x, y); five if it has to go round something that steps into the way and blocks it (a monster for an adventurer, an adventurer for a monster).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `threat_recovering`  | sensor | 0     | Ticks after this one that the nearest enemy still needs to get its balance back after its last blow: 0 if it can act on the next tick, or if there is no enemy.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `step_to`            | action | 2     | Take the first step of the way `walk_to` would go to tile (x, y); a citizen goes on past tiles where two others wait or are walking to stop, short of a monster's reach unless that is (x, y). On a way round people more than 8 steps longer, take the steps up to where the rest of it is not. On the ground, a step that takes a citizen no nearer, with a laid monster closing on it from a tile beside it, is not taken.                                                                                                                                                                                                                                                                                |
| `stalled`            | sensor | 0     | How many decisions in a row, up to 1000, chose to move (`walk_to`, `wander`, `step_clear`, `flee` or `step_to`) and found nowhere to go. A citizen's walk given up because two who stand still held it back counts as one. 0 after any other decision.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `level`              | sensor | 1     | This adventurer's level, 1 to 99, in a skill: `melee`, `hitpoints`, `woodcutting`, `fishing` or `cooking`. 0 for anything else, and for a monster.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `xp`                 | sensor | 1     | This adventurer's experience in a skill, as for `level`; 0 for anything else.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `bag_free`           | sensor | 0     | How many of the bag's 12 slots are empty.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `carrying`           | sensor | 1     | How many of a good (`logs`, `raw_fish`, `cooked_fish` or `burnt_fish`) are in the bag; 0 for anything else.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `banked`             | sensor | 1     | How many of a good are in this adventurer's bank, as for `carrying`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `at_bank`            | sensor | 0     | 1 if this actor stands next to the bank chest, where it can deposit and withdraw, else 0.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `deposit`            | action | 2     | At the bank, put up to the given number of a good from the bag into the bank: deposit(logs, 5). Away from it, nothing happens.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `withdraw`           | action | 2     | At the bank, take up to the given number of a good out of the bank, as many as there are empty slots for.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `bank_all`           | action | 0     | At the bank, put everything in the bag into the bank.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `node_distance`      | sensor | 1     | Steps in a straight grid line to the nearest free work tile of a node of that kind: 0 when already there, 9999 if there is none. Landing kinds are pile, seam, chest, take (any) and dig (pile or seam).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `node_x`             | sensor | 1     | The column of the tile `node_distance` measures to, or this actor's own if none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `node_y`             | sensor | 1     | The row of the tile `node_distance` measures to, or this actor's own if none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `chop`               | action | 0     | Beside a tree this adventurer may cut, try for a log, then stand for 12 ticks. Without one, or with a full bag, nothing happens.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `fish`               | action | 0     | Beside a fishing spot this adventurer may fish, try for a raw fish, as `chop` does.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `at_fire`            | sensor | 0     | 1 if this actor stands within two steps of a campfire tile, where it can cook, else 0.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `cook`               | action | 0     | At the fire, cook a raw fish from the bag over a log from the bag, then stand for 18 ticks. The log burns up and the fish comes out cooked, or burnt.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `eat`                | action | 0     | Eat a cooked fish from the bag for up to 6 hitpoints. At full hitpoints, or with none, nothing happens.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `threat_friends`     | sensor | 0     | How many of the nearest enemy's own kind stand within 4 steps of it, not counting itself; 0 if there is no enemy.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `friends_near`       | sensor | 1     | How many of this actor's own kind (citizens, or monsters of its kind), not counting itself or citizens mending after a down, stand within the given number of steps of it; 0 below 0.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `lit_here`           | sensor | 0     | Retired: whether this actor stood in the camp's firelight.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `threat_lit`         | sensor | 0     | Retired: whether the nearest enemy stood in the camp's firelight.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `threat_moving`      | sensor | 0     | 1 if the nearest enemy is walking (partway through a step, or with more of a walk ahead of it), else 0, and 0 if there is none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `lit_enemies`        | sensor | 0     | Retired: how many of this actor's enemies stood in the camp's firelight.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `lit_mending`        | sensor | 0     | Retired: how many citizens lay mending in the camp's firelight.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `weapon_reach`       | sensor | 0     | How many steps out this actor's blow reaches, counting a diagonal step as one: 1 with a blade, a maul or a spear, 9 with a bow, and a monster's reach.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `flask`              | sensor | 0     | Drinks left in this actor's flask, 0 to 3; always 0 for a monster.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `drink`              | action | 0     | Drink from the flask for 40% of the most hitpoints this actor can have. At full hitpoints, or with the flask empty, nothing happens.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `flagged`            | sensor | 0     | What this citizen's flag is on, as its chatter planted it with `!go`: 0 with no flag, 1 for a tile, 2 for a citizen, 3 for home.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `flag_x`             | sensor | 0     | The column of the flag, or this actor's own with no flag. `flag` stands for the flag's place: `walk_to(flag)`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `flag_y`             | sensor | 0     | The row of the flag, or this actor's own with no flag.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `flag_age`           | sensor | 0     | Ticks since the flag was planted, or 0 with no flag.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `flag_down`          | sensor | 0     | 1 if the flag is on a citizen who is down, else 0.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `heard`              | sensor | 0     | Ticks since this citizen's chatter last typed anything, up to 864000.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `lift_eta`           | sensor | 0     | Ticks until lift-off, or 9999 before the front is sighted. Before the break: front_eta, then the ticks the shield would last if nothing more were killed and nobody struck anything, found by running the siege forward from now, and 300 more, 9998 at most; it never reads past the real lift-off. From the break, the ticks to lift-off. On a world of one map, 9999.                                                                                                                                                                                                                                                                                                                                     |
| `way_home`           | sensor | 0     | Ticks the walk home takes from here: to the hold on the city's deck, from the siege on to the ramp's foot, or to `camp` on a world of one map that has one. From the sighting, where the horde's black would cut that way off first, it reads `front_eta` less the ticks left to set out, so `front_eta < margin * 10 + way_home` comes true `margin` seconds before the way goes under. 9999 if there is no way.                                                                                                                                                                                                                                                                                            |
| `pack_distance`      | sensor | 1     | Steps in a straight grid line to the nearest monster of a pack laid on the landing whose level is from this citizen's Arms plus n to its Arms plus its `over` param, with n from -9 to 30. 9999 if there is none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `pack_x`             | sensor | 1     | The column of the monster pack_distance(n) finds, or this actor's own if there is none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `pack_y`             | sensor | 1     | The row of the monster pack_distance(n) finds, or this actor's own if there is none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `den_distance`       | sensor | 1     | Steps in a straight grid line to the mouth of the nearest den with packs still inside whose level is in the range pack_distance(n) takes. 9999 if there is none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `den_x`              | sensor | 1     | The column of the den den_distance(n) finds, or this actor's own if there is none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `den_y`              | sensor | 1     | The row of the den den_distance(n) finds, or this actor's own if there is none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `man`                | action | 0     | On the deck, walk to this citizen's place aboard or stand at it for 20 ticks: its post, given the first time (the nearest free duty post, else a place off watch), or on a landing its place at the rail. The hold's post is a walk to the forge or the galley and back. Off the deck, or with no city, a pause.                                                                                                                                                                                                                                                                                                                                                                                             |
| `aboard`             | sensor | 0     | 1 if this actor stands on the city's deck (not the ramp), else 0.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `haul`               | sensor | 0     | How many of the bag's 4 slots this citizen's haul fills, 0 to 4: an item takes one, tools stack 5 to a slot and salvage 10. 0 for a monster.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `drop_distance`      | sensor | 1     | Steps in a straight grid line to the nearest drop this citizen would pick up and has room for: of its own at or above its `keep` param (tools always) with `mine`, or of another's it may carry home for them or keep with `theirs`. 0 when it is within a step, diagonals too, where `pick_up` takes it; 9999 if there is none.                                                                                                                                                                                                                                                                                                                                                                             |
| `drop_x`             | sensor | 1     | The column of the drop drop_distance(n) finds, or this actor's own if there is none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `drop_y`             | sensor | 1     | The row of the drop drop_distance(n) finds, or this actor's own if there is none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `pick_up`            | action | 0     | Pick up a drop within a step that drop_distance would find, its own before another's and the better first. A full bag swaps its worst item of its own for a better one, which goes back on the ground. With none, nothing happens.                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `flag_pack_distance` | sensor | 1     | Steps in a straight grid line from this citizen's flag to the monster nearest it of those pack_distance(n) takes. 9999 with no flag, or if there is none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `flag_pack_x`        | sensor | 1     | The column of the monster flag_pack_distance(n) finds, or this actor's own if there is none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `flag_pack_y`        | sensor | 1     | The row of the monster flag_pack_distance(n) finds, or this actor's own if there is none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `way_pack`           | sensor | 1     | Ticks the walk to the monster pack_distance(n) finds takes from here, round walls and water, as `way_home` counts them. From the deck while the ramp is up, the walk to the ramp's head and the straight line on from there. 9999 if there is none, or no way, or from the sighting if the horde's black holds that tile before this actor could walk there and back. From the sighting, where the black cuts that tile off from home sooner than here, at least half of the walk there and `way_home` from there, less `way_home` from here, so `front_eta > margin * 10 + way_home + 2 * way_pack` holds only while it would still be inside its margin there. `way_den` and `way_node` read the same way. |
| `way_den`            | sensor | 1     | Ticks the walk to the den den_distance(n) finds takes from here, as `way_pack` counts them. 9999 if there is none, or no way.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `horde_distance`     | sensor | 0     | Steps in a straight grid line to the nearest tile of ground the horde's black holds. 9999 if it holds none within 24 steps, or on the strip and yard from the siege on.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `work`               | action | 0     | Work a pile, seam or unguarded chest from its work tile.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `raid_gun`           | sensor | 0     | 1 if this citizen is assigned to a gun during a live raid and has no flag.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `boarder_distance`   | sensor | 0     | Grid steps to the raid target, or 9999 if there is none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `boarder_x`          | sensor | 0     | The raid target's column, or the citizen's own if there is none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `boarder_y`          | sensor | 0     | The raid target's row, or the citizen's own if there is none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `boarder_in_reach`   | sensor | 0     | 1 if a blow aimed at the raid target reaches its tile.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `down_distance`      | sensor | 0     | Steps to a fallen citizen within aid range (9 tiles if undeclared), the flag first, else the nearest. 9999 with nobody to help.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `revive`             | action | 0     | Go to clear footing beside the citizen found by down_distance. Kneel there for 40 ticks to get it up. A citizen on the edge of the black can be helped from a clear tile.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `way_node`           | sensor | 1     | Ticks the walk to the work tile node_distance(kind) finds takes from here, as `way_pack` counts them. 9999 if there is none, or no way.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `ramp_phase`         | sensor | 0     | 1 from the siege to five seconds before lift-off, 2 for the last five seconds, 0 otherwise.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `guard_ramp`         | action | 0     | Take free ground at the ramp's foot, or near it but clear of the way in, and strike enemies in reach. With no ground left, go aboard.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `way_drop`           | sensor | 1     | Ticks the walk to the drop drop_distance(n) finds takes from here, as `way_pack` counts them. 9999 if there is none, or no way.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `bar_distance`       | sensor | 0     | Steps along the way home to the monster that ends a walk home from here: from the sighting, where no way that keeps 3 tiles from every monster is at most 24 steps longer than the way through them, and the way round them is more than 8 steps longer, the walk goes up to the first of them on the way through. 1 when it stands on the next step. 9999 if no monster ends the walk.                                                                                                                                                                                                                                                                                                                      |
| `bar_x`              | sensor | 0     | The column of the monster bar_distance finds, or this actor's own if there is none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `bar_y`              | sensor | 0     | The row of the monster bar_distance finds, or this actor's own if there is none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `front_eta`          | sensor | 0     | Ticks until the horde's front reaches the shield's bubble, 0 from then on, or 9999 before the front is sighted and on a world of one map.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `shield`             | sensor | 0     | The part of its pool the city's shield has left, 0 to 100, rounded up, so 0 only with no shield standing.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `siege_distance`     | sensor | 0     | Grid steps to the siege swarm this citizen takes at the wall, or 9999 if there is none: of the swarms at a station on the arcs of the posts within a sixth of the way round the foot of its side, at any level up to its Arms plus `over`, one it has struck first, then one on a dark post's arc, then one on the lit post with the least condition left; of those, one fewer than three citizens are striking, one nobody is striking before one somebody is, and the nearest.                                                                                                                                                                                                                             |
| `siege_x`            | sensor | 0     | The column of the swarm monster siege_distance finds, or this actor's own if there is none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `siege_y`            | sensor | 0     | The row of the swarm monster siege_distance finds, or this actor's own if there is none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `side_x`             | sensor | 0     | The column of this citizen's side: the tile of the bubble's foot where it last came in this landing, or one drawn from its account if it has not been out.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `side_y`             | sensor | 0     | The row of this citizen's side, as side_x finds it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `hold_wall`          | action | 0     | During the siege while the shield holds: strike the swarm siege_distance finds from outside the bubble, or walk to ground it can be struck from; with none, wait at this citizen's side.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

<!-- end generated -->

There are ten ticks in a second of stream time. The city's cycle is 7,800
ticks when the landing leaves room for it ([slice.md](slice.md), section 1).

## Fighting

Adventurers and monsters are enemies; nobody else is. Each kind of actor has
hitpoints and one attack. An adventurer has `40 + 10L + L*L/5` hitpoints at
its Hitpoints level L ([plan.md](plan.md), section 2.1), 50 at level 1, and its blow is the
base blow of its Melee level, `6 + L + L*L/20`: 7 at level 1, 21 at level 10,
times its weapon's share of the hit. One swing in 20 is a crit and does
double. A monster's blow is its kind's `damage`, and monsters do not crit.
What a blow takes off is worked out as section 4.1 of [slice.md](slice.md)
says. Citizens wear no armour yet, so for now a blow on one is the monster's
`damage`, and a citizen's blow is its weapon's share of the blow, less the
armour of a monster of rank `brute` or `elite`.

`attack(x, y)` strikes in the direction of (x, y). It does not land at once.
The tiles it will hit are marked for the length of the wind-up, then the blow
lands on any enemy standing on them, and the attacker needs a moment to
recover. It cannot move or decide anything from the start of the wind-up to the
end of the recovery. A monster strikes in a line as long as its kind's
`reach`, up, down, left or right, whichever is nearer to (x, y). An adventurer
turns to the nearest of eight directions, the diagonals included, and strikes
with its weapon. Every adventurer holds a blade for now; a `spawn` input can
give it another family.

| Weapon  | Tiles it strikes                                          | Wind-up + recovery | Hit  | Knockback | `weapon_reach` |
| ------- | --------------------------------------------------------- | ------------------ | ---- | --------- | -------------- |
| `blade` | an arc: the three tiles facing it                         | 2 + 2 ticks        | 100% | a quarter | 1              |
| `maul`  | a half ring: the three tiles facing it and the two beside | 4 + 4              | 220% | two tiles | 1              |
| `spear` | the one tile it faces                                     | 2 + 2              | 120% | one tile  | 1              |
| `bow`   | an arrow's line, nine tiles; the arrow stops in the first | 3 + 2              | 100% | a quarter | 9              |

The times are at Melee 1. A tick comes off the recovery at Melee 30 and one
off the wind-up at Melee 60. Ground that cannot be walked on is never struck,
and a bow's line ends at the first such tile. A blade, a maul or a spear
strikes only the tiles beside the citizen, so it fights standing next to
what it hits. A maul's or a spear's knockback puts the target out of reach,
and one of the two has to close again before the next blow.

An arrow is loosed when the bow's wind-up ends and flies a tile a tick along
its line, so it reaches a monster six tiles off six ticks later. It hits the
first enemy it comes to and stops in it; a monster that has stepped off the
line by then is missed. `weapon_reach` gives the farthest tile a blow
reaches, counting a diagonal step as one, so a program can keep its
distance with a bow and close in with a maul.

A blade, a maul or a spear hits a target on any of the eight tiles beside
the citizen, whichever way it lies. `threat_distance` counts a diagonal step
as two, so a monster on a diagonal beside the citizen reads 2 there against
a `weapon_reach` of 1; Deckhand also compares `threat_x - self_x` and
`threat_y - self_y` with `weapon_reach` for that. A bow hits only along its
line, so the target has to be on the same row, the same column or a
diagonal, and on a diagonal it is in reach at up to twice `weapon_reach`.
This program strikes only at a target
on one of those lines and steps towards any other, which works for every
weapon:

```
when (threat_x == self_x or threat_y == self_y) and threat_distance <= weapon_reach as "strike" -> attack(threat_x, threat_y)
when (threat_x - self_x == threat_y - self_y or threat_x - self_x == self_y - threat_y) and threat_distance <= 2 * weapon_reach as "strike" -> attack(threat_x, threat_y)
otherwise -> step_to(threat_x, threat_y)
```

A hit knocks the monster back along the way the blow faced, in quarter
tiles: a blade's four hits move it a tile. Knockback moves it a whole tile at
a time, and a wall, the deck's edge or someone in its way stops it,
and what is left of the push is lost. A monster that is moved stops walking,
and one winding up a blow takes it with it: the blow lands from where it now
stands, facing the same way. What is left under a tile is put back to 0 when
it next takes a step.

A hit can leave a status, as section 4.2 of [slice.md](slice.md) sets out.
For now the one a program will meet is the stagger: a hit whose physical
part is at least a tenth of a monster's most hitpoints starts its wind-up
again from the beginning, and it cannot be staggered again for 2 seconds. A
maul's 15 at Melee 1 staggers a monster of 159 hitpoints or fewer; citizens
are never staggered. On a landing with an element, a monster deals half its
blow in that element and resists it by 40%, and its hits can burn, chill or
shock a citizen. Burns, chills, freezes and shocks from a citizen's own
blows come with gear that adds an element.

`flask` is how many drinks are left in the flask, 3 when full. `drink` gives
back 40% of the most hitpoints, 8 of an adventurer's 20, and at full
hitpoints, or with the flask empty, nothing happens. A drink comes back for
every 20 kills, counted only while one is missing, and the flask is full
again after a down, which carries the citizen aboard.

`danger(x, y)` and `danger_here` say how many ticks are left before an enemy's
blow lands on a tile, so a program can get out of the way:

```
when danger_here > 0 as "step out" -> step_clear
when threat_distance <= 1 as "strike" -> attack(threat_x, threat_y)
otherwise -> walk_to(hold)
```

Adventurers walk through each other, so nobody can hold a narrow way against
the rest; monsters and adventurers cannot pass through each other. No more
than two citizens with no walk left stand on one tile: one that stops where
two others have stopped walks on to the nearest tile with room before its
program decides again. Monsters standing round it can leave it no empty
tile to walk to; then it walks to the nearest one fewer than two have stopped
on and no blow is about to land on (or, if a blow is about to land where
it stands, the nearest such tile even in a blow), and only if there is none
of those either does it stay where it is. A
citizen's walk does not
end on a tile where two others have stopped, are held up or are walking to
stop, and
`step_to` goes on past such a tile, so two who stand still in a narrow way
hold nobody up. It does not go on past one into a monster's reach, unless
that is the tile asked for: a third fighter behind two who strike from where
they stand waits behind them. Citizens held up with a walk left, most often
by a monster on the next tile, count towards a tile's two as well: one does
not step onto a tile where two already wait if it could not walk on from
there, so a held crowd queues back two to a tile, and a third held up on a
tile steps to the nearest tile with room no more than three steps off, then
comes back the same way when there is room. A citizen with a blow about to
land on its own tile is not held back by a queue of waiting citizens, so
they don't keep a `step_clear` in the blow, but it is still held back from a
full tile where its walk ends or a monster stands on the step after it. A
citizen stepping onto a tile counts there already if its walk ends there or
someone stands on its next tile. An actor
that is walking already counts as standing on the tile it is stepping onto,
and a blow lands on every enemy on a marked tile. A monster with no hitpoints
left is gone. A citizen with none is carried aboard with full hitpoints and
rests there for fifteen seconds (see Monsters, below).

From the sighting the horde's black changes how a citizen walks
(docs/slice.md, section 1). Its walk keeps off ground the black will hold
by the time it gets there. While its own way home is open, the walk also
keeps off ground it would reach after the last tick it could set out from
there and still get home ahead of the black, counting twice its own pace to
each tile and 3 seconds in hand, so it does not walk into a pocket whose
way out the black takes first. A walk home keeps the time it has in hand
instead: its first step takes no tile the black would cut off from home
sooner than its own, and later steps spend at most 3 seconds of that time,
so it does not go round by the rim. Where the way home through monsters
passes within 2 tiles of one (a diagonal step counting as one), it first
looks for a way that keeps at least 3 tiles from every monster and is no
more than 24 steps longer than the way through, and takes it if there is
one. A citizen with a monster next to it finds none. Otherwise it goes
round a monster only when the way round is no more than 8 steps longer
than the way through; otherwise the walk ends beside the first monster on
the way through, and it cuts through (`stalled`, below). Where no way home
is open so, it counts its own pace and nothing in hand, and where none is open even
then, it walks as near as such a way gets it. From the sighting to the
siege a citizen takes the first step of a walk on the tick it decides on
it. Stepping out of a blow keeps to the same ground and never onto the
black, and on a landing never onto the band of rim the black takes at the
sighting, at any time. A caught citizen steps onto open ground when it can, and can cross held ground to get out of a dead end. With no open
tile beside it, it walks the shortest way to the nearest tile it can still
get home from in time, whatever its walk was for, going round tiles others
stand on when there is a way round. One cut off but not yet on the black
crosses ground the black took less than 3 seconds before it would be there,
if that gets it out. Within 9
steps of the black (`horde_distance < 9`) the citizen reconsiders at
each step. If the new walk would turn back onto the tile it just left, it
keeps its onward route while the steps stay open. If the short walk falls
short on the way home, it can take a longer detour before the way closes.
With a monster
within two tiles and the way home still open, an incomplete walk counts in
`stalled`. The black takes a tenth of a citizen's life on each whole
second it has held the citizen's tile, starting at 3 seconds.

`threat_recovering` says how long the nearest enemy still needs to get its
balance back after a blow, which is the safe time to hit it. `step_to(x, y)`
takes a single step towards a tile, so a program can close in on an enemy and
still look again after every step; `walk_to` goes all the way before the
program is asked again.

A move that finds nowhere to go (a `flee` from a corner, a `walk_to` the actor
is already at, a `step_to` with the way blocked) leaves the actor standing for
five ticks before it decides again. `stalled` counts those decisions in a row,
so a program can notice it is getting nowhere and do something else:

```
when stalled >= 3 as "find another way" -> wander
```

The camp's `wanderer` and `riverwalker` and both monsters have a rule like this. `homebody`
does not need one: its fighting moves either come before such a rule would or
take turns with a `wait`, and a `wait` sets `stalled` back to 0.

A tile takes one actor, but a deck tile berths two citizens, so a citizen
sent to the deck stops on a deck tile with room, however far round the deck
that is, rather than on the ground beside the hull. A tile has room when
fewer than two others stand on it or are walking to it. When a full city
coming home leaves no such tile, only those standing count, so the last ones
outside still have a way aboard.

`walk_to` and `step_to` go round people in the way by a way at most 8 steps
longer than the way through them. If there is none, they go to the edge of
the crowd, since a crowd usually moves on. There they find nowhere to go, so
`stalled` is above 0 at the next decision, and then they take the shortest
way round, however long. People who stand still hold an actor up for one
pause. On such a long way round, `step_to` takes the steps up to the first
tile from which the rest is no more than 8 steps longer than the way
through, so that the next `step_to` goes on round instead of back.

Where several ways on the ground are equally short, a citizen takes the one
that keeps nearest its own lane: the straight line from where its walk
reaches the ground to where it goes, moved up to 2 tiles to one side. Which
side, and how far, is fixed by the citizen's id. Citizens walking out to one
fight therefore spread across the ground instead of following one another
in file, and no walk is longer for it. Monsters keep one way for everyone.

`deckhand` is the shipped program, which every chatter's citizen runs. Its
`stance` starts at `fight`. It clears nearby packs before working a pocket.
On `gather` it goes to piles and seams first and strikes what comes within
reach. On `careful` it keeps 4 tiles clear of monsters and works where it
can. In each stance,
it turns back to the hold when `front_eta < margin * 10 + way_home` or when
the horde's black is within 9 steps (`horde_distance < 9`), and from the
sighting (`lift_eta < 9999`) one whose chatter is away (`heard >= 12000`,
20 minutes) heads home one step at a time and stays aboard. A present one
on a walk drops it at the sighting and decides again, now that `front_eta`
and the black count. Standing on the black
(`horde_distance == 0`) it steps towards home before it steps out of a
blow, drinks or strikes, unless that got nowhere twice. During the
siege and the first 25 seconds after the break, `ramp_phase` is 1. On
`!wall`, the default, and on `!guard`, a Deckhand uses `hold_wall` while the
shield holds (`shield > 0`): it goes back out to its side, the point of the
bubble's edge where it last came in, and fights the swarm `siege_distance`
finds there, a few steps at a time so it reads `lift_eta` again on the way.
On `!wall` it goes aboard once `lift_eta < 500 + way_home`, which is 20
seconds before the break if nothing more is killed; kills only put the
break later, so it is never late by that reading. On `!guard` it fights
until `lift_eta < 300 + way_home`, when its walk to the ramp would end
about the break. On `!board` it stays aboard. From then on a
Deckhand on `!guard` uses `guard_ramp` to take a place at the ramp's foot
and strike enemies in reach. The first five guards take the row across the
foot. The rest take free ground beside the ramp and out from it, up to six
tiles from that row, leaving the three lanes straight out from the ramp
open. Where the ramp is on a short side of the deck, the ground along the
hull past the ramp's top row is not guard ground: guards there would come
home in single file to the ramp's side and the last of them would miss the
lift. A tile is meant for one guard; when two end up on one, one of them
moves on as soon as it finds free ground it can reach. A guard gives up its
tile three steps before the
black takes it and moves to free ground nearer the foot by a walk that keeps
off the ramp. With none it can reach that way, it goes aboard, and from the
horn on a guard that is aboard stays there. In the final five seconds `ramp_phase` is 2
and guards board too. From the horn, a citizen on the ramp that makes way
for others keeps to the ramp and the deck. The sensor is 0 outside those beats. A living
monster on the ramp stops citizens coming in from the ground. Its flag rules
sit together under the ones that may hold an order. After loot it looks
for a fallen citizen within `aid` tiles. `!aid 0` leaves rescue to others.
`!home` takes it home and `!go <citizen>` keeps it beside that citizen.
A flag on a tile is
a place to work: it goes for the packs of its range standing within 12 tiles
of the flag (`flag_pack_distance(-9)`), the one nearest the flag first and
from each kill straight to the next. With none there it walks to the flag,
going on whatever ends a walk on the way, and stands. 100 ticks after it got
within 6 tiles of the flag, or as near as two walks that got nowhere took
it, it goes on by the rules below, while a pack or den of its range is left
anywhere, until a pack comes up by the flag; it keeps that count in memory
(`quiet`, and `quiet_at` for where the flag stood). With nothing of its range left anywhere, as in
transit, where the flag is a station or post on the deck (`!go guns`), it
keeps to the flag, and so does a careful citizen, which takes no pack. On the way
home, while a monster stands on the next step of the way its walk would
take through monsters (`bar_distance == 1`, with no way clear of them at
most 24 steps longer and no way round them at most 8 steps longer), it
strikes that monster, and keeps striking it until it
falls or moves aside ("clear the way home"); cutting through wins over
walking, so it never walks into the monster and stands for a pause between
blows. Otherwise it strikes nothing unless a walk home got nowhere
(`stalled` above 0) with a monster in reach: then the nearest monster is in
the way, and it strikes it ("cut a way home"), so a pack that bars the way
out of a pocket is fought through before the lift. Otherwise it goes for a pack of its range within 12
tiles, then for a farther pack or a den, each only while its margin leaves
time to walk there and back, since a `walk_to` goes all the way before the
program decides again and 12 tiles can be a long walk round water. It counts the walk round walls and water (`way_pack` and
`way_den`), twice, on top of `way_home`. From the sighting those read 9999
for a pack, den or work tile on ground the horde's black holds before the
citizen could walk there and back, so it is left alone. It steps out of a blow coming, but
not out of a third in a row with no blow of its own between them while a
monster is in reach: then it stands and strikes, so a pack whose monsters
take turns at it, or one that keeps its tile while the citizen steps out of
reach and back, is fought rather than danced at (`dodged` in its memory).
A blow struck to cut a way home does not reset that count, so on the way
home it steps out of two blows at most and then stands and cuts through.
Ahead of the packs, and behind only staying alive, turning
back and the fight in hand, it picks up a drop within a step, walks to one of
its own within 15 tiles, then to one of another's it may carry home or keep,
each only while its margin leaves time to walk there and back, as with a
pack (`way_drop`): 15 tiles in a straight line can be a hundred steps round
walls. Two walks in a row that got nowhere (`stalled`) leave the drop to the rules
below for a while. So does a third walk to the same drop with no pick-up and
no blow struck since the first, as when a monster beside the drop strikes
each time it gets close and it steps out: it counts those walks in its
memory (`tries`, at `tried_x` and `tried_y`) and goes back for the drop
after its next blow or pick-up. With a full bag (`haul >= 4`) it walks home,
ahead of the work by a flag on a tile, which has no room for its drops; the
walk ends on the ramp, where the bag is banked, and it goes out again, back
to its flag if it has one, where the 100 ticks start again.
On `fight` it works a pile, seam or unguarded chest within 12 tiles before
going to a farther pack, again only while its margin leaves time
(`way_node`). Within 6 tiles of a den it is waiting for, it stands.
With no pack or den to go to, it tries farther work, again only while its
margin leaves time to walk there and back (`way_node`). With nothing left it
walks home and stands at the rail (`man`), then goes out again when there is
work or a pack to fight.

The camp's three programs, kept as test fixtures in
`packages/sim/src/fixtures/bots/` with the Deckhand as the camp ran it, fight
in different ways. `wanderer` walks up to an
enemy and trades blows. `riverwalker` steps out of every blow it sees coming and
hits back in between, and eats a cooked fish once it is 7 hitpoints down.
`homebody` keeps out of reach and only goes in while the monster is recovering.

They gather. `homebody` cuts the trees within a few tiles of camp and banks
the logs a bagful at a time. `wanderer` does the same, and cuts old trees
once it reaches Woodcutting 15. `riverwalker` catches four fish, cuts a log for each,
cooks them at the fire, and banks the burnt ones and every cooked fish past
three, which it keeps in the bag to eat in a fight.

## Skills and the bank

An adventurer has five skills: `melee`, `hitpoints`, `woodcutting`, `fishing`
and `cooking`. Each has its own experience and a level from 1 to 99 that comes
from it. Level 2 takes 83 experience, level 10 takes 1,154, and each level
after that takes about a tenth more than the one before, so level 99 is at
13,034,431. Experience stops at 200,000,000.

Experience only comes from doing the thing. Melee and Hitpoints come from
kills: a monster that goes down gives `weight * (40 + M) / 40`, rounded down,
where `M` is its level and `weight` is 1 for fodder, 3 for a pack monster, 12
for a brute and 40 for an elite ([plan.md](plan.md), section 2.3). That is
shared among the adventurers who damaged it by the hitpoints each took off
it, and each gains its part in Melee and the same again in Hitpoints. A blow
that finishes a monster with 2 hitpoints left counts 2, whatever it would
have done, and a hit gives nothing until the kill. Being hit gives nothing.
Woodcutting, Fishing and Cooking experience come from gathering and
cooking, below. Besides the Melee level's blow, what can be gathered and the
odds of a try, levels change nothing yet.

Skill, good and node names are known to every program, so they can be passed
to the sensors and actions above: `level(melee)`, `carrying(logs)`,
`node_distance(tree)`.

A citizen's haul on a landing is its own bag of 4 slots, apart from the
camp's goods ([slice.md](slice.md), section 3.5). An item takes a slot,
tools stack 5 to a slot and salvage 10, and a stack holds one owner's. `haul`
counts the slots filled. With 3 full each step takes a tick longer, and with
4 two ticks longer, which `way_home` counts. `drop_distance(mine)` finds the
nearest of its own drops at or above its `keep` param, tools whatever it is,
and `drop_distance(theirs)` the nearest of another's it may take: a rare,
unique, Add or Acid to carry home for its owner while the owner is aboard,
mending or more than 10 steps off, or magic, salvage or a Reroll to keep
once it is 30 seconds old. From the break anything on the ground is anyone's
to keep. `pick_up` takes one within a step.
Nothing has to be called to
bank: the haul is banked the tick the citizen stands on the ramp or aboard,
and a walk that took it there ends there. What it carried for another goes
to that citizen.

```
when drop_distance(mine) == 0 or drop_distance(theirs) == 0 as "pick up" ->
  set tries = 0; pick_up
when drop_distance(mine) <= 15 and stalled < 2 and
  (tries < 3 or drop_x(mine) != tried_x or drop_y(mine) != tried_y) and
  front_eta > margin * 10 + way_home + 2 * way_drop(mine) as "a drop of its own" ->
  set tries = tries * (drop_x(mine) == tried_x and drop_y(mine) == tried_y) + 1;
  set tried_x = drop_x(mine); set tried_y = drop_y(mine); walk_to(drop_x(mine), drop_y(mine))
when haul >= 4 as "bank" -> walk_to(hold)
```

The camp's bag has 12 slots, and each slot holds one good. Each adventurer
also has its own bank, which holds any number of each good. Banking goods is
done standing next to a bank tile (`at_bank` says whether this actor is),
which the camp's map has and the deck does not. There,
`deposit(logs, 5)` moves up to five logs from the bag into the bank, and
`withdraw(cooked_fish, 3)` takes up to three out, as many as there are empty
slots for. `bank_all` deposits everything. A count larger than there is moves
what there is; away from the chest, or with a count below 1 or a name that is
not a good, nothing happens. Either way the actor then stands for five ticks.

```
when bag_free == 0 and at_bank == 0 as "bag full" -> walk_to(bank)
when at_bank and bag_free < 12 as "banking" -> bank_all
```

## Gathering, cooking and eating

The goods are `logs`, `raw_fish`, `cooked_fish` and `burnt_fish`. Logs and raw
fish come from nodes: trees and fishing spots that each map lists under
`nodes`, by kind and tile.

| Kind           | Stands on   | Worked with | Level | Gives      | Experience each | Gives before it runs out | Back after  |
| -------------- | ----------- | ----------- | ----- | ---------- | --------------- | ------------------------ | ----------- |
| `tree`         | a tree      | `chop`      | 1     | `logs`     | 25 Woodcutting  | 6                        | 1,200 ticks |
| `old_tree`     | a dark tree | `chop`      | 15    | `logs`     | 60 Woodcutting  | 10                       | 1,800 ticks |
| `fishing_spot` | water       | `fish`      | 1     | `raw_fish` | 20 Fishing      | 8                        | 600 ticks   |
| `deep_pool`    | water       | `fish`      | 15    | `raw_fish` | 50 Fishing      | 10                       | 1,200 ticks |

A node is worked from a walkable tile beside it. `chop` beside a tree, or
`fish` beside a fishing spot, is one try: with a chance of 25 in 100 at the
level the node needs, 3 more for each level above that, up to 90, one good
goes into the bag and the experience is gained. Either way the actor then
stands for 12 ticks. A node that has given all it has stands empty until it
comes back with its full yield. Without a node beside it that it has the
level for, or with a full bag, a try does nothing and the actor stands for
five ticks.

`node_distance(kind)` is the number of steps to the nearest tile to work a
node of that kind from: beside one that stands and that its level allows, and that nobody else stands on or is walking to. It is 0 when
the actor already stands on one, and 9999 when there is none. `node_x(kind)`
and `node_y(kind)` give that tile, so a program can walk to it:

```
when node_distance(tree) == 0 as "chop" -> chop
when node_distance(tree) < 9999 as "to a tree" -> walk_to(node_x(tree), node_y(tree))
```

The camp has twelve trees in the near wood and round the camp, three old
trees in the deep wood, and five fishing spots on the river.

On a landing, `node_distance` also reads `pile`, `seam` and `chest`. Use
`take` for any of them with its guard cleared, or `dig` for piles and seams
only. The sensors look for a linked tile beside the site, skipping tiles
already taken and ground above Arms plus `over`. On `careful`, Deckhand
chooses work it can reach while keeping more than four steps from a threat.
When the distance is 0, `work` starts a try. Five 12-tick tries at a
pile give 10 salvage and five at a seam give 5 ore, once per citizen per
site. A chest can be opened once after its guard is dead and 80 ticks of
standing work have finished. Up to 20 citizens within 9 tiles receive a roll
at their feet. Banked ore counts in the sack and stacks ten to a slot on
the way home.

`cook`, within two steps of a campfire tile (`at_fire`; the camp's map has
one, with the `fire` place beside it), cooks the bag's first raw fish over its first log. The log burns
up, and the fish comes out cooked, or burnt with a chance of 30 in 100 at
Cooking level 1 and 2 fewer for each level, so none burn from level 16. A
cooked fish gives 30 Cooking experience and a burnt one none. The actor then
stands for 18 ticks. Without a raw fish and a log, or away from the fire,
nothing happens.

`eat` eats the bag's first cooked fish and gives back up to 6 hitpoints. It is
over as quickly as any action that ends at once, so it can be done between
blows in a fight. At full hitpoints, or with no cooked fish, nothing happens
and the fish is kept. A burnt fish cannot be eaten.

## Monsters

A monster kind is a file `<kind>.json`, next to the program it runs,
`<program>.tac`. Monster programs are written in Tactics like any other, and
must not share a name with a citizen's program. No landing has monsters
until slice piece 5 lays its packs, so nothing ships in `content/` yet; the
camp's wolf and goblin are kept as test fixtures in
`packages/sim/src/fixtures/monsters/`, and a `spawn` input puts one on the
ground.

```json
{
  "name": "Wolf",
  "hp": 101,
  "damage": 8,
  "windup": 8,
  "recovery": 20,
  "reach": 2,
  "step": 4,
  "program": "wolf"
}
```

- `name`: what each one is called, a capital letter and up to 15 letters or
  spaces.
- `hp` (1 to 100,000), `damage` (0 to 100,000), `windup` (1 to 100 ticks),
  `recovery` (0 to 100 ticks) and `reach` (1 to 3 tiles): its numbers in a fight.
- `step`: ticks it takes to walk one tile, 2 to 30. Left out, it is 4, which is
  how fast citizens walk.
- `rank` (`fodder`, `pack`, `brute` or `elite`) and `level` (1 to 99): they
  set its armour (four times its level for a brute or an elite), how long a
  status lasts on it, and what part of a hit sets one
  ([slice.md](slice.md), section 4.2). Left out, it is level-1 fodder.

A monster file with a field missing, out of range or unknown is refused with
the file's name, like a program that does not compile. No monster is put on
the city's deck, its ramp or the camp's ground, but one may walk onto them.

The monsters laid on a landing ([slice.md](slice.md), section 1) are not
read from files and run no program. Each is of a rank at a level of its own,
with its hitpoints and blow from [plan.md](plan.md)'s formulas, a reach of
1 and a step of 4 ticks, and its pack decides for it: it stands at its post
until a citizen it will go for comes within 9 tiles of any of the pack at
its pocket (in it, or on a tile beside it along the grid), then the whole
pack goes for that citizen, and breaks off when the citizen is away from the
pocket and more than 9 tiles from all of the pack, aboard, or down. While
the citizen is away from the pocket but within 9 tiles,
the pack only watches it, its monsters walk back towards their post, and it
turns on any other citizen it goes for that comes to the pocket or strikes
it. It never walks out of its pocket. Up to three
fodder share a tile.

A citizen and what it fights stand side by side ([slice.md](slice.md),
section 3.1). Sent to a laid monster's own tile with `walk_to` or
`step_to`, a citizen stops on one of the eight tiles beside it from which
its blow reaches the monster and counts, staying put first, then the four
along the grid. On a landing a tile off the band the black takes at the
sighting (the rim, the row inside it, and the ways in at its gaps) comes
before one on it, and a citizen never steps out of a blow onto one, so the
sighting takes the monster by the rim rather than the citizen. A
monster closes to the tile beside its citizen along the grid. On the
ground, a `step_to` round a laid monster closing on the citizen from a tile
beside it gets nowhere (`stalled`), since the monster would close again
after the step; Deckhand then strikes it ("cut a way home").

A citizen down on a landing stays on the tile where it fell. `revive`
gets it up after four seconds beside it, with three seconds clear of blows.
The winch answers a pre-break down after 15 seconds without help. It leaves
the haul at the fall and brings the citizen to a berth by the hold, where
it mends for 20 seconds. One downed aboard mends for ten seconds. One
downed as it steps onto a tile two others stand still on lies on the tile
it was leaving, if that has room. On a
world of one map a down still takes the citizen to `camp` for 15 seconds.
Blows pass a fallen or mending citizen by and the sensors leave it out of
`threat`, `friends_near` and `threat_friends`.

The camp's wolves walk a tile in 4 ticks, as citizens do, so one behind a
citizen that keeps walking does not close on it. A wolf counts as its pack itself
and the wolves within ten tiles of it (`friends_near(10)`, which counts only
an actor's own kind), and as its prey's group the prey and the citizens
within four tiles of it (`threat_friends`). It lunges at its prey when it is
in line and in reach, from two tiles off only if the prey is standing, and
at most twice from one tile. Prey within ten tiles whose group is bigger than
the pack by two or more is left alone; bigger by one, it is stalked from four
or five tiles off until more of the pack comes; otherwise it is hunted: run
down while it walks, and circled two tiles off while it stands. With no prey
near it wanders. A wolf whose moves get it nowhere twice in a row while
hunting steps straight at its prey, and wanders off after four.

Goblins rush whoever is near and run once a blow has taken them to half
their hitpoints; one that tries to run and gets nowhere stabs instead if its
enemy is beside it. A goblin whose moves get it nowhere twice in a row
wanders off, and out of a fight it wanders.

When two blows land on the same tick, the one from whoever has been in the
world longer lands first, and someone it takes out does not get their own blow
in.

## Limits

- Source: at most 20,000 characters and 63 rules.
- One rule: at most 600 numbers, names and operators, at most 32 actions in
  sequence, and brackets, `not` and minus signs nested at most 48 deep.
- Compiled: at most 4,096 words, and at most 2,000 steps in total. A decision
  never runs a step twice, so a program that compiles always finishes its
  decision; the only thing that can stop one is dividing by zero.
- An actor standing still is asked for a decision at most once every five
  ticks.

Bot names and rule labels are shown to viewers in the stream's typeface, so
only Latin letters, digits and common punctuation are kept in them, and long
ones are cut short.

## When something is wrong

The compiler never guesses. It reports the mistakes it finds in one go (the
first ten), each with its line and column and a sentence saying what it
expected:

```
line 3, column 15: I expected "->" after the condition, but found "wander"
line 5, column 6: I do not know what "hq" is. Sensors: self_x, self_y, walkable, …
```
