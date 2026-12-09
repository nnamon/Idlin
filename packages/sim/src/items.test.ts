// Items as docs/slice.md section 3.1 has them: bases, lines and their weighted
// tiers, rolling, wearing by level, the lines in the hit (4.1's two worked
// examples), and reading an item back from a snapshot, hostile ones included.

import { describe, expect, it } from "vitest";
import { blow, FAMILY_HIT, FULL, hit, hitStages, type Modifier } from "./hit.ts";
import {
  BASES,
  baseOf,
  canWear,
  dropBase,
  familyBase,
  gearDefence,
  gearModifiers,
  type Item,
  itemName,
  LINES,
  lineOf,
  lineText,
  readItem,
  rollItem,
  rollTier,
  rollUnique,
  TIER_LEVELS,
  tierFor,
  tiersAt,
  UNIQUES,
} from "./items.ts";
import { createRng } from "./rng.ts";
import { FAMILIES } from "./weapons.ts";

describe("bases (3.1)", () => {
  it("has three bases for each family, from item level 1, 20 and 45, and one coat and one charm", () => {
    for (const family of FAMILIES) {
      const own = BASES.filter((b) => b.family === family);
      expect(own.map((b) => [b.level, b.index])).toEqual([
        [1, 0],
        [20, 1],
        [45, 2],
      ]);
      expect(own.every((b) => b.slot === "weapon")).toBe(true);
    }
    expect(BASES.filter((b) => b.slot === "coat")).toHaveLength(1);
    expect(BASES.filter((b) => b.slot === "charm")).toHaveLength(1);
    expect(new Set(BASES.map((b) => b.id)).size).toBe(BASES.length);
  });

  it("gives an item the best base of its family its level allows", () => {
    expect(familyBase("blade", 1).name).toBe("short blade");
    expect(familyBase("blade", 19).name).toBe("short blade");
    expect(familyBase("blade", 20).name).toBe("long blade");
    expect(familyBase("maul", 44).name).toBe("maul");
    expect(familyBase("maul", 45).name).toBe("great maul");
    expect(familyBase("bow", 100).name).toBe("war bow");
  });

  it("draws a drop's slot evenly of three, and a weapon's family evenly of four", () => {
    const rng = createRng(11);
    const slots = { weapon: 0, coat: 0, charm: 0 };
    const families = { blade: 0, maul: 0, spear: 0, bow: 0 };
    const n = 30_000;
    for (let i = 0; i < n; i++) {
      const base = dropBase(rng, 30);
      slots[base.slot]++;
      if (base.family) {
        families[base.family]++;
        expect(base.index).toBe(1);
      }
    }
    // A third of 30,000 is 10,000, with a standard deviation of 81.6; 4 of them is 327.
    for (const count of Object.values(slots)) expect(Math.abs(count - 10_000)).toBeLessThan(327);
    // A quarter of about 10,000 weapons is 2,500, with a standard deviation of 43.3; 4 of them is 173.
    for (const count of Object.values(families))
      expect(Math.abs(count - slots.weapon / 4)).toBeLessThan(173);
  });
});

