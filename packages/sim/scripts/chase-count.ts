// Counts drop chases that end in no pick-up. A chase is a run of one
// citizen's drop-walk decisions ("a drop of its own", "another's drop"), each
// within 50 ticks of the last, with no pick-up between them. Two counts are
// kept: "idle" chases, which a blow the citizen strikes also ends, so they are
// a citizen going back and forth without fighting, and "all" chases, which
// only a pick-up ends, so they take in a fight at a drop that ends in its
// pick-up. A city of n chatters on Deckhand is run from 0:00 to lift-off on
// each seed, and the chases of 100 ticks or more are listed.
//
//   docker compose run --rm dev node packages/sim/scripts/chase-count.ts <chatters> <first seed> [last seed]
//
// CHASE_VERBOSE=1 prints each decision, with CHASE_ACTOR, CHASE_FROM and
// CHASE_TO to pick the citizen and the ticks.

import { type Cycle, liftAt } from "../src/cycle.ts";
import { shippedPrograms } from "../src/testing.ts";
import { createCity, step, type World } from "../src/world.ts";

const chatters = Number(process.argv[2] ?? 1);
const first = Number(process.argv[3] ?? 1);
const last = Number(process.argv[4] ?? first);
const verbose = process.env.CHASE_VERBOSE === "1";
const watch = Number(process.env.CHASE_ACTOR ?? 0);
const from = Number(process.env.CHASE_FROM ?? 0);
const to = Number(process.env.CHASE_TO ?? 1e9);

const WALKS = new Set(["a drop of its own", "another's drop"]);
const GAP = 50;
const LONG = Number(process.env.CHASE_LONG ?? 100);

interface Chase {
  from: number;
  to: number;
  walks: number;
}
interface Count {
  readonly name: string;
  chases: number;
  seeds: number;
  worst: number;
}
const idle: Count = { name: "idle", chases: 0, seeds: 0, worst: 0 };
const any: Count = { name: "all", chases: 0, seeds: 0, worst: 0 };
const hops: Count = { name: "hop", chases: 0, seeds: 0, worst: 0 };
const HOPS = new Set(["walk_to", "step_to", "step_clear"]);
const hopSeen = new Set<number>();
let picks = 0;
let fell = 0;
let faded = 0;
let left = 0;

const describe = (world: World, id: number, label: string, action: string): string => {
  const actor = world.actors.find((a) => a.id === id);
  if (!actor) return "";
  const foe = world.actors.find(
    (a) => a.kind !== actor.kind && Math.abs(a.x - actor.x) + Math.abs(a.y - actor.y) <= 6,
  );
  const drops = world.drops
    .filter((d) => Math.abs(d.x - actor.x) + Math.abs(d.y - actor.y) <= 16)
    .map((d) => `${d.id}@(${d.x},${d.y})`)
    .join(" ");
  const end = actor.path[actor.path.length - 1];
  return `${world.tick} a${id} ${label} ${action} at (${actor.x},${actor.y}) hp ${actor.hp}${end ? ` to (${end.x},${end.y})` : ""} | foe ${foe ? `${foe.id}@(${foe.x},${foe.y}) hp ${foe.hp}` : "-"} | drops ${drops}`;
};

