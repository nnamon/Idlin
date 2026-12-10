import { describe, expect, it } from "vitest";
import { LEGS_PLANT, RAMP_DOWN } from "./cycle.ts";
import { HASH_TICKS, MessageReader, MessageWriter } from "./stream.ts";
import { crewCity } from "./testing.ts";
import {
  type Actor,
  hashWorld,
  type Message,
  readMessage,
  SnapshotError,
  step,
  tickMessage,
  unsentOf,
  type World,
} from "./world.ts";

const city = (): World => crewCity({ seed: 3, city: 1, size: "small", level: 1, tiers: [[1, 15]] });

/** A message with its world's ground and content left out, which are compared on their own. */
const plain = (message: Message) => {
  const { atlas, programs, kinds, ...state } = message.world;
  return { ...message, world: state };
};

/** The message a viewer fed the full message would read. */
const truth = (world: World, events: Parameters<typeof tickMessage>[1] = []): Message =>
  readMessage(tickMessage(world, events), null, world.programs, world.kinds);

const readOrThrow = (reader: MessageReader, text: string): Message => {
  const message = reader.read(text);
  if (message === null) throw new Error("the reader asked for a full message");
  return message;
};

/** Freezes everything in a world but its ground and content, which are shared. */
function freeze(value: unknown): void {
  if (typeof value !== "object" || value === null || Object.isFrozen(value)) return;
  Object.freeze(value);
  for (const item of Object.values(value)) freeze(item);
}

