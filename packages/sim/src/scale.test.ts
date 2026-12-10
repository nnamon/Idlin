// The cost of a tick with a crowd on one large map: 150 residents and 450
// monsters is the load the slice needs (#361). The bar is a tick of 2 ms on
// average in the dev container, but how long a tick takes depends on the
// machine and on what else it is doing, so the time is only printed. What is
// checked is the work a tick does, counted (see field.ts), which is the same on
// every machine: a change that makes path-finding do more, or stops a crowd
// sharing its distance fields, changes these counts and fails here.
//
// The ticks are timed in a node process of their own, as the server runs the
// world: under the test runner's module loader the same code runs nearly
// twice as slowly. The gate times a short run; the full run, which also times
// 150 and 300 actors, runs with IDLIN_LONG=1. The world a crowd ends in is
// pinned by hash, so a change that makes the tick cheaper is also shown to
// leave what happens in it as it was.

import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { workOf } from "./field.ts";
import type { SizeClass } from "./landing.ts";
import { crowd, type Timing } from "./testing.ts";
import { hashWorld, step } from "./world.ts";

const LONG = process.env.IDLIN_LONG === "1";
const TESTING = fileURLToPath(new URL("testing.ts", import.meta.url));

/** What a run's distance fields took, in MB: 8 bytes a tile each. */
const fieldMb = (t: Timing): string => ((t.fields * t.tiles * 8) / 1_000_000).toFixed(1);

/** timeCrowd, run in a node process of its own, on bigMap or bigMap made `size`. */
function timed(
  residents: number,
  monsters: number,
  warm: number,
  ticks: number,
  size: readonly [number, number] = [120, 80],
): Timing {
  const script = `import { timeCrowd } from ${JSON.stringify(TESTING)};
console.log(JSON.stringify(timeCrowd(${residents}, ${monsters}, ${warm}, ${ticks}, ${JSON.stringify(size)})));`;
  const out = execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    encoding: "utf8",
  });
  const timing = JSON.parse(out) as Timing;
  console.log(
    `${residents} residents and ${monsters} monsters on ${size[0]} by ${size[1]}: mean ${timing.mean.toFixed(2)} ms, worst ${timing.worst.toFixed(2)} ms, ${timing.fields} fields, ${fieldMb(timing)} MB`,
  );
  return timing;
}