for (let seed = first; seed <= last; seed++) {
  const world = createCity(seed, shippedPrograms(), {});
  step(
    world,
    Array.from({ length: chatters }, (_, i) => ({
      type: "join" as const,
      account: String(1000 + i),
      name: `chatter_${i}`,
      role: "viewer" as const,
    })),
  );
  // The lift is known once the shield breaks, so it is read again each tick.
  let lift = liftAt(world.cycle as Cycle);
  const tracks = [idle, any].map((count) => ({
    count,
    open: new Map<number, Chase>(),
    long: [] as string[],
  }));
  const hopping = new Map<
    number,
    { from: number; to: number; outs: number; walks: Map<string, number> }
  >();
  const closeHop = (id: number): void => {
    const h = hopping.get(id);
    hopping.delete(id);
    if (!h || h.to - h.from < LONG || h.outs < 4) return;
    hops.chases++;
    hopSeen.add(seed);
    hops.worst = Math.max(hops.worst, h.to - h.from);
    console.log(
      `  hop: seed ${seed} actor ${id} from ${h.from}, ${h.to - h.from} ticks, ${h.outs} steps out, walks by ${[...h.walks].map(([rule, n]) => `"${rule}" ${n}`).join(", ")}`,
    );
  };
  const close = (track: (typeof tracks)[number], id: number): void => {
    const c = track.open.get(id);
    track.open.delete(id);
    if (!c || c.to - c.from < LONG) return;
    track.long.push(
      `  ${track.count.name}: seed ${seed} actor ${id} from ${c.from}, ${c.to - c.from} ticks, ${c.walks} walks`,
    );
    track.count.worst = Math.max(track.count.worst, c.to - c.from);
  };
  // Drops that fell, by id, and those taken from the ground by a pick-up.
  const fallen = new Set<number>();
  const taken = new Set<number>();
  for (; world.tick <= lift; lift = liftAt(world.cycle as Cycle)) {
    if (world.tick === lift) {
      const lying = new Set(world.drops.map((d) => d.id));
      fell += fallen.size;
      for (const id of fallen) if (lying.has(id)) left++;
      for (const id of fallen) if (!lying.has(id) && !taken.has(id)) faded++;
    }
    for (const e of step(world)) {
      if (e.type === "drop") fallen.add(e.drop);
      if (e.type === "pickup") {
        taken.add(e.drop);
        picks++;
        closeHop(e.actor);
        for (const t of tracks) close(t, e.actor);
      } else if (e.type === "decide") {
        const actor = world.actors.find((a) => a.id === e.actor);
        if (!actor) continue;
        const label = world.programs[actor.program]?.rules[e.rule] ?? "";
        if (verbose && (watch === 0 || watch === e.actor) && e.tick >= from && e.tick <= to)
          console.log(describe(world, e.actor, label, e.action));
        if (e.action === "attack") close(tracks[0] as (typeof tracks)[number], e.actor);
        // A hop, by whatever rule: walks and steps out each within 20 ticks
        // of the last, with no blow and no pick-up among them.
        const h = hopping.get(e.actor);
        if (e.action === "attack" || e.action === "pick_up" || e.action === "wait") {
          closeHop(e.actor);
        } else if (HOPS.has(e.action)) {
          if (h && e.tick - h.to <= 20) {
            h.to = e.tick;
            if (e.action === "step_clear") h.outs++;
            else h.walks.set(label, (h.walks.get(label) ?? 0) + 1);
          } else {
            closeHop(e.actor);
            hopping.set(e.actor, {
              from: e.tick,
              to: e.tick,
              outs: e.action === "step_clear" ? 1 : 0,
              walks: new Map(e.action === "step_clear" ? [] : [[label, 1]]),
            });
          }
        }
        if (!WALKS.has(label)) continue;
        for (const t of tracks) {
          const c = t.open.get(e.actor);
          if (c && e.tick - c.to <= GAP) {
            c.to = e.tick;
            c.walks++;
          } else {
            close(t, e.actor);
            t.open.set(e.actor, { from: e.tick, to: e.tick, walks: 1 });
          }
        }
      }
    }
  }
  for (const id of [...hopping.keys()]) closeHop(id);
  if (hopSeen.has(seed)) hops.seeds++;
  for (const t of tracks) {
    for (const id of [...t.open.keys()]) close(t, id);
    if (t.long.length === 0) continue;
    t.count.seeds++;
    t.count.chases += t.long.length;
    console.log(t.long.join("\n"));
  }
}
for (const c of [idle, any, hops])
  console.log(
    `${chatters} chatters, seeds ${first} to ${last}, ${c.name} chases: ${c.chases} of ${LONG}+ ticks on ${c.seeds} seeds, longest ${c.worst}`,
  );
console.log(
  `${fell} drops fell from kills, ${picks} pick-ups, ${faded} gone from the ground unpicked, ${left} lying at lift-off`,
);