describe("lines and tiers (3.1)", () => {
  it("has the 19 lines, eight prefixes and eleven suffixes, each in six tiers rising", () => {
    expect(LINES).toHaveLength(19);
    expect(LINES.filter((l) => l.kind === "prefix")).toHaveLength(8);
    expect(LINES.filter((l) => l.kind === "suffix")).toHaveLength(11);
    for (const l of LINES) {
      expect(l.tiers).toHaveLength(6);
      for (let i = 0; i < 6; i++) {
        const [min, max] = l.tiers[i] as readonly [number, number];
        expect(min).toBeLessThanOrEqual(max);
        if (i > 0)
          expect(min).toBeGreaterThanOrEqual((l.tiers[i - 1] as readonly number[])[0] as number);
      }
    }
    expect(lineOf("pierce")?.family).toBe("bow");
  });

  it("needs item level 1, 10, 22, 36, 50 and 65 for T6 to T1", () => {
    expect(TIER_LEVELS).toEqual([1, 10, 22, 36, 50, 65]);
    expect([1, 9, 10, 21, 22, 35, 36, 49, 50, 64, 65, 100].map(tiersAt)).toEqual([
      1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6,
    ]);
  });

  it("weighs each better tier half the one below it, walking every roll", () => {
    for (let k = 1; k <= 6; k++) {
      const counts = new Map<number, number>();
      for (let roll = 0; roll < 2 ** k - 1; roll++) {
        const t = tierFor(k, roll);
        counts.set(t, (counts.get(t) ?? 0) + 1);
      }
      // T6 weighs 2^(k-1), down to 1 for the best tier the level allows.
      for (let i = 0; i < k; i++) expect(counts.get(6 - i)).toBe(2 ** (k - 1 - i));
      expect(counts.size).toBe(k);
    }
    // At item level 65 or more, T1 is 1 roll in 63.
    let t1 = 0;
    for (let roll = 0; roll < 63; roll++) if (tierFor(6, roll) === 1) t1++;
    expect(t1).toBe(1);
  });

  it("rolls 1,587 T1 lines in 100,000 at item level 65, within 158", () => {
    // 100,000 / 63 is 1,587.3; the standard deviation is 39.6, and 4 of them is 158.
    const rng = createRng(65);
    let t1 = 0;
    for (let i = 0; i < 100_000; i++) if (rollTier(rng, 65) === 1) t1++;
    expect(Math.abs(t1 - 1_587)).toBeLessThanOrEqual(158);
  });
});

describe("rolling an item", () => {
  it("gives magic 1 or 2 lines and rare 3 or 4, never a line twice, each fitting its slot, tier and range", () => {
    const rng = createRng(3);
    const seen = { magic: new Set<number>(), rare: new Set<number>() };
    for (let i = 0; i < 4_000; i++) {
      const rarity = i % 2 === 0 ? "magic" : "rare";
      const level = 1 + (i % 100);
      const base = dropBase(rng, level);
      const item = rollItem(rng, base, level, rarity);
      seen[rarity].add(item.lines.length);
      // Every roll reads back as itself: readItem checks each rule of 3.1.
      expect(readItem(JSON.parse(JSON.stringify(item)))).toEqual(item);
      for (const r of item.lines) {
        expect(r.tier).toBeGreaterThanOrEqual(7 - tiersAt(level));
        expect(lineOf(r.line)?.slots).toContain(base.slot);
        if (r.line === "pierce") expect(base.family).toBe("bow");
      }
      const prefixes = item.lines.filter((r) => lineOf(r.line)?.kind === "prefix").length;
      expect(prefixes).toBeLessThanOrEqual(rarity === "magic" ? 1 : 3);
      expect(item.lines.length - prefixes).toBeLessThanOrEqual(rarity === "magic" ? 1 : 3);
    }
    expect([...seen.magic].sort()).toEqual([1, 2]);
    expect([...seen.rare].sort()).toEqual([3, 4]);
  });

  it("gives an item under level 10 T6 lines only", () => {
    const rng = createRng(4);
    for (let i = 0; i < 500; i++) {
      const item = rollItem(rng, dropBase(rng, 9), 9, "rare");
      expect(item.lines.every((r) => r.tier === 6)).toBe(true);
    }
  });

  it("puts each unique on its own base for the level, with one line for its slot", () => {
    const rng = createRng(5);
    for (let roll = 0; roll < UNIQUES.length; roll++) {
      const u = UNIQUES[roll];
      const item = rollUnique(rng, 50, roll);
      expect(item.unique).toBe(u?.id);
      expect(item.rarity).toBe("unique");
      expect(item.lines).toHaveLength(1);
      const base = baseOf(item.base);
      expect(base?.slot).toBe(u?.slot);
      expect(base?.family).toBe(u?.family);
      if (base?.family) expect(base.index).toBe(2);
      expect(itemName(item)).toBe(u?.name);
    }
    expect(UNIQUES.map((u) => u.name)).toEqual([
      "The Blot",
      "Heave-Ho",
      "Rally",
      "Hoist",
      "The Rattle",
      "Last Call",
    ]);
  });

  // The worn-gear cache in world.ts compares items by reference, so an item
  // changed in place would keep its old lines in a fight.
  it("freezes every item it makes, read back or rolled, with its lines", () => {
    const rng = createRng(6);
    const rolled = rollItem(rng, dropBase(rng, 40), 40, "rare");
    for (const item of [
      rolled,
      rollUnique(rng, 40, 0),
      readItem(JSON.parse(JSON.stringify(rolled))) as Item,
    ]) {
      expect(Object.isFrozen(item)).toBe(true);
      expect(Object.isFrozen(item.lines)).toBe(true);
      expect(item.lines.every((line) => Object.isFrozen(line))).toBe(true);
    }
  });

  it("names a magic item by its words, and shows a line with its tier", () => {
    const item: Item = {
      base: "long_blade",
      level: 31,
      rarity: "magic",
      unique: "",
      lines: [
        { line: "haste", tier: 4, value: 12 },
        { line: "physical", tier: 4, value: 10 },
      ],
    };
    expect(itemName(item)).toBe("Heavy long blade of Haste");
    expect(itemName({ ...item, rarity: "rare" })).toBe("long blade");
    expect(lineText({ line: "fire", tier: 4, value: 12 })).toBe("+12 fire T4");
    expect(lineText({ line: "haste", tier: 4, value: 12 })).toBe("12% faster T4");
  });
});