describe("viewer message stream", () => {
  it("reads the world readMessage reads, from the deck through the raid and onto the landing", () => {
    const world = city();
    const writer = new MessageWriter();
    const reader = new MessageReader(null, world.programs, world.kinds);
    readOrThrow(reader, writer.full(world));
    const checked = new Set([LEGS_PLANT, LEGS_PLANT + 1, RAMP_DOWN, RAMP_DOWN + 1]);
    let compared = 0;
    let sizes = 0;
    while (world.tick < RAMP_DOWN + 60) {
      const events = step(world);
      const text = writer.next(world, events);
      sizes += text.length;
      const message = readOrThrow(reader, text);
      expect(message.world.tick).toBe(world.tick);
      expect(message.world.actors.map((a) => a.id)).toEqual(world.actors.map((a) => a.id));
      if (world.tick % 40 !== 0 && !checked.has(world.tick)) continue;
      const full = truth(world, events);
      expect(plain(message)).toEqual(plain(full));
      expect(message.world.atlas).toBe(full.world.atlas);
      compared++;
    }
    expect(compared).toBeGreaterThan(50);
    // Far smaller than the full messages, which are tens of kB each on the landing.
    expect(sizes / (RAMP_DOWN + 60)).toBeLessThan(5_000);
  }, 60_000);

  it("sends a field that comes and goes, and only the numbers that moved in one that stays", () => {
    const world = city();
    const writer = new MessageWriter();
    const reader = new MessageReader(null, world.programs, world.kinds);
    readOrThrow(reader, writer.full(world));
    const actor = world.actors[2] as Actor;
    // These fields are set by hand, at values `readMessage` would refuse on this deck, so the
    // reader's actors are checked against the world's as a viewer is sent them.
    const check = (text: string): void => {
      const message = readOrThrow(reader, text);
      expect(message.world.actors).toEqual(
        world.actors.map((a) => ({ ...a, ...unsentOf(a, world.programs) })),
      );
    };

    actor.rampWaitSince = 12;
    let text = writer.next(world, []);
    expect(text).toContain('"k":["rampWaitSince"]');
    check(text);

    actor.status.chill = 4;
    text = writer.next(world, []);
    expect(JSON.parse(text).a).toEqual([[actor.id, expect.any(Number), { chill: 4 }]]);
    check(text);

    delete actor.rampWaitSince;
    actor.status.chill = 0;
    text = writer.next(world, []);
    const [row] = JSON.parse(text).a as number[][];
    expect(row?.some((k, i) => i > 0 && k < 0)).toBe(true);
    check(text);
    expect(reader.world?.actors[2]).not.toHaveProperty("rampWaitSince");

    // A field lost and another gained in the same tick.
    actor.safeUntil = 40;
    text = writer.next(world, []);
    check(text);
    delete actor.safeUntil;
    actor.strippedAt = 3;
    text = writer.next(world, []);
    check(text);
    expect(reader.world?.actors[2]).not.toHaveProperty("safeUntil");

    // A citizen who leaves and one who joins.
    const gone = world.actors.splice(5, 1)[0] as Actor;
    step(world, [{ type: "join", account: "900001", name: "latecomer", role: "viewer" }]);
    text = writer.next(world, []);
    expect(JSON.parse(text).g).toEqual([gone.id]);
    check(text);
    expect(reader.world?.actors.at(-1)?.name).toBe("latecomer");
  });

  it("starts again from a full message after a change it missed or one a new viewer's full message re-based", () => {
    const world = city();
    const writer = new MessageWriter();
    const steady = new MessageReader(null, world.programs, world.kinds);
    const behind = new MessageReader(null, world.programs, world.kinds);
    const first = writer.full(world);
    readOrThrow(steady, first);
    readOrThrow(behind, first);
    for (let i = 0; i < 20; i++) {
      const text = writer.next(world, step(world));
      readOrThrow(steady, text);
      readOrThrow(behind, text);
    }
    // `behind` misses one change: the next does not go on from its world, nor any after it.
    readOrThrow(steady, writer.next(world, step(world)));
    const next = writer.next(world, step(world));
    readOrThrow(steady, next);
    expect(behind.read(next)).toBeNull();
    expect(behind.world).toBeNull();
    const after = writer.next(world, step(world));
    readOrThrow(steady, after);
    expect(behind.read(after)).toBeNull();
    // The server sends it a full message with the next tick, which re-bases the writer on the
    // same world; `steady` goes on reading the changes.
    const events = step(world);
    const change = writer.next(world, events);
    readOrThrow(behind, writer.full(world, events));
    readOrThrow(steady, change);
    for (let i = 0; i < 20; i++) {
      const text = writer.next(world, step(world));
      expect(plain(readOrThrow(steady, text))).toEqual(plain(readOrThrow(behind, text)));
    }
    expect(plain({ world: steady.world as World } as Message)).toEqual(
      plain({ world: truth(world).world } as Message),
    );
  });

  it("refuses a world that does not match the hash the change carries", () => {
    const world = city();
    const writer = new MessageWriter();
    const reader = new MessageReader(null, world.programs, world.kinds);
    readOrThrow(reader, writer.full(world));
    while ((world.tick + 1) % HASH_TICKS !== 0)
      readOrThrow(reader, writer.next(world, step(world)));
    const data = JSON.parse(writer.next(world, step(world)));
    expect(typeof data.hash).toBe("string");
    data.w.holdSalvage = 7;
    expect(reader.read(JSON.stringify(data))).toBeNull();
    expect(reader.world).toBeNull();
  });

  it("refuses garbage with a SnapshotError and keeps no world after it", () => {
    const world = city();
    const writer = new MessageWriter();
    const reader = new MessageReader(null, world.programs, world.kinds);
    const full = writer.full(world);
    const from = world.tick;
    const change = (data: object): string => JSON.stringify({ from, w: {}, a: [], ...data });
    const garbage = [
      "{",
      "[]",
      "{}",
      JSON.stringify({ from, w: 1, a: [] }),
      change({ a: [[1, 9999, 3]] }),
      change({ a: [[1, -9999]] }),
      change({ a: [[1, 0]] }),
      change({ a: [["x", 0, 1]] }),
      change({ a: [[0, 0, 1]] }),
      change({ a: [[1], [1]] }),
      change({ a: [[1, 1.5, 2]] }),
      change({ k: ["__proto__"], a: [] }),
      change({ k: [7] }),
      `{"from":${from},"w":{"__proto__":[1]},"a":[]}`,
      `{"from":${from},"w":{"cycle":{"__proto__":{"x":1}}},"a":[]}`,
      change({ w: { atlas: [1] } }),
      change({ w: { actors: [[]] } }),
      change({ w: { marks: { "#": 1e9 } } }),
      change({ w: { marks: { "3": 1 } } }),
      change({ w: { rng: [1, 2] } }),
      change({ w: { cycle: { "-": "start" } } }),
      change({ w: { "-": 3 } }),
      change({ w: { holdSalvage: { a: 1 } } }),
    ];
    for (const text of garbage) {
      reader.read(full);
      expect(() => reader.read(text), text).toThrow(SnapshotError);
      expect(reader.world, text).toBeNull();
    }
    // A new actor's id must be above every other: one that leaves cannot come back in its place.
    reader.read(full);
    const id = (world.actors[0] as Actor).id;
    expect(() => reader.read(change({ g: [id], k: ["name"], a: [[id, 0, "x"]] }))).toThrow(
      SnapshotError,
    );
  });

  it("leaves every world it handed out as it was", () => {
    const world = city();
    const writer = new MessageWriter();
    const reader = new MessageReader(null, world.programs, world.kinds);
    const kept: { world: World; hash: string }[] = [];
    const keep = (message: Message): void => {
      const { atlas, programs, kinds, ...rest } = message.world;
      freeze(rest);
      kept.push({ world: message.world, hash: hashWorld(message.world) });
    };
    keep(readOrThrow(reader, writer.full(world)));
    while (world.tick < 700) keep(readOrThrow(reader, writer.next(world, step(world))));
    for (const { world: was, hash } of kept.filter((_, i) => i % 50 === 0))
      expect(hashWorld(was)).toBe(hash);
  });
});
