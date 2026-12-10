// A snapshot's text depends only on the world it holds (#857): one taken
// after a restore is the same text, byte for byte, as the one restored, with
// citizens carrying hauls, and with stashes, locks, kits, worn kits, racks,
// statuses, downs and winch lines among the actors.

import { describe, expect, it } from "vitest";
import { ELEMENTS, KIT_SLOTS } from "./haul.ts";
import { dropBase, rollItem, rollUnique } from "./items.ts";
import { createRng, nextInt } from "./rng.ts";
import { SKILLS, XP_TABLE } from "./skills.ts";
import { STATUS_FIELDS } from "./status.ts";
import { shippedPrograms } from "./testing.ts";
import { createCity, hashWorld, type Input, restore, snapshot, step, type World } from "./world.ts";

const PROGRAMS = shippedPrograms();

/**
 * Fifteen chatters on city seed 3, each with items to open aboard and gear
 * commands as it runs. The seed is one where someone carries a haul and has
 * a status at one of the snapshots checked; the fight at the first pack
 * decides that. Seed 1 was one until the land's edge (#891) changed the
 * first landing.
 */
function city(): World {
  const world = createCity(3, PROGRAMS, {});
  step(
    world,
    Array.from({ length: 15 }, (_, i) => ({
      type: "join" as const,
      account: `c${i}`,
      name: `chatter_${i}`,
      role: "viewer" as const,
    })),
  );
  world.actors
    .filter((a) => a.account !== "")
    .forEach((a, i) => {
      const rng = createRng(20 + i);
      // Arms 40, to wear what it opens.
      a.xp[SKILLS.indexOf("melee")] = XP_TABLE[40] as number;
      a.banked.unopened = [
        ...Array.from({ length: 16 }, () => {
          const level = 1 + nextInt(rng, 40);
          return rollItem(rng, dropBase(rng, level), level, nextInt(rng, 2) ? "rare" : "magic");
        }),
        rollUnique(rng, 3),
      ];
    });
  return world;
}

/** Every 89 ticks each citizen wears a kit it has a piece of, goes back to auto, or locks a slot. */
function inputs(world: World): Input[] {
  const t = world.tick;
  if (t % 89 !== 0) return [];
  return world.actors
    .filter((a) => a.account !== "")
    .map((a, i): Input => {
      const account = a.account;
      const turn = (t / 89 + i) % 4;
      if (turn === 3) return { type: "lock", account, slot: 1 + ((t + i) % 12), on: true };
      if (turn === 2) return { type: "wear", account, words: "auto" };
      const kit = ELEMENTS.find((e) => KIT_SLOTS.some((s) => a.banked.kits[e][s] !== null));
      return { type: "wear", account, words: kit ?? "auto" };
    });
}

describe("a snapshot's text through a restore", () => {
  it("is the same text after a restore, with hauls, stashes, kits, racks and statuses", () => {
    const world = city();
    const seen = { haul: 0, stash: 0, lock: 0, kit: 0, worn: 0, rack: 0, status: 0, rescue: 0 };
    let checked = 0;
    while (world.tick < 3000) {
      step(world, inputs(world));
      if (world.tick % 100 !== 0) continue;
      const text = snapshot(world);
      const back = restore(text, null, PROGRAMS, {});
      expect(hashWorld(back)).toBe(hashWorld(world));
      const again = snapshot(back);
      if (again !== text) {
        // The first place they part, to say where the order went wrong.
        let at = 0;
        while (text[at] === again[at]) at++;
        const near = (s: string) => s.slice(Math.max(0, at - 120), at + 120);
        expect(near(again)).toBe(near(text));
      }
      expect(again).toBe(text);
      checked++;
      for (const a of world.actors) {
        if (a.haul.length > 0) seen.haul++;
        if (a.banked.stash.some((s) => s !== null)) seen.stash++;
        if (a.banked.stash.some((s) => s?.locked)) seen.lock++;
        if (ELEMENTS.some((e) => KIT_SLOTS.some((s) => a.banked.kits[e][s] !== null))) seen.kit++;
        if (a.banked.kit !== "") seen.worn++;
        if (a.banked.rack.length > 0) seen.rack++;
        if (STATUS_FIELDS.some((f) => a.status[f] !== 0)) seen.status++;
        if (a.down || a.winch || a.aid) seen.rescue++;
      }
    }
    expect(checked).toBe(30);
    // Each of these was in a snapshot that was checked, so the text check covered it.
    for (const [what, count] of Object.entries(seen))
      expect([what, count > 0]).toEqual([what, true]);
  });
});
