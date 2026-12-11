// The live viewer's scene over a city of its own: the 15-chatter crowd joining
// on the deck, a whole cycle run, and each tick's viewer message read as the
// page reads it. What each shot frames, says in its corners and names comes
// from the world at that tick.
import { readFileSync } from "node:fs";
import { Chat, parseCrowd } from "@idlin/chat";
import {
  ABOARD,
  type Actor,
  ADVENTURER,
  BOARDING,
  breakAfter,
  type Cycle,
  compileBots,
  createCity,
  landed,
  landingFor,
  MARCH,
  MARCH_TICKS,
  MessageReader,
  MessageWriter,
  PACK_KINDS,
  postsOf,
  RAID,
  RAID_OVER,
  RAMP_DOWN,
  readMessage,
  SIGHTING,
  step,
  terrainOf,
  tickMessage,
  type World,
} from "@idlin/sim";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { putAt } from "../../../sim/src/grid.ts";
import { crewCity, shippedPrograms, stepWithoutRaid } from "../../../sim/src/testing.ts";
import { TRANSIT_TILE } from "./deck.ts";
import { Draw, HAIR } from "./draw.ts";
import * as oldFigure from "./figure.ts";
import * as effects from "./fx.ts";
import { numberBox } from "./fx.ts";
import * as sheetFigure from "./live-citizen.ts";
import { nameBox } from "./name-columns.ts";
import { type SiteLanding, siteLanding } from "./sitemap.ts";
import { BACK, Boxes, FRAME, tagBox, tagSeen, tagSize, UP } from "./stage.ts";
import type { Face, Surface } from "./surface.ts";
import { BELLY_PARKED, HULL, HULL_DEEP } from "./topcity.ts";
import { type WorldProbe, WorldScene } from "./world.ts";

/** Count each run of lettering once, including names with a paper halo. */
function recorder() {
  const words = new Map<string, number>();
  const surface: Surface = {
    kind: "canvas",
    vertices: 0,
    begin() {},
    anchor() {},
    poly() {},
    strip() {},
    brush() {},
    hatch() {},
    layer: (_name: string, _key: string, paint: () => void) => paint(),
    keep: (_name: string, _key: readonly number[], draw: () => void) => draw(),
    text(_face: Face, _size: number, s: string, _x, _y, _rot, rgb) {
      if (rgb !== draw.ground) words.set(s, (words.get(s) ?? 0) + 1);
    },
    paper() {},
    end() {},
    finish() {},
  };
  const draw = new Draw(surface);
  return { draw, words };
}

const programs = shippedPrograms();
const LONG = process.env.IDLIN_LONG === "1";
const crowd = readFileSync(
  new URL("../../../../content/chat/crowd-15.txt", import.meta.url),
  "utf8",
);

/** What the scene showed at each moment asked for, and what the world held then. */
interface Seen {
  tick: number;
  probe: WorldProbe;
  words: Map<string, number>;
  nameInk: Map<string, number>;
  citizens: {
    id: number;
    name: string;
    x: number;
    y: number;
    moving: boolean;
    /** On the ramp, or stepping onto it or off it. */
    ramp: boolean;
    /** On a tile the sim counts aboard: the deck or the ramp. */
    aboard: boolean;
    /** Down and being winched home: drawn along the line, not where it fell. */
    winched: boolean;
    /** Kneeling over a casualty, drawn at its side. */
    kneeling: boolean;
  }[];
  left: number;
  top: number;
  /** The landing the scene stood on, or last stood on, then. */
  land: SiteLanding | null;
  /** The monsters the frame drew, by id, and those the world held: id, rank and pack. */
  drawn: Set<number>;
  monsters: { id: number; kind: string; pack: number }[];
  /** The swarms on the plate, by pack id, and the plate's count of kills. */
  swarms: number[];
  kills: number | null;
  figures: {
    id: number;
    aboard: boolean;
    cover: boolean;
    x: number;
    y: number;
    size: number;
    head: ReturnType<typeof sheetFigure.figureHead>;
  }[];
  oldFigures: number;
}

const seen = new Map<number, Seen>();
const scene = new WorldScene();
const coverEdge: boolean[][] = [];
const CROSSING_TICKS = [2173, 2174, 2175, 2176, 2177, 2178, 2179, 2180, 2181, 2182] as const;
const SIEGE = MARCH + MARCH_TICKS;
/** The moments looked at, in ticks from the first 0:00. */
const AT = [
  1200,
  1214,
  1216,
  1223,
  1491,
  1500,
  1800,
  1840,
  1841,
  1842,
  1856,
  1862,
  1865,
  1880,
  1910,
  ...CROSSING_TICKS,
  2600,
  3000,
  3300,
  4810,
  4900,
  5800,
  SIEGE - 1,
  SIEGE,
  SIEGE + 10,
  7020,
  7270,
  7290,
  7308,
  7310,
  9610,
] as const;

it("draws the raiders sent by the live transit simulation", () => {
  const world = createCity(1, programs);
  const chat = new Chat({ crowd: parseCrowd(crowd), start: world.tick });
  while (world.tick < 940) step(world, chat.take(world.tick));
  const raid = new WorldScene();
  raid.take(readMessage(tickMessage(world, []), null, programs));
  raid.draw(recorder().draw, world.tick / 10);
  expect(world.raid?.boarders.length).toBeGreaterThan(0);
  expect(raid.monstersDrawn()).toEqual(world.raid?.boarders.map((member) => member.id));
  expect(raid.probe(world.tick / 10).aboard).toHaveLength(15);
});

