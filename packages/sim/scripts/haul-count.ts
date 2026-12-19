// Runs one cycle of a city with 15 chatters on Deckhand, from 0:00 to
// lift-off, and prints for each citizen what slice piece 12 asks to be
// counted: the drops that fell for it, what became of them (picked up by
// itself, by another, gone from the ground as 3.4 has it, left on the ground
// at lift-off), the drops it picked up for itself and for others, what it
// banked, and what it lost at lift-off.
//
//   docker compose run --rm dev node packages/sim/scripts/haul-count.ts [seed]
//
// seed is the city's, 1 by default.

import { type Cycle, liftAt } from "../src/cycle.ts";
import { bankedCount } from "../src/haul.ts";
import { shippedPrograms } from "../src/testing.ts";
import { ADVENTURER, createCity, step } from "../src/world.ts";

const seed = Number(process.argv[2] ?? 1);
const world = createCity(seed, shippedPrograms(), {});
step(
  world,
  Array.from({ length: 15 }, (_, i) => ({
    type: "join" as const,
    account: String(1000 + i),
    name: `chatter_${i}`,
    role: "viewer" as const,
  })),
);
// The lift is known once the shield breaks, so it is read again each tick.
let lift = liftAt(world.cycle as Cycle);

interface Row {
  fell: number;
  pickedSelf: number;
  pickedOther: number;
  faded: number;
  left: number;
  tookOwn: number;
  carried: number;
  keptTheirs: number;
  bankedEntries: number;
  lostItems: number;
}
const rows = new Map<number, Row>();
const row = (id: number): Row => {
  let r = rows.get(id);
  if (!r) {
    r = {
      fell: 0,
      pickedSelf: 0,
      pickedOther: 0,
      faded: 0,
      left: 0,
      tookOwn: 0,
      carried: 0,
      keptTheirs: 0,
      bankedEntries: 0,
      lostItems: 0,
    };
    rows.set(id, r);
  }
  return r;
};

// Each drop on the ground by id, with the owner it fell for.
const ownerOf = new Map<number, number>();
let onGround = new Set<number>();
// The lift is read again each tick: it is known only once the shield breaks.
for (; world.tick <= lift; lift = liftAt(world.cycle as Cycle)) {
  const before = world.tick;
  if (before === lift)
    for (const d of world.drops) if (ownerOf.has(d.id)) row(ownerOf.get(d.id) as number).left++;
  const picked = new Set<number>();
  for (const e of step(world)) {
    if (e.type === "drop") {
      ownerOf.set(e.drop, e.actor);
      row(e.actor).fell++;
    } else if (e.type === "pickup") {
      picked.add(e.drop);
      const first = ownerOf.get(e.drop);
      if (first !== undefined) {
        if (first === e.actor) row(first).pickedSelf++;
        else row(first).pickedOther++;
      }
      if (e.owner !== e.actor) row(e.actor).carried++;
      else if (first !== undefined && first !== e.actor) row(e.actor).keptTheirs++;
      else row(e.actor).tookOwn++;
    } else if (e.type === "bank") {
      row(e.actor).bankedEntries++;
    }
  }
  const now = new Set(world.drops.map((d) => d.id));
  if (before < lift)
    for (const id of onGround)
      if (!now.has(id) && !picked.has(id) && ownerOf.has(id))
        row(ownerOf.get(id) as number).faded++;
  onGround = now;
}
for (const l of world.lost) row(l.owner).lostItems++;

const header = [
  "citizen",
  "fell",
  "picked by itself",
  "picked by another",
  "gone from the ground",
  "left at lift-off",
  "it picked up: own",
  "carried for another",
  "another's kept",
  "banked entries",
  "banked now",
  "lost at lift-off",
];
console.log(`city seed ${seed}, 15 chatters, to lift-off at tick ${lift}`);
console.log(`| ${header.join(" | ")} |`);
console.log(`|${header.map((_, i) => (i === 0 ? " --- |" : " ---: |")).join("")}`);
const total: number[] = new Array(header.length - 1).fill(0);
for (const a of world.actors) {
  if (a.kind !== ADVENTURER) continue;
  const r = row(a.id);
  const cells = [
    r.fell,
    r.pickedSelf,
    r.pickedOther,
    r.faded,
    r.left,
    r.tookOwn,
    r.carried,
    r.keptTheirs,
    r.bankedEntries,
    bankedCount(a),
    r.lostItems,
  ];
  cells.forEach((c, i) => {
    total[i] = (total[i] as number) + c;
  });
  console.log(`| ${a.name} | ${cells.join(" | ")} |`);
}
console.log(`| all | ${total.join(" | ")} |`);
