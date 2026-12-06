# 0054: Drops draw from their own generator, the item tables are code, and too far under is measured from the drop's owner

Date: 2026-12-06. Decided on #600, open to veto. Slice piece 11 makes kills
drop by [slice.md](../slice.md), section 3.2. Building it raised four
choices the spec leaves open.

| Decision                                                                                                                                                                                          | Rejected                                                               | Why                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Drops draw from `World.loot`, a second seeded generator, seeded from the world's seed with a constant mixed in.                                                                                   | Drawing from `World.rng`, as fights do.                                | With one generator, every drop shifted every later crit, so the first build changed fights on every seed: a cycle test's walled count went from 5,510 to 5,481. With two, the fights go exactly as before (every pinned hash is the same when hashed as version 18), and the loot rules still to come (the horde's bonus, the Rattle's second roll, Last Call's two rolls, chests) can change what drops without touching a fight. |
| The item tables (bases, lines, uniques, rarities) are code in `items.ts`.                                                                                                                         | Keeping them as content in `content/items/`, loaded by `loadItems`.    | 3.1 and 3.2 are rules the tests check to the unit, not tuning a chatter or streamer sets. The old files were the camp game's (a helm, rings, normal items) and nothing in the world read them.                                                                                                                                                                                                                                     |
| A laid monster drops salvage only when it is ten or more levels under the citizen its drop is for.                                                                                                | Measuring it from the last striker, as 3.2's "under its killer" reads. | With several citizens on one monster, the last blow can be anyone's. Measured from the striker, a veteran's last hit on a newcomer's kill would turn the newcomer's drop to salvage. The owner is the one the drop is for, drawn by damage, and for a monster only one citizen struck the two are the same.                                                                                                                        |
| Until pickup exists, the ground keeps 3.4's rules: salvage and magic go after 90 seconds, it holds 400 with the oldest salvage and then magic going first, and whatever is left goes at lift-off. | Leaving the ground to grow until piece 12.                             | At 150 awake a landing kills thousands of monsters, and every drop is in the snapshot and in each viewer message.                                                                                                                                                                                                                                                                                                                  |

Snapshot version 19 holds the drops, the loot generator and each citizen's
`rolls`, the elite rolls it has had, which the first-roll rule needs.
Version 18 is refused with its own message, and the server starts a new
city, as with every version before it.

## Left open

- A drop's base is drawn slot first, evenly of three, then a weapon's family
  evenly of four. 3.2 does not say how; nothing in the slice depends on it
  yet.
- The bonus function takes the horde, landing modifiers, high risk, a lucky
  shrine and a fortune charm, and is tested with 3.2's largest case, but
  none of those exist in the world yet, so today only a brute's and an
  elite's bonuses apply.

## Built by

#600.