it.each([15, 150])(
  "frames the live raid and keeps names off the guns with %i aboard",
  (count) => {
    const world =
      count === 15
        ? createCity(1, programs)
        : crewCity({ seed: 1, city: 1, size: "small", level: 1, tiers: [[1, count]] });
    const chat = count === 15 ? new Chat({ crowd: parseCrowd(crowd), start: world.tick }) : null;
    const scene = new WorldScene();
    const every = count === 15 || process.env.IDLIN_LONG === "1" ? 1 : 4;
    let framed = 0;
    let named = 0;
    while (world.tick < RAID_OVER + 40) {
      const events = step(world, chat?.take(world.tick));
      if (world.tick < RAID || (world.tick % every !== 0 && world.tick !== RAID)) continue;
      const message = readMessage(tickMessage(world, events), null, programs);
      scene.take(message);
      const t = world.tick / 10;
      const { raid, tags, view } = scene.probe(t);
      if (world.tick === RAID) {
        expect(world.raid?.lines).toHaveLength(count === 150 ? 8 : 3);
        if (count === 150) expect(world.raid?.awake).toBe(150);
      }
      if (world.raid?.end === 0 && world.tick >= RAID + 70) {
        expect(raid?.full, `camera at tick ${world.tick}`).toBe(true);
        framed++;
      }
      if (raid && raid.gunBoxes.length > 0 && tags.length > 0) {
        const occupied = Boxes.of(raid.gunBoxes.flat());
        for (const tag of tags) expect(occupied.meets(...nameBox(tag))).toBe(false);
        named++;
      }
      if (world.raid?.endedAt === world.tick) {
        expect(view.T).toBeLessThan(TRANSIT_TILE);
        expect(raid?.full).toBe(true);
        const joined = new WorldScene();
        joined.take(message);
        expect(joined.probe(t).view).toEqual(view);
        expect(joined.probe(t + 1).view).toEqual(scene.probe(t + 1).view);
        if (message.world.raid?.end === 3) {
          const legacy = new WorldScene();
          legacy.take({
            ...message,
            world: { ...message.world, raid: { ...message.world.raid, endedAt: 0, departed: [] } },
          });
          expect(legacy.probe(t + 1).view).toEqual(scene.probe(t + 1).view);
        }
      }
    }
    expect(framed).toBeGreaterThan(900 / every);
    expect(named).toBeGreaterThan(100 / every);
    expect(world.raid?.endedAt).toBe(RAID_OVER);
    expect(scene.probe(world.tick / 10).view.T).toBe(TRANSIT_TILE);
    expect(scene.probe(world.tick / 10).raid).toBeUndefined();
  },
  // The long run draws every tick of the raid, not every fourth.
  LONG ? 120_000 : 25000,
);

function idleGunCrew(count: number): World {
  const idle = compileBots({ deckhand: 'bot "Idle"\notherwise -> idle' });
  const world = crewCity({
    seed: 1,
    city: 1,
    size: "small",
    level: 1,
    tiers: [
      [99, 4],
      [1, count - 4],
    ],
    programs: idle,
  });
  while (world.tick < 4) step(world);
  const { duties, seats } = postsOf(1);
  const guns = duties.filter((i) => seats[i]?.name.endsWith("_gun"));
  world.actors.forEach((actor, i) => {
    const post = guns[i] ?? -1;
    const { x, y } = seats[post] ?? { x: 6, y: 5 };
    putAt(world, actor, x, y);
    actor.post = post;
  });
  return world;
}

it("aims the aft barrel at the rope still cutting on a fresh join", () => {
  const world = idleGunCrew(6);
  while (world.tick < BOARDING) step(world);
  const aft = world.raid?.lines[0];
  if (!aft) throw new Error("Expected the aft hatch");
  expect(world.raid?.lines.map(({ cut }) => cut)).toEqual([1, 0, 1]);
  const flags = world.actors.slice(4, 6).map((defender) => {
    putAt(world, defender, aft.x, aft.y);
    return { type: "go", account: defender.account, words: "aft hatch" } as const;
  });
  step(world, flags);
  expect(world.raid?.lines.map(({ cut }) => cut)).toEqual([1, 1, 2]);
  while (world.tick < BOARDING + 5) step(world);
  const message = readMessage(tickMessage(world, []), null, world.programs);
  expect(message.world.raid?.lines.map(({ cut }) => cut)).toEqual([1, 5, 6]);
  expect(message.world.raid?.cuttingLines).toEqual([1, 2]);

  const joined = new WorldScene();
  joined.take(message);
  const { draw } = recorder();
  const bodies = vi.spyOn(draw, "body");
  const t = world.tick / 10;
  joined.draw(draw, t);
  const barrel = bodies.mock.calls.find(([, style]) => style?.seed === 941)?.[0];
  if (!barrel) throw new Error("Expected the aft barrel");
  const [x0, y0, x1, y1, x2, y2, x3, y3] = Array.from(barrel) as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const dx = (x1 + x2 - x0 - x3) / 2;
  const dy = (y1 + y2 - y0 - y3) / 2 + 0.02 * joined.probe(t).view.T;
  expect(Math.atan2(dy / BACK, dx)).toBeCloseTo(0.75, 3);
});

