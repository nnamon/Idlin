// Loot on screen (slice piece 15): a drop's marker by rarity, planted on the tick it fell; what
// the stream draws of the ground's drops; the bundle a citizen carries home; and the live feed's
// markers, bags, log lines and sack, read from the world's drops and hauls.
import {
  type Actor,
  bankedCount,
  createCity,
  type Drop,
  type Input,
  itemName,
  type Message,
  readMessage,
  step,
  TERRAINS,
  viewerMessage,
  type World,
} from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { familyBase, rollItem, rollUnique } from "../../../sim/src/items.ts";
import { createRng } from "../../../sim/src/rng.ts";
import { campMonsters, shippedPrograms } from "../../../sim/src/testing.ts";
import { NO_HAUL } from "./citizen-sheet.ts";
import { Draw, INK } from "./draw.ts";
import type { CitizenNow, Feed } from "./feed.ts";
import { lookOf } from "./figure.ts";
import { ACID, ACT, ADD, type BodyAt, type Marker, REROLL } from "./fray.ts";
import { drawMarker, RARITY } from "./fx.ts";
import { mix } from "./geom.ts";
import { type Frame, haulOf, MAGIC_IN_FRAME, markersShown, type Stage } from "./landing.ts";
import { MessageFeed } from "./message.ts";
import type { Surface } from "./surface.ts";

/** A surface that keeps every polygon and ribbon's points and colour, and every word lettered. */
function recorder(): Surface & { marks: { rgb: number; xy: number[] }[]; words: string[] } {
  const marks: { rgb: number; xy: number[] }[] = [];
  const words: string[] = [];
  const take =
    (kind: "poly" | "strip") =>
    (xy: ArrayLike<number>, n: number, rgb: number): void => {
      marks.push({ rgb, xy: Array.from(xy).slice(0, kind === "strip" ? n * 4 : n * 2) });
    };
  return {
    kind: "canvas",
    marks,
    words,
    vertices: 0,
    begin() {},
    anchor() {},
    poly: take("poly"),
    strip: take("strip"),
    brush() {},
    hatch() {},
    text(_face, _size, s) {
      words.push(s);
    },
    layer(_name, _key, paint) {
      paint();
    },
    keep(_name, _key, draw) {
      draw();
    },
    paper() {},
    end() {},
    finish() {},
  };
}

/** The box round everything drawn: x0, y0, x1, y1. */
function extent(marks: { xy: number[] }[]): [number, number, number, number] {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const m of marks)
    for (let i = 0; i < m.xy.length; i += 2) {
      x0 = Math.min(x0, m.xy[i] as number);
      x1 = Math.max(x1, m.xy[i] as number);
      y0 = Math.min(y0, m.xy[i + 1] as number);
      y1 = Math.max(y1, m.xy[i + 1] as number);
    }
  return [x0, y0, x1, y1];
}

const marker = (rarity: number, age: number, tall = 60, seed = 2, name = "") => {
  const s = recorder();
  drawMarker(new Draw(s), 500, 500, rarity, tall, age, 10, seed, name);
  return s;
};

