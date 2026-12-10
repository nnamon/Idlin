// A landing drawn from the world server's viewer messages: a city set down,
// citizens and wolves fighting on its grass, each tick's message read as the
// viewer reads it and handed to the feed, and frames drawn between them.
import { readFileSync } from "node:fs";
import { Chat, parseCrowd } from "@idlin/chat";
import {
  type Actor,
  type Base,
  type Blow,
  baseOf,
  blowsOf,
  CITIES,
  compileBots,
  createCity,
  createRng,
  fallsOf,
  frontOf,
  type Input,
  kindOf,
  knocksOf,
  LEGS_PLANT,
  landingFor,
  linked,
  MARCH,
  type Message,
  PACK_KINDS,
  readMessage,
  SIGHTING,
  step,
  stepTicks,
  TERRAINS,
  takesOf,
  terrainOf,
  tickMessage,
  viewerMessage,
  type World,
  XP_TABLE,
} from "@idlin/sim";
import { describe, expect, it, vi } from "vitest";
import { familyBase, rollItem } from "../../../sim/src/items.ts";
import { NEIGHBOURS } from "../../../sim/src/map.ts";
import { campMonsters, shippedPrograms, stepWithoutRaid } from "../../../sim/src/testing.ts";
import { restingMonsterLook } from "./beasts.ts";
import { NO_HAUL } from "./citizen-sheet.ts";
import { Draw } from "./draw.ts";
import { expeditionLanding } from "./expeditions.ts";
import type { CitizenNow } from "./feed.ts";
import { lookOf } from "./figure.ts";
import { ACT, ALERT, AWAKE, BRUTE, HOUND, MITE, REST } from "./fray.ts";
import { landingScene, MID_SIZES, momentOf, type Stage } from "./landing.ts";
import * as sheetFigure from "./live-citizen.ts";
import { groundFigure } from "./live-citizen.ts";
import { MessageFeed } from "./message.ts";
import { siteLanding } from "./sitemap.ts";
import { type Corners, type PlacedTag, TAG_STEP, UP } from "./stage.ts";
import type { Face, Surface } from "./surface.ts";
import * as topCity from "./topcity.ts";

const monsters = campMonsters();
const programs = { ...shippedPrograms(), ...monsters.programs };
const NAMES = ["goofguy", "pixelwitch", "mossy_dan", "kraken_main", "Bo7"];

/** A surface that draws nothing and keeps the words lettered on it. */
function recorder(): Surface & { words: Set<string> } {
  const words = new Set<string>();
  return {
    kind: "canvas",
    words,
    vertices: 0,
    begin() {},
    anchor() {},
    poly() {},
    strip() {},
    brush() {},
    hatch() {},
    layer: (_name: string, _key: string, paint: () => void) => paint(),
    keep: (_name: string, _key: readonly number[], draw: () => void) => draw(),
    text(_face: Face, _size: number, s: string) {
      words.add(s);
    },
    paper() {},
    end() {},
    finish() {},
  };
}

/**
 * The first city on its landing, five citizens on a row of grass and a wolf below each, then
 * `ticks` ticks run with each tick's viewer message read back as the page reads it.
 */
function fight(ticks: number, weapon: "blade" | "bow" = "blade") {
  const world = createCity(1, programs, monsters.kinds);
  while (world.tick < 2100) step(world);
  const { atlas } = world;
  const grass = TERRAINS.indexOf("grass");
  const open = (x: number, y: number): boolean => {
    const lx = x - atlas.left;
    const ly = y - atlas.top;
    if (lx < 0 || ly < 0 || lx >= atlas.width || ly >= atlas.height) return false;
    return (
      atlas.terrain[ly * atlas.width + lx] === grass &&
      !world.actors.some((a) => a.x === x && a.y === y)
    );
  };
  // Two rows of grass, nine tiles long and with no laid monster on them, so each
  // citizen has a wolf beside it and room either side.
  let at: [number, number] | null = null;
  for (let y = atlas.top; y < atlas.top + atlas.height && !at; y++)
    for (let x = atlas.left; x < atlas.left + atlas.width && !at; x++) {
      let ok = true;
      for (let k = 0; k < 9 && ok; k++) ok = open(x + k, y) && open(x + k, y + 1);
      if (ok) at = [x, y];
    }
  if (!at) throw new Error("no grass on the landing");
  const [x0, y0] = at;
  const spawns: Input[] = NAMES.flatMap((name, k) => [
    { type: "spawn", name, program: "deckhand", weapon, x: x0 + k * 2, y: y0 },
    { type: "spawn", name: "Wolf", program: "wolf", kind: "wolf", x: x0 + k * 2, y: y0 + 1 },
  ]);
  const feed = new MessageFeed();
  const messages: number[] = [];
  /** When each blow the server sent landed, on the viewer's clock: one a striker a tick. */
  const blows: number[] = [];
  for (let i = 0; i < ticks; i++) {
    const events = step(world, i === 0 ? spawns : []);
    const text = viewerMessage(world, blowsOf(events), knocksOf(events));
    const at = i / 10;
    for (const _ of new Set(blowsOf(events).map((b) => b.by))) blows.push(at);
    feed.take(readMessage(text, null, programs, monsters.kinds), at);
    messages.push(at);
  }
  // The feed places everyone on the landing's own map, whose corner is the ground's top-left tile.
  const centre = [x0 - atlas.left + 4.5, y0 - atlas.top + 1] as const;
  return { world, feed, messages, blows, centre };
}

/**
 * Takes back the blow `actor` started at the wolf beside it on fight's first
 * tick, its marks with it, so a test can set it walking.
 */
function standDown(world: World, actor: Actor): void {
  actor.windup = 0;
  actor.recover = 0;
  world.marks = world.marks.filter((m) => m.by !== actor.id);
}

