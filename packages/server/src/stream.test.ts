// The viewer messages over a whole cycle of the shipped city with a crowd's
// chatters: viewers fed the changes the server writes read the same messages,
// tick for tick, as a viewer fed the full message every tick.
import { Chat } from "@idlin/chat";
import {
  beat,
  createCity,
  hashAtlas,
  type Message,
  MessageReader,
  MessageWriter,
  readMessage,
  step,
  tickMessage,
  type World,
  type WorldEvent,
} from "@idlin/sim";
import { expect, it } from "vitest";
import { loadContent, loadCrowd } from "./content.ts";

const LONG = process.env.IDLIN_LONG === "1";
// The gate runs the cycle with 15 chatters, about 20 s alone in the dev container; the long
// run with 150, about 60 s.
const CROWD = LONG ? "crowd-150" : "crowd-15";
// Ticks between the full comparisons; every tick is checked for its tick and actor ids, and
// the changes carry the world's hash every HASH_TICKS ticks, which the readers check.
const EVERY = 25;
// The dropped viewer misses these ticks and connects again; the one that falls behind misses
// one change and asks for a full message.
const DROP = { from: 4000, to: 4150 };
const SLIP = 2900;

/** A message with its world's ground and content left out, which are compared on their own. */
const plain = (message: Message) => {
  const { atlas, programs, kinds, ...state } = message.world;
  return { ...message, world: state };
};

it(`gives viewers fed changes the messages a viewer fed full ones reads, over a whole cycle with ${CROWD}`, () => {
  const { programs, kinds } = loadContent();
  const world: World = createCity(1, programs, kinds);
  const chat = new Chat({ crowd: loadCrowd(CROWD), start: world.tick });
  const writer = new MessageWriter();
  const reader = (): MessageReader => new MessageReader(null, programs, kinds);
  // `steady` reads every change, `dropped` loses its connection mid-cycle, and `slipping`
  // misses one change, as a viewer whose resync request crossed one would.
  const viewers = { steady: reader(), dropped: reader(), slipping: reader() };
  const first = writer.full(world);
  for (const viewer of Object.values(viewers)) viewer.read(first);

  let asked = false;
  let beatWas = beat(world)?.beat;
  let compared = 0;
  const beats = new Set<string>();
  while (world.cycle && world.cycle.count < 2) {
    const events: WorldEvent[] = step(world, chat.take(world.tick));
    const change = writer.next(world, events);
    const got = new Map<string, Message>();
    for (const [name, viewer] of Object.entries(viewers)) {
      if (name === "dropped" && world.tick >= DROP.from && world.tick < DROP.to) continue;
      if (name === "slipping" && world.tick === SLIP) continue;
      if (name === "dropped" && world.tick === DROP.to) continue;
      if (name === "slipping" && asked) continue;
      const message = viewer.read(change);
      if (message === null) {
        expect(name, `tick ${world.tick}`).toBe("slipping");
        expect(world.tick).toBe(SLIP + 1);
        asked = true;
        continue;
      }
      got.set(name, message);
    }
    // The server answers a resync with the next tick, and a new connection with the world as it
    // stands; both re-base the writer on the world it has just written the change to.
    if (world.tick === SLIP + 2) {
      const message = viewers.slipping.read(writer.full(world, events));
      if (message) got.set("slipping", message);
      asked = false;
    }
    // Its full message on connect carries none of the tick's happenings, so only its world is
    // compared with the others' below.
    let rejoined: World | null = null;
    if (world.tick === DROP.to) {
      viewers.dropped.reset();
      rejoined = viewers.dropped.read(writer.full(world))?.world ?? null;
      expect(rejoined).not.toBeNull();
    }
    for (const [name, message] of got) {
      expect(message.world.tick, name).toBe(world.tick);
      expect(
        message.world.actors.map((a) => a.id),
        name,
      ).toEqual(world.actors.map((a) => a.id));
    }

    const now = beat(world)?.beat;
    if (now) beats.add(now);
    const turned = now !== beatWas;
    beatWas = now;
    const near = (tick: number): boolean => Math.abs(world.tick - tick) <= 2;
    if (world.tick % EVERY !== 0 && !turned && !near(SLIP) && !near(DROP.to)) continue;
    const full = readMessage(tickMessage(world, events), null, programs, kinds);
    for (const [name, message] of got) {
      expect(plain(message), `${name} at tick ${world.tick}`).toEqual(plain(full));
      expect(hashAtlas(message.world.atlas)).toBe(hashAtlas(full.world.atlas));
    }
    if (rejoined) expect(plain({ ...full, world: rejoined })).toEqual(plain(full));
    compared++;
  }
  expect(asked).toBe(false);
  expect(compared).toBeGreaterThan(300);
  expect([...beats].sort()).toEqual(
    ["break", "legs", "march", "peace", "raid", "scouts", "siege", "sighting", "transit"].sort(),
  );
}, 600_000);