it("stops rope sparks after the gun loses its loader", () => {
  const world = idleGunCrew(15);
  while (world.tick < 799) step(world);
  const scene = new WorldScene();
  const surface = recorder();
  const feed = () => {
    const events = step(world);
    const message = readMessage(tickMessage(world, events), null, world.programs);
    scene.take(message);
    return message;
  };
  scene.take(readMessage(tickMessage(world, []), null, world.programs));
  let message = feed();
  while (world.tick < 1185 && world.raid?.lines.every(({ cut }) => cut === 0)) message = feed();
  const line = world.raid?.lines.findIndex(({ cut }) => cut > 0) ?? -1;
  const cutter = world.raid?.lines[line];
  if (!cutter) throw new Error("Expected a gun to start cutting");
  const loader = world.actors.find(({ id }) => id === message.raidCrews?.[cutter.gun]?.[1]);
  if (!loader) throw new Error("Expected a loader at the cutting gun");
  const cut = cutter.cut;
  const bursts = vi.spyOn(effects, "drawBurst");
  try {
    scene.draw(surface.draw, world.tick / 10);
    expect(bursts.mock.calls.some((call) => call[5] === 7770 + line)).toBe(true);
    loader.post = -1;
    for (let i = 0; i < 4; i++) feed();
    expect(cutter.cut).toBe(cut);
    expect(world.raid?.cuttingLines[cutter.gun]).toBeNull();
    bursts.mockClear();
    scene.draw(surface.draw, world.tick / 10);
    expect(bursts.mock.calls.some((call) => call[5] === 7770 + line)).toBe(false);
  } finally {
    bursts.mockRestore();
  }
});

/** Whether a citizen is on the ramp, or stepping onto it or off it. */
const onRamp = (world: World, a: Actor): boolean =>
  terrainOf(world.atlas, a.x, a.y) === "ramp" ||
  (a.moveTicksLeft > 0 && terrainOf(world.atlas, a.fromX, a.fromY) === "ramp");

/**
 * The ramp watched: for the first 30 seconds after it comes down, and from the sighting, as the
 * crew comes home ahead of the horde, to 10 seconds after the march. Each citizen's drawn feet are
 * taken four times a tick while anyone is on the ramp, and once a tick otherwise. `most` is the
 * largest move from one sample to the next by a citizen on the ramp or stepping onto it or off
 * it in either, as a part of its height, and `px` that move in pixels; `crossed` is who was seen
 * on the ramp.
 */
const ramp = {
  leaving: { most: 0, px: 0, crossed: new Set<number>() },
  boarding: { most: 0, px: 0, crossed: new Set<number>() },
};
type Feet = Map<number, { x: number; y: number; size: number; ramp: boolean }>;
let lastFeet: Feet | null = null;

/** Which part of the ramp's use a tick is in, if it is watched. */
function rampWatch(world: World): keyof typeof ramp | null {
  const cycle = world.cycle;
  if (!cycle || !landed(cycle, world.tick) || world.tick < cycle.start + RAMP_DOWN) return null;
  if (world.tick < cycle.start + RAMP_DOWN + 300) return "leaving";
  const march = cycle.start + MARCH;
  return world.tick >= cycle.start + SIGHTING && world.tick < march + 100 ? "boarding" : null;
}

let crossedLast = false;
function watchRamp(world: World, part: keyof typeof ramp): void {
  const seen = ramp[part];
  const crossing = new Set(
    world.actors.filter((a) => a.kind === ADVENTURER && onRamp(world, a)).map((a) => a.id),
  );
  // Nobody near the ramp this tick or the last: the tick's last moment is enough to start from.
  const busy = crossing.size > 0 || crossedLast;
  crossedLast = crossing.size > 0;
  for (const k of busy ? [0, 1, 2, 3] : [3]) {
    const probe = scene.probe((world.tick + k / 4) / 10);
    const feet: Feet = new Map();
    for (const p of [...probe.aboard, ...probe.out])
      feet.set(p.id, { x: p.x, y: p.y, size: p.size, ramp: crossing.has(p.id) });
    if (lastFeet)
      for (const [id, now] of feet) {
        const was = lastFeet.get(id);
        if (!was || !(was.ramp || now.ramp)) continue;
        if (now.ramp) seen.crossed.add(id);
        const moved = Math.hypot(now.x - was.x, now.y - was.y);
        if (moved / now.size > seen.most) {
          seen.most = moved / now.size;
          seen.px = moved;
        }
      }
    lastFeet = feet;
  }
}