it("keeps a ramp helper kneeling in the tick message", () => {
  const programs = {
    ...shippedPrograms(),
    ...monsters.programs,
    ...compileBots({
      stay: "otherwise -> wait(100)",
    }),
  };
  const world = createCity(1, programs, monsters.kinds);
  while (world.tick < 2100) step(world);
  const { atlas } = world;
  const ramp = atlas.open.flatMap((open, i) => {
    const x = atlas.left + (i % atlas.width);
    const y = atlas.top + Math.floor(i / atlas.width);
    if (!open || terrainOf(atlas, x, y) !== "ramp") return [];
    return NEIGHBOURS.flatMap(([dx, dy]) => {
      const tx = x + dx;
      const ty = y + dy;
      return linked(atlas, x, y, tx, ty) && terrainOf(atlas, tx, ty) === "grass"
        ? [{ x, y, tx, ty }]
        : [];
    });
  })[0];
  if (!ramp) throw new Error("no ramp linking to clear ground");
  step(world, [
    { type: "spawn", name: "helper", program: "stay", x: ramp.x, y: ramp.y },
    { type: "spawn", name: "fallen", program: "stay", x: ramp.tx, y: ramp.ty },
  ]);
  const helper = world.actors.find((a) => a.name === "helper");
  const fallen = world.actors.find((a) => a.name === "fallen");
  if (!helper || !fallen) throw new Error("could not spawn the rescue pair");
  fallen.hp = 0;
  step(world);
  helper.aid = { target: fallen.id, at: world.tick };
  const feed = new MessageFeed();
  feed.take(readMessage(tickMessage(world, []), null, programs, monsters.kinds), 0);
  expect(feed.citizen(helper.id, 0)).toMatchObject({ body: { act: ACT.kneel, ramp: true } });
});

it("draws a pack monster going under at its footing on the sim's take tick", () => {
  const world = createCity(1, programs, monsters.kinds);
  const cycle = world.cycle;
  if (!cycle) throw new Error("no cycle");
  const land = landingFor(cycle.city, cycle.landing);
  const { taken } = frontOf(land);
  while (world.tick < SIGHTING - 1) step(world);
  const caught = () =>
    world.actors.find((a) => {
      const x = a.x + land.city.x;
      const y = a.y + land.city.y;
      const take = taken[y * land.width + x];
      return a.pack > 0 && kindOf(world, a).rank === "pack" && take === world.tick + 1;
    });
  let hound = caught();
  while (!hound && world.tick < MARCH + 400) {
    step(world);
    hound = caught();
  }
  if (!hound) throw new Error("no pack monster taken by the front");
  const { id, x, y } = hound;
  const footing = { id, kind: HOUND, x: x - world.atlas.left + 0.5, y: y - world.atlas.top + 0.5 };
  const feed = new MessageFeed();
  const message = (): Message =>
    readMessage(viewerMessage(world, []), null, programs, monsters.kinds);
  feed.take(message(), 0);
  expect(feed.monsters(0).some((m) => m.id === id)).toBe(true);
  expect(feed.drowning(0)).toEqual([]);
  step(world);
  const contact = message();
  feed.take(contact, 0.1);
  expect(feed.monsters(0.1).some((m) => m.id === id)).toBe(false);
  expect(feed.drowning(0.1)).toContainEqual(footing);
  expect(feed.drowning(0.19)).toEqual(feed.drowning(0.1));
  expect(feed.drowning(0.2)).toEqual([]);
  expect(feed.kills.some((k) => k.seed === id)).toBe(false);
  step(world);
  feed.take(message(), 0.2);
  expect(feed.drowning(0.2).some((m) => m.id === id)).toBe(false);
});

it("keeps a live bow drawn through wind-up and looses on the first arrow tick", () => {
  const { world, feed } = fight(1, "bow");
  const archer = world.actors.find((a) => a.name === NAMES[0]);
  if (!archer) throw new Error("no archer");
  let sawDraw = false;
  for (let i = 0; i < 60; i++) {
    const at = i / 10;
    if (i > 0) {
      const events = step(world);
      const text = viewerMessage(world, blowsOf(events), knocksOf(events));
      feed.take(readMessage(text, null, programs, monsters.kinds), at);
    }
    if (archer.windup > 0) {
      const citizen = feed.citizen(archer.id, at + 0.099);
      if (!citizen) throw new Error("no archer in the feed");
      expect(world.arrows.some((a) => a.by === archer.id)).toBe(false);
      expect(groundFigure(citizen, NO_HAUL).drawing).toBe("draw");
      sawDraw = true;
    }
    if (world.arrows.some((a) => a.by === archer.id)) {
      const citizen = feed.citizen(archer.id, at);
      if (!citizen) throw new Error("no archer in the feed");
      expect(sawDraw).toBe(true);
      expect(feed.shots.some((s) => s.who === archer.id && s.t0 === at)).toBe(true);
      expect(groundFigure(citizen, NO_HAUL).drawing).toBe("loose");
      return;
    }
  }
  expect.fail("the archer never released an arrow");
});

it("limps for both halves of a live step and stoops until life reaches 30 percent", () => {
  const { world, feed } = fight(1);
  const actor = world.actors.find((a) => a.name === NAMES[0]);
  if (!actor) throw new Error("no citizen");
  standDown(world, actor);
  // Check a citizen above starting life so the cutoff must use its own maximum.
  actor.xp[1] = XP_TABLE[20] as number;
  const life = kindOf(world, actor).hp;
  const citizenAt = (at: number) => {
    const citizen = feed.citizen(actor.id, at);
    if (!citizen) throw new Error("no citizen in the feed");
    return citizen;
  };
  const drawingAt = (at: number) => {
    feed.take(readMessage(viewerMessage(world, []), null, programs, monsters.kinds), at);
    return groundFigure(citizenAt(at), NO_HAUL).drawing;
  };

  actor.hp = life * 0.3 - 1;
  const length = stepTicks(world, actor);
  actor.fromX = actor.x + 1;
  actor.moveTicksLeft = length;
  expect(drawingAt(0)).toBe("limpContact");
  const start = citizenAt(0).body.x;
  expect(citizenAt(0.05).body.x).toBeCloseTo(start - 0.5 / length, 8);
  actor.moveTicksLeft = Math.floor(length / 2);
  expect(drawingAt(0.1)).toBe("limpPassing");
  expect(citizenAt(0.15).body.x).toBeCloseTo(
    start - (length - actor.moveTicksLeft + 0.5) / length,
    8,
  );
  actor.moveTicksLeft = 0;
  actor.fromX = actor.x;
  expect(drawingAt(0.2)).toBe("stoop");
  actor.hp += 1;
  expect(drawingAt(0.3)).toBe("stand");
  actor.fromX = actor.x + 1;
  actor.moveTicksLeft = length;
  expect(drawingAt(0.4)).toMatch(/^walk/);
});

