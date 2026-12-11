// Measures fights with and without worn gear (#818), and the measures
// decision 0065 tuned to (#794):
//
//   raid    the transit raid of a home-ahead crew of 150 on city 2 small,
//           seeds 1 to 6: downs and citizens downed, from the second cycle's
//           start to its ramp coming down
//   deck    150 level-1 chatters joining ten a tick on city seeds 1, 2, 3,
//           5, 9 and 16, to the sighting: raid downs (to the ramp coming
//           down), landing downs and landing kills
//   dressed the crowd of 15 on city 2's medium landing, seeds 1 to 6, to
//           lift-off, bare and with every citizen in a rare weapon and a
//           magic coat of its own Arms: kills, downs, blows per kill
//
//   docker compose run --rm dev node packages/sim/scripts/gear-probe.ts [raid|deck|dressed]...

import { LEGS_PLANT, liftAt, RAMP_DOWN, SIGHTING } from "../src/cycle.ts";
import { BASES, type Base, familyBase, rollItem } from "../src/items.ts";
import { createRng } from "../src/rng.ts";
import { CROWDS, crewCity, frontCrowd, shippedPrograms } from "../src/testing.ts";
import type { Family } from "../src/weapons.ts";
import { type Actor, ADVENTURER, armsOf, createCity, step, type World } from "../src/world.ts";

const want = process.argv.slice(2);
const runs = (name: string): boolean => want.length === 0 || want.includes(name);

const citizensOf = (world: World): Actor[] => world.actors.filter((a) => a.kind === ADVENTURER);
const wearing = (world: World): number =>
  citizensOf(world).filter((a) => a.equipped.weapon || a.equipped.coat || a.equipped.charm).length;

if (runs("raid")) {
  for (let seed = 1; seed <= 6; seed++) {
    const world = frontCrowd(seed, 2, "small", 150);
    const cycle = () => world.cycle as NonNullable<World["cycle"]>;
    const line: string[] = [];
    for (const count of [1, 2]) {
      while (cycle().count < count) step(world);
      const worn = wearing(world);
      const end = cycle().start + RAMP_DOWN;
      const downed = new Map<number, number>();
      let downs = 0;
      while (world.tick < end)
        for (const e of step(world))
          if (e.type === "down" && e.kind === ADVENTURER) {
            downs++;
            downed.set(e.actor, (downed.get(e.actor) ?? 0) + 1);
          }
      line.push(
        `cycle ${count}: downs ${downs}, downed ${downed.size}, most ${Math.max(0, ...downed.values())}, wearing ${worn}`,
      );
    }
    console.log(`raid seed ${seed}: ${line.join("; ")}`);
  }
}

if (runs("deck")) {
  let raid = 0;
  let landing = 0;
  let kills = 0;
  for (const seed of [1, 2, 3, 5, 9, 16]) {
    const world = createCity(seed, shippedPrograms(), {});
    let joined = 0;
    const start = (world.cycle as NonNullable<World["cycle"]>).start;
    let r = 0;
    let l = 0;
    let k = 0;
    while (world.tick < start + SIGHTING) {
      const joins = [];
      for (let i = 0; i < 10 && joined < 150; i++, joined++)
        joins.push({
          type: "join" as const,
          account: String(200_000 + joined),
          name: `citizen${1000 + joined}`,
          role: "viewer" as const,
        });
      for (const e of step(world, joins)) {
        if (e.type !== "down") continue;
        if (e.kind === "adventurer") {
          if (world.tick < start + RAMP_DOWN) r++;
          else l++;
        } else if (world.tick >= start + LEGS_PLANT) k++;
      }
    }
    console.log(
      `deck seed ${seed}: raid downs ${r}, landing downs ${l}, landing kills ${k}, wearing ${wearing(world)}`,
    );
    raid += r;
    landing += l;
    kills += k;
  }
  console.log(`deck total: raid downs ${raid}, landing downs ${landing}, landing kills ${kills}`);
}

if (runs("dressed")) {
  for (const dressed of [false, true]) {
    let kills = 0;
    let downs = 0;
    let blows = 0;
    let damage = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const world = crewCity({
        seed,
        city: 2,
        size: "medium",
        level: CROWDS[2].level,
        tiers: CROWDS[2][15],
      });
      if (dressed) {
        const rng = createRng(818 + seed);
        for (const a of citizensOf(world)) {
          const arms = armsOf(a);
          a.equipped.weapon = rollItem(rng, familyBase(a.weapon as Family, arms), arms, "rare");
          a.equipped.coat = rollItem(
            rng,
            BASES.find((b) => b.slot === "coat") as Base,
            arms,
            "magic",
          );
        }
      }
      const ids = new Set(citizensOf(world).map((a) => a.id));
      // The lift is known once the shield breaks.
      while (world.tick < liftAt(world.cycle as NonNullable<World["cycle"]>))
        for (const e of step(world)) {
          if (e.type === "down") {
            if (e.kind === "adventurer") downs++;
            else if (ids.has(e.by)) kills++;
          } else if (e.type === "hit" && ids.has(e.actor) && e.arcFrom === undefined) {
            blows++;
            damage += e.damage;
          }
        }
    }
    console.log(
      `dressed ${dressed}: kills ${kills}, downs ${downs}, blows ${blows}, damage a blow ${(damage / blows).toFixed(1)}, blows a kill ${(blows / kills).toFixed(2)}`,
    );
  }
}