describe("a drop's marker", () => {
  it("is drawn for each rarity and tool, the rare and the unique flying their colours", () => {
    for (const r of [0, 1, 2, 3, REROLL, ADD, ACID]) {
      const s = marker(r, 1);
      expect(s.marks.length, `rarity ${r}`).toBeGreaterThan(0);
    }
    expect(marker(1, 1).marks.some((m) => m.rgb === RARITY[1])).toBe(true);
    expect(marker(2, 1).marks.some((m) => m.rgb === RARITY[2])).toBe(true);
    expect(marker(3, 1).marks.some((m) => m.rgb === RARITY[3])).toBe(true);
    expect(marker(ACID, 1).marks.some((m) => m.rgb === INK)).toBe(true);
  });

  it("is planted at a lean on its first tick and upright on its second, at its full height", () => {
    // The highest point drawn, which on these ticks is the pole's top.
    const top = (r: number, age: number): [number, number] => {
      let best: [number, number] = [0, Infinity];
      for (const m of marker(r, age).marks)
        for (let i = 0; i < m.xy.length; i += 2)
          if ((m.xy[i + 1] as number) < best[1]) best = [m.xy[i] as number, m.xy[i + 1] as number];
      return best;
    };
    for (const r of [1, 2, 3]) {
      const [lx, ly] = top(r, 0);
      const [ux, uy] = top(r, 0.1);
      // The lean throws the pole's top a third of its height to the side; then it stands.
      expect(Math.abs(lx - 500), `rarity ${r}`).toBeGreaterThan(60 * 0.25);
      expect(Math.abs(ux - 500), `rarity ${r}`).toBeLessThan(4);
      // Nothing scales in: leaning, the pole is already within a twentieth of its full height.
      expect(Math.abs(ly - uy), `rarity ${r}`).toBeLessThan(60 * 0.06);
    }
  });

  it("opens a rare's swallowtail over the two ticks after it stands, half then whole", () => {
    const flag = (age: number) => marker(2, age).marks.filter((m) => m.rgb === RARITY[2]);
    expect(flag(0.1)).toEqual([]);
    const width = (age: number) => {
      const [x0, , x1] = extent(flag(age));
      return x1 - x0;
    };
    expect(width(0.2)).toBeGreaterThan(8);
    expect(width(0.3)).toBeGreaterThan(width(0.2) * 1.6);
    expect(width(0.9)).toBeCloseTo(width(0.3), 0);
  });

  it("letters a unique's name on its slip over ten ticks", () => {
    const name = "Nine Lives";
    const said = (age: number) => marker(3, age, 100, 2, name).words.join("");
    expect(said(0.1)).toBe("");
    expect(said(0.25).length).toBeGreaterThan(0);
    expect(said(0.25).length).toBeLessThan(name.length);
    expect(said(1.1)).toBe(name);
    expect(said(5)).toBe(name);
  });
});

/** A stage and frame as markersShown reads them: markers on a feed, a camera of `size` px citizens. */
function shown(markers: Marker[], size: number, t = 10): Marker[] {
  const s = { feed: { markers } as unknown as Feed } as Stage;
  const f = { size, sx: (x: number) => x * 10, sy: (y: number) => y * 10 } as Frame;
  return markersShown(s, f, t);
}

const at = (rarity: number, k: number, t = 0): Marker => ({
  t,
  x: 20 + (k % 100),
  y: 20 + Math.floor(k / 100),
  rarity,
  seed: k,
});

describe("what the stream draws of the ground's drops", () => {
  it("leaves salvage and Rerolls out at far size and draws them from mid size", () => {
    const all = [0, 1, 2, 3, REROLL, ADD, ACID].map((r, k) => at(r, k));
    expect(shown(all, 40).map((m) => m.rarity)).toEqual([1, 2, 3, ADD, ACID]);
    expect(shown(all, 60).map((m) => m.rarity)).toEqual([0, 1, 2, 3, REROLL, ADD, ACID]);
  });

  it("draws magic at far size only while fewer than thirty are in frame, and rares always", () => {
    const few = [...Array.from({ length: MAGIC_IN_FRAME - 1 }, (_, k) => at(1, k)), at(2, 99)];
    expect(shown(few, 40)).toHaveLength(MAGIC_IN_FRAME);
    const many = [...Array.from({ length: MAGIC_IN_FRAME }, (_, k) => at(1, k)), at(2, 99)];
    expect(shown(many, 40).map((m) => m.rarity)).toEqual([2]);
    expect(shown(many, 60)).toHaveLength(MAGIC_IN_FRAME + 1);
  });

  it("draws no drop before it falls", () => {
    expect(shown([at(2, 0, 11)], 40, 10)).toEqual([]);
  });
});

const body = (act: number): BodyAt => ({
  x: 0,
  y: 0,
  z: 0,
  face: 1,
  act,
  since: 0,
  ink: 1,
  wake: 2,
});
const citizen = (bag?: CitizenNow["bag"], act: number = ACT.walk): CitizenNow => ({
  id: 3,
  look: lookOf(3),
  weapon: "blade",
  body: body(act),
  chest: false,
  ...(bag ? { bag } : {}),
});

