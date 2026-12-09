// Loot on screen (slice piece 15): a drop's marker by rarity, planted on the tick it fell; what
// the stream draws of the ground's drops; the bundle a citizen carries home; and the live feed's
// markers, bags, log lines and sack, read from the world's drops and hauls; the pole raised on a
// citizen that takes a rare, a unique, an Add or an Acid; and the log's queue.
import {
  type Actor,
  bankedCount,
  createCity,
  type Drop,
  emptyBanked,
  type Input,
  itemName,
  type Message,
  readMessage,
  step,
  TERRAINS,
  tickMessage,
  viewerMessage,
  type World,
  type WorldEvent,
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
import {
  drawRaised,
  type Frame,
  haulOf,
  MAGIC_IN_FRAME,
  markersShown,
  momentOf,
  type Stage,
} from "./landing.ts";
import { figureHead, raisedAt } from "./live-citizen.ts";
import { MessageFeed } from "./message.ts";
import { Boxes, TagLayout, tagBox, tagSeen } from "./stage.ts";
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

  it("shows a chest share's coloured flag on the opening tick, pointing away from its owner", () => {
    expect(marker(2, 0).marks.some((m) => m.rgb === RARITY[2])).toBe(false);
    const s = recorder();
    drawMarker(new Draw(s), 500, 500, 2, 60, 0, 10, 2, "", undefined, -1);
    const [left, , right] = extent(s.marks.filter((m) => m.rgb === RARITY[2]));
    expect(left).toBeLessThan(490);
    expect(right).toBeLessThan(503);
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

/** The city set down on a landing, with both citizens standing on grass, a tile apart. */
const LANDED = (() => {
  const { world } = city();
  while (world.tick < 2100) step(world);
  const { atlas } = world;
  const grass = TERRAINS.indexOf("grass");
  const tiles = atlas.terrain.flatMap((g, i) => (g === grass ? [i] : []));
  world.actors
    .filter((x) => x.kind === "adventurer")
    .forEach((c, k) => {
      const tile = tiles[k * 3] as number;
      c.x = c.fromX = atlas.left + (tile % atlas.width);
      c.y = c.fromY = atlas.top + Math.floor(tile / atlas.width);
      c.moveTicksLeft = 0;
      // A walk begun where the citizen stood would no longer start next to it.
      c.path = [];
      c.blocked = 0;
      c.windup = 0;
      c.recover = 0;
      c.hp = Math.max(1, c.hp);
      c.haul = [];
    });
  world.drops = [];
  const [a, b] = world.actors.filter((x) => x.kind === "adventurer") as [Actor, Actor];
  return { world, a, b };
})();

/**
 * The next tick's world: the same, a tick on, with these drops and with `change` done to its
 * actors. Each drop on the ground that was not there before and is dated this tick fell this tick;
 * `also` adds falls already taken, pickups and knockbacks.
 */
function next(
  w: World,
  drops: Drop[],
  change: (a: Actor) => Actor = (a) => a,
  also: Partial<Pick<Message, "falls" | "takes" | "knocks">> = {},
): Message {
  const tick = w.tick + 1;
  const had = new Set(w.drops.map((d) => d.id));
  const falls = drops
    .filter((d) => !had.has(d.id) && d.tick === tick)
    .flatMap((d) =>
      d.kind === "ore" || d.bundle
        ? []
        : [
            {
              drop: d.id,
              x: d.x,
              y: d.y,
              kind: d.kind,
              owner: d.owner,
              name: d.item ? itemName(d.item) : "",
            },
          ],
    );
  return {
    world: { ...w, tick, drops, actors: w.actors.map((a) => change({ ...a })) },
    blows: [],
    knocks: also.knocks ?? [],
    falls: [...falls, ...(also.falls ?? [])],
    takes: also.takes ?? [],
  };
}

const quiet = (world: World): Message => ({ world, blows: [], knocks: [], falls: [], takes: [] });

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
    feed.take(quiet(world), 0);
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
    feed.take(quiet(world), 0);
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
    feed.take(quiet(world), 0);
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
    const banked = { ...emptyBanked(), salvage: 6, reroll: 1, unopened: [RARE, UNIQUE] };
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

  it("carries the tick's falls and pickups through the message, naming a drop taken as it fell", () => {
    const { a: c, b: other } = LANDED;
    // A rare that was taken on the tick it fell keeps its name in the fall.
    const lying = { ...dropOf(8, c, "unique", LANDED.world.tick), x: other.x, y: other.y };
    const w: World = {
      ...LANDED.world,
      drops: [lying],
      nextDrop: 9,
      actors: LANDED.world.actors.map((x) =>
        x.id === c.id ? { ...x, haul: [{ kind: "rare", owner: c.id, item: RARE, count: 1 }] } : x,
      ),
    };
    const events: WorldEvent[] = [
      {
        type: "drop",
        tick: w.tick,
        actor: c.id,
        monster: 50,
        drop: 7,
        kind: "rare",
        name: itemName(RARE),
        x: c.x,
        y: c.y,
      },
      { type: "pickup", tick: w.tick, actor: c.id, drop: 7, kind: "rare", owner: c.id },
      {
        type: "drop",
        tick: w.tick,
        actor: c.id,
        monster: 51,
        drop: 8,
        kind: "unique",
        name: itemName(UNIQUE),
        x: lying.x,
        y: lying.y,
      },
    ];
    const read = readMessage(tickMessage(w, events), null, programs, monsters.kinds);
    expect(read.falls).toEqual([
      { drop: 7, x: c.x, y: c.y, kind: "rare", owner: c.id, name: itemName(RARE) },
      { drop: 8, x: lying.x, y: lying.y, kind: "unique", owner: c.id, name: itemName(UNIQUE) },
    ]);
    expect(read.takes).toEqual([{ actor: c.id, drop: 7, kind: "rare", owner: c.id }]);
    // What is not as the message writes it is left out, and a snapshot has neither.
    const data = JSON.parse(tickMessage(w, events));
    const bad = readMessage(
      JSON.stringify({
        ...data,
        falls: [{ ...data.falls[0], kind: "gold" }, { ...data.falls[1], name: 3 }, null],
        takes: [{ ...data.takes[0], actor: "1" }],
      }),
      null,
      programs,
      monsters.kinds,
    );
    expect([bad.falls, bad.takes]).toEqual([[], []]);
    const plain = readMessage(viewerMessage(w, []), null, programs, monsters.kinds);
    expect([plain.falls, plain.takes]).toEqual([[], []]);
  });
});

describe("a pole raised on its taker", () => {
  const { world, a, b } = LANDED;
  const carrying = (who: Actor, kind: Drop["kind"]) => (x: Actor) =>
    x.id === who.id
      ? {
          ...x,
          haul: [
            {
              kind,
              owner: who.id,
              item: kind === "rare" ? RARE : kind === "unique" ? UNIQUE : null,
              count: 1,
            },
          ],
        }
      : x;
  /** A rare for b on the next tick, lying a tile to b's right, at 0.1. */
  const fallen = (feed: MessageFeed, kind: Drop["kind"] = "rare") => {
    feed.take(quiet(world), 0);
    const drop = { ...dropOf(1, b, kind, world.tick + 1), x: b.x + 1 };
    const m = next(world, [drop]);
    feed.take(m, 0.1);
    return { m, drop };
  };

  it("leaves the ground on the pickup's tick and rides its taker until its pennant at P+10", () => {
    const feed = new MessageFeed();
    const { m } = fallen(feed);
    expect(feed.markers.map((k) => k.seed)).toEqual([1]);
    let w = m.world;
    // Taken on F+1, at 0.3: the pole is gone from the ground, its dust is there for a drawing.
    const p = next(w, [], carrying(b, "rare"), {
      takes: [{ actor: b.id, drop: 1, kind: "rare", owner: b.id }],
    });
    feed.take(p, 0.3);
    w = p.world;
    expect(feed.markers).toEqual([]);
    expect(feed.dusts.map((d) => [d.t, d.x, d.seed])).toEqual([
      [0.3, b.x + 1 - world.atlas.left + 0.5, 1],
    ]);
    const onP = feed.citizen(b.id, 0.3);
    expect(onP?.raise).toMatchObject({ rarity: 2, inHand: true, seed: 1 });
    expect(onP?.raise?.age).toBeCloseTo(0.2, 6);
    // Standing, it reaches for the drop on its right.
    expect(onP?.body.act).toBe(ACT.take);
    expect(onP?.body.face).toBe(1);
    expect(onP?.bag?.pennants).toEqual([]);
    for (let k = 1; k <= 9; k++) {
      const t = 0.3 + k * 0.1;
      w = next(w, [], (x) => x).world;
      feed.take({ ...quiet(w) }, t);
      const c = feed.citizen(b.id, t);
      expect(c?.raise?.inHand).toBe(false);
      expect(c?.body.act).not.toBe(ACT.take);
      expect(c?.bag?.pennants).toEqual([]);
    }
    w = next(w, []).world;
    feed.take(quiet(w), 1.3);
    expect(feed.citizen(b.id, 1.3)?.raise).toBeUndefined();
    expect(feed.citizen(b.id, 1.3)?.bag?.pennants).toEqual([2]);
  });

  it("raises a drop taken on the tick it fell, logs it, and plants nothing", () => {
    const feed = new MessageFeed();
    feed.take(quiet(world), 0);
    const m = next(world, [], carrying(a, "unique"), {
      falls: [{ drop: 4, x: a.x, y: a.y, kind: "unique", owner: a.id, name: itemName(UNIQUE) }],
      takes: [{ actor: a.id, drop: 4, kind: "unique", owner: a.id }],
    });
    feed.take(m, 0.1);
    expect(feed.markers).toEqual([]);
    expect(feed.dusts.map((d) => d.seed)).toEqual([4]);
    expect(feed.log).toMatchObject({ who: a.name, what: itemName(UNIQUE) });
    const c = feed.citizen(a.id, 0.1);
    expect(c?.raise).toMatchObject({ rarity: 3, inHand: true, age: 0, name: itemName(UNIQUE) });
    // A unique is raised twenty drawings.
    expect(feed.citizen(a.id, 2.05)?.raise?.inHand).toBe(false);
    expect(feed.citizen(a.id, 2.15)?.raise).toBeUndefined();
  });

  it("ends a raise when the item leaves the bag or the citizen goes down", () => {
    const take = { takes: [{ actor: b.id, drop: 1, kind: "rare" as const, owner: b.id }] };
    const banked = new MessageFeed();
    let { m } = fallen(banked);
    let p = next(m.world, [], carrying(b, "rare"), take);
    banked.take(p, 0.2);
    expect(banked.citizen(b.id, 0.3)?.raise).toBeDefined();
    banked.take(
      next(p.world, [], (x) => (x.id === b.id ? { ...x, haul: [] } : x)),
      0.3,
    );
    expect(banked.citizen(b.id, 0.3)?.raise).toBeUndefined();
    const down = new MessageFeed();
    ({ m } = fallen(down));
    p = next(m.world, [], carrying(b, "rare"), take);
    down.take(p, 0.2);
    down.take(
      next(p.world, [], (x) => (x.id === b.id ? { ...x, hp: 0 } : x)),
      0.3,
    );
    expect(down.citizen(b.id, 0.3)?.raise).toBeUndefined();
  });

  it("keeps a unique's raise when a rare is taken under it", () => {
    const feed = new MessageFeed();
    feed.take(quiet(world), 0);
    const both = (x: Actor) =>
      x.id === a.id
        ? {
            ...x,
            haul: [
              { kind: "unique" as const, owner: a.id, item: UNIQUE, count: 1 },
              { kind: "rare" as const, owner: a.id, item: RARE, count: 1 },
            ],
          }
        : x;
    const m = next(world, [], both, {
      falls: [{ drop: 4, x: a.x, y: a.y, kind: "unique", owner: a.id, name: itemName(UNIQUE) }],
      takes: [{ actor: a.id, drop: 4, kind: "unique", owner: a.id }],
    });
    feed.take(m, 0.1);
    feed.take(
      next(m.world, [], both, {
        falls: [{ drop: 5, x: a.x, y: a.y, kind: "rare", owner: a.id, name: itemName(RARE) }],
        takes: [{ actor: a.id, drop: 5, kind: "rare", owner: a.id }],
      }),
      0.2,
    );
    const c = feed.citizen(a.id, 0.2);
    expect(c?.raise?.seed).toBe(4);
    // The rare goes straight to its pennant; the unique's is held back.
    expect(c?.bag?.pennants).toEqual([2]);
  });
});

describe("citizens sharing a landing tile", () => {
  const citizen = (id: number, x = 0.5, y = 0.5): CitizenNow => ({
    id,
    look: lookOf(id),
    weapon: "blade",
    chest: false,
    body: { x, y, z: 0, face: 1, act: ACT.idle, since: 0, ink: 1, wake: 2 },
  });
  const stage = (citizens: Feed["citizens"]): Stage =>
    ({
      feed: { citizens },
      land: { T: 16, city: { x: 8, y: 8 }, pockets: [] },
      sizes: { citizen: 40, rare: 60 },
      view: () => ({ ox: 400, oy: 400, T: 16 }),
      city: () => ({ crew: [], gait: 0, walk: 0, settle: 1 }),
    }) as unknown as Stage;

  it("draws distinct feet and head anchors inside the tile with stable places across ticks", () => {
    const residents = Array.from({ length: 11 }, (_, i) => citizen(i + 1));
    const joining = citizen(12);
    const elsewhere = citizen(13, 1.5, 0.5);
    const s = stage((t) => (t === 0 ? residents : [joining, elsewhere, ...residents.slice(1)]));
    const { f, out } = momentOf(s, 0);
    expect(new Set(out.map(({ x, y }) => `${x},${y}`)).size).toBe(11);
    expect(new Set(out.map(({ head }) => head[1])).size).toBe(11);
    const later = momentOf(s, 0.1).out;
    for (const { i, c, art, x, y, head } of out) {
      expect(x).toBeGreaterThan(f.sx(0));
      expect(x).toBeLessThan(f.sx(1));
      expect(y).toBeGreaterThan(f.sy(0));
      expect(y).toBeLessThan(f.sy(1));
      expect(head).toEqual(figureHead(c.look, art, x, y, f.size));
      if (i !== 1) expect(later.find((o) => o.i === i)).toMatchObject({ x, y, head });
    }
    expect(later.find((o) => o.i === elsewhere.id)).toMatchObject({ x: f.sx(1.5), y: f.sy(0.5) });
  });

  it("tapers the spread as a step leaves a map-edge tile", () => {
    const s = stage((t) => [citizen(1), citizen(3, t, 0.5)]);
    const shared = momentOf(s, 0.25);
    const leaving = momentOf(s, 0.01);
    const gone = momentOf(s, -0.01);
    const center = shared.f.sx(0.5);
    const shift = ({ out }: ReturnType<typeof momentOf>): number =>
      Math.abs((out[0]?.x ?? NaN) - center);
    expect(shift(shared)).toBeGreaterThan(1);
    expect(shift(leaving)).toBeLessThan(shift(shared) / 20);
    expect(shift(gone)).toBe(0);
    expect(leaving.out[1]?.x).toBeGreaterThan(leaving.f.sx(0));
  });

  it("eases a stationary citizen back to the centre as its neighbour rises", () => {
    const neighbour = citizen(52);
    const s = stage((z) => [citizen(51), { ...neighbour, body: { ...neighbour.body, z } }]);
    const x = (z: number): number => momentOf(s, z).out[0]?.groundX ?? NaN;
    expect(Math.abs(x(0.000001) - x(0))).toBeLessThan(0.00001);
    expect(Math.abs(x(0.5) - 0.5)).toBeLessThan(Math.abs(x(0) - 0.5));
    expect(x(1)).toBe(0.5);
  });

  it("keeps a step moving forward as the citizen leaves a shared tile", () => {
    for (const following of [false, true]) {
      const s = stage((x) => [citizen(51, x), citizen(52, following ? x : 0.5)]);
      const foot = (x: number): number => momentOf(s, x).out[0]?.groundX ?? NaN;
      for (let i = 0; i < 100; i++) expect(foot((i + 1) / 100)).toBeGreaterThan(foot(i / 100));
    }
  });

  const rare = (id: number, inHand = false, age = 0.4): CitizenNow => {
    const c = citizen(id);
    return {
      ...c,
      body: { ...c.body, act: inHand ? ACT.take : ACT.idle },
      raise: { rarity: 2, age, inHand, seed: id, name: "" },
    };
  };
  const clothTop = (f: Frame, o: ReturnType<typeof momentOf>["out"][number]): number =>
    raisedAt(o.art, o.x, o.y, f.size, o.c.raise?.inHand ?? false)[1] - 60 + o.flagStep;

  it("keeps the cloth order when one taker packs its pole after its neighbour", () => {
    const s = stage((t) => [rare(3), rare(10, t === 0)]);
    const order = (t: number): number[] => {
      const { f, out } = momentOf(s, t);
      return out.sort((a, b) => clothTop(f, a) - clothTop(f, b)).map((o) => o.i);
    };
    expect(order(0.1)).toEqual(order(0));
  });

  it("runs each crowded pack pole across its owner's sack strap after the handoff", () => {
    const packed = (id: number, face: 1 | -1, inHand = false): CitizenNow => {
      const c = rare(id, inHand);
      return { ...c, body: { ...c.body, face }, bag: { slots: 1, pennants: [] } };
    };
    const s = stage((t) => [packed(10, 1), packed(15, 1, t === 0)]);
    expect(momentOf(s, 0).out[1]?.pole?.strap).toBeUndefined();
    const { out } = momentOf(s, 0.1);
    for (const { pole } of out) {
      if (!pole?.strap) throw new Error("each crowded pack needs a visible strap");
      const [nearX, nearY, endX, endY] = pole.strap;
      expect(endX).toBeLessThan(nearX);
      expect(nearX).toBeLessThan(pole.anchorX);
      expect(endY).toBeCloseTo(nearY, 0);
    }
    const [first, second] = out;
    expect((second?.pole?.strap?.[2] ?? NaN) - (first?.pole?.strap?.[2] ?? NaN)).toBeGreaterThan(6);
    expect((second?.pole?.strap?.[3] ?? NaN) - (first?.pole?.strap?.[3] ?? NaN)).toBeGreaterThan(6);

    const flipped = momentOf(
      stage(() => [packed(10, -1), packed(15, 1)]),
      0.1,
    ).out[0];
    const endX = (first?.pole?.strap?.[2] ?? NaN) - (first?.x ?? NaN);
    expect((flipped?.pole?.strap?.[2] ?? NaN) - (flipped?.x ?? NaN)).toBeCloseTo(-endX, 6);
  });

  it("gives eleven open swallowtails distinct heights all the way to the bottom of the shafts", () => {
    const { f, out } = momentOf(
      stage(() => Array.from({ length: 11 }, (_, i) => rare(i + 1))),
      0,
    );
    const tops = out.map((o) => clothTop(f, o)).sort((a, b) => a - b);
    const shafts = out.map((o) => o.pole?.x ?? NaN).sort((a, b) => a - b);
    for (let i = 1; i < tops.length; i++) {
      expect((tops[i] as number) - (tops[i - 1] as number)).toBeGreaterThanOrEqual(3);
      expect((shafts[i] as number) - (shafts[i - 1] as number)).toBeGreaterThanOrEqual(3.9);
    }
    for (const o of out) {
      const [x, y] = raisedAt(o.art, o.x, o.y, f.size, false);
      expect(o.pole).toMatchObject({ anchorX: x, y, tall: 60 });
      expect(clothTop(f, o) + 16).toBeLessThanOrEqual(y - 6);
    }
  });

  it("leaves an open flag in place until its neighbour has cloth to show", () => {
    const s = stage((age) => [rare(1), rare(2, false, age)]);
    const before = momentOf(s, 0);
    const alone = momentOf(
      stage(() => [rare(1), citizen(2)]),
      0,
    );
    expect(before.out[0]?.flagStep).toBe(alone.out[0]?.flagStep);
    expect(momentOf(s, 0.1).out[0]?.flagStep).toBe(alone.out[0]?.flagStep);
  });

  it("lifts a name clear of a shaft at once with its paper halo still visible", () => {
    const tags = new TagLayout();
    const wants = [{ key: 1, x: 400, y: 400, name: "bearer", rgb: INK }];
    const [before] = tags.step(0, wants, [], true);
    if (!before) throw new Error("the bearer needs a name");
    const pole = [399, before.base - 24, 401, before.base + 10];
    const [after] = tags.step(1 / 60, wants, [], true, [], [], false, false, [], [], pole);
    if (!after) throw new Error("the bearer lost its name");
    const box = tagBox(after.cx, after.base, after.w, after.size);
    expect(tagSeen(after)).toBe(1);
    expect(Boxes.of(pole).meets(...box)).toBe(false);
  });

  it("steps overlapping cloth in the same order in hand and on the pack, at full shaft length", () => {
    const s = stage((t) =>
      [2, 3, 4].map((id) => ({
        ...citizen(id),
        raise: { rarity: 2, age: 0.4 + t, inHand: t === 0, seed: id, name: "" },
      })),
    );
    const flags = (t: number) => {
      const { f, out } = momentOf(s, t);
      const tops = out.map(({ i, c, art, x, y, flagStep }) => {
        const raise = c.raise as NonNullable<CitizenNow["raise"]>;
        const drawn = recorder();
        const plain = recorder();
        drawRaised(new Draw(drawn), s, f, art, x, y, raise, t, flagStep);
        drawRaised(new Draw(plain), s, f, art, x, y, raise, t);
        // The first stroke is the shaft from the same hand or pack point, at its full height.
        expect(drawn.marks[0]).toEqual(plain.marks[0]);
        const topOf = (surface: typeof drawn): number =>
          extent(surface.marks.filter((mark) => mark.rgb === RARITY[2]))[1];
        expect(topOf(drawn)).toBeCloseTo(topOf(plain) + flagStep, 5);
        return { i, top: raisedAt(art, x, y, f.size, raise.inHand)[1] - 60 + flagStep };
      });
      tops.sort((a, b) => a.top - b.top);
      for (const [i, previous] of tops.slice(0, -1).entries())
        expect((tops[i + 1]?.top ?? NaN) - previous.top).toBeGreaterThanOrEqual(10);
      return tops.map(({ i }) => i);
    };
    expect(flags(0)).toEqual(flags(0.1));
  });
});

describe("the log's queue", () => {
  const { world, a, b } = city();
  const rare = (id: number, who: Actor) => ({
    ...dropOf(id, who, "rare", world.tick + 1),
    item: RARE,
  });

  it("names three rares that fell on one tick, in order, two seconds apart, a unique ahead of them", () => {
    const feed = new MessageFeed();
    feed.take(quiet(world), 0);
    let m = next(world, [
      rare(1, a),
      rare(2, b),
      dropOf(3, b, "unique", world.tick + 1),
      rare(4, a),
    ]);
    feed.take(m, 0.1);
    const seen = [`${feed.log?.who} ${feed.log?.what}`];
    for (const t of [1.0, 2.1, 3.0, 4.1, 6.1]) {
      m = next(m.world, m.world.drops);
      feed.take(m, t);
      const line = `${feed.log?.who} ${feed.log?.what}`;
      if (line !== seen.at(-1)) seen.push(line);
    }
    expect(seen).toEqual([
      `${b.name} ${itemName(UNIQUE)}`,
      `${a.name} ${itemName(RARE)}`,
      `${b.name} ${itemName(RARE)}`,
      `${a.name} ${itemName(RARE)}`,
    ]);
  });

  it("holds four waiting at most: a rare past that is not named, a unique takes the newest's place", () => {
    const feed = new MessageFeed();
    feed.take(quiet(world), 0);
    const named = ["one", "two", "three", "four", "five", "six", "Gift"];
    const falls = named.map((name, k) => ({
      drop: k + 1,
      x: a.x,
      y: a.y,
      kind: k === 6 ? ("unique" as const) : ("rare" as const),
      owner: b.id,
      name,
    }));
    let m = next(world, [], (x) => x, { falls });
    feed.take(m, 0.1);
    // Five and six came with four waiting and are not named; the unique took four's place, and
    // went ahead of the rest.
    const lines: string[] = [];
    for (let t = 0.15; t < 12; t += 2) {
      m = next(m.world, []);
      feed.take(m, t);
      lines.push(`${feed.log?.what}`);
    }
    expect(lines).toEqual(["Gift", "one", "two", "three", "three", "three"]);
  });

  it("drops what waits, and the plant times, when the tick goes backwards", () => {
    const feed = new MessageFeed();
    feed.take(quiet(world), 0);
    const m = next(world, [rare(1, a), rare(2, b)]);
    feed.take(m, 0.1);
    expect(feed.log?.who).toBe(a.name);
    // A restore to an earlier tick: drop 2's id now names a drop that fell 10 ticks before.
    const back = {
      ...world,
      tick: world.tick - 5,
      drops: [{ ...rare(2, b), tick: world.tick - 15 }],
    };
    feed.take(quiet(back), 0.2);
    expect(feed.markers[0]?.t).toBeCloseTo(0.2 - 1, 6);
    feed.take(quiet({ ...back, tick: back.tick + 1 }), 2.5);
    expect(feed.log?.who).toBe(a.name);
  });
});

describe("the walk's cycle", () => {
  it("keeps its phase through a change of pace", () => {
    const { world, b } = LANDED;
    const walking = (haul: Actor["haul"]) => (x: Actor) =>
      x.id === b.id ? { ...x, moveTicksLeft: 2, fromX: b.x - 1, haul } : x;
    const feed = new MessageFeed();
    feed.take(next(world, [], walking([])), 0);
    let w = feed.latest as World;
    w = next(w, [], walking([])).world;
    feed.take(quiet(w), 1);
    const before = feed.citizen(b.id, 1) as CitizenNow;
    expect(before.body.act).toBe(ACT.walk);
    const heavy = [{ kind: "salvage" as const, owner: b.id, item: null, count: 40 }];
    feed.take(next(w, [], walking(heavy)), 1);
    const after = feed.citizen(b.id, 1) as CitizenNow;
    expect(after.pace).toBeLessThan(1);
    expect(after.body.since * (after.pace ?? 1)).toBeCloseTo(
      before.body.since * (before.pace ?? 1),
      6,
    );
  });
});