it("keeps a chilled limp moving forward when chill expires mid-step", () => {
  const { world, feed } = fight(1);
  const actor = world.actors.find((a) => a.name === NAMES[0]);
  if (!actor) throw new Error("no citizen");
  standDown(world, actor);
  Object.assign(actor, { hp: 8, fromX: actor.x + 1 });
  actor.haul = (["add", "acid", "salvage"] as const).map((kind) => ({
    kind,
    count: 1,
    owner: actor.id,
    item: null,
  }));
  actor.status.chill = 4;
  actor.moveTicksLeft = stepTicks(world, actor);
  expect(actor.moveTicksLeft).toBe(7);
  const send = (at: number) =>
    feed.take(readMessage(viewerMessage(world, []), null, programs, monsters.kinds), at);
  const citizenAt = (at: number) => {
    const citizen = feed.citizen(actor.id, at);
    if (!citizen) throw new Error("no citizen in the feed");
    return citizen;
  };

  send(0);
  const start = citizenAt(0).body.x;
  for (let tick = 1; tick <= 3; tick++) {
    world.tick++;
    actor.moveTicksLeft--;
    actor.status.chill--;
    send(tick / 10);
  }
  const chilled = citizenAt(0.375);
  expect(groundFigure(chilled, NO_HAUL).drawing).toBe("limpPassing");

  world.tick++;
  actor.moveTicksLeft--;
  actor.status.chill = 0;
  expect(stepTicks(world, actor)).toBe(5);
  send(0.4);
  const thawed = citizenAt(0.4);
  expect(groundFigure(thawed, NO_HAUL).drawing).toBe("limpPassing");
  expect(thawed.body.x).toBeLessThan(chilled.body.x);
  expect(thawed.body.x).toBeCloseTo(start - 4 / 7, 8);
});

it("keeps the drawn distance when a hit starts a limp mid-step", () => {
  const { world, feed } = fight(1);
  const actor = world.actors.find((a) => a.name === NAMES[0]);
  const wolf = world.actors.find((a) => a.kind === "wolf");
  if (!actor || !wolf) throw new Error("no citizen or wolf");
  standDown(world, actor);
  Object.assign(actor, { hp: 16, fromX: actor.x + 1 });
  actor.moveTicksLeft = stepTicks(world, actor);
  expect(actor.moveTicksLeft).toBe(4);
  const citizenAt = (at: number) => {
    const citizen = feed.citizen(actor.id, at);
    if (!citizen) throw new Error("no citizen in the feed");
    return citizen;
  };
  feed.take(readMessage(viewerMessage(world, []), null, programs, monsters.kinds), 0);
  const start = citizenAt(0).body.x;
  const before = citizenAt(0.09);
  expect(before.body.x).toBeCloseTo(start - 0.225, 8);

  world.tick++;
  actor.moveTicksLeft--;
  actor.hp = 14;
  const hit: Blow = { by: wolf.id, target: actor.id, amount: 2, crit: false, type: "physical" };
  feed.take(readMessage(viewerMessage(world, [hit]), null, programs, monsters.kinds), 0.1);
  const hurt = citizenAt(0.1);
  expect(groundFigure(hurt, NO_HAUL).drawing).toBe("limpContact");
  expect(hurt.body.x).toBeLessThan(before.body.x);
  expect(hurt.body.x).toBeCloseTo(start - 0.25, 8);
});

it("updates a citizen's coat and weapon drawing when its kit changes at the same level", () => {
  const { world, feed } = fight(1);
  const actor = world.actors.find((a) => a.name === NAMES[0]);
  if (!actor) throw new Error("no citizen");
  actor.xp[0] = XP_TABLE[23] as number;
  actor.xp[1] = XP_TABLE[23] as number;
  const rng = createRng(1);
  const kitAt = (at: number) => {
    feed.take(readMessage(viewerMessage(world, []), null, programs, monsters.kinds), at);
    const citizen = feed.citizen(actor.id, at);
    if (!citizen) throw new Error("no citizen in the feed");
    return groundFigure(citizen, NO_HAUL).kit;
  };

  expect(kitAt(0)).toEqual({ family: "blade", head: 1, coat: 0, base: 0 });
  actor.equipped.coat = rollItem(rng, baseOf("padded_coat") as Base, 20, "magic");
  actor.equipped.weapon = rollItem(rng, familyBase("blade", 45), 45, "rare");
  expect(kitAt(0.1)).toEqual({ family: "blade", head: 1, coat: 2, base: 2 });
  actor.equipped.coat = null;
  actor.equipped.weapon = null;
  expect(kitAt(0.2)).toEqual({ family: "blade", head: 1, coat: 0, base: 0 });
});

/** A live landing over the feed: the lookdev's map, the camera on the fight. */
function liveStage(
  feed: MessageFeed,
  centre: readonly [number, number],
  L: Stage["land"] = expeditionLanding(),
): Stage {
  const corners: Corners = {
    left: 600,
    to: "lift-off",
    gone: 0.3,
    horn: 0.8,
    late: false,
    head: "Medium 23-68",
    lines: [],
    log: null,
    counts: [5, 0, 0, 0],
  };
  return {
    land: L,
    feed,
    live: true,
    seconds: Number.POSITIVE_INFINITY,
    sizes: MID_SIZES,
    view: () => ({ T: L.T, ox: 960 - centre[0] * L.T, oy: 540 - centre[1] * L.T }),
    city: () => ({
      gait: 0,
      walk: 0,
      settle: 1,
      ramp: 1,
      rampSide: L.rampSide,
      detail: 0,
      size: MID_SIZES.citizen,
      crew: [],
      lantern: 0,
    }),
    black: () => null,
    corners: () => corners,
  };
}