beforeAll(() => {
  const world = createCity(1, programs);
  // The break held to 520 ticks into the siege, at 11:37, so the moments
  // after it stay put however the siege is tuned.
  breakAfter(world.cycle as Cycle);
  const chat = new Chat({ crowd: parseCrowd(crowd), start: world.tick });
  // The messages the server would send, read as the page reads them. Between the ticks the
  // scene reads, a change covers every tick since the last one it was sent.
  const writer = new MessageWriter();
  const reader = new MessageReader(null, programs);
  const read = (events: Parameters<MessageWriter["next"]>[1]) => {
    const message = reader.read(
      writer.tick < 0 ? writer.full(world, events) : writer.next(world, events),
    );
    if (message === null) throw new Error("a change that does not go on from the last world");
    return message;
  };
  for (const at of AT) {
    // The scene reads every tick in the lead-up and through each ramp crossing. Draw one
    // lead-up frame per tick in the gate and three in the long run.
    while (world.tick < at) {
      const events = stepWithoutRaid(world, chat.take(world.tick));
      const watched = rampWatch(world);
      if (world.tick > at - 40 || watched) scene.take(read(events));
      if (watched) watchRamp(world, watched);
      else lastFeet = null;
      if (world.tick >= 1489 && world.tick <= 1491) {
        const samples: boolean[] = [];
        const sheet = vi.spyOn(sheetFigure, "drawLiveCitizen");
        for (let k = 0; k < 6; k++) {
          sheet.mockClear();
          scene.draw(recorder().draw, (world.tick + k / 6) / 10);
          samples.push(
            sheet.mock.calls.some(
              ([, look, , , , , cover]) => look.name === "SirNapsAlot" && cover,
            ),
          );
        }
        sheet.mockRestore();
        coverEdge.push(samples);
      } else if (world.tick > at - 10 && world.tick < at) {
        for (const k of LONG ? [0, 1, 2] : [0])
          scene.draw(recorder().draw, (world.tick + k / 3) / 10);
      }
    }
    const surface = recorder();
    const old = vi.spyOn(oldFigure, "drawCitizen");
    const sheet = vi.spyOn(sheetFigure, "drawLiveCitizen");
    const lettering = vi.spyOn(surface.draw, "text");
    // The crew names have faded back in by this frame, just before the transit handoff.
    const t = (at + (at === 7308 ? 1 / 3 : 0)) / 10;
    scene.draw(surface.draw, t);
    const nameInk = new Map(
      lettering.mock.calls.map(([name, , , options]) => [name, options?.alpha ?? 1]),
    );
    const figures = sheet.mock.calls.map(([, look, art, x, y, size, cover]) => ({
      x,
      y,
      size,
      id: look.id,
      aboard: art.aboard === true,
      cover: cover === true,
      head: sheetFigure.figureHead(look, art, x, y, size),
    }));
    const oldFigures = old.mock.calls.length;
    old.mockRestore();
    sheet.mockRestore();
    lettering.mockRestore();
    seen.set(at, {
      tick: at,
      probe: scene.probe(t),
      words: surface.words,
      nameInk,
      citizens: world.actors
        .filter((a) => a.kind === ADVENTURER)
        .map((a) => ({
          id: a.id,
          name: a.name,
          x: a.x,
          y: a.y,
          moving: a.moveTicksLeft > 0,
          ramp: onRamp(world, a),
          aboard: ABOARD.has(terrainOf(world.atlas, a.x, a.y) ?? "grass"),
          winched: a.winch !== undefined,
          kneeling: a.aid !== undefined,
        })),
      left: world.atlas.left,
      top: world.atlas.top,
      land: scene.landing,
      drawn: new Set(scene.monstersDrawn()),
      monsters: world.actors
        .filter((a) => a.kind !== ADVENTURER)
        .map((a) => ({ id: a.id, kind: a.kind, pack: a.pack })),
      swarms: (world.plate?.packs ?? [])
        .filter((p) => PACK_KINDS[p.kind] === "swarm")
        .map((p) => p.id),
      kills: world.plate?.kills ?? null,
      figures,
      oldFigures,
    });
  }
  // This takes about 23 s alone in the dev container, and 30 s in the long run, which draws
  // three frames a tick in each lead-up. The 1,923 viewer messages it reads are one full
  // message and then the changes after it, a few kB each on the landing. The limit only catches
  // a hang.
}, 300_000);

const at = (tick: (typeof AT)[number]): Seen => seen.get(tick) as Seen;