describe("the bundle a citizen carries home on the landing", () => {
  const stage = {} as Stage;
  it("is none for an empty bag, part full for 1 to 3 slots and full for 4, with its pennants", () => {
    expect(haulOf(stage, citizen({ slots: 0, pennants: [] }), 0)).toEqual(NO_HAUL);
    expect(haulOf(stage, citizen({ slots: 2, pennants: [2] }), 0)).toEqual({
      fill: 1,
      pennants: [2],
    });
    expect(haulOf(stage, citizen({ slots: 4, pennants: [2, 3] }), 0)).toEqual({
      fill: 2,
      pennants: [2, 3],
    });
  });

  it("is not drawn on a citizen down or thrown", () => {
    expect(haulOf(stage, citizen({ slots: 4, pennants: [3] }, ACT.down), 0)).toEqual(NO_HAUL);
    expect(haulOf(stage, citizen({ slots: 4, pennants: [3] }, ACT.thrown), 0)).toEqual(NO_HAUL);
  });

  it("follows a scripted scene's hauls and pennants where there is no bag", () => {
    const s = { hauls: { 3: 0.3 }, pennants: { 3: 2 } } as unknown as Stage;
    expect(haulOf(s, citizen(), 0)).toEqual({ fill: 1, pennants: [2] });
    expect(haulOf({ hauls: { 3: 1 } } as unknown as Stage, citizen(), 0)).toEqual({
      fill: 2,
      pennants: [],
    });
  });
});

// The live feed, from a city with two citizens aboard and drops and hauls set on its world.
const monsters = campMonsters();
const programs = { ...shippedPrograms(), ...monsters.programs };
const RARE = rollItem(createRng(5), familyBase("blade", 20), 20, "rare");
const UNIQUE = rollUnique(createRng(6), 20);

function city(): { world: World; a: Actor; b: Actor } {
  const world = createCity(1, programs, monsters.kinds);
  const joins: Input[] = ["goofguy", "pixelwitch"].map((name, k) => ({
    type: "join",
    account: String(k + 1),
    name,
    role: "viewer",
  }));
  step(world, joins);
  for (let i = 0; i < 30; i++) step(world);
  const [a, b] = world.actors.filter((x) => x.kind === "adventurer") as [Actor, Actor];
  return { world, a, b };
}

/** The next tick's world: the same, a tick on, with these drops and with `change` done to its actors. */
function next(w: World, drops: Drop[], change: (a: Actor) => Actor = (a) => a): Message {
  return {
    world: { ...w, tick: w.tick + 1, drops, actors: w.actors.map((a) => change({ ...a })) },
    blows: [],
    knocks: [],
  };
}

const dropOf = (id: number, owner: Actor, kind: Drop["kind"], tick: number): Drop => ({
  id,
  x: owner.x,
  y: owner.y,
  tick,
  owner: owner.id,
  kind,
  item: kind === "rare" ? RARE : kind === "unique" ? UNIQUE : null,
});

const ink = (r: number) => mix(RARITY[r] as number, INK, 0.38);