describe("wearing by level (3.1)", () => {
  it("lets a citizen wear an item when its Arms is at least half the item level", () => {
    expect(canWear(10, { level: 20 })).toBe(true);
    expect(canWear(10, { level: 21 })).toBe(false);
    expect(canWear(1, { level: 2 })).toBe(true);
    expect(canWear(1, { level: 3 })).toBe(false);
  });
});

describe("the lines in the hit (4.1's worked examples)", () => {
  it("example 1: goofguy's long blade 31 hits a level-27 pack monster for 106 physical and 13 fire", () => {
    const blade = readItem({
      base: "long_blade",
      level: 31,
      rarity: "rare",
      unique: "",
      lines: [
        { line: "physical", tier: 4, value: 10 },
        { line: "fire", tier: 4, value: 12 },
        { line: "damage", tier: 5, value: 14 },
      ],
    }) as Item;
    expect(blade).not.toBeNull();
    const attacker = { blow: blow(27), family: FAMILY_HIT.blade };
    const stages = hitStages(attacker, { armour: 0 }, gearModifiers([blade]), false);
    expect(stages.base).toEqual([93, 12, 0, 0]);
    expect(stages.increased).toEqual([106, 13, 0, 0]);
    expect(stages.target).toEqual([106, 13, 0, 0]);
  });

  it("example 2: xXxKittyKatxXx's great maul 66 and charm crit a level-37 brute for 3,539", () => {
    const maul = readItem({
      base: "great_maul",
      level: 66,
      rarity: "rare",
      unique: "",
      lines: [
        { line: "physical", tier: 1, value: 60 },
        { line: "fire", tier: 2, value: 45 },
        { line: "damage", tier: 2, value: 40 },
        { line: "penetration", tier: 4, value: 15 },
      ],
    }) as Item;
    const charm = readItem({
      base: "charm",
      level: 40,
      rarity: "magic",
      unique: "",
      lines: [{ line: "damage", tier: 3, value: 30 }],
    }) as Item;
    expect(maul).not.toBeNull();
    expect(charm).not.toBeNull();
    // The bonus line of 20% more fire damage comes from Acid, which is the bench's; it is passed by hand.
    const more: Modifier = { kind: "more", pct: 2_000, type: "fire" };
    const lines = [...gearModifiers([maul, charm]), more];
    const attacker = { blow: blow(68), family: FAMILY_HIT.maul };
    const brute = { armour: 148, resist: { fire: 4_000 } };
    const stages = hitStages(attacker, brute, lines, true);
    expect(stages.base).toEqual([437, 45, 0, 0]);
    expect(stages.family).toEqual([961, 99, 0, 0]);
    expect(stages.increased).toEqual([1_633, 168, 0, 0]);
    expect(stages.more).toEqual([1_633, 201, 0, 0]);
    expect(stages.crit).toEqual([3_266, 402, 0, 0]);
    expect(stages.target).toEqual([3_237, 302, 0, 0]);
    expect(hit(attacker, brute, lines, true).amount).toBe(3_539);
  });

  it("puts a weapon's own damage in, and nothing for lines that change no hit", () => {
    const coat: Item = {
      base: "padded_coat",
      level: 30,
      rarity: "rare",
      unique: "",
      lines: [
        { line: "life", tier: 4, value: 40 },
        { line: "fire_res", tier: 4, value: 18 },
        { line: "flask", tier: 4, value: 1 },
      ],
    };
    expect(gearModifiers([coat])).toEqual([]);
    const bow: Item = {
      base: "short_bow",
      level: 8,
      rarity: "magic",
      unique: "",
      lines: [{ line: "crit", tier: 6, value: 3 }],
    };
    expect(gearModifiers([bow])).toEqual([
      // A short bow is the first base: blow(8) is 17, and 17 / 8 is 2.
      { kind: "added", type: "physical", amount: 2 },
      { kind: "crit", pct: 300 },
    ]);
  });

  it("gives a coat's armour and the resist lines of coat and charm to the hit on the citizen (4.3)", () => {
    // goofguy's coat on the card in 3.7: padded coat 24 with +18% fire res.
    const coat: Item = {
      base: "padded_coat",
      level: 24,
      rarity: "magic",
      unique: "",
      lines: [{ line: "fire_res", tier: 4, value: 18 }],
    };
    expect(gearDefence([coat])).toEqual({ armour: 72, resist: { fire: 1_800 } });
    // 4.3's table: a level-27 brute's 57 on an ash waste, 29 physical and 28 fire, takes 20 + 23.
    const brute = { blow: 57, family: FULL, element: "fire" as const };
    expect(hit(brute, gearDefence([coat]), [], false).parts).toEqual([20, 23, 0, 0]);
    // A charm's resist adds to the coat's; its "+N% armour" counts only on a coat, and rounds down.
    const charm: Item = {
      base: "charm",
      level: 24,
      rarity: "magic",
      unique: "",
      lines: [
        { line: "fire_res", tier: 4, value: 20 },
        { line: "cold_res", tier: 6, value: 7 },
      ],
    };
    const plated: Item = { ...coat, lines: [{ line: "armour", tier: 5, value: 35 }] };
    expect(gearDefence([plated, charm])).toEqual({
      armour: 97,
      resist: { fire: 2_000, cold: 700 },
    });
    expect(gearDefence([])).toEqual({ armour: 0 });
  });
});

