// The capture kit (#852): crowd-15 started at tick 0 in the Arms and gear
// content/kits/mixed.txt gives them, through the sim's own join, levels and
// items. The table below is written out by hand from the issue, so a change
// to the kit file or to how it is read shows here.
import { readFileSync } from "node:fs";
import {
  type Actor,
  ADVENTURER,
  armsOf,
  baseOf,
  canWear,
  createCity,
  hashWorld,
  KitError,
  kindOf,
  levelFor,
  parseKits,
  restore,
  SKILLS,
  snapshot,
  startDressed,
  step,
  uniqueOf,
  type World,
} from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { shippedPrograms } from "../../sim/src/testing.ts";
import { Chat } from "./chat.ts";
import { crowdJoins, parseCrowd } from "./crowd.ts";

const PROGRAMS = shippedPrograms();
const read = (path: string): string =>
  readFileSync(new URL(`../../../content/${path}`, import.meta.url), "utf8");
const CROWD = parseCrowd(read("chat/crowd-15.txt"));
const KITS = parseKits(read("kits/mixed.txt"));

/** Name: Arms, coat base or null, weapon [base, rarity, unique name] or the bare family. */
const WANTED: Record<string, [number, string | null, [string, string, string] | string]> = {
  joshyboy88: [58, "rare", ["great_blade", "rare", ""]],
  xXxKittyKatxXx: [6, null, "blade"],
  goofguy: [23, "magic", ["long_blade", "rare", ""]],
  pixel_pete: [6, null, ["short_blade", "rare", ""]],
  moss_and_mud: [58, "rare", ["great_maul", "unique", "Heave-Ho"]],
  Ravenclaw_Rae: [23, "magic", ["maul", "rare", ""]],
  dunkmaster3000: [6, null, "blade"],
  tinytoaster: [58, "magic", ["pike", "magic", ""]],
  quietkoala: [23, "magic", ["spear", "rare", ""]],
  LuckyLuka_: [23, null, ["long_bow", "magic", ""]],
  brb_snacks: [6, null, "blade"],
  SirNapsAlot: [58, "magic", ["war_bow", "magic", ""]],
  frogsong_: [23, "rare", ["long_bow", "rare", ""]],
  zzz_jen: [58, "magic", ["spear", "magic", ""]],
  OatmilkOtis: [6, "magic", ["mallet", "magic", ""]],
};
/** The coat's look by item level (docs/art.md, section 9): jack, mail or plate. */
const coatLook = (level: number): string => (level < 20 ? "jack" : level < 45 ? "mail" : "plate");

const dressed = (): World => {
  const world = createCity(1, PROGRAMS);
  startDressed(world, crowdJoins(CROWD), KITS);
  return world;
};
const citizens = (world: World): Actor[] => world.actors.filter((a) => a.kind === ADVENTURER);

