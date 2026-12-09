# Items and drops

The item rules are section 3.1 of [slice.md](slice.md) and the drop rules
section 3.2. They are code, not content: `packages/sim/src/items.ts` holds the
tables and the rolls, and `packages/sim/src/drops.ts` what a kill drops. Kills
drop into the world. Citizens pick drops up, carry them home, bank them on the
ramp and equip improvements (`packages/sim/src/haul.ts`), and what they wear
counts in their fights. The chat commands that open or spend items are heard but
do nothing. The live viewer draws drops, bags and loot poles.

## Items

An item is a base, an item level from 1 to 100, a rarity and its lines.

- **Bases.** Each weapon family has three, from item level 1, 20 and 45:
  short blade, long blade and great blade; mallet, maul and great maul; short
  spear, spear and pike; short bow, long bow and war bow. There is one coat,
  the padded coat, and one charm. A coat's armour is three times its item
  level.
- **Rarity.** Magic has 1 or 2 lines, at most one prefix and one suffix. Rare
  has 3 or 4, at most three of each. A unique (3.9) has its own base and one
  rolled line. What would be a normal item drops as salvage, which is no
  item.
- **Lines.** The 19 lines of 3.1, each in six tiers, T6 to T1, needing item
  level 1, 10, 22, 36, 50 and 65. A line is drawn evenly from those that fit
  the base's slot (and, for "arrows pierce", a bow) and are not on the item
  yet. Among the tiers the item level allows, each better one is half as
  likely as the one below, so T1 is 1 roll in 63 at 65 or more. The value is
  drawn evenly from the tier's range. A percent line's value is its percent.
- **Wearing.** `canWear(arms, item)`: Arms at least half the item level.
- **The hit.** `gearModifiers(items)` turns worn items into the modifiers
  `hit` takes (4.1): a weapon's own damage and every "+N physical" or element
  as added damage, "+N% damage" as increased, "+N% crit" and "ignores N%
  resistance". `gearDefence(items)` gives what they put in the way of a hit
  on the citizen (4.3): the coat's armour, raised by its "+N% armour" lines,
  and the resist lines of coat and charm. The world works both out again
  only when a worn item changes (`gearOf` in `world.ts`). The other lines
  change no hit yet.
- **Names.** `itemName`: "Heavy long blade of Haste" for a magic item, the
  base's name for a rare one, the unique's name for a unique. `lineText`
  gives a line as the card shows it, "+12 fire T4".

## What a kill drops

`dropLoot` runs for each monster a citizen damaged, on the tick it dies.

- **The chance.** 4% for fodder, 15% for pack and 40% for a brute, times the
  monster's pay, held in hundredths of a percent (`dropChance` in
  `laying.ts`). Past 100% a kill drops one item for each whole 100% and rolls
  the rest for one more.
- **The kind.** Drawn by weight: salvage 1,561, magic 360, rare 78 and unique
  1. The rare and unique weights are multiplied by the bonus (`dropBonus`):
     2 for a brute, 5 for an elite's roll, 2 for the horde, each landing
     modifier, 1.5 for a lucky shrine and the charm's "+N% rare and unique
     drops", in that order, rounded down after each step, 20 at most. The
     weights are held in hundredths so a bonus like 1.4 counts in full. Today
     only the brute's and the elite's bonuses come from the world: the horde,
     landing modifiers, shrines and charms are not built.
- **Whose.** The one citizen that damaged the monster, or one drawn by the
  damage each did.
- **Too far under.** A laid monster ten or more levels under the citizen its
  drop is for drops salvage only and no tool.
- **Tools.** Rolled apart from the drop: 0.5% fodder, 2% pack and 6% brute
  times the pay, 20% for an elite's roll. Of tools, 80 in 100 are Rerolls,
  17 Adds and 3 Acid.
- **An elite** gives one roll, with the bonus of 5, to each citizen within 9
  tiles of it when it dies, up and not mending, at that citizen's feet. With
  more than 20 there, 20 are drawn, those who have never had a roll first. A
  citizen's first roll is a rare weapon of the family it holds, at the
  elite's item level but no more than twice its Arms, so it can wear it.
  `Actor.rolls` counts the rolls a citizen has had.
- **The item** in a magic or rare drop is rolled at the drop: its slot drawn
  evenly of three, a weapon's family evenly of four, on the best base of it
  the item level allows. A unique is drawn evenly of the six. The item level
  is the monster's level.

Drops draw from a generator of their own, `World.loot`, seeded from the
world's seed, so a loot rule never changes how a fight goes.

## The ground

`World.drops` holds what lies on the ground, each with its id, tile, the
tick it fell, its owner, its kind (salvage, magic, rare, unique, reroll, add
or acid) and the item for magic, rare and unique. Each also goes out as a
`drop` event. Salvage and magic are gone after 90 seconds. The ground holds
400; past that the oldest salvage goes first, then magic. Everything left
goes at lift-off. Drops are in the snapshot and the viewer's message, and
`readDrops` and `readItem` refuse anything a roll could not have made.