describe("reading an item back", () => {
  const good = {
    base: "long_blade",
    level: 31,
    rarity: "rare",
    unique: "",
    lines: [
      { line: "physical", tier: 4, value: 10 },
      { line: "fire", tier: 4, value: 12 },
      { line: "damage", tier: 5, value: 14 },
    ],
  };
  const lines = (...l: unknown[]): unknown => ({ ...good, lines: l });

  it("reads a good item", () => {
    expect(readItem(good)).toEqual(good);
  });

  it.each([
    ["not an object", 7],
    ["null", null],
    ["a list", [good]],
    ["an unknown base", { ...good, base: "toaster" }],
    ["a level under the base's", { ...good, level: 19 }],
    ["a level over 100", { ...good, level: 101 }],
    ["a level that is not whole", { ...good, level: 31.5 }],
    ["a level as a string", { ...good, level: "31" }],
    ["no rarity", { ...good, rarity: undefined }],
    ["a normal item", { ...good, rarity: "normal" }],
    ["salvage as an item", { ...good, rarity: "salvage" }],
    ["a unique name on a rare", { ...good, unique: "blot" }],
    ["too few lines for a rare", lines({ line: "physical", tier: 4, value: 10 })],
    [
      "a line twice",
      lines(
        { line: "physical", tier: 4, value: 10 },
        { line: "physical", tier: 4, value: 11 },
        { line: "fire", tier: 4, value: 12 },
      ),
    ],
    [
      "an unknown line",
      lines(
        { line: "physical", tier: 4, value: 10 },
        { line: "vorpal", tier: 4, value: 12 },
        { line: "fire", tier: 4, value: 12 },
      ),
    ],
    [
      "a coat's line on a weapon",
      lines(
        { line: "physical", tier: 4, value: 10 },
        { line: "life", tier: 4, value: 40 },
        { line: "fire", tier: 4, value: 12 },
      ),
    ],
    [
      "a bow's line on a blade",
      lines(
        { line: "physical", tier: 4, value: 10 },
        { line: "pierce", tier: 4, value: 1 },
        { line: "fire", tier: 4, value: 12 },
      ),
    ],
    [
      "a tier the level does not allow",
      lines(
        { line: "physical", tier: 1, value: 50 },
        { line: "fire", tier: 4, value: 12 },
        { line: "damage", tier: 5, value: 14 },
      ),
    ],
    [
      "T0, which only Acid makes",
      lines(
        { line: "physical", tier: 0, value: 10 },
        { line: "fire", tier: 4, value: 12 },
        { line: "damage", tier: 5, value: 14 },
      ),
    ],
    [
      "a value out of its tier's range",
      lines(
        { line: "physical", tier: 4, value: 13 },
        { line: "fire", tier: 4, value: 12 },
        { line: "damage", tier: 5, value: 14 },
      ),
    ],
    [
      "a negative value",
      lines(
        { line: "physical", tier: 4, value: -10 },
        { line: "fire", tier: 4, value: 12 },
        { line: "damage", tier: 5, value: 14 },
      ),
    ],
    [
      "four prefixes",
      lines(
        { line: "physical", tier: 4, value: 10 },
        { line: "fire", tier: 4, value: 12 },
        { line: "cold", tier: 4, value: 12 },
        { line: "lightning", tier: 4, value: 12 },
      ),
    ],
    [
      "five lines, which only the bench could add",
      lines(
        { line: "physical", tier: 4, value: 10 },
        { line: "fire", tier: 4, value: 12 },
        { line: "cold", tier: 4, value: 12 },
        { line: "haste", tier: 4, value: 10 },
        { line: "crit", tier: 4, value: 7 },
      ),
    ],
    ["a line that is not an object", lines("physical", 4, 10)],
    ["lines that are not a list", { ...good, lines: { 0: good.lines[0] } }],
    [
      "a unique on another family's base",
      { ...good, base: "maul", rarity: "unique", unique: "blot", lines: [good.lines[0]] },
    ],
    [
      "a unique on a lesser base than its level gives",
      { ...good, base: "short_blade", rarity: "unique", unique: "blot", lines: [good.lines[0]] },
    ],
    [
      "an unknown unique",
      { ...good, rarity: "unique", unique: "excalibur", lines: [good.lines[0]] },
    ],
    [
      "a unique with two lines",
      {
        ...good,
        base: "great_blade",
        level: 50,
        rarity: "unique",
        unique: "blot",
        lines: good.lines.slice(0, 2),
      },
    ],
    ["an object with a prototype of its own", Object.assign(Object.create({ evil: 1 }), good)],
  ])("refuses %s", (_what, raw) => {
    expect(readItem(raw)).toBeNull();
  });

  it("refuses a sparse list of lines", () => {
    const sparse: unknown[] = [good.lines[0], good.lines[1], good.lines[2]];
    delete sparse[1];
    expect(readItem({ ...good, lines: sparse })).toBeNull();
  });
});