describe("a live far-ramp crossing", () => {
  function crossing(crew: topCity.Crew[] = []) {
    const feed = new MessageFeed();
    const stage = liveStage(feed, [0, 0]);
    const { ox, oy, T } = stage.view(0);
    const city = { ...stage.city(0), crew, rampSide: -1 as const };
    const placed = {
      ...city,
      ox: ox + stage.land.city.x * T,
      oy: oy + stage.land.city.y * T,
      T,
      t: 0,
    };
    const lamp = topCity.mastLantern(placed);
    const scene = landingScene({ ...stage, city: () => city, size: () => 40 });
    const walker = (id: number, dx: number, dy: number, since = 0.7): CitizenNow => ({
      id,
      look: lookOf(id),
      weapon: "blade",
      chest: false,
      body: {
        x: (lamp.x + dx - ox) / T,
        y: (lamp.y + dy - oy) / T + 0.5 * UP,
        z: 0.5,
        ramp: true,
        face: 1,
        act: ACT.walk,
        since,
        ink: 1,
        wake: 2,
      },
    });
    return { feed, scene, walker, lamp, placed };
  }

  it("keeps a first ramp step readable over the heads still aboard", () => {
    const member = {
      look: { ...lookOf(10), sheetKit: { family: "blade", head: 0, coat: 0, base: 0 } },
      station: { x: 4, y: -2.5, z: 0, act: "idle", face: 1, range: 0 },
    } satisfies topCity.Crew;
    const { feed, scene, walker, lamp, placed } = crossing([member]);
    const [head] = topCity.crewDrawings(placed);
    if (!head) throw new Error("the fixture has no deck head");
    const leaver = walker(21, head.x - lamp.x, head.y - lamp.y);
    const citizens = vi.spyOn(feed, "citizens").mockReturnValue([leaver]);
    const paint = vi.spyOn(sheetFigure, "drawLiveCitizen");
    try {
      scene.draw(new Draw(recorder()), 0);
      const aboard = paint.mock.calls.findLastIndex(([, look]) => look.id === member.look.id);
      const step = paint.mock.calls.findLastIndex(([, look]) => look.id === leaver.id);
      expect(aboard).toBeGreaterThanOrEqual(0);
      expect(step).toBeGreaterThan(aboard);
      expect(paint.mock.calls[step]?.slice(3, 6)).toEqual([head.x, head.y, 40]);
    } finally {
      paint.mockRestore();
      citizens.mockRestore();
    }
  });

  it("paints a nearer walker who clears the fitting after the farther outline", () => {
    const { feed, scene, walker } = crossing();
    const far = walker(21, -8, 17);
    const near = walker(42, -21, 40);
    const citizens = vi.spyOn(feed, "citizens").mockReturnValue([near, far]);
    const paint = vi.spyOn(sheetFigure, "drawLiveCitizen");
    try {
      scene.draw(new Draw(recorder()), 0);
      const bodies = paint.mock.calls.map(([, look, , , , , cover]) => [look.id, !!cover]);
      expect(bodies).toEqual([
        [far.id, false],
        [far.id, true],
        [near.id, false],
      ]);
    } finally {
      paint.mockRestore();
      citizens.mockRestore();
    }
  });

  it("keeps a grazing walk solid through the contact pose and outlines a covered step", () => {
    const { feed, scene, walker } = crossing();
    const citizens = vi.spyOn(feed, "citizens");
    const paint = vi.spyOn(sheetFigure, "drawLiveCitizen");
    try {
      const frames = [
        { dx: -17.5, dy: 19.4, since: 0.6, drawing: "walkUp", covered: false },
        { dx: -17.5, dy: 16.1, since: 0.7, drawing: "walkContact", covered: false },
        { dx: -17.5, dy: 12.9, since: 0.8, drawing: "walkDown", covered: false },
        { dx: -8, dy: 10, since: 0.9, drawing: "walkDown", covered: true },
      ];
      for (const [i, frame] of frames.entries()) {
        citizens.mockReturnValue([walker(21, frame.dx, frame.dy, frame.since)]);
        paint.mockClear();
        scene.draw(new Draw(recorder()), i / 10);
        expect(paint.mock.calls.at(-1)?.[2].drawing).toBe(frame.drawing);
        expect(
          paint.mock.calls.some(([, , , , , , cover]) => cover),
          frame.drawing,
        ).toBe(frame.covered);
      }
    } finally {
      paint.mockRestore();
      citizens.mockRestore();
    }
  });

  it("paints the exposed coat in colour when a boot brushes the lantern cap", () => {
    const { feed, scene, walker } = crossing();
    const gold = walker(21, 0, -4);
    const citizens = vi.spyOn(feed, "citizens").mockReturnValue([gold]);
    const paint = vi.spyOn(sheetFigure, "drawLiveCitizen");
    try {
      scene.draw(new Draw(recorder()), 0);
      const bodies = paint.mock.calls.map(([, look, , , , , cover]) => [look.id, !!cover]);
      expect(bodies).toEqual([[gold.id, false]]);
    } finally {
      paint.mockRestore();
      citizens.mockRestore();
    }
  });

  it("paints a citizen on the winch line once in a live far-ramp scene", () => {
    const { feed, scene, walker } = crossing();
    const out = walker(21, 0, -4);
    const { ramp: _ramp, ...ground } = out.body;
    const hauled: CitizenNow = {
      ...out,
      body: { ...ground, act: ACT.down },
      line: { x: -1, y: -4, done: 0 },
    };
    const citizens = vi.spyOn(feed, "citizens").mockReturnValue([hauled]);
    const paint = vi.spyOn(sheetFigure, "drawLiveCitizen");
    try {
      scene.draw(new Draw(recorder()), 0);
      expect(paint.mock.calls.map(([, look]) => look.id)).toEqual([hauled.id]);
    } finally {
      paint.mockRestore();
      citizens.mockRestore();
    }
  });
});

