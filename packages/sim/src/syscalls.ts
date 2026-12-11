// The interface between a program and the world: sensors read, actions do.
// A program refers to a system call by number, so numbers are permanent.
// Append new calls at the end; never renumber, reuse or remove one. A call
// that no longer does anything is `retired`: it keeps its number, and the
// compiler and the machine refuse it.

export interface Syscall {
  readonly id: number;
  readonly name: string;
  readonly kind: "sensor" | "action";
  /** How many values the call takes from the stack. */
  readonly args: number;
  readonly about: string;
  /** Why a call is retired, if it is. */
  readonly retired?: string;
}

export const SYSCALLS: readonly Syscall[] = [
  {
    id: 0,
    name: "self_x",
    kind: "sensor",
    args: 0,
    about: "The tile column this actor stands on.",
  },
  { id: 1, name: "self_y", kind: "sensor", args: 0, about: "The tile row this actor stands on." },
  {
    id: 2,
    name: "hour",
    kind: "sensor",
    args: 0,
    about: "Retired: the camp's game hour.",
    retired:
      "there is no game hour: the camp's clock and firelight went with the camp world (docs/slice.md, section 10)",
  },
  {
    id: 3,
    name: "minute",
    kind: "sensor",
    args: 0,
    about: "Retired: the camp's game minute.",
    retired:
      "there is no game hour: the camp's clock and firelight went with the camp world (docs/slice.md, section 10)",
  },
  {
    id: 4,
    name: "walkable",
    kind: "sensor",
    args: 2,
    about: "1 if tile (x, y) can be walked on, else 0.",
  },
  {
    id: 5,
    name: "distance",
    kind: "sensor",
    args: 2,
    about: "Steps in a straight grid line from here to (x, y).",
  },
  { id: 6, name: "idle", kind: "action", args: 0, about: "Do nothing for a moment." },
  {
    id: 7,
    name: "wait",
    kind: "action",
    args: 1,
    about: "Do nothing for the given number of ticks (5 to 600).",
  },
  {
    id: 8,
    name: "walk_to",
    kind: "action",
    args: 2,
    about:
      "Walk to tile (x, y), round anyone in the way; if it is taken or cut off, as near as possible. A way round more than 8 steps longer is taken only after a move got nowhere (`stalled` above 0). Sent to a laid monster's tile, a citizen stops beside it, where its blow reaches it.",
  },
  {
    id: 9,
    name: "wander",
    kind: "action",
    args: 0,
    about:
      "Walk to a walkable tile chosen at random on the ground this actor stands on. A resident stops on the free tile nearest it, as `walk_to` does.",
  },
  { id: 10, name: "hp", kind: "sensor", args: 0, about: "This actor's hitpoints." },
  {
    id: 11,
    name: "max_hp",
    kind: "sensor",
    args: 0,
    about: "The most hitpoints this actor can have.",
  },
  {
    id: 12,
    name: "threat_x",
    kind: "sensor",
    args: 0,
    about: "The column of the nearest enemy, or this actor's own if there is none.",
  },
  {
    id: 13,
    name: "threat_y",
    kind: "sensor",
    args: 0,
    about: "The row of the nearest enemy, or this actor's own if there is none.",
  },
  {
    id: 14,
    name: "threat_distance",
    kind: "sensor",
    args: 0,
    about: "Steps in a straight grid line to the nearest enemy, or 9999 if there is none.",
  },
  {
    id: 15,
    name: "threat_hp",
    kind: "sensor",
    args: 0,
    about: "The nearest enemy's hitpoints, or 0 if there is none.",
  },
  {
    id: 16,
    name: "danger",
    kind: "sensor",
    args: 2,
    about: "Ticks until an enemy's attack lands on tile (x, y), or 0 if none is coming.",
  },
  {
    id: 17,
    name: "danger_here",
    kind: "sensor",
    args: 0,
    about: "Ticks until an enemy's attack lands where this actor stands, or 0.",
  },
  {
    id: 18,
    name: "attack",
    kind: "action",
    args: 2,
    about:
      "Wind up and strike towards (x, y): an adventurer with its weapon, in the nearest of eight directions; a monster in a line up, down, left or right.",
  },
  {
    id: 19,
    name: "step_clear",
    kind: "action",
    args: 0,
    about:
      "Walk to the nearest tile no enemy attack is about to land on. A citizen passes over tiles where two others wait or are walking to stop.",
  },
  {
    id: 20,
    name: "flee",
    kind: "action",
    args: 2,
    about:
      "Walk up to three tiles along the way that leads farthest from (x, y); five if it has to go round something that steps into the way and blocks it (a monster for an adventurer, an adventurer for a monster).",
  },
  {
    id: 21,
    name: "threat_recovering",
    kind: "sensor",
    args: 0,
    about:
      "Ticks after this one that the nearest enemy still needs to get its balance back after its last blow: 0 if it can act on the next tick, or if there is no enemy.",
  },
  {
    id: 22,
    name: "step_to",
    kind: "action",
    args: 2,
    about:
      "Take the first step of the way `walk_to` would go to tile (x, y); a citizen goes on past tiles where two others wait or are walking to stop, short of a monster's reach unless that is (x, y). On a way round people more than 8 steps longer, take the steps up to where the rest of it is not. On the ground, a step that takes a citizen no nearer, with a laid monster closing on it from a tile beside it, is not taken.",
  },
  {
    id: 23,
    name: "stalled",
    kind: "sensor",
    args: 0,
    about:
      "How many decisions in a row, up to 1000, chose to move (`walk_to`, `wander`, `step_clear`, `flee` or `step_to`) and found nowhere to go. A citizen's walk given up because two who stand still held it back counts as one. 0 after any other decision.",
  },
  {
    id: 24,
    name: "level",
    kind: "sensor",
    args: 1,
    about:
      "This adventurer's level, 1 to 99, in a skill: `melee`, `hitpoints`, `woodcutting`, `fishing` or `cooking`. 0 for anything else, and for a monster.",
  },
  {
    id: 25,
    name: "xp",
    kind: "sensor",
    args: 1,
    about: "This adventurer's experience in a skill, as for `level`; 0 for anything else.",
  },
  {
    id: 26,
    name: "bag_free",
    kind: "sensor",
    args: 0,
    about: "How many of the bag's 12 slots are empty.",
  },
  {
    id: 27,
    name: "carrying",
    kind: "sensor",
    args: 1,
    about:
      "How many of a good (`logs`, `raw_fish`, `cooked_fish` or `burnt_fish`) are in the bag; 0 for anything else.",
  },
  {
    id: 28,
    name: "banked",
    kind: "sensor",
    args: 1,
    about: "How many of a good are in this adventurer's bank, as for `carrying`.",
  },
  {
    id: 29,
    name: "at_bank",
    kind: "sensor",
    args: 0,
    about:
      "1 if this actor stands next to the bank chest, where it can deposit and withdraw, else 0.",
  },
  {
    id: 30,
    name: "deposit",
    kind: "action",
    args: 2,
    about:
      "At the bank, put up to the given number of a good from the bag into the bank: deposit(logs, 5). Away from it, nothing happens.",
  },
  {
    id: 31,
    name: "withdraw",
    kind: "action",
    args: 2,
    about:
      "At the bank, take up to the given number of a good out of the bank, as many as there are empty slots for.",
  },
  {
    id: 32,
    name: "bank_all",
    kind: "action",
    args: 0,
    about: "At the bank, put everything in the bag into the bank.",
  },
  {
    id: 33,
    name: "node_distance",
    kind: "sensor",
    args: 1,
    about:
      "Steps in a straight grid line to the nearest free work tile of a node of that kind: 0 when already there, 9999 if there is none. Landing kinds are pile, seam, chest, take (any) and dig (pile or seam).",
  },
  {
    id: 34,
    name: "node_x",
    kind: "sensor",
    args: 1,
    about: "The column of the tile `node_distance` measures to, or this actor's own if none.",
  },
  {
    id: 35,
    name: "node_y",
    kind: "sensor",
    args: 1,
    about: "The row of the tile `node_distance` measures to, or this actor's own if none.",
  },
  {
    id: 36,
    name: "chop",
    kind: "action",
    args: 0,
    about:
      "Beside a tree this adventurer may cut, try for a log, then stand for 12 ticks. Without one, or with a full bag, nothing happens.",
  },
  {
    id: 37,
    name: "fish",
    kind: "action",
    args: 0,
    about: "Beside a fishing spot this adventurer may fish, try for a raw fish, as `chop` does.",
  },
  {
    id: 38,
    name: "at_fire",
    kind: "sensor",
    args: 0,
    about: "1 if this actor stands within two steps of a campfire tile, where it can cook, else 0.",
  },
  {
    id: 39,
    name: "cook",
    kind: "action",
    args: 0,
    about:
      "At the fire, cook a raw fish from the bag over a log from the bag, then stand for 18 ticks. The log burns up and the fish comes out cooked, or burnt.",
  },
  {
    id: 40,
    name: "eat",
    kind: "action",
    args: 0,
    about:
      "Eat a cooked fish from the bag for up to 6 hitpoints. At full hitpoints, or with none, nothing happens.",
  },
  {
    id: 41,
    name: "threat_friends",
    kind: "sensor",
    args: 0,
    about:
      "How many of the nearest enemy's own kind stand within 4 steps of it, not counting itself; 0 if there is no enemy.",
  },
  {
    id: 42,
    name: "friends_near",
    kind: "sensor",
    args: 1,
    about:
      "How many of this actor's own kind (citizens, or monsters of its kind), not counting itself or citizens mending after a down, stand within the given number of steps of it; 0 below 0.",
  },
  {
    id: 43,
    name: "lit_here",
    kind: "sensor",
    args: 0,
    about: "Retired: whether this actor stood in the camp's firelight.",
    retired:
      "there is no firelight: the camp's clock and firelight went with the camp world (docs/slice.md, section 10)",
  },
  {
    id: 44,
    name: "threat_lit",
    kind: "sensor",
    args: 0,
    about: "Retired: whether the nearest enemy stood in the camp's firelight.",
    retired:
      "there is no firelight: the camp's clock and firelight went with the camp world (docs/slice.md, section 10)",
  },
  {
    id: 45,
    name: "threat_moving",
    kind: "sensor",
    args: 0,
    about:
      "1 if the nearest enemy is walking (partway through a step, or with more of a walk ahead of it), else 0, and 0 if there is none.",
  },
  {
    id: 46,
    name: "lit_enemies",
    kind: "sensor",
    args: 0,
    about: "Retired: how many of this actor's enemies stood in the camp's firelight.",
    retired:
      "there is no firelight: the camp's clock and firelight went with the camp world (docs/slice.md, section 10)",
  },
  {
    id: 47,
    name: "lit_mending",
    kind: "sensor",
    args: 0,
    about: "Retired: how many citizens lay mending in the camp's firelight.",
    retired:
      "there is no firelight: the camp's clock and firelight went with the camp world (docs/slice.md, section 10)",
  },
  {
    id: 48,
    name: "weapon_reach",
    kind: "sensor",
    args: 0,
    about:
      "How many steps out this actor's blow reaches, counting a diagonal step as one: 1 with a blade, a maul or a spear, 9 with a bow, and a monster's reach.",
  },
  {
    id: 49,
    name: "flask",
    kind: "sensor",
    args: 0,
    about: "Drinks left in this actor's flask, 0 to 3; always 0 for a monster.",
  },
  {
    id: 50,
    name: "drink",
    kind: "action",
    args: 0,
    about:
      "Drink from the flask for 40% of the most hitpoints this actor can have. At full hitpoints, or with the flask empty, nothing happens.",
  },
  {
    id: 51,
    name: "flagged",
    kind: "sensor",
    args: 0,
    about:
      "What this citizen's flag is on, as its chatter planted it with `!go`: 0 with no flag, 1 for a tile, 2 for a citizen, 3 for home.",
  },
  {
    id: 52,
    name: "flag_x",
    kind: "sensor",
    args: 0,
    about:
      "The column of the flag, or this actor's own with no flag. `flag` stands for the flag's place: `walk_to(flag)`.",
  },
  {
    id: 53,
    name: "flag_y",
    kind: "sensor",
    args: 0,
    about: "The row of the flag, or this actor's own with no flag.",
  },
  {
    id: 54,
    name: "flag_age",
    kind: "sensor",
    args: 0,
    about: "Ticks since the flag was planted, or 0 with no flag.",
  },
  {
    id: 55,
    name: "flag_down",
    kind: "sensor",
    args: 0,
    about: "1 if the flag is on a citizen who is down, else 0.",
  },
  {
    id: 56,
    name: "heard",
    kind: "sensor",
    args: 0,
    about: "Ticks since this citizen's chatter last typed anything, up to 864000.",
  },
  {
    id: 57,
    name: "lift_eta",
    kind: "sensor",
    args: 0,
    about:
      "Ticks until lift-off, or 9999 before the front is sighted. Before the break: front_eta, then the ticks the shield would last if nothing more were killed and nobody struck anything, found by running the siege forward from now, and 300 more, 9998 at most; it never reads past the real lift-off. From the break, the ticks to lift-off. On a world of one map, 9999.",
  },
  {
    id: 58,
    name: "way_home",
    kind: "sensor",
    args: 0,
    about:
      "Ticks the walk home takes from here: to the hold on the city's deck, from the siege on to the ramp's foot, or to `camp` on a world of one map that has one. From the sighting, where the horde's black would cut that way off first, it reads `front_eta` less the ticks left to set out, so `front_eta < margin * 10 + way_home` comes true `margin` seconds before the way goes under. 9999 if there is no way.",
  },
  {
    id: 59,
    name: "pack_distance",
    kind: "sensor",
    args: 1,
    about:
      "Steps in a straight grid line to the nearest monster of a pack laid on the landing whose level is from this citizen's Arms plus n to its Arms plus its `over` param, with n from -9 to 30. 9999 if there is none.",
  },
  {
    id: 60,
    name: "pack_x",
    kind: "sensor",
    args: 1,
    about:
      "The column of the monster pack_distance(n) finds, or this actor's own if there is none.",
  },
  {
    id: 61,
    name: "pack_y",
    kind: "sensor",
    args: 1,
    about: "The row of the monster pack_distance(n) finds, or this actor's own if there is none.",
  },
  {
    id: 62,
    name: "den_distance",
    kind: "sensor",
    args: 1,
    about:
      "Steps in a straight grid line to the mouth of the nearest den with packs still inside whose level is in the range pack_distance(n) takes. 9999 if there is none.",
  },
  {
    id: 63,
    name: "den_x",
    kind: "sensor",
    args: 1,
    about: "The column of the den den_distance(n) finds, or this actor's own if there is none.",
  },
  {
    id: 64,
    name: "den_y",
    kind: "sensor",
    args: 1,
    about: "The row of the den den_distance(n) finds, or this actor's own if there is none.",
  },
  {
    id: 65,
    name: "man",
    kind: "action",
    args: 0,
    about:
      "On the deck, walk to this citizen's place aboard or stand at it for 20 ticks: its post, given the first time (the nearest free duty post, else a place off watch), or on a landing its place at the rail. The hold's post is a walk to the forge or the galley and back. Off the deck, or with no city, a pause.",
  },
  {
    id: 66,
    name: "aboard",
    kind: "sensor",
    args: 0,
    about: "1 if this actor stands on the city's deck (not the ramp), else 0.",
  },
  {
    id: 67,
    name: "haul",
    kind: "sensor",
    args: 0,
    about:
      "How many of the bag's 4 slots this citizen's haul fills, 0 to 4: an item takes one, tools stack 5 to a slot and salvage 10. 0 for a monster.",
  },
  {
    id: 68,
    name: "drop_distance",
    kind: "sensor",
    args: 1,
    about:
      "Steps in a straight grid line to the nearest drop this citizen would pick up and has room for: of its own at or above its `keep` param (tools always) with `mine`, or of another's it may carry home for them or keep with `theirs`. 0 when it is within a step, diagonals too, where `pick_up` takes it; 9999 if there is none.",
  },
  {
    id: 69,
    name: "drop_x",
    kind: "sensor",
    args: 1,
    about: "The column of the drop drop_distance(n) finds, or this actor's own if there is none.",
  },
  {
    id: 70,
    name: "drop_y",
    kind: "sensor",
    args: 1,
    about: "The row of the drop drop_distance(n) finds, or this actor's own if there is none.",
  },
  {
    id: 71,
    name: "pick_up",
    kind: "action",
    args: 0,
    about:
      "Pick up a drop within a step that drop_distance would find, its own before another's and the better first. A full bag swaps its worst item of its own for a better one, which goes back on the ground. With none, nothing happens.",
  },
  {
    id: 72,
    name: "flag_pack_distance",
    kind: "sensor",
    args: 1,
    about:
      "Steps in a straight grid line from this citizen's flag to the monster nearest it of those pack_distance(n) takes. 9999 with no flag, or if there is none.",
  },
  {
    id: 73,
    name: "flag_pack_x",
    kind: "sensor",
    args: 1,
    about:
      "The column of the monster flag_pack_distance(n) finds, or this actor's own if there is none.",
  },
  {
    id: 74,
    name: "flag_pack_y",
    kind: "sensor",
    args: 1,
    about:
      "The row of the monster flag_pack_distance(n) finds, or this actor's own if there is none.",
  },
  {
    id: 75,
    name: "way_pack",
    kind: "sensor",
    args: 1,
    about:
      "Ticks the walk to the monster pack_distance(n) finds takes from here, round walls and water, as `way_home` counts them. From the deck while the ramp is up, the walk to the ramp's head and the straight line on from there. 9999 if there is none, or no way, or from the sighting if the horde's black holds that tile before this actor could walk there and back. From the sighting, where the black cuts that tile off from home sooner than here, at least half of the walk there and `way_home` from there, less `way_home` from here, so `front_eta > margin * 10 + way_home + 2 * way_pack` holds only while it would still be inside its margin there. `way_den` and `way_node` read the same way.",
  },
  {
    id: 76,
    name: "way_den",
    kind: "sensor",
    args: 1,
    about:
      "Ticks the walk to the den den_distance(n) finds takes from here, as `way_pack` counts them. 9999 if there is none, or no way.",
  },
  {
    id: 77,
    name: "horde_distance",
    kind: "sensor",
    args: 0,
    about:
      "Steps in a straight grid line to the nearest tile of ground the horde's black holds. 9999 if it holds none within 24 steps, or on the strip and yard from the siege on.",
  },
  {
    id: 78,
    name: "work",
    kind: "action",
    args: 0,
    about: "Work a pile, seam or unguarded chest from its work tile.",
  },
  {
    id: 79,
    name: "raid_gun",
    kind: "sensor",
    args: 0,
    about: "1 if this citizen is assigned to a gun during a live raid and has no flag.",
  },
  {
    id: 80,
    name: "boarder_distance",
    kind: "sensor",
    args: 0,
    about: "Grid steps to the raid target, or 9999 if there is none.",
  },
  {
    id: 81,
    name: "boarder_x",
    kind: "sensor",
    args: 0,
    about: "The raid target's column, or the citizen's own if there is none.",
  },
  {
    id: 82,
    name: "boarder_y",
    kind: "sensor",
    args: 0,
    about: "The raid target's row, or the citizen's own if there is none.",
  },
  {
    id: 83,
    name: "boarder_in_reach",
    kind: "sensor",
    args: 0,
    about: "1 if a blow aimed at the raid target reaches its tile.",
  },
  {
    id: 84,
    name: "down_distance",
    kind: "sensor",
    args: 0,
    about:
      "Steps to a fallen citizen within aid range (9 tiles if undeclared), the flag first, else the nearest. 9999 with nobody to help.",
  },
  {
    id: 85,
    name: "revive",
    kind: "action",
    args: 0,
    about:
      "Go to clear footing beside the citizen found by down_distance. Kneel there for 40 ticks to get it up. A citizen on the edge of the black can be helped from a clear tile.",
  },
  {
    id: 86,
    name: "way_node",
    kind: "sensor",
    args: 1,
    about:
      "Ticks the walk to the work tile node_distance(kind) finds takes from here, as `way_pack` counts them. 9999 if there is none, or no way.",
  },
  {
    id: 87,
    name: "ramp_phase",
    kind: "sensor",
    args: 0,
    about:
      "1 from the siege to five seconds before lift-off, 2 for the last five seconds, 0 otherwise.",
  },
  {
    id: 88,
    name: "guard_ramp",
    kind: "action",
    args: 0,
    about:
      "Take free ground at the ramp's foot, or near it but clear of the way in, and strike enemies in reach. With no ground left, go aboard.",
  },
  {
    id: 89,
    name: "way_drop",
    kind: "sensor",
    args: 1,
    about:
      "Ticks the walk to the drop drop_distance(n) finds takes from here, as `way_pack` counts them. 9999 if there is none, or no way.",
  },
  {
    id: 90,
    name: "bar_distance",
    kind: "sensor",
    args: 0,
    about:
      "Steps along the way home to the monster that ends a walk home from here: from the sighting, where no way that keeps 3 tiles from every monster is at most 24 steps longer than the way through them, and the way round them is more than 8 steps longer, the walk goes up to the first of them on the way through. 1 when it stands on the next step. 9999 if no monster ends the walk.",
  },
  {
    id: 91,
    name: "bar_x",
    kind: "sensor",
    args: 0,
    about: "The column of the monster bar_distance finds, or this actor's own if there is none.",
  },
  {
    id: 92,
    name: "bar_y",
    kind: "sensor",
    args: 0,
    about: "The row of the monster bar_distance finds, or this actor's own if there is none.",
  },
  {
    id: 93,
    name: "front_eta",
    kind: "sensor",
    args: 0,
    about:
      "Ticks until the horde's front reaches the shield's bubble, 0 from then on, or 9999 before the front is sighted and on a world of one map.",
  },
  {
    id: 94,
    name: "shield",
    kind: "sensor",
    args: 0,
    about:
      "The part of its pool the city's shield has left, 0 to 100, rounded up, so 0 only with no shield standing.",
  },
  {
    id: 95,
    name: "siege_distance",
    kind: "sensor",
    args: 0,
    about:
      "Grid steps to the siege swarm this citizen takes at the wall, or 9999 if there is none: of the swarms at a station on the arcs of the posts within a sixth of the way round the foot of its side, at any level up to its Arms plus `over`, one it has struck first, then one on a dark post's arc, then one on the lit post with the least condition left; of those, one fewer than three citizens are striking, one nobody is striking before one somebody is, and the nearest.",
  },
  {
    id: 96,
    name: "siege_x",
    kind: "sensor",
    args: 0,
    about:
      "The column of the swarm monster siege_distance finds, or this actor's own if there is none.",
  },
  {
    id: 97,
    name: "siege_y",
    kind: "sensor",
    args: 0,
    about:
      "The row of the swarm monster siege_distance finds, or this actor's own if there is none.",
  },
  {
    id: 98,
    name: "side_x",
    kind: "sensor",
    args: 0,
    about:
      "The column of this citizen's side: the tile of the bubble's foot where it last came in this landing, or one drawn from its account if it has not been out.",
  },
  {
    id: 99,
    name: "side_y",
    kind: "sensor",
    args: 0,
    about: "The row of this citizen's side, as side_x finds it.",
  },
  {
    id: 100,
    name: "hold_wall",
    kind: "action",
    args: 0,
    about:
      "During the siege while the shield holds: strike the swarm siege_distance finds from outside the bubble, or walk to ground it can be struck from; with none, wait at this citizen's side.",
  },
];
export const syscall = (id: number): Syscall | undefined => SYSCALLS[id];
