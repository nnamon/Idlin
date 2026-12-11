import { describe, expect, it } from "vitest";
import { linked, walkable } from "./atlas.ts";
import { breakAfter, breakAt, type Cycle, liftAt, RAMP_DOWN } from "./cycle.ts";
import { AID_GRACE, AID_TICKS, LIFT_LINE, SELF_UP, WINCH_REST, WINCH_WAIT } from "./downs.ts";
import { BLACK_GRACE, blackAt, blackClock } from "./front.ts";
import { putAt } from "./grid.ts";
import { mayTake, pickUp } from "./haul.ts";
import { FULL } from "./hit.ts";
import { familyBase, rollItem } from "./items.ts";
import { NEIGHBOURS, type Point } from "./map.ts";
import { createRng } from "./rng.ts";
import { compileBots, compileTactics } from "./tactics.ts";
import {
  type Actor,
  aboard,
  createCity,
  hashWorld,
  homeOf,
  kindOf,
  readMessage,
  restore,
  snapshot,
  step,
  strike,
  tickMessage,
  type World,
} from "./world.ts";

const programs = compileBots({
  deckhand: "otherwise -> wait(100)",
  stay: "otherwise -> wait(100)",
  help: "param aid = 9 from 0 to 20\nwhen down_distance < 9999 -> revive\notherwise -> wait(5)",
  hostile: "param aid = 2147483647 from -2147483648 to 2147483647\notherwise -> revive",
});

function to(world: World, tick: number): void {
  while (world.tick < tick) step(world);
}

function city() {
  const world = createCity(1, programs, {});
  // The break on a tick known ahead, 520 ticks into each siege.
  breakAfter(world.cycle as Cycle);
  to(world, RAMP_DOWN);
  return { world, cycle: world.cycle as Cycle };
}

function ground(world: World) {
  const { atlas } = world;
  const hold = homeOf(world);
  const candidates = atlas.open.flatMap((open, i) => {
    const x = atlas.left + (i % atlas.width);
    const y = atlas.top + Math.floor(i / atlas.width);
    return open &&
      !aboard(atlas, x, y) &&
      !blackAt(world, x, y) &&
      !world.actors.some((a) => a.x === x && a.y === y)
      ? [{ x, y }]
      : [];
  });
  candidates.sort(
    (a, b) =>
      Math.abs(a.x - hold.x) +
      Math.abs(a.y - hold.y) -
      Math.abs(b.x - hold.x) -
      Math.abs(b.y - hold.y),
  );
  const tile = candidates.find((p) =>
    NEIGHBOURS.some(
      ([dx, dy]) =>
        linked(atlas, p.x, p.y, p.x + dx, p.y + dy) && !aboard(atlas, p.x + dx, p.y + dy),
    ),
  );
  if (!tile) throw new Error("no open ground beside the hold");
  return tile;
}

function spawn(world: World, name: string, program = "stay", at = ground(world)): Actor {
  step(world, [{ type: "spawn", name, program, ...at }]);
  const actor = world.actors.find((a) => a.name === name);
  if (!actor) throw new Error(`fixture could not spawn ${name}`);
  return actor;
}

function down(world: World, actor: Actor) {
  actor.hp = 0;
  return step(world);
}

const haul = (a: Actor) => [{ kind: "salvage" as const, owner: a.id, count: 8, item: null }];
const blade = (seed: number, rarity: "magic" | "rare") =>
  rollItem(createRng(seed), familyBase("blade", 2), 2, rarity);