describe("a tick at scale", () => {
  it("a crowd's world comes out the same every run, for the same work", () => {
    const world = crowd(150, 450);
    for (let i = 0; i < 300; i++) step(world);
    // Changed by the hit (#383), which changes who fights and so who walks; by
    // an actor that got nowhere going round the people in its way however far
    // (see wayTo in brain.ts); and by the weapons (#393): a blade's arc, times
    // and knockback, the wolf's hitpoints, and the fields snapshot version 10
    // hashes; and by bodies in a row being pushed from the far end (#398).
    // Changed by the statuses (#402): a hit of a tenth of a monster's life
    // staggers it, and version 11 hashes every actor's statuses. With no
    // stagger and the version 10 hash it is 845d29c3f38cdb9e again, with the
    // same work counts. #405 changed only what is hashed: the orders of
    // snapshot version 12 and Deckhand in the program table. As version 11
    // without Deckhand it is c9c56e2a16e6f737 still. The deck (#432) changed
    // the crowd's programs: the camp's wolves and goblins wander where they
    // walked their day rounds, and nobody reads the clock or the firelight.
    // It also changed what version 13 hashes: no shifts and no spawn waits.
    // Changed by a resident's wander ending on the free tile nearest the one
    // drawn, through wayTo (#438), where it used to stop on that tile even
    // with someone on it. The monsters on a landing (#447) changed the step
    // from 6 ticks to 4, a resident's hitpoints to its Hitpoints level's (50
    // at level 1), and what version 14 hashes; with #438 that came to
    // 3876afbdd6e44a2c. A resident that mends after a down now comes back at
    // its own life, not 50, which changed it again. Experience by the kill,
    // split by damage (#454), changed it again: residents no longer gain
    // Melee and Hitpoints for each hitpoint struck and taken, and the camp's
    // monsters are level-1 fodder at 1 a kill, so the residents stay at Arms 1
    // where they reached 15. They kill 302 monsters in the 300 ticks where
    // they killed 361, and 148 stand at the end where 89 did. Version 15 also
    // hashes the damage each monster has taken from each citizen; hashed
    // without that it is 3c6702f91036ee64. Two to a tile on the ground as on
    // the deck (#460) changed it once more: before it, up to four residents
    // stood still on one tile on 46 of the 300 ticks, and now none stand
    // more than two to a tile. A resident that stops where two others stand
    // walks on to a tile with room, and no resident's walk ends on a tile
    // where two others have stopped or are stopping. It was 65ba12e81a8cef8d.
    // With step_to going on past such tiles it was 0a22561ef16428e3; that it
    // stops short of a monster's reach on the way changed it again, and still
    // none stand more than two to a tile. It was 69b6b78bd2a1094a until
    // residents held up with a walk left counted towards a tile's two as well
    // (#472): a walker no longer steps onto a tile where two wait if it could
    // not walk on from there, and a third held up on a tile makes way. With
    // that it was 1bb77c7f16a2675a, until a resident with a blow about to
    // land on its own tile was no longer held back by waiting residents.
    // It was 9b195a470e7245f6 until a kill's experience was held in
    // hundredths (#503): a fodder kill two residents share now gives each its
    // part in hundredths, where the one point went to whoever did more, so
    // their Melee and Hitpoints come out otherwise. Hashed without the
    // hundredths each keeps it is 385ca757d81edf9e. It was d30f29f70a69242a
    // until a resident on the last step of its walk, or stepping onto a tile
    // with someone on its next one, counted there already, and one with a
    // blow coming was held back from a full tile where its walk ends or a
    // monster stands on the step after it (#522). Drops (#600) changed only
    // what version 19 hashes, the drops, the loot generator and each actor's
    // `rolls`: hashed as version 18 it is f378f40ba593940a still. Posts aboard
    // (#595) changed only what version 20 hashes, each actor's `post`, `spot`
    // and `watch`: hashed as version 19 it is 0aa6d92e6b5fbcab still. The bag
    // (#601) changed only what version 21 hashes, each actor's bag, `banked`
    // and `paid`, and the lost list: hashed as version 20 it is
    // 210044cafaa69f2f still. It was e4f179cab0764913 until #631 and #646:
    // Deckhand's new rules and the `way_pack` and `way_den` calls are in the
    // program table it hashes (893fb381d02d59fc with that alone, as no camp
    // program calls them), and every blow that lands in a tick now lands
    // before anyone is knocked back, which changes the camp's fights.
    // Equipped loot (#688) adds the three slot fields to the hash. Hashed
    // without them it is a2ecb86b2c0b4a5e still. It was dea3f9ab660b07ee
    // until melee blows reached only the tiles beside the one who swings
    // (#760), which changes which tiles the camp's blows land on, and
    // 14dce6bdb17d6fb4 until melee blows were made quicker for fights side by
    // side (#794), which changes when the camp's blows land. It was
    // fd12bc1b8517c2fe until residents' walks kept to their own lanes (#886),
    // which picks another walk of the same length.
    expect(hashWorld(world)).toBe("3fa6bb6fca56c43e");
    // Over the 300 ticks: some 4,400 field tiles and 750 search tiles a
    // tick. Before the fields were shared, walk_to and step_to took some
    // 83,000 tiles a tick off their queues at this load. A blow now moves every
    // body in a row it hits that has room, and a body that is moved loses its
    // walk and finds a new one, which took the counts up from 3,400 and 2,800.
    // A staggered monster stands through its wind-up again instead of
    // walking, which brought them down from 3,800 and 3,100. With the camp's
    // monsters wandering where they walked their rounds (#432) they are some
    // 4,400 and 750. A resident's wander reading a field to the tile it drew
    // (#438) added 9 fields and about 1% to both counts. With residents of 50
    // hitpoints and steps of 4 ticks (#447) they are some 3,000 and 440. With
    // experience by the kill (#454) more monsters live longer, so the grid is
    // asked about 18% more bodies, and the walks barely change. With walks
    // that stop short of full tiles and residents walking on from them
    // (#460), the field and search tiles are up by under 3%. With held
    // walkers queueing and making way (#472) they are down by under 2%. With
    // residents on their last step counted where they stop (#522) the field
    // tiles are down 6% and the search tiles up 2%. With every blow of a
    // tick landing before anyone is knocked back (#631) the fights go
    // otherwise (3,354 hits and 2,469 knockbacks over the 300 ticks, where
    // there were 3,450 and 2,539): field tiles up 11%, search tiles up 3.5%
    // and fields up 2%. With melee reaching only the tiles beside (#760)
    // residents walk up beside what they strike: field tiles up 6%, search
    // tiles up 13% and the bodies the grid is asked about up 10%. With
    // quicker melee blows (#794) field tiles and fields are up 1%, search
    // tiles down 7% and the bodies asked about down 5%. With residents'
    // walks keeping to their own lanes (#886) field tiles are down 9%, search
    // tiles down 2%, fields up 3% and the bodies asked about up 5%.
    expect(workOf(world)).toEqual({
      fieldTiles: 921_503,
      fields: 3_776,
      searchTiles: 147_802,
      actors: 1_529_049,
    });
  });

  it("times a tick at 150 residents and 450 monsters, and prints it", () => {
    const t = timed(150, 450, 100, LONG ? 3000 : 300);
    if (LONG) {
      timed(38, 112, 100, 3000);
      timed(75, 225, 100, 3000);
    }
    expect(t.mean).toBeGreaterThan(0);
    // The long run times 9,300 ticks in all, well past the runner's 5 s default.
  }, 120_000);

  /** timeLanding with the plate held full, in a node process of its own. */
  const landingTimed = (city: 1 | 2, size: SizeClass, ticks: number) => {
    const script = `import { timeLanding } from ${JSON.stringify(TESTING)};
console.log(JSON.stringify(timeLanding(50, ${ticks}, true, 2, ${city}, ${JSON.stringify(size)})));`;
    const out = execFileSync(process.execPath, ["--input-type=module", "-e", script], {
      encoding: "utf8",
    });
    const t = JSON.parse(out) as Timing & { fewest: number; most: number };
    console.log(
      `150 citizens and ${t.fewest} to ${t.most} monsters on city ${city}'s ${size} landing: mean ${t.mean.toFixed(2)} ms, worst ${t.worst.toFixed(2)} ms, ${t.fields} fields, ${fieldMb(t)} MB`,
    );
    return t;
  };

  it("times a tick on the second city's full medium landing at 150 citizens, and prints it", () => {
    // The roadmap's bar: 4 ms on average and 25 ms at worst in the dev
    // container. With 150 awake the dens' gate on the second city's medium
    // landing, 176 by 99, is 650, and with the plate held full (see
    // timeLanding) it stays there. The long run also times the first city's
    // large landing, 176 by 99, and the second city's large, 184 by 104, and
    // the crowd of 150 and 700 hunting on bigMap made the size of each
    // landing (#532).
    const t = landingTimed(2, "medium", LONG ? 1_200 : 100);
    expect(t.fewest).toBeGreaterThanOrEqual(550);
    expect(t.most).toBeLessThanOrEqual(700);
    if (!LONG) return;
    for (const [city, size] of [
      [1, "large"],
      [2, "large"],
    ] as const) {
      const at = landingTimed(city, size, 1_200);
      expect(at.most).toBeLessThanOrEqual(700);
    }
    for (const size of [
      [148, 83],
      [160, 90],
      [176, 99],
      [184, 104],
    ] as const)
      timed(150, 700, 100, 1_500, size);
  }, 900_000);
});