describe("the live feed's loot", () => {
  const { world, a, b } = city();

  it("plants each drop where it fell on the tick it came, and names a unique for its slip", () => {
    const feed = new MessageFeed();
    feed.take({ world, blows: [], knocks: [] }, 0);
    const m1 = next(world, [
      dropOf(1, a, "rare", world.tick + 1),
      dropOf(2, a, "unique", world.tick + 1),
    ]);
    feed.take(m1, 0.1);
    expect(feed.markers.map((m) => [m.rarity, m.t, m.seed])).toEqual([
      [2, 0.1, 1],
      [3, 0.1, 2],
    ]);
    expect(feed.markers[0]?.x).toBe(a.x - world.atlas.left + 0.5);
    expect(feed.markers[0]?.y).toBe(a.y - world.atlas.top + 0.5);
    expect(feed.markers[1]?.name).toBe(itemName(UNIQUE));
    // It keeps its time while it lies there, and is gone once picked up.
    const m2 = next(m1.world, m1.world.drops);
    feed.take(m2, 0.2);
    expect(feed.markers.map((m) => m.t)).toEqual([0.1, 0.1]);
    feed.take(next(m2.world, []), 0.3);
    expect(feed.markers).toEqual([]);
  });

  it("draws a drop already down when the page opens as planted when it fell, with no log line", () => {
    const feed = new MessageFeed();
    const m = next(world, [dropOf(1, a, "rare", world.tick - 19)]);
    feed.take(m, 5);
    expect(feed.markers[0]?.t).toBeCloseTo(3, 6);
    expect(feed.log).toBeNull();
  });

  it("logs a rare as it falls under its owner's name in the rarity's colour", () => {
    const feed = new MessageFeed();
    feed.take({ world, blows: [], knocks: [] }, 0);
    feed.take(next(world, [dropOf(1, b, "rare", world.tick + 1)]), 0.1);
    expect(feed.log).toEqual({
      who: b.name,
      rgb: feed.citizen(b.id, 0.1)?.look.cloak,
      what: itemName(RARE),
      whatRgb: ink(2),
    });
  });

  it("lets nothing bump a unique waiting for the log", () => {
    const feed = new MessageFeed();
    feed.take({ world, blows: [], knocks: [] }, 0);
    let m = next(world, [dropOf(1, a, "rare", world.tick + 1)]);
    feed.take(m, 0.1);
    m = next(m.world, [...m.world.drops, dropOf(2, b, "unique", m.world.tick + 1)]);
    feed.take(m, 0.2);
    m = next(m.world, [...m.world.drops, dropOf(3, a, "rare", m.world.tick + 1)]);
    feed.take(m, 0.3);
    expect(feed.log?.what).toBe(itemName(RARE));
    feed.take(next(m.world, m.world.drops), 2.2);
    expect(feed.log).toMatchObject({ who: b.name, what: itemName(UNIQUE), whatRgb: ink(3) });
  });

  it("gives each citizen its bag's slots, a pennant for each rare or unique in it, and its slower step", () => {
    const feed = new MessageFeed();
    const haul = [
      { kind: "rare" as const, owner: b.id, item: RARE, count: 1 },
      { kind: "unique" as const, owner: a.id, item: UNIQUE, count: 1 },
      { kind: "salvage" as const, owner: b.id, item: null, count: 12 },
    ];
    feed.take(
      next(world, [], (x) => (x.id === b.id ? { ...x, haul } : x)),
      0.1,
    );
    const loaded = feed.citizen(b.id, 0.1);
    expect(loaded?.bag).toEqual({ slots: 4, pennants: [2, 3] });
    expect(loaded?.pace).toBeCloseTo(4 / 6, 6);
    expect(feed.citizen(a.id, 0.1)?.bag).toEqual({ slots: 0, pennants: [] });
    expect(feed.citizen(a.id, 0.1)?.pace).toBe(1);
  });

  it("counts what is banked in the corner's sack", () => {
    const feed = new MessageFeed();
    const banked = { salvage: 6, reroll: 1, add: 0, acid: 0, items: [RARE, UNIQUE] };
    feed.take(
      next(world, [], (x) => (x.id === a.id ? { ...x, banked } : x)),
      0.1,
    );
    expect(bankedCount({ banked })).toBe(9);
    expect(feed.counts()[3]).toBe(9);
  });

  it("reads drops and hauls from the server's own message", () => {
    // Set down on a landing: in transit nothing lies on the deck.
    const w = createCity(1, programs, monsters.kinds);
    step(w, [{ type: "join", account: "1", name: "goofguy", role: "viewer" }]);
    while (w.tick < 2100) step(w);
    const c = w.actors.find((x) => x.kind === "adventurer") as Actor;
    const { atlas } = w;
    const grass = TERRAINS.indexOf("grass");
    const tile = atlas.terrain.indexOf(grass);
    const drop = {
      ...dropOf(1, c, "rare", w.tick),
      x: atlas.left + (tile % atlas.width),
      y: atlas.top + Math.floor(tile / atlas.width),
    };
    w.drops = [drop];
    w.nextDrop = 2;
    c.haul = [{ kind: "unique", owner: c.id, item: UNIQUE, count: 1 }];
    const feed = new MessageFeed();
    feed.take(readMessage(viewerMessage(w, []), null, programs, monsters.kinds), 1);
    expect(feed.markers.map((m) => m.rarity)).toEqual([2]);
    expect(feed.citizen(c.id, 1)?.bag).toEqual({ slots: 1, pennants: [3] });
  });
});