describe("downs and the winch", () => {
  it("keeps the body where it fell and gets it up beside a helper in 40 ticks at 30% life", () => {
    const { world } = city();
    const body = spawn(world, "fallen");
    const { x, y } = body;
    const other = NEIGHBOURS.map(([dx, dy]) => ({ x: x + dx, y: y + dy })).find(
      (p) => linked(world.atlas, x, y, p.x, p.y) && !aboard(world.atlas, p.x, p.y),
    );
    if (!other) throw new Error("no room beside the fallen citizen");
    const helper = spawn(world, "helper", "help", other);
    body.haul = haul(body);
    body.equipped.weapon = blade(1, "rare");
    const worn = body.equipped.weapon;
    expect(down(world, body)).toContainEqual(
      expect.objectContaining({ type: "down", actor: body.id, x, y }),
    );
    expect(body).toMatchObject({ x, y, hp: 0 });
    while (!helper.aid && world.tick < RAMP_DOWN + 20) step(world);
    expect(helper.aid?.target).toBe(body.id);
    const end = world.tick + AID_TICKS;
    to(world, end - 1);
    expect(body).toMatchObject({ x, y, hp: 0, haul: haul(body) });
    const copy = restore(snapshot(world), null, programs, {});
    expect(step(world)).toContainEqual({
      type: "revive",
      tick: end,
      actor: helper.id,
      target: body.id,
    });
    step(copy);
    expect(hashWorld(copy)).toBe(hashWorld(world));
    expect(body.hp).toBe(Math.floor((kindOf(world, body).hp * 3) / 10));
    expect(body.haul).toEqual(haul(body));
    expect(body.equipped.weapon).toEqual(worn);
    expect(body.safeUntil).toBe(end + AID_GRACE);
    to(world, end + AID_GRACE - 1);
    expect(
      strike(world, helper, body, { blow: 100, family: FULL }, false, [], new Map()).amount,
    ).toBe(0);
    to(world, end + AID_GRACE);
    expect(
      strike(world, helper, body, { blow: 10, family: FULL }, false, [], new Map()).amount,
    ).toBeGreaterThan(0);
  });

  it("waits 15 seconds, leaves an owned bundle and resumes identically mid-winch", () => {
    function falling() {
      const { world } = city();
      const body = spawn(world, "fallen");
      body.haul = haul(body);
      body.equipped.weapon = blade(1, "rare");
      down(world, body);
      return { world, body };
    }
    const { world, body } = falling();
    const twin = falling().world;
    const at = world.tick;
    const { x, y } = body;
    to(world, at + WINCH_WAIT - 1);
    expect(body.winch).toBeUndefined();
    expect(world.drops).toEqual([]);
    step(world);
    expect(body.winch).toMatchObject({ x, y, at: at + WINCH_WAIT });
    expect(body.haul).toEqual([]);
    expect(world.drops).toEqual([
      expect.objectContaining({ x, y, owner: body.id, bundle: { by: body.id, id: 1, count: 8 } }),
    ]);
    const other = spawn(world, "other");
    const drop = world.drops[0];
    if (!drop || !body.winch) throw new Error("expected a line and a bundle");
    expect(mayTake(world, other, drop)).toBeNull();
    expect(mayTake(world, body, drop)).toBe("keep");
    to(twin, world.tick - 1);
    spawn(twin, "other");
    const end = body.winch.at + body.winch.ticks;
    to(world, end - 1);
    const copy = restore(snapshot(world), null, programs, {});
    const message = readMessage(tickMessage(world, []), null, programs, {});
    expect(message.world.actors.find((a) => a.id === body.id)?.winch).toEqual(body.winch);
    expect(body).toMatchObject({ x, y, hp: 0 });
    step(world);
    expect(aboard(world.atlas, body.x, body.y)).toBe(true);
    expect(body.winch).toBeUndefined();
    expect(body.equipped.weapon).toEqual(blade(1, "rare"));
    expect(body.wait).toBe(WINCH_REST - 1);
    to(world, end + WINCH_REST + 5);
    to(copy, world.tick);
    to(twin, world.tick);
    expect(hashWorld(copy)).toBe(hashWorld(world));
    expect(hashWorld(twin)).toBe(hashWorld(world));
  });

  it("leaves a bundle and gets up in place after 30 seconds when there is no winch", () => {
    const { world, cycle } = city();
    cycle.noWinch = true;
    const body = spawn(world, "fallen");
    const ore = { kind: "ore" as const, owner: body.id, count: 25, item: null };
    body.haul = [...haul(body), ore];
    body.equipped.weapon = blade(1, "rare");
    const { x, y } = body;
    down(world, body);
    const at = world.tick;
    to(world, at + SELF_UP - 1);
    expect(body).toMatchObject({ x, y, hp: 0, haul: [...haul(body), ore] });
    expect(body.winch).toBeUndefined();
    step(world);
    expect(body).toMatchObject({ x, y, hp: 15, haul: [] });
    expect(body.equipped.weapon).toEqual(blade(1, "rare"));
    expect(world.drops[0]?.bundle?.by).toBe(body.id);
    expect(world.drops[1]).toMatchObject({
      kind: "ore",
      x,
      y,
      bundle: { id: 1, by: body.id, count: 25 },
    });
    const restored = restore(snapshot(world), null, programs, {});
    expect(restored.drops).toEqual(world.drops);
    expect(pickUp(world, body, [])).toBe(true);
    expect(pickUp(world, body, [])).toBe(true);
    expect(body.haul).toEqual([...haul(body), ore]);
  });

  it("answers a fall a tick before the break and leaves a fall a tick after until lift", () => {
    const { world, cycle } = city();
    const before = spawn(world, "before");
    const after = spawn(world, "after");
    const brk = breakAt(cycle);
    to(world, brk - 2);
    down(world, before);
    step(world);
    down(world, after);
    to(world, brk + WINCH_WAIT + 1);
    expect(before.winch?.at).toBe(brk - 1 + WINCH_WAIT);
    expect(after.winch).toBeUndefined();
    expect(after.hp).toBe(0);
    to(world, liftAt(cycle) - 1);
    expect(after.hp).toBe(0);
    expect(step(world)).toContainEqual({
      type: "winch",
      tick: liftAt(cycle),
      actor: after.id,
    });
  });

  it("lets a helper get a citizen up after the shield breaks", () => {
    const { world, cycle } = city();
    const body = spawn(world, "fallen");
    const { x, y } = body;
    const other = NEIGHBOURS.map(([dx, dy]) => ({ x: x + dx, y: y + dy })).find(
      (p) => linked(world.atlas, x, y, p.x, p.y) && !aboard(world.atlas, p.x, p.y),
    );
    if (!other) throw new Error("no room beside the fallen citizen");
    const helper = spawn(world, "helper", "help", other);
    body.haul = haul(body);
    to(world, breakAt(cycle) + 2);
    down(world, body);
    const fall = world.tick;
    expect(body.down).toEqual({ at: fall, beforeBreak: false });
    while (!helper.aid && world.tick < fall + 20) step(world);
    expect(helper.aid?.target).toBe(body.id);
    const end = world.tick + AID_TICKS;
    to(world, end - 1);
    expect(step(world)).toContainEqual({
      type: "revive",
      tick: end,
      actor: helper.id,
      target: body.id,
    });
    expect(body).toMatchObject({ x, y, hp: 15, haul: haul(body), safeUntil: end + AID_GRACE });
    expect(body.winch).toBeUndefined();
  });

  it("interrupts a rescue when the black reaches the helper after the break", () => {
    const { world } = city();
    const body = spawn(world, "fallen");
    const helper = spawn(world, "helper", "help");
    to(world, 6981);
    // A tile the black has held long enough to harm a citizen there on the
    // next tick, beside one it takes while the helper is at work.
    const black = blackClock(world) as (x: number, y: number) => number;
    const { atlas } = world;
    let pair: { at: Point; by: Point } | undefined;
    for (let i = 0; i < atlas.open.length && !pair; i++) {
      const at = { x: atlas.left + (i % atlas.width), y: atlas.top + Math.floor(i / atlas.width) };
      if (!atlas.open[i] || aboard(atlas, at.x, at.y) || !blackAt(world, at.x, at.y)) continue;
      const held = 6982 - black(at.x, at.y);
      if (held < BLACK_GRACE || held % 10 !== 0) continue;
      for (const [dx, dy] of NEIGHBOURS) {
        const by = { x: at.x + dx, y: at.y + dy };
        const takes = black(by.x, by.y);
        if (!linked(atlas, at.x, at.y, by.x, by.y) || aboard(atlas, by.x, by.y)) continue;
        if (takes > 6995 && takes < 6982 + AID_TICKS) pair = { at, by };
      }
    }
    if (!pair) throw new Error("no tile beside the black's edge");
    const { at, by } = pair;
    putAt(world, body, at.x, at.y);
    putAt(world, helper, by.x, by.y);
    body.hp = 1;
    const ore = { kind: "ore" as const, owner: body.id, count: 5, item: null };
    body.haul = [ore];
    helper.wait = 0;
    expect(blackAt(world, body.x, body.y)).toBe(true);
    expect(blackAt(world, helper.x, helper.y)).toBe(false);
    expect(step(world)).toContainEqual(
      expect.objectContaining({ type: "down", actor: body.id, tick: 6982 }),
    );
    expect(body.down).toEqual({ at: 6982, beforeBreak: false });
    while (!helper.aid && world.tick < 6982 + 20) step(world);
    expect(helper.aid?.target).toBe(body.id);
    const end = world.tick + AID_TICKS;
    to(world, end);
    expect(blackAt(world, helper.x, helper.y)).toBe(true);
    expect(helper.aid).toBeUndefined();
    expect(body).toMatchObject({ ...at, hp: 0, haul: [ore] });
    expect(body.winch).toBeUndefined();
  });

  it("strips every outside citizen at lift, including a body and one already on a line", () => {
    const { world, cycle } = city();
    const fallen = spawn(world, "fallen");
    const line = spawn(world, "on_line");
    const lift = liftAt(cycle);
    const spare = blade(2, "magic");
    const kit = (actor: Actor) => {
      actor.equipped.weapon = blade(1, "rare");
      actor.haul = haul(actor);
      actor.banked.stash[0] = { item: spare, at: 0, locked: false };
      actor.banked.next = 1;
    };
    kit(fallen);
    kit(line);
    to(world, breakAt(cycle) - 2);
    down(world, line);
    // Move the haul's starting tile far enough for the line to be in progress at lift.
    const { atlas } = world;
    const corner = atlas.open.findIndex(
      (open, i) =>
        open &&
        Math.abs(atlas.left + (i % atlas.width)) +
          Math.abs(atlas.top + Math.floor(i / atlas.width)) >
          50,
    );
    putAt(
      world,
      line,
      atlas.left + (corner % atlas.width),
      atlas.top + Math.floor(corner / atlas.width),
    );
    // The siege's swarms come for whoever is outside once the shield breaks,
    // so the one still standing at lift comes out late.
    to(world, lift - 5);
    const standing = spawn(world, "standing");
    kit(standing);
    down(world, fallen);
    to(world, lift - 1);
    expect(line.winch).toBeDefined();
    expect(world.drops.some((drop) => drop.bundle?.by === line.id)).toBe(false);
    const life = standing.hp;
    const events = step(world);
    expect(standing.hp).toBe(life);
    for (const actor of [standing, fallen, line]) {
      expect(events).toContainEqual({ type: "winch", tick: lift, actor: actor.id });
      expect(aboard(world.atlas, actor.x, actor.y)).toBe(true);
      expect(actor.equipped.weapon).toEqual(spare);
      expect(actor.haul).toEqual([]);
      expect(actor.winch).toMatchObject({ at: lift, ticks: LIFT_LINE });
    }
    expect(() => restore(snapshot(world), null, programs, {})).not.toThrow();
  });

  it("keeps a stripped away chatter aboard until heard again, across the next landing", () => {
    const { world, cycle } = city();
    step(world, [{ type: "join", name: "away", account: "111", role: "viewer" }]);
    const actor = world.actors.find((a) => a.account === "111");
    if (!actor) throw new Error("the chatter did not join");
    to(world, 7800 + RAMP_DOWN);
    const at = ground(world);
    putAt(world, actor, at.x, at.y);
    const lift = liftAt(cycle);
    to(world, lift - 1);
    actor.heard = lift - 12_000;
    step(world);
    expect(actor.strippedAt).toBe(lift);
    const berth = { x: actor.x, y: actor.y };
    const nextLift = lift + 7800;
    to(world, nextLift);
    expect(actor).toMatchObject({ ...berth, strippedAt: lift });
    expect(actor.winch).toBeUndefined();
    step(world, [{ type: "join", name: "away", account: "111", role: "viewer" }]);
    expect(actor.strippedAt).toBeUndefined();
  });

  it("rejects bogus call arguments and takes no action for an out-of-range aid value", () => {
    expect(compileTactics("otherwise -> revive(2147483647)").ok).toBe(false);
    expect(compileTactics("when down_distance(-1) > 0 -> idle").ok).toBe(false);
    const { world } = city();
    const body = spawn(world, "fallen");
    const hostile = spawn(world, "hostile", "hostile");
    down(world, body);
    to(world, world.tick + 80);
    expect(hostile.fault).toBe(0);
    expect(hostile.aid).toBeUndefined();
    expect(body.hp).toBe(0);
    expect(walkable(world.atlas, body.x, body.y)).toBe(true);
  });
});