describe("a landing drawn from the server's messages", () => {
  it("gives two bundles on the same tile room for both sacks and both names", () => {
    const feed = new MessageFeed();
    const tile = { x: 30.5, y: 30.5 };
    const haul = { fill: 2 as const, pennants: [2] };
    feed.bundles = [
      { id: 7, ...tile, look: { ...lookOf(7), name: "left_sack" }, haul },
      { id: 8, ...tile, look: { ...lookOf(8), name: "right_sack" }, haul },
    ];
    const stage = liveStage(feed, [30.5, 30.5]);
    const den = stage.land.pockets.find((pocket) => pocket.kind === "den");
    if (!den) throw new Error("expected a den in the landing");
    stage.land = { ...stage.land, pockets: [{ ...den, x: tile.x, y: tile.y - 0.65 }] };
    const { f, bundles, denLabels } = momentOf(stage, 0);
    const [left, right] = bundles;
    if (!left || !right) throw new Error("expected both bundles in the frame");
    expect(left.box[2]).toBeLessThan(right.box[0]);
    expect((left.x + right.x) / 2).toBe(f.sx(tile.x));
    expect(left.y).toBe(f.sy(tile.y));
    expect(right.y).toBe(left.y);
    expect(denLabels[0]?.box[1]).toBeGreaterThan(Math.max(left.box[3], right.box[3]));
    expect(feed.bundles.map(({ x, y }) => ({ x, y }))).toEqual([tile, tile]);
    const scene = landingScene(stage);
    scene.draw(new Draw(recorder()), 0);
    const tags = scene.probe(0).tags.filter((tag) => tag.key < 0);
    expect(tags).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: -7, x: left.x, name: "left_sack" }),
        expect.objectContaining({ key: -8, x: right.x, name: "right_sack" }),
      ]),
    );
  });

  it("paints fighters sharing a ramp step by footing in either feed order", () => {
    const feed = new MessageFeed();
    const stage = liveStage(feed, [0, 0]);
    const x = Math.floor(stage.land.city.x) + 5.5;
    const y = Math.floor(stage.land.city.y) + 3.5;
    const fighter = (id: number, x: number, y: number, z: number): CitizenNow => ({
      id,
      look: lookOf(id),
      weapon: "blade",
      chest: false,
      body: { x, y, z, ramp: true, face: 1, act: ACT.walk, since: 0, ink: 1, wake: 2 },
    });
    const citizens = vi.spyOn(feed, "citizens");
    const paint = vi.spyOn(sheetFigure, "drawLiveCitizen");
    try {
      // The shared-tile spread puts citizen 3 higher in the picture even when its footing
      // is nearer. At an exact tie, citizen 6 goes last because it has the higher ID.
      const far = fighter(6, x, y, 0.5);
      const cases = [
        { near: fighter(3, x, y + 0.01, 0.5), expected: [6, 3] },
        { near: fighter(3, x + 0.01, y, 0.49), expected: [6, 3] },
        { near: fighter(3, x, y, 0.5), expected: [3, 6] },
      ];
      for (const { near, expected } of cases) {
        const pair = [far, near];
        for (const order of [pair, [...pair].reverse()]) {
          citizens.mockReturnValue(order);
          paint.mockClear();
          landingScene(stage).draw(new Draw(recorder()), 0);
          const bodies = paint.mock.calls.filter(([, , , , , , cover]) => !cover);
          expect(bodies.map(([, look]) => look.id)).toEqual(expected);
          const footY = (id: number) => bodies.find(([, look]) => look.id === id)?.[4] ?? NaN;
          expect(footY(6)).toBeGreaterThan(footY(3));
        }
      }
    } finally {
      paint.mockRestore();
      citizens.mockRestore();
    }
  });

  it("paints a near-ramp fighter over the hull and a far-ramp fighter behind it", () => {
    const feed = new MessageFeed();
    const stage = liveStage(feed, [0, 0]);
    const city = stage.city(0);
    const citizens = vi.spyOn(feed, "citizens");
    const paint = vi.spyOn(sheetFigure, "drawLiveCitizen");
    const hull = vi.spyOn(topCity, "drawTopCity");
    try {
      for (const side of [1, -1] as const) {
        citizens.mockReturnValue([
          {
            id: 3,
            look: lookOf(3),
            weapon: "blade",
            chest: false,
            body: {
              x: stage.land.city.x + 0.5,
              y: stage.land.city.y + side * 3,
              z: 0.88,
              ramp: true,
              face: 1,
              act: ACT.walk,
              since: 0,
              ink: 1,
              wake: 2,
            },
          },
        ]);
        paint.mockClear();
        hull.mockClear();
        landingScene({ ...stage, city: () => ({ ...city, rampSide: side }) }).draw(
          new Draw(recorder()),
          0,
        );
        const body = paint.mock.calls.findIndex(([, , , , , , cover]) => !cover);
        const bodyOrder = paint.mock.invocationCallOrder[body] ?? NaN;
        const hullOrder = hull.mock.invocationCallOrder[0] ?? NaN;
        expect(Math.sign(bodyOrder - hullOrder)).toBe(side);
      }
    } finally {
      hull.mockRestore();
      paint.mockRestore();
      citizens.mockRestore();
    }
  });
  it("keeps fighter order at touchdown on a shared tile until the simulated footings cross", () => {
    // Seed 1's ramp comes down on the east: the walker steps east off its foot
    // onto the tile where the other stands, then walks north past it.
    const { world } = fight(1);
    const cycle = world.cycle;
    const [first, second] = world.actors.filter((a) => a.kind === "adventurer");
    if (!cycle || !first || !second) throw new Error("no city or fighters");
    const sim = landingFor(cycle.city, cycle.landing);
    expect(sim.rampSide).toBe("east");
    const land = siteLanding(sim);
    const x = world.atlas.left + sim.ramp.x + 1;
    const y = world.atlas.top + sim.ramp.y;
    const onGround = { x, y, fromX: x, fromY: y, moveTicksLeft: 0, windup: 0, recover: 0 };
    const walker = { ...first, ...onGround, id: 10, fromX: x - 1, moveTicksLeft: 1 };
    const standing = { ...second, ...onGround, id: 5 };

    const feed = new MessageFeed();
    feed.deckSpot = () => [land.ramp[0], land.city.y - 2, 2.64];
    const scene = landingScene(liveStage(feed, land.ramp, land));
    const paint = vi.spyOn(sheetFigure, "drawLiveCitizen");
    const send = (at: number) => {
      world.tick++;
      const message = readMessage(viewerMessage(world, []), null, programs, monsters.kinds);
      message.world.actors = [{ ...walker }, { ...standing }];
      feed.take(message, at);
    };
    const orderAt = (at: number) => {
      paint.mockClear();
      scene.draw(new Draw(recorder()), at);
      return paint.mock.calls.filter(([, , , , , , cover]) => !cover).map(([, look]) => look.id);
    };
    try {
      send(0);
      const before = 0.099;
      expect(feed.citizen(walker.id, before)?.body.ramp).toBe(true);
      const approaching = orderAt(before);

      walker.moveTicksLeft = 0;
      send(0.1);
      expect(feed.citizen(walker.id, 0.1)?.body).toMatchObject({
        x: land.ramp[0] + 1,
        y: land.ramp[1],
        z: 0,
      });
      expect(feed.citizen(walker.id, 0.1)?.body.ramp).toBeUndefined();
      expect(orderAt(0.1)).toEqual(approaching);
      expect(approaching).toEqual([5, 10]);

      walker.fromX = x;
      walker.fromY = y;
      walker.y = y - 1;
      walker.moveTicksLeft = stepTicks(world, walker);
      send(0.2);
      expect(orderAt(0.25)).toEqual([10, 5]);
    } finally {
      paint.mockRestore();
    }
  });

  it("keys everyone by actor id, letters each by its chat username, and draws the blows", () => {
    const { world, feed, messages, centre } = fight(60);
    const citizens = world.actors.filter((a) => a.kind === "adventurer");
    expect(citizens.map((a) => a.name).sort()).toEqual([...NAMES].sort());
    const t = messages.at(-1) as number;
    expect(feed.citizens(t).map((c) => c.id)).toEqual(citizens.map((a) => a.id));
    expect(feed.citizens(t).map((c) => c.look.name)).toEqual(citizens.map((a) => a.name));
    // The monsters, the landing's laid ones and the wolves, under their own ids.
    const monsters = world.actors.filter((a) => a.kind !== "adventurer").map((a) => a.id);
    const wolves = world.actors.filter((a) => a.kind === "wolf").map((a) => a.id);
    expect(feed.monsters(t).map((m) => m.id)).toEqual(monsters);
    expect(wolves.length).toBeGreaterThan(0);
    for (const id of wolves) expect(monsters).toContain(id);
    // Six seconds of fighting gives blows, and each hit is where its target stood.
    expect(feed.hits.length).toBeGreaterThan(10);
    // The messages carry who has dealt what to each monster struck (for its kill's experience);
    // the feed reads them and draws nothing from it.
    expect(feed.latest?.actors.some((a) => a.dealt.length > 0)).toBe(true);

    const scene = landingScene(liveStage(feed, centre));
    const surface = recorder();
    let numbers = 0;
    let frames = 0;
    for (const at of messages)
      for (let k = 0; k < 6; k++) {
        const d = new Draw(surface);
        scene.draw(d, at + k / 60);
        numbers += scene.probe(at + k / 60).numbers.length;
        frames++;
      }
    expect(frames).toBe(360);
    for (const name of NAMES) expect(surface.words.has(name), name).toBe(true);
    expect(numbers).toBeGreaterThan(0);
  });

  it("lays tags out frame by frame by citizen id, each moving no more than a step a frame", () => {
    const { feed, messages, centre } = fight(40);
    const scene = landingScene(liveStage(feed, centre));
    const ids = new Set(feed.citizens(messages.at(-1) as number).map((c) => c.id));
    let last = new Map<number, PlacedTag>();
    let pairs = 0;
    for (const at of messages)
      for (let k = 0; k < 6; k++) {
        const t = at + k / 60;
        scene.draw(new Draw(recorder()), t);
        const tags = scene.probe(t).tags;
        const now = new Map(tags.map((tag) => [tag.key, tag]));
        for (const tag of tags) {
          expect(ids.has(tag.key), `tag ${tag.key}`).toBe(true);
          const was = last.get(tag.key);
          if (!was) continue;
          // Against its owner: a tag keeps its place, or slides to a new one a step at a time.
          const moved = Math.hypot(
            tag.cx - tag.x - (was.cx - was.x),
            tag.base - tag.y - (was.base - was.y),
          );
          expect(moved, `tag ${tag.key} at ${t.toFixed(3)} s`).toBeLessThanOrEqual(TAG_STEP + 1e-6);
          pairs++;
        }
        last = now;
      }
    expect(pairs).toBeGreaterThan(500);
  });

  it("sets one number for a blow that strikes three bodies, their damage added up", () => {
    const { world, centre } = fight(1);
    const citizen = world.actors.find((a) => a.name === "goofguy");
    const wolves = world.actors.filter((a) => a.kind === "wolf").slice(0, 3);
    if (!citizen) throw new Error("no goofguy");
    expect(wolves.length).toBe(3);
    const amounts = [7, 9, 11];
    const blows: Blow[] = wolves.map((w, k) => ({
      by: citizen.id,
      target: w.id,
      amount: amounts[k] as number,
      crit: false,
      type: "physical",
    }));
    const feed = new MessageFeed();
    feed.take(readMessage(viewerMessage(world, blows), null, programs, monsters.kinds), 0);
    expect(feed.hits.map((h) => h.value)).toEqual([27]);
    expect(feed.blows.map((b) => [b.who, b.hits, b.value])).toEqual([[citizen.id, 3, 27]]);
    // Wolves are all one rank, so it goes over the first struck.
    const first = wolves[0] as (typeof wolves)[number];
    expect(feed.hits[0]?.ax).toBe(first.x - world.atlas.left + 0.5);
    expect(feed.hits[0]?.ay).toBe(first.y - world.atlas.top + 0.5);

    const scene = landingScene(liveStage(feed, centre));
    const values = new Set<number>();
    for (let k = 0; k < 30; k++) {
      scene.draw(new Draw(recorder()), k / 60);
      for (const n of scene.probe(k / 60).numbers) values.add(n.value);
    }
    expect([...values]).toEqual([27]);
  });

  // #577: goofguy strikes the same wolf twice, half a second apart. The first number has risen and
  // is going when the second lands where it wants to, so the first gives way and the second is
  // shown where it starts, over the wolf.
  it("has a striker's last number give way to its next where that one wants to be", () => {
    const { world, centre } = fight(1);
    const citizen = world.actors.find((a) => a.name === "goofguy");
    const wolf = world.actors.find((a) => a.kind === "wolf");
    if (!citizen || !wolf) throw new Error("no goofguy or wolf");
    // Neither stoops into a wind-up under the numbers.
    standDown(world, citizen);
    standDown(world, wolf);
    const blow = (amount: number): Blow[] => [
      { by: citizen.id, target: wolf.id, amount, crit: false, type: "physical" },
    ];
    const feed = new MessageFeed();
    const scene = landingScene(liveStage(feed, centre));
    const seen: { t: number; values: number[]; y: number[] }[] = [];
    for (let k = 0; k <= 60; k++) {
      const t = k / 60;
      if (k % 6 === 0) {
        const tick = k / 6;
        const blows = tick === 0 ? blow(14) : tick === 5 ? blow(15) : [];
        feed.take(readMessage(viewerMessage(world, blows), null, programs, monsters.kinds), t);
      }
      scene.draw(new Draw(recorder()), t);
      const nums = scene.probe(t).numbers;
      seen.push({ t, values: nums.map((n) => n.value), y: nums.map((n) => n.y) });
    }
    const at = (t: number) => seen.find((s) => Math.abs(s.t - t) < 1e-9) as (typeof seen)[number];
    // The first is up until the second lands.
    expect(at(0.4).values).toEqual([14]);
    // From then on only the second is, from where the first started.
    for (const s of seen.filter((q) => q.t >= 0.5 && q.t < 1.1)) expect(s.values).toEqual([15]);
    expect(at(0.5).y[0]).toBeCloseTo(at(0).y[0] as number, 0);
  });

  it("forgets what is past seeing, so a long stream keeps a few seconds of it", () => {
    const { feed, messages, blows } = fight(260);
    const t = messages.at(-1) as number;
    expect(t).toBeGreaterThan(25);
    // Blows landed early on that are gone now, and every one since is still there.
    const early = blows.filter((at) => at < t - 17).length;
    expect(early).toBeGreaterThan(5);
    expect(feed.hits.length).toBe(blows.length - early);
    for (const h of feed.hits) expect(h.t).toBeGreaterThanOrEqual(t - 17);
    for (const b of feed.blows) expect(b.contact).toBeGreaterThanOrEqual(t - 17);
    for (const k of feed.kills) expect(k.t).toBeGreaterThanOrEqual(t - 17);
  });
});