describe("crowd-15 started with the mixed kit", () => {
  it("has each of the fifteen aboard at tick 0 in its stated Arms, coat and weapon", () => {
    const world = dressed();
    expect(world.tick).toBe(0);
    const aboard = citizens(world);
    expect(aboard.map((a) => a.name).sort()).toEqual(Object.keys(WANTED).sort());
    const looks: Record<number, string[]> = { 6: [], 23: [], 58: [] };
    const families: Record<number, string[]> = { 6: [], 23: [], 58: [] };
    for (const a of aboard) {
      const [arms, coat, weapon] = WANTED[a.name] as (typeof WANTED)[string];
      expect(armsOf(a), a.name).toBe(arms);
      // Life from the Hitpoints level, which the sim's own levels give.
      expect(levelFor(a.xp[SKILLS.indexOf("hitpoints")] as number), a.name).toBe(arms);
      expect(a.hp, a.name).toBe(kindOf(world, a).hp);
      expect(a.equipped.charm, a.name).toBeNull();
      if (coat === null) expect(a.equipped.coat, a.name).toBeNull();
      else {
        expect(a.equipped.coat?.base, a.name).toBe("padded_coat");
        expect(a.equipped.coat?.rarity, a.name).toBe(coat);
      }
      if (typeof weapon === "string") {
        expect(a.equipped.weapon, a.name).toBeNull();
        expect(a.weapon, a.name).toBe(weapon);
      } else {
        const item = a.equipped.weapon;
        const [base, rarity, unique] = weapon;
        expect(item?.base, a.name).toBe(base);
        expect(a.weapon, a.name).toBe(baseOf(base)?.family);
        expect(item?.rarity, a.name).toBe(rarity);
        expect(item ? (uniqueOf(item.unique)?.name ?? "") : "", a.name).toBe(unique);
      }
      for (const item of [a.equipped.coat, a.equipped.weapon])
        if (item) expect(canWear(armsOf(a), item), a.name).toBe(true);
      if (a.equipped.coat) looks[arms]?.push(coatLook(a.equipped.coat.level));
      if (a.equipped.weapon) families[arms]?.push(a.weapon);
    }
    // Hour 10 wears two jacks and two mail and one weapon of each family (LuckyLuka_ adds a
    // bare-coated bow); hour 100 wears plate, and zzz_jen, at Arms 58, mixes in mail.
    expect(looks[23]?.sort()).toEqual(["jack", "jack", "mail", "mail"]);
    expect(looks[58]?.sort()).toEqual(["mail", "plate", "plate", "plate", "plate"]);
    expect(families[23]?.sort()).toEqual(["blade", "bow", "bow", "maul", "spear"]);
    expect(families[58]?.sort()).toEqual(["blade", "bow", "maul", "spear", "spear"]);
  });

  it("gives the same world from the same seed, through a snapshot and through the first cycle", () => {
    const a = dressed();
    const b = dressed();
    expect(hashWorld(a)).toBe(hashWorld(b));
    // The kit rolls on its own generator: the world's two are where a plain start has them.
    const plain = createCity(1, PROGRAMS);
    expect(a.rng).toEqual(plain.rng);
    expect(a.loot).toEqual(plain.loot);
    // The snapshot reader takes the kit's items as it takes items a citizen earned.
    expect(hashWorld(restore(snapshot(a), null, PROGRAMS))).toBe(hashWorld(a));
    const chatA = new Chat({ crowd: CROWD, start: 0 });
    const chatB = new Chat({ crowd: CROWD, start: 0 });
    let kills = 0;
    let drops = 0;
    // On past legs-plant (1,800) and into the landing, so dressed citizens fight.
    while (a.tick < 2600) {
      for (const e of step(a, chatA.take(a.tick))) {
        if (e.type === "experience") kills++;
        if (e.type === "drop" && e.monster > 0) drops++;
      }
      step(b, chatB.take(b.tick));
    }
    expect(hashWorld(a)).toBe(hashWorld(b));
    expect(hashWorld(restore(snapshot(a), null, PROGRAMS))).toBe(hashWorld(a));
    // The crowd's own joins were only heard: still fifteen, none of them a second citizen.
    expect(citizens(a)).toHaveLength(15);
    expect(kills).toBeGreaterThan(0);
    expect(drops).toBeGreaterThan(0);
  });

  it("is not the world a run without the kit starts", () => {
    const plain = createCity(1, PROGRAMS);
    expect(plain.actors).toHaveLength(0);
    expect(hashWorld(dressed())).not.toBe(hashWorld(plain));
  });

  it("dresses each name in the same items whatever the crowd's order and whoever is refused", () => {
    const worn = (world: World): Map<string, unknown> =>
      new Map(citizens(world).map((a) => [a.name, a.equipped]));
    const wanted = worn(dressed());
    const joins = crowdJoins(CROWD);
    // goofguy, third in the crowd and the file, is refused for a bad account.
    const refused = joins.map((j) => (j.name === "goofguy" ? { ...j, account: "not an id" } : j));
    const without = createCity(1, PROGRAMS);
    startDressed(without, refused, KITS);
    expect(citizens(without)).toHaveLength(14);
    const rest = new Map(wanted);
    rest.delete("goofguy");
    expect(worn(without)).toEqual(rest);
    const reversed = createCity(1, PROGRAMS);
    startDressed(reversed, [...joins].reverse(), KITS);
    expect(worn(reversed)).toEqual(wanted);
  });

  it("reads numbers in a kit file only as plain digits", () => {
    const bad = (text: string) => () => parseKits(text);
    expect(bad("seed 0x10\njoshyboy88 6 - blade")).toThrow("line 1: seed needs one whole number");
    expect(bad("seed 1e1\njoshyboy88 6 - blade")).toThrow("line 1: seed needs one whole number");
    expect(bad("seed 1\njoshyboy88 0x10 - blade")).toThrow("line 2: Arms must be");
    expect(bad("seed 1\njoshyboy88 1e1 - blade")).toThrow("line 2: Arms must be");
    expect(bad("seed 1\njoshyboy88 +6 - blade")).toThrow("line 2: Arms must be");
    expect(bad("seed 1\njoshyboy88 6 - blade:0x8:magic")).toThrow('line 2: "0x8:magic" is not');
    expect(bad("seed 1\njoshyboy88 20 1e1:magic blade")).toThrow('line 2: "1e1:magic" is not');
    expect(bad("seed 1\njoshyboy88 20 8.0:magic blade")).toThrow('line 2: "8.0:magic" is not');
    expect(parseKits("seed 010\njoshyboy88 06 08:magic blade").seed).toBe(10);
  });

  it("refuses a kit it cannot honour", () => {
    const bad = (text: string) => () => parseKits(text);
    expect(bad("joshyboy88 6 - blade")).toThrow("the file has no seed line");
    expect(bad("seed 1\njoshyboy88 6 - blade:20:rare")).toThrow(
      "line 2: Arms 6 cannot wear a weapon of item level 20",
    );
    expect(bad("seed 1\njoshyboy88 6 - bow:8:unique")).toThrow("line 2: no unique is a bow");
    expect(bad("seed 1\njoshyboy88 6 - sword")).toThrow("line 2: the weapon's family");
    expect(bad("seed 1\njoshyboy88 0 - blade")).toThrow("line 2: Arms must be");
    expect(bad("seed 1\njoshyboy88 6 - blade\nJOSHYBOY88 6 - blade")).toThrow("has a kit already");
    const world = createCity(1, PROGRAMS);
    expect(() =>
      startDressed(world, crowdJoins(CROWD), parseKits("seed 1\nnobody_here 6 - blade")),
    ).toThrow(KitError);
    step(world);
    expect(() => startDressed(world, crowdJoins(CROWD), KITS)).toThrow(
      "a kit dresses a world before its first tick",
    );
  });
});