describe("the live viewer", () => {
  it("draws sheet citizens in transit, out on the landing, aboard while landed and over cover", () => {
    const transit = at(1500);
    const landing = at(2600);
    expect(transit.probe.aboard.length).toBeGreaterThan(0);
    expect(landing.probe.out.length).toBeGreaterThan(0);
    expect(landing.probe.aboard.length).toBeGreaterThan(0);
    for (const p of transit.probe.aboard)
      expect(transit.figures).toContainEqual(
        expect.objectContaining({ id: p.id, aboard: false, cover: false }),
      );
    for (const p of landing.probe.out)
      expect(landing.figures).toContainEqual(
        expect.objectContaining({ id: p.id, aboard: false, cover: false }),
      );
    for (const p of landing.probe.aboard)
      expect(landing.figures).toContainEqual(
        expect.objectContaining({ id: p.id, aboard: true, cover: false }),
      );
    expect([...seen.values()].flatMap((s) => s.figures).some((f) => f.cover)).toBe(true);
    expect([...seen.values()].every((s) => s.oldFigures === 0)).toBe(true);
  });

  it("keeps a citizen's sheet outline at the same feet through room cover", () => {
    const named = (tick: (typeof AT)[number], name: string) => {
      const frame = at(tick);
      const id = frame.citizens.find((citizen) => citizen.name === name)?.id;
      return frame.figures.filter((figure) => figure.id === id);
    };
    // moss_and_mud shares its tile with OatmilkOtis at 1200, in front of the mast; once
    // OatmilkOtis has walked off, it stands alone on the tile, behind it.
    const before = named(1200, "moss_and_mud");
    const [ordinary, outline] = named(1214, "moss_and_mud");
    expect(before.map((figure) => figure.cover)).toEqual([false]);
    expect(outline).toEqual({ ...ordinary, cover: true });
    expect(at(1214).words.has("moss_and_mud")).toBe(true);
    expect(at(1216).words.has("moss_and_mud")).toBe(true);
    expect(at(1223).words.has("moss_and_mud")).toBe(true);
    expect(named(1214, "tinytoaster").map((figure) => figure.cover)).toEqual([false, true]);
    expect(named(1214, "quietkoala").map((figure) => figure.cover)).toEqual([false]);
    // OatmilkOtis, behind the mast at 1200, is clear of it once it has walked on.
    expect(named(1200, "OatmilkOtis").map((figure) => figure.cover)).toEqual([false, true]);
    expect(named(1214, "OatmilkOtis").map((figure) => figure.cover)).toEqual([false]);
    expect(named(1500, "OatmilkOtis").map((figure) => figure.cover)).toEqual([false]);
  });

  it("hands a deck name to the wide column after the same citizen becomes a head", () => {
    const name = "tinytoaster";
    const id = at(1800).citizens.find((citizen) => citizen.name === name)?.id;
    const figure = (tick: 1841 | 1842) => at(tick).figures.find((person) => person.id === id);
    const head = (tick: 1841 | 1842) =>
      at(tick).probe.landing?.citizens.find((person) => person.key === 1000 + (id ?? -1))?.box;
    expect(at(1800).words.get(name)).toBe(1);
    expect(at(1841).words.get(name) ?? 0).toBe(0);
    expect(at(1842).words.get(name) ?? 0).toBe(0);
    expect(figure(1841)?.aboard).toBe(false);
    expect(figure(1842)?.aboard).toBe(true);
    expect(Math.abs((head(1841)?.[1] ?? 0) - (head(1842)?.[1] ?? 0))).toBeLessThan(18);
    const wide = at(1862);
    const tag = wide.probe.tags.find((label) => label.name === name);
    expect(wide.words.get(name)).toBe(1);
    expect(at(1910).words.get(name)).toBe(1);
    expect(tag).toMatchObject({ column: true, size: tagSize() });
    expect(tag?.x).toBeGreaterThan((tag?.cx ?? 0) + 100);
    const headBox = wide.figures.find((person) => person.id === id)?.head;
    if (!headBox) throw new Error("Missing tinytoaster's head");
    expect(tag?.x).toBeCloseTo((headBox[0] + headBox[2]) / 2);
    expect(tag?.y).toBeCloseTo((headBox[1] + headBox[3]) / 2);
  });

  it("keeps the cap and crest clear of other heads during and after the pullback", () => {
    for (const tick of [1856, 1862, 1910] as const) {
      const { citizens, figures } = at(tick);
      const aboard = figures.filter((figure) => figure.aboard && !figure.cover);
      for (const name of ["Ravenclaw_Rae", "tinytoaster"]) {
        const id = citizens.find((citizen) => citizen.name === name)?.id;
        const head = aboard.find((figure) => figure.id === id)?.head;
        if (!head) throw new Error(`Missing ${name}'s head at ${tick}`);
        for (const other of aboard) {
          if (other.id === id) continue;
          const [x0, y0, x1, y1] = other.head;
          // The projected head box includes 2 px around the sheet.
          expect(
            head[0] + 2 < x1 - 2 &&
              head[2] - 2 > x0 + 2 &&
              head[1] + 2 < y1 - 2 &&
              head[3] - 2 > y0 + 2,
            `${name} at ${tick} next to ${citizens.find((c) => c.id === other.id)?.name}`,
          ).toBe(false);
        }
      }
    }
  });

  it("holds the deck outline across the edge of room cover at 60 fps", () => {
    expect(coverEdge).toHaveLength(3);
    for (const samples of coverEdge) expect(new Set(samples).size).toBe(1);
    expect(coverEdge[1]).toEqual(Array(6).fill(true));
    expect(coverEdge[2]).toEqual(Array(6).fill(true));
  });

  it.each(CROSSING_TICKS)("keeps the wide column clear at tick %i", (tick) => {
    const { probe, words } = at(tick);
    const column = probe.tags.filter((label) => label.column);
    // A full column beside a crowd out on the ground, so the check below has something to check.
    expect(column.length).toBeGreaterThanOrEqual(4);
    expect(probe.landing?.citizens.filter((person) => person.outside).length).toBeGreaterThan(4);
    for (const tag of column) {
      expect(words.get(tag.name)).toBe(1);
      const [x0, y0, x1, y1] = tagBox(tag.cx, tag.base, tag.w, tag.size);
      for (const person of probe.landing?.citizens ?? []) {
        if (!person.outside) continue;
        const [a, b, c, d] = person.box as [number, number, number, number];
        expect(x0 < c && x1 > a && y0 < d && y1 > b, tag.name).toBe(false);
      }
    }
  });

  it("letters all four crew rows clear of the western pack on the first wide landing", () => {
    const { probe, words } = at(1865);
    const beasts = probe.landing?.monsterWake.filter(
      ([x, y]) => x > 620 && x < 810 && y > 500 && y < 560,
    );
    expect(beasts?.length).toBeGreaterThanOrEqual(2);
    // The two bodies beside the hull in the seed 1 replay, including their contours.
    const pack = Boxes.of([623, 492, 797, 542]);
    const tags = probe.tags.filter((tag) => tag.column);
    expect(tags).toHaveLength(4);
    expect(tags.map((tag) => tag.name)).toContain("moss_and_mud");
    for (const tag of tags) {
      expect(words.get(tag.name)).toBe(1);
      expect(pack.meets(...nameBox(tag)), tag.name).toBe(false);
    }
  });

  it("keeps the parked crew's leaders quiet when an aboard name is called", () => {
    const world = createCity(1, programs);
    const name = "OatmilkOtis";
    const chat = new Chat({
      crowd: parseCrowd(`${crowd}\n03:06 ${name}: !me\n`),
      start: world.tick,
    });
    const scene = new WorldScene();
    const { draw } = recorder();
    while (world.tick < 1865) {
      const events = step(world, chat.take(world.tick));
      if (world.tick >= 1665) scene.take(readMessage(tickMessage(world, events), null, programs));
      if (world.tick > 1855 && world.tick < 1865)
        for (const k of [0, 1, 2]) scene.draw(draw, (world.tick + k / 3) / 10);
    }
    const text = vi.spyOn(draw, "text");
    const line = vi.spyOn(draw, "line");
    scene.draw(draw, 186.5);
    const rows = scene.probe(186.5).tags.filter((tag) => tag.column);
    const called = rows.find((tag) => tag.name === name);
    const ordinary = rows.filter((tag) => !tag.called);
    expect(called?.called).toBe(true);
    expect(ordinary.length).toBeGreaterThan(0);
    if (!called) throw new Error("Missing the called crew row");
    for (const row of rows) {
      expect(text).toHaveBeenCalledWith(
        row.name,
        row.cx,
        row.base,
        expect.objectContaining({
          size: row.called ? 24 : 20,
          reach: 3,
          alpha: row.called ? 1 : 0.6,
        }),
      );
    }
    const leaders = line.mock.calls.filter(
      ([, , , , weight, seed]) => weight === HAIR && seed === 5,
    );
    expect(leaders).toContainEqual([
      expect.any(Number),
      called.base - called.size * 0.27,
      called.x,
      called.y,
      HAIR,
      5,
      0.6,
    ]);
    // Every other leader stays as quiet as the called one's.
    const others = leaders.filter(([, , x1, y1]) => x1 !== called.x || y1 !== called.y);
    expect(others.length).toBeGreaterThan(0);
    expect(new Set(others.map((line) => line[6]))).toEqual(new Set([0.6]));
  });

  it("keeps live numbers and their halos off the den lettering", () => {
    let found = 0;
    for (const tick of [2600, 3000, 3300] as const) {
      const landing = at(tick).probe.landing;
      if (!landing) throw new Error(`Expected the landing at ${tick}`);
      const labels = Boxes.of(landing.denLabels);
      for (const n of landing.numbers) {
        expect(labels.meets(...numberBox(n.x, n.y, n.value, n.size, n.crit))).toBe(false);
        found++;
      }
    }
    expect(found).toBeGreaterThan(0);
  });

  it("names a called walker once and hides the route after the six-second call", () => {
    // Seed 2: on seed 7's ground since the land's edge (#891), no column stands when the call
    // ends.
    const world = createCity(2, programs);
    const replay = `${crowd}\n03:20 * 100% !go den a\n03:45 OatmilkOtis: !go den b\n03:45 SirNapsAlot: !me\n`;
    const chat = new Chat({ crowd: parseCrowd(replay), start: world.tick });
    const scene = new WorldScene();
    const surface = recorder();
    let raven: [number, number] | undefined;
    while (world.tick < 2311) {
      const events = stepWithoutRaid(world, chat.take(world.tick));
      if (world.tick < 2240) continue;
      const t = world.tick / 10;
      scene.take(readMessage(tickMessage(world, events), null, programs));
      scene.draw(surface.draw, t);
      const name = "OatmilkOtis";
      const owner = world.actors.find((actor) => actor.name === name);
      if (!owner) throw new Error(`Missing ${name}`);
      // The call ends between these two ticks and Ravenclaw_Rae's column holds still. Its rows
      // follow the bunch's order on the ground, so a row may change places as members step;
      // the column's left edge and top row may not jump.
      if (world.tick === 2309 || world.tick === 2310) {
        const tags = scene.probe(t).tags;
        const row = tags.find((tag) => tag.name === "Ravenclaw_Rae");
        expect(row?.column).toBe(true);
        if (row) {
          const left = row.cx - row.w / 2;
          const top = Math.min(
            ...tags
              .filter((tag) => tag.column && Math.abs(tag.cx - tag.w / 2 - left) < 1)
              .map((tag) => tag.base),
          );
          if (raven) expect(Math.hypot(left - raven[0], top - raven[1])).toBeLessThan(28);
          raven = [left, top];
        }
      }
      // Mid-call, walking on after a blow at a monster beside its way.
      if (world.tick === 2270) {
        const { tags, landing } = scene.probe(t);
        expect(tags.filter((tag) => tag.name === name)).toMatchObject([{ called: true, size: 24 }]);
        expect(tags.find((tag) => tag.name === "SirNapsAlot")?.called).toBe(true);
        const end = owner.path.at(-1);
        if (!end) throw new Error("Expected the remaining route");
        expect(landing?.routes).toContainEqual({
          who: owner.id,
          end: [end.x - world.atlas.left + 0.5, end.y - world.atlas.top + 0.5],
        });
      }
      if (world.tick === 2311) {
        expect(owner.path.length).toBeGreaterThan(0);
        expect(scene.probe(t).landing?.routes.some((route) => route.who === owner.id)).toBe(false);
      }
      for (const fraction of [1 / 3, 2 / 3]) scene.draw(surface.draw, t + fraction / 10);
    }
  });

  it("draws pixel_pete's ground tag clear of the deck in the den D replay", () => {
    // pixel_pete stands by the hull's west end at both moments. Others walk past it, so its tag may be
    // fading while it slides to a new spot at one of them; it must be shown at one at least, and
    // clear of the deck at both.
    let shown = 0;
    for (const tick of [4810, 4900] as const) {
      const { probe, citizens } = at(tick);
      const citizen = citizens.find((a) => a.name === "pixel_pete");
      const tag = probe.tags.find((row) => row.name === "pixel_pete");
      if (!tag || !citizen || !probe.landing) throw new Error(`Missing pixel_pete at ${tick}`);
      expect(citizen.aboard).toBe(false);
      if (tagSeen(tag) > 0.5) shown++;
      const [x, y] = probe.landing.hull;
      const T = probe.view.T;
      const xs = HULL.filter((_, i) => i % 2 === 0);
      const ys = HULL.filter((_, i) => i % 2 === 1);
      const top = y - (BELLY_PARKED + HULL_DEEP) * UP * T;
      const deck = Boxes.of([
        x + Math.min(...xs) * T,
        top + Math.min(...ys) * BACK * T,
        x + Math.max(...xs) * T,
        top + Math.max(...ys) * BACK * T,
      ]);
      expect(deck.meets(...nameBox(tag)), `at ${tick}`).toBe(false);
    }
    expect(shown).toBeGreaterThan(0);
  });

  it("keeps ground names when their actor IDs start above one thousand", () => {
    const world = createCity(1, programs);
    world.nextActorId = 1000;
    const chat = new Chat({ crowd: parseCrowd(crowd), start: world.tick });
    const scene = new WorldScene();
    const surface = recorder();
    while (world.tick < 2600) {
      const events = stepWithoutRaid(world, chat.take(world.tick));
      if (world.tick < 2580) continue;
      scene.take(readMessage(tickMessage(world, events), null, programs));
      surface.words.clear();
      scene.draw(surface.draw, world.tick / 10);
    }
    const probe = scene.probe(260);
    expect(probe.out.length).toBeGreaterThan(0);
    const ids = [...probe.out, ...probe.aboard].map((a) => a.id).sort((a, b) => a - b);
    expect(ids).toEqual(world.actors.filter((a) => a.kind === ADVENTURER).map((a) => a.id));
    const names = new Map(world.actors.map((actor) => [actor.id, actor.name]));
    let drawn = 0;
    for (const { id } of probe.out) {
      const name = names.get(id) as string;
      expect(id).toBeGreaterThanOrEqual(1000);
      const tag = probe.tags.find((tag) => tag.key === id);
      expect(tag?.name).toBe(name);
      if (!tag || tagSeen(tag) <= 0.01) continue;
      expect(surface.words.get(name), name).toBe(1);
      drawn++;
    }
    expect(drawn).toBeGreaterThan(probe.out.length / 2);
  });

  it("outlines the fighter behind the transit mast at the same feet", () => {
    const { citizens, figures } = at(1200);
    const id = citizens.find((c) => c.name === "OatmilkOtis")?.id;
    const fighter = figures.find((f) => f.id === id && !f.cover);
    expect(fighter).toBeDefined();
    expect(figures).toContainEqual({ ...fighter, cover: true });
  });

  it("frames the deck in transit, with everyone aboard in the picture and every one named", () => {
    const { probe, citizens, words } = at(1500);
    expect(probe.shot).toBe("transit");
    expect(probe.view.T).toBe(TRANSIT_TILE);
    expect(citizens.length).toBeGreaterThan(10);
    expect(probe.aboard.map((a) => a.id).sort()).toEqual(citizens.map((c) => c.id).sort());
    for (const a of probe.aboard) {
      expect(a.x).toBeGreaterThan(FRAME.x0);
      expect(a.x).toBeLessThan(FRAME.x1);
      expect(a.y).toBeGreaterThan(FRAME.y0);
      expect(a.y).toBeLessThan(FRAME.y1);
    }
    // Every one has a tag, though one sliding to a new spot as its owner walks the deck may be
    // held back while it moves.
    expect(probe.tags.map((tag) => tag.key).sort()).toEqual(citizens.map((c) => c.id).sort());
    for (const tag of probe.tags) expect(tag.size).toBe(tagSize());
    const shown = probe.tags.filter((tag) => tag.alpha > 0.45);
    expect(shown.length).toBeGreaterThan(citizens.length / 2);
    for (const tag of shown) expect(words.has(tag.name), tag.name).toBe(true);
    // 30 seconds to the plant at 3:00, the landing ahead in the upper right.
    expect(probe.corners?.to).toBe("landing");
    // The label says what the clock counts to, not the beat on screen.
    expect(words.has("to landing")).toBe(true);
    expect(words.has("landing")).toBe(false);
    expect(probe.corners?.left).toBeCloseTo(30, 6);
    expect(probe.corners?.counts).toEqual([0, citizens.length, 0, 0]);
  });

  it("pulls back on the mast from the deck to the whole landing as the legs plant", () => {
    const plant = at(1800).probe;
    const mid = at(1840).probe;
    const done = at(1880).probe;
    expect(plant.shot).toBe("reveal");
    expect(plant.view.T).toBeCloseTo(TRANSIT_TILE, 6);
    expect(mid.shot).toBe("reveal");
    expect(mid.view.T).toBeLessThan(TRANSIT_TILE);
    expect(done.shot).toBe("landing");
    const land = at(1880).land;
    if (!land) throw new Error("no landing");
    expect(mid.view.T).toBeGreaterThan(land.T);
    expect(done.view.T).toBeCloseTo(land.T, 6);
    expect(done.view.ox).toBeCloseTo(land.ox, 6);
    expect(done.view.oy).toBeCloseTo(land.oy, 6);
    // The whole map inside the rule.
    expect(land.ox).toBeGreaterThanOrEqual(FRAME.x0 - 1e-6);
    expect(land.oy).toBeGreaterThanOrEqual(FRAME.y0 - 1e-6);
    expect(land.ox + land.cols * land.T).toBeLessThanOrEqual(FRAME.x1 + 1e-6);
    expect(land.oy + land.rows * land.T).toBeLessThanOrEqual(FRAME.y1 + 1e-6);
  });

  it("draws each citizen out on the landing where the sim has it, and counts them", () => {
    // A moment with citizens standing out on the landing, fighting or at a den: nobody walks
    // about, so at some ticks every citizen out is mid-step or being winched home, and none can
    // be checked.
    const { probe, citizens, left, top, land } = at(3000);
    if (!land || !probe.landing) throw new Error("no landing");
    const out = probe.landing.citizens.filter((c) => c.outside);
    const [counted, aboard] = probe.corners?.counts ?? [0, 0];
    // Those on the ramp are aboard, as the sim has them, and drawn off the deck. One stepping off
    // the ramp onto the ground is out already.
    expect(out.length).toBe(counted + citizens.filter((c) => c.ramp && c.aboard).length);
    expect(counted + aboard).toBe(citizens.length);
    expect(counted).toBeGreaterThan(0);
    let checked = 0;
    for (const c of citizens) {
      const drawn = out.find((o) => o.key === c.id);
      if (!drawn || c.moving || c.ramp || c.winched || c.kneeling) continue;
      // A shared stance or a mining pose can put the drawn feet off centre within the tile.
      expect(Math.abs(drawn.x - (land.ox + (c.x - left + 0.5) * land.T)), c.name).toBeLessThan(
        land.T / 2,
      );
      expect(Math.abs(drawn.y - (land.oy + (c.y - top + 0.5) * land.T)), c.name).toBeLessThan(
        land.T / 2,
      );
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("walks each citizen down the ramp and back up it with no jump between the deck and the ground", () => {
    // A stride, about one step of a citizen's legs: 0.4 of its height. A walk moves about 1.5 px
    // a sample at the landing's scale; stepping straight from the drawn deck to the ground was
    // 41 to 121 px.
    const STRIDE = 0.4;
    for (const part of ["leaving", "boarding"] as const) {
      const seen = ramp[part];
      expect(seen.crossed.size, part).toBeGreaterThan(5);
      expect(seen.most, `${part}: ${seen.px.toFixed(1)} px`).toBeLessThan(STRIDE);
    }
  });

  it("counts to the march, holds no clock from the march, and counts to lift-off in red at the break", () => {
    const peace = at(3000).probe.corners;
    expect(peace?.to).toBe("march");
    expect(at(3000).words.has("to the march")).toBe(true);
    expect(at(3000).words.has("march")).toBe(false);
    // The march at 9:30 on the cycle's clock; this is 5:00.
    expect(peace?.left).toBeCloseTo(270, 6);
    expect(peace?.late).toBe(false);
    expect(at(5800).probe.corners?.to).toBeNull();
    expect(at(5800).words.has("to the march")).toBe(false);
    expect(at(5800).words.has("march")).toBe(false);
    const breaking = at(7020).probe.corners;
    expect(breaking?.to).toBe("lift-off");
    expect(at(7020).words.has("to lift-off")).toBe(true);
    expect(breaking?.late).toBe(true);
    // The shield breaks at 11:37 here and lift-off is 30 seconds on.
    expect(breaking?.left).toBeCloseTo(25, 6);
    const land = at(7020).land;
    const head = `${land?.size} ${land?.levels[0]}–${land?.levels[1]}`;
    expect(breaking?.head).toBe(head);
    expect(at(7020).words.has(head)).toBe(true);
  });

  it("closes on the deck in four seconds from lift-off, with the next landing ahead", () => {
    expect(at(7270).probe.shot).toBe("leaving");
    const closing = at(7290).probe;
    expect(closing.shot).toBe("leaving");
    // The landing it is leaving is the one it stood on.
    expect(at(7290).land).toBe(at(7020).land);
    expect(closing.view.T).toBeGreaterThan(at(7290).land?.T ?? Number.POSITIVE_INFINITY);
    expect(closing.view.T).toBeLessThan(TRANSIT_TILE);
    const after = at(7310).probe;
    expect(after.shot).toBe("transit");
    expect(after.view.T).toBe(TRANSIT_TILE);
    expect(after.corners?.to).toBe("landing");
    // The next cycle begins at 13:00, after lift-off at 12:07, and its legs
    // plant three minutes after that.
    expect(after.corners?.left).toBeCloseTo(229, 6);
  });

  it("draws ordinary crew names at full ink after lift-off and at the transit handoff", () => {
    expect(at(7308).probe.shot).toBe("leaving");
    expect(at(7310).probe.shot).toBe("transit");
    for (const tick of [7308, 7310] as const) {
      const { probe, nameInk, citizens } = at(tick);
      const crew = new Set(citizens.map((citizen) => citizen.name));
      const visible = probe.tags.filter(
        (tag) => crew.has(tag.name) && !tag.called && tagSeen(tag) > 0.99,
      );
      expect(visible.length).toBeGreaterThan(0);
      for (const tag of visible)
        expect(nameInk.get(tag.name), `${tag.name} at tick ${tick}`).toBeCloseTo(1, 2);
    }
  });

  it("holds the last march framing through siege and break until lift-off", () => {
    const march = at(SIEGE - 1).probe.view;
    expect(march.T).toBeGreaterThan(at(5800).probe.view.T);
    for (const tick of [SIEGE, SIEGE + 10, 7020, 7270]) {
      expect(at(tick).probe.view, `tick ${tick}`).toEqual(march);
    }
  });

  it("draws a new map object for the next landing, and the same one for the same landing", () => {
    expect(at(9610).probe.shot).toBe("reveal");
    const first = at(1880).land;
    const second = at(9610).land;
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(second).not.toBe(first);
    expect(at(3000).land).toBe(first);
    // Each landing the sim makes is drawn from one object, made once.
    const sim = landingFor(1, { seed: 7, size: "medium", biome: "meadow", level: 1 });
    expect(siteLanding(sim)).toBe(siteLanding(sim));
  });

  it("draws every monster on the landing where it stands, each swarm's fodder among them", () => {
    for (const tick of [1880, 3000] as const) {
      const { drawn, monsters, swarms } = at(tick);
      expect(swarms.length, `swarms at ${tick}`).toBeGreaterThan(0);
      const fodder = monsters.filter((m) => m.kind === "fodder");
      expect(fodder.length, `fodder at ${tick}`).toBeGreaterThan(0);
      for (const m of fodder) expect(swarms, `fodder ${m.id}'s pack`).toContain(m.pack);
      // The whole landing is in frame, so everything on it is drawn.
      expect(monsters.filter((m) => !drawn.has(m.id)).map((m) => m.id)).toEqual([]);
    }
  });

  it("counts the landing's kills as the sim has them, from legs-plant to the break", () => {
    const moments = [1880, 3000, 5800, 7020] as const;
    const counted = moments.map((tick) => at(tick).probe.corners?.counts[2]);
    expect(counted).toEqual(moments.map((tick) => at(tick).kills));
    for (let i = 1; i < counted.length; i++)
      expect(counted[i]).toBeGreaterThanOrEqual(counted[i - 1] as number);
    expect(counted.at(-1)).toBeGreaterThan(0);
  });
});