describe("what the feed says besides the fight", () => {
  it("places everyone on the ground's own map, its top-left tile's corner at 0, 0", () => {
    const { world, feed, messages } = fight(20);
    const t = messages.at(-1) as number;
    const { atlas } = world;
    expect(atlas.left).toBeLessThan(0);
    let checked = 0;
    for (const a of world.actors) {
      if (a.moveTicksLeft > 0) continue;
      const body =
        a.kind === "adventurer"
          ? feed.citizen(a.id, t)?.body
          : feed.monsters(t).find((m) => m.id === a.id)?.body;
      expect(body?.x).toBe(a.x - atlas.left + 0.5);
      expect(body?.y).toBe(a.y - atlas.top + 0.5);
      checked++;
    }
    expect(checked).toBeGreaterThan(3);
    // Kills are counted from when the city set down; the fight began on the landing.
    expect(feed.counts()[2]).toBeGreaterThanOrEqual(feed.kills.length);
  });

  it("says who is aboard and where on the deck, and the counts", () => {
    const world = createCity(1, programs, monsters.kinds);
    const joins: Input[] = ["goofguy", "pixelwitch", "mossy_dan"].map((name, k) => ({
      type: "join",
      account: String(k + 1),
      name,
      role: "viewer",
    }));
    step(world, joins);
    for (let i = 0; i < 30; i++) step(world);
    const feed = new MessageFeed();
    feed.take(readMessage(viewerMessage(world, []), null, programs, monsters.kinds), 3);
    const aboard = feed.aboard(3);
    expect(aboard.map((a) => a.look.name).sort()).toEqual(["goofguy", "mossy_dan", "pixelwitch"]);
    for (const a of aboard) {
      const actor = world.actors.find((w) => w.id === a.id);
      if (actor && actor.moveTicksLeft === 0) expect([a.x, a.y]).toEqual([actor.x, actor.y]);
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.x).toBeLessThan(CITIES[1].hull[0]);
      expect(a.y).toBeGreaterThanOrEqual(0);
      expect(a.y).toBeLessThan(CITIES[1].hull[1]);
      expect(a.resting).toBe(false);
    }
    expect(feed.counts()).toEqual([0, 3, 0, 0]);
    expect(feed.citizens(3).every((c) => c.body.act === ACT.aboard)).toBe(true);
  });

  it("logs a citizen struck down, and holds each line two seconds before the next", () => {
    const world = createCity(1, programs, monsters.kinds);
    step(world, [
      { type: "join", account: "1", name: "goofguy", role: "viewer" },
      { type: "join", account: "2", name: "pixelwitch", role: "viewer" },
    ]);
    const feed = new MessageFeed();
    const next = (at: number, downed: number | null): void => {
      step(world);
      const message = readMessage(viewerMessage(world, []), null, programs, monsters.kinds);
      // A down as the sim records one: the citizen's count of downs goes up.
      if (downed !== null) {
        const actor = message.world.actors[downed];
        if (actor) actor.deaths++;
      }
      feed.take(message, at);
    };
    next(0, null);
    expect(feed.log).toBeNull();
    next(0.1, 0);
    expect(feed.log?.who).toBe("goofguy");
    expect(feed.log?.what).toBe("down");
    next(1.0, 1);
    expect(feed.log?.who).toBe("goofguy");
    next(1.5, null);
    expect(feed.log?.who).toBe("goofguy");
    next(2.2, null);
    expect(feed.log?.who).toBe("pixelwitch");
  });
});

describe("how awake each monster is drawn, and its pack", () => {
  /** The first city set down with three citizens aboard, its ramp not down yet. */
  function setDown() {
    const world = createCity(1, programs, monsters.kinds);
    step(
      world,
      ["goofguy", "pixelwitch", "mossy_dan"].map((name, k) => ({
        type: "join",
        account: String(k + 1),
        name,
        role: "viewer",
      })),
    );
    while (world.tick < LEGS_PLANT + 50) step(world);
    const feed = new MessageFeed();
    /** One tick on, read as the page reads it, with `edit` made to what the server sent. */
    const next = (edit: (m: Message) => Message = (m) => m): number => {
      step(world);
      const message = edit(readMessage(viewerMessage(world, []), null, programs, monsters.kinds));
      const at = world.tick / 10;
      feed.take(message, at);
      return at;
    };
    return { world, feed, next };
  }

  it("gives neighbouring brutes different sleeping drawings and holds them through a fight", () => {
    const { world, feed, next } = setDown();
    const x = world.atlas.left + 5;
    const y = world.atlas.top + 5;
    const ids = world.actors
      .filter((a) => a.kind === "fodder")
      .slice(0, 2)
      .map((a) => a.id);
    const onlyPair = (m: Message): Message => {
      m.world.actors = m.world.actors.filter((a) => ids.includes(a.id));
      for (const [i, a] of m.world.actors.entries())
        Object.assign(a, {
          kind: "brute",
          x: x + 2 * i,
          y,
          fromX: x + 2 * i,
          fromY: y,
          moveTicksLeft: 0,
        });
      return m;
    };
    const t = next(onlyPair);
    const [left, right] = feed.monsters(t);
    expect(left?.body.wake).toBe(REST);
    expect(right?.body.wake).toBe(REST);
    expect(left?.restingLook?.pose).toBeDefined();
    expect(left?.restingLook?.pose).not.toBe(right?.restingLook?.pose);
    expect(left?.restingLook?.face).not.toBe(right?.restingLook?.face);

    const later = next((m) => {
      onlyPair(m);
      const b = m.world.actors[1];
      if (b) Object.assign(b, { x: x + 10, fromX: x + 10, windup: 2 });
      m.world.actors.reverse();
      return m;
    });
    expect(feed.monsters(later).find((a) => a.id === right?.id)?.body.act).toBe(ACT.coil);
    const resting = feed.monsters(later + 0.05).find((a) => a.id === left?.id);
    expect(resting?.restingLook).toEqual(left?.restingLook);
    expect([resting?.body.x, resting?.body.y]).toEqual([left?.body.x, left?.body.y]);
    expect(feed.monsters(later).find((a) => a.id === right?.id)?.restingLook).toEqual(
      right?.restingLook,
    );
  });

  it("keeps the sleeping brute still on approach and keeps the pair distinct at tick 3081", () => {
    const crowd = readFileSync(
      new URL("../../../../content/chat/crowd-15.txt", import.meta.url),
      "utf8",
    );
    const world = createCity(1, programs, monsters.kinds);
    const chat = new Chat({ crowd: parseCrowd(crowd), start: world.tick });
    const feed = new MessageFeed();
    const advance = (tick: number): void => {
      while (world.tick < tick) {
        const events = stepWithoutRaid(world, chat.take(world.tick));
        if (world.tick < LEGS_PLANT) continue;
        const at = world.tick / 10;
        if (world.tick === tick) {
          feed.take(readMessage(tickMessage(world, events), null, programs, monsters.kinds), at);
          continue;
        }
        // Keep the feed's history between assertions. Copy the mutable state because
        // the next step would otherwise also change the feed's previous tick.
        const { atlas, programs: compiledPrograms, kinds, ...state } = world;
        feed.take(
          {
            world: { atlas, programs: compiledPrograms, kinds, ...structuredClone(state) },
            blows: blowsOf(events),
            knocks: knocksOf(events),
            falls: fallsOf(events),
            takes: takesOf(events),
          },
          at,
        );
      }
    };
    const drawing = (id: number) => {
      const plan = feed.monsters(world.tick / 10).find((m) => m.id === id);
      if (!plan?.restingLook) throw new Error(`Brute ${id} has no resting drawing`);
      expect(plan.kind).toBe(BRUTE);
      expect(plan.body.act).toBe(ACT.idle);
      expect(plan.body.wake).toBeLessThanOrEqual(ALERT);
      return restingMonsterLook(plan.restingLook, plan.body.wake, plan.leader, plan.quarryFace);
    };

    advance(2072);
    const before = drawing(303);
    advance(2073);
    expect.soft(drawing(303), "asleep at tick 2073").toEqual(before);
    expect.soft(drawing(302), "neighbours at tick 2073").not.toEqual(drawing(303));
    advance(3081);
    expect(drawing(273), "neighbours at tick 3081").not.toEqual(drawing(274));
    // It lies still until a citizen ranging out comes into its sight, at tick
    // 3251, and lifts its head to face it. Brutes 114 and 115
    // were the pair here until the land's edge (#891) changed seed 1's landing.
    advance(3250);
    expect(drawing(303), "asleep at tick 3250").toEqual(before);
    advance(3251);
    expect(drawing(303)).toEqual({ ...before, pose: "headUp", face: 1 });
  });

  it("draws a swarm as its ten fodder grouped with the pack monster that leads it", () => {
    const { world, feed, next } = setDown();
    const t = next();
    const plate = world.plate;
    if (!plate) throw new Error("no plate");
    const swarms = plate.packs.filter((p) => PACK_KINDS[p.kind] === "swarm");
    expect(swarms.length).toBeGreaterThan(0);
    const drawn = feed.monsters(t);
    for (const pack of swarms) {
      const members = drawn.filter((m) => m.group === pack.id);
      expect(members.length).toBe(11);
      expect(members.filter((m) => m.kind === MITE).length).toBe(10);
      const leaders = members.filter((m) => m.leader);
      expect(leaders.map((m) => m.id)).toEqual([pack.leader]);
      expect(leaders[0]?.kind).toBe(HOUND);
      const [hx, hy] = feed.home(pack.id) ?? [Number.NaN, Number.NaN];
      expect(hx).toBe(pack.x - world.atlas.left + 0.5);
      expect(hy).toBe(pack.y - world.atlas.top + 0.5);
    }
    // Every pack has one leader, and no two packs share a group.
    expect(new Set(drawn.map((m) => m.group)).size).toBe(plate.packs.length);
    expect(drawn.filter((m) => m.leader).length).toBe(plate.packs.length);
  });

  it("inks a monster at rest, alert and awake as the sim has it, easing between them", () => {
    const { world, feed, next } = setDown();
    let t = next();
    const wake = (id: number, at: number): number =>
      feed.monsters(at).find((m) => m.id === id)?.body.wake ?? Number.NaN;
    // Nobody is out: each pack's leader is its alert sentinel, and the rest are at rest.
    const drawn = feed.monsters(t);
    expect(drawn.length).toBeGreaterThan(50);
    for (const m of drawn) expect(m.body.wake, `monster ${m.id}`).toBe(m.leader ? ALERT : REST);

    const fodder = world.actors.find(
      (a) => a.kind === "fodder" && world.plate?.packs.some((p) => p.id === a.pack),
    );
    if (!fodder) throw new Error("no fodder");
    const citizen = world.actors.find((a) => a.kind === "adventurer");
    if (!citizen) throw new Error("no citizen");
    const id = fodder.id;
    /** The citizen put out on the grass three tiles from the fodder, as if it had walked there. */
    const out = (m: Message): Message => {
      const c = m.world.actors.find((a) => a.id === citizen.id);
      const f = m.world.actors.find((a) => a.id === id);
      if (c && f) Object.assign(c, { x: f.x + 3, y: f.y, fromX: f.x + 3, fromY: f.y });
      return m;
    };
    // A citizen within ten tiles: alert, a whole step up in 0.15 seconds.
    t = next(out);
    expect(wake(id, t)).toBe(REST);
    expect(wake(id, t + 0.075)).toBeCloseTo(0.5, 6);
    expect(wake(id, t + 0.15)).toBe(ALERT);
    // Its pack going for that citizen: awake.
    const going = (m: Message): Message => {
      const pack = m.world.plate?.packs.find((p) => p.id === fodder.pack);
      if (pack) pack.target = citizen.id;
      return out(m);
    };
    // A tenth of a second after the citizen came near, it is two thirds of the way to alert, and
    // goes on up from there.
    t = next(going);
    expect(wake(id, t)).toBeCloseTo(2 / 3, 6);
    expect(wake(id, t + 0.075)).toBeCloseTo(2 / 3 + 0.5, 6);
    expect(wake(id, t + 0.2)).toBe(AWAKE);
    // The citizen back aboard and the fodder struck: awake for two seconds of the sim's clock.
    const blow: Blow = { by: citizen.id, target: id, amount: 1, crit: false, type: "physical" };
    t = next((m) => ({ ...m, blows: [blow] }));
    for (let i = 1; i < 20; i++) {
      t = next();
      expect(wake(id, t), `tick ${i} after the blow`).toBe(AWAKE);
    }
    // Then back to rest, over two seconds.
    t = next();
    expect(wake(id, t)).toBe(AWAKE);
    expect(wake(id, t + 1)).toBeCloseTo(1, 6);
    expect(wake(id, t + 2)).toBe(REST);
  });
});
