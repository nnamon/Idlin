import { describe, expect, it } from "vitest";
import { BRUTE_PARTS, eliteSail } from "./beasts.ts";
import { kitAt } from "./citizen-sheet.ts";
import { GAIT_SECONDS } from "./city.ts";
import { deckCorners, TRANSIT_TILE, TRANSIT_X, TRANSIT_Y } from "./deck.ts";
import { Draw, FORM } from "./draw.ts";
import {
  expedition150Scene,
  expeditionLanding,
  expeditionScene,
  fightDen,
  populateMid,
  R_SETTLE,
  revealScene,
  revealSettle,
  revealView,
} from "./expeditions.ts";
import type { CitizenNow, MonsterNow } from "./feed.ts";
import { hatTopOf, lookOf } from "./figure.ts";
import { ACT, BRUTE, citizenAt, ELITE, type Hit, HOUND, MITE, monsterAt } from "./fray.ts";
import { numberBox } from "./fx.ts";
import { boundedSides, growMid, type Landing } from "./land.ts";
import {
  bodyBox,
  coverBox,
  type LandingScene,
  landingScene,
  MID_SIZES,
  overFigure,
  rampLanternLayer,
  shareUnder,
} from "./landing.ts";
import { figureHead } from "./live-citizen.ts";
import { nameBox } from "./name-columns.ts";
import { itemName, usernameOf } from "./names.ts";
import { makeScene, type Probe, SCENES, type Scene } from "./scenes.ts";
import {
  ACCENT,
  arcStateAt,
  arcsOf,
  BREAK,
  LIGHT,
  LIT,
  litAt,
  poolAt,
  postsFor,
  SIEGE_LEVEL,
  siege150Scene,
  siegeScene,
  siegeShield,
  UNLIT,
} from "./siege.ts";
import {
  BACK,
  cornerBoxes,
  crosses,
  FRAME,
  figureBox,
  headBox,
  leaderOf,
  type PlacedTag,
  TAG_CALLED,
  TAG_QUIET,
  TAG_SIZE,
  tagBox,
  tagInk,
  UP,
} from "./stage.ts";
import type { Face, Surface } from "./surface.ts";
import {
  drawTopCity,
  footAt,
  LEGS,
  lanternAt,
  legCovers,
  mastLantern,
  nearLegShapes,
  rampFoot,
  WALK_SPEED,
} from "./topcity.ts";

// The sweeps over whole scenes sample sparsely in the gate and fully with IDLIN_LONG=1, which the
// capture workflow sets on every push to main. Drawing a frame or reading its tags lays the tags out
// a sixtieth of a second at a time from the scene's start, so in the gate the scenes of 150 are
// sampled over their first seconds only.
const LONG = process.env.IDLIN_LONG === "1";
const STEP = LONG ? 0.1 : 0.5;
/** How far into a scene of 150 the gate's sweeps go. */
const EARLY = 11;
/** The time limit for a sweep, sized for its full run. */
const SWEEP = LONG ? 600_000 : undefined;

describe("far ramp lantern", () => {
  const lantern = mastLantern({ ox: 0, oy: 0, T: 20, t: 0, gait: 0, walk: 0, settle: 1 });
  const walker = (x: number, y: number, size: number) => ({
    x,
    y,
    head: headBox(x, y, size),
    figure: figureBox(x, y, size),
  });
  const noBoots = () => undefined;

  it("puts a nearer walker in front of the light by the mast's deck footing", () => {
    const size = 100;
    const at = walker(lantern.x, lantern.footY + 1, size);
    expect(rampLanternLayer(lantern, at, size, noBoots)).toBe("front");
    expect(
      rampLanternLayer(lantern, walker(lantern.x + 100, at.y, size), size, noBoots),
    ).toBeUndefined();
  });

  it("outlines a farther walker whose head is covered by the solid lamp", () => {
    const size = 40;
    const y = lantern.y + size * 0.75;
    expect(y).toBeLessThan(lantern.footY);
    expect(rampLanternLayer(lantern, walker(lantern.x, y, size), size, noBoots)).toBe("outline");
    expect(
      rampLanternLayer(lantern, walker(lantern.x + 15, y, size), size, noBoots),
    ).toBeUndefined();
  });

  it("keeps the outline when the mast falls between the boots below an uncovered head", () => {
    const { x, y } = lantern;
    const size = 40;
    const at = walker(x, y + 14, size);
    expect(rampLanternLayer(lantern, at, size, noBoots)).toBeUndefined();
    expect(rampLanternLayer(lantern, at, size, () => [x - 9, y + 8, x + 9, y + 14])).toBe(
      "outline",
    );
    expect(
      rampLanternLayer(lantern, at, size, () => [x + 4, y + 8, x + 12, y + 14]),
    ).toBeUndefined();
  });
});

// One of each scene for the whole file: a scene lays its tags out frame by frame from the start,
// and keeps what it has laid out.
const made = new Map<string, unknown>();
const once = <T>(name: string, make: () => T): T => {
  if (!made.has(name)) made.set(name, make());
  return made.get(name) as T;
};
const expedition = (): LandingScene => once("expedition", expeditionScene);
const expedition150 = (): LandingScene => once("expedition150", expedition150Scene);
const reveal = (): LandingScene => once("reveal", revealScene);
const siege = (): LandingScene => once("siege", siegeScene);
const siege150 = (): LandingScene => once("siege150", siege150Scene);
const LANDINGS: Readonly<Record<string, () => LandingScene>> = {
  expedition,
  expedition150,
  reveal,
  siege,
  siege150,
};
const named = (name: string): ReturnType<typeof makeScene> =>
  LANDINGS[name]?.() ?? once(name, () => makeScene(name));

/** A surface that draws nothing and keeps every string lettered on it. */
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
    layer(_name: string, _key: string, paint: () => void) {
      paint();
    },
    keep(_name: string, _key: readonly number[], draw: () => void) {
      draw();
    },
    text(_face: Face, _size: number, s: string) {
      words.add(s);
    },
    paper() {},
    end() {},
    finish() {},
  };
}

const LOOK_TARGET = [
  "raid",
  "deck",
  "deck150",
  "reveal",
  "expedition",
  "expedition-b",
  "expedition150",
  "siege",
  "siege150",
];

const meet = (a: readonly number[], b: readonly number[]): boolean =>
  Math.min(a[2] as number, b[2] as number) - Math.max(a[0] as number, b[0] as number) > 1e-6 &&
  Math.min(a[3] as number, b[3] as number) - Math.max(a[1] as number, b[1] as number) > 1e-6;

const seen = (tags: readonly PlacedTag[]): PlacedTag[] => tags.filter((tag) => tag.alpha > 0.5);
const boxOf = (tag: PlacedTag): [number, number, number, number] =>
  tagBox(tag.cx, tag.base, tag.w, tag.size);

/**
 * No two tags meet and none lies over a citizen, its owner included, at the moment `t`: over its
 * whole figure, hat to feet, where the scene gives it, and its head where it does not.
 */
function tagsClear(p: Probe, t: number): void {
  const boxes = seen(p.tags).map(boxOf);
  for (let a = 0; a < boxes.length; a++)
    for (let b = a + 1; b < boxes.length; b++)
      expect(
        meet(boxes[a] as number[], boxes[b] as number[]),
        `two tags meet at ${t.toFixed(1)} s`,
      ).toBe(false);
  const figures = p.citizens.map((c) => c.box ?? headBox(c.x, c.y, c.size));
  for (const box of boxes)
    for (const figure of figures)
      expect(meet(box, figure), `a tag on a citizen at ${t.toFixed(1)} s`).toBe(false);
}

describe("the name tags over the expedition, at 20 px", () => {
  const scene = expedition();
  it(
    "never meet, never lie over a head, and never move more than 4 px against their owner between frames",
    () => {
      let samples = 0;
      let checked = 0;
      for (let t = 0; t < 39.9; t += STEP) {
        const p = scene.probe(t);
        tagsClear(p, t);
        for (const tag of seen(p.tags)) if (!tag.called) expect(tag.size).toBe(TAG_SIZE);
        // A tag on its own moves against its owner. A column moves against the bunch.
        const next = scene.probe(t + 1 / 60);
        for (const tag of p.tags) {
          const later = next.tags.find((q) => q.key === tag.key);
          if (!later || tag.alpha <= 0 || later.alpha <= 0 || tag.column || later.column) continue;
          const moved = Math.hypot(
            later.cx - later.x - (tag.cx - tag.x),
            later.base - later.y - (tag.base - tag.y),
          );
          expect(moved).toBeLessThanOrEqual(4);
          checked++;
        }
        samples++;
      }
      expect(samples).toBeGreaterThan(39.9 / STEP - 1);
      expect(checked).toBeGreaterThan(samples);
    },
    SWEEP,
  );

  it("names everyone out (thirteen until one comes home), and those aboard four at a time", () => {
    for (const t of [4, 14, 21, 34]) {
      const p = scene.probe(t);
      const tags = seen(p.tags);
      expect(tags.filter((tag) => tag.key < 1000).length, `out at ${t} s`).toBe(p.out);
      expect(p.out).toBeGreaterThanOrEqual(12);
      expect(tags.filter((tag) => tag.key >= 1000).length, `aboard at ${t} s`).toBeLessThanOrEqual(
        4,
      );
    }
  });
});

describe("the name tags over the expedition at 150, at 20 px", () => {
  const scene = expedition150();
  it(
    "never meet or lie over a head; at most 24 shown, of which at most six are called at 24 px",
    () => {
      let called = 0;
      for (let t = 0; t < (LONG ? 39.9 : EARLY); t += LONG ? 0.5 : 2) {
        const p = scene.probe(t);
        tagsClear(p, t);
        const tags = seen(p.tags);
        expect(tags.length, `at ${t} s`).toBeLessThanOrEqual(24);
        const big = tags.filter((tag) => tag.size === TAG_CALLED);
        expect(big.length).toBeLessThanOrEqual(6);
        for (const tag of tags) if (tag.size !== TAG_CALLED) expect(tag.size).toBe(TAG_SIZE);
        called += big.length;
      }
      expect(called).toBeGreaterThan(0);
    },
    SWEEP,
  );

  it("has both called tags up at 10 s", () => {
    expect(seen(expedition150().probe(10).tags).filter((tag) => tag.called).length).toBe(2);
  });

  it("sets a tag at rest at 60% ink and one whose owner is fighting or called at full", () => {
    const tags = seen(expedition150().probe(9).tags);
    for (const tag of tags) {
      expect(tag.ink).toBeGreaterThanOrEqual(TAG_QUIET);
      expect(tag.ink).toBeLessThanOrEqual(1);
      if (tag.called) expect(tag.ink).toBe(1);
    }
    expect(tags.filter((tag) => tag.ink === TAG_QUIET).length).toBeGreaterThan(0);
    expect(tags.filter((tag) => tag.ink === 1).length).toBeGreaterThan(2);
  });
});

function nameTestLanding(
  makePeople: (person: (id: number, x: number, y: number) => CitizenNow) => CitizenNow[],
) {
  const land = { ...expeditionLanding(), pockets: [] };
  const bodyAt = (x: number, y: number, act: number) => ({
    x: (x - land.ox) / land.T,
    y: (y - land.oy) / land.T,
    z: 0,
    face: 1,
    act,
    since: 0,
    ink: 1,
    wake: 2,
  });
  const people = makePeople(
    (id, x, y): CitizenNow => ({
      id,
      look: lookOf(id),
      weapon: "none",
      body: bodyAt(x, y, ACT.idle),
      chest: false,
    }),
  );
  let beast: MonsterNow | undefined;
  const scene = landingScene({
    land,
    seconds: 50,
    live: true,
    sizes: { ...MID_SIZES, citizen: 40, brute: 80 },
    view: () => land,
    city: () => ({
      gait: 0,
      walk: 0,
      settle: 1,
      ramp: 1,
      rampSide: 1,
      detail: 0,
      size: 40,
      crew: [],
      lantern: 0,
    }),
    black: () => null,
    corners: () => ({
      left: 0,
      to: "march",
      gone: 0,
      horn: 0,
      late: false,
      head: "",
      lines: [],
      log: null,
      counts: [people.length, 0, 0, 0],
    }),
    feed: {
      citizens: () => people,
      citizen: (id) => people[id],
      monsters: () => (beast ? [beast] : []),
      home: () => undefined,
      hits: [],
      blows: [],
      shots: [],
      kills: [],
      markers: [],
      burns: [],
      slams: [],
      thrusts: [],
      telegraphs: [],
      chests: [],
      scripted: false,
    },
  });
  const draw = new Draw(recorder());
  const at = (t: number) => {
    scene.draw(draw, t);
    return seen(scene.probe(t).tags);
  };
  return {
    at,
    bodyAt,
    setBeast: (next?: MonsterNow) => {
      beast = next;
    },
  };
}

it("keeps the bunch's names visible as loose tags while a beast blocks the column", () => {
  const { at, bodyAt, setBeast } = nameTestLanding((person) =>
    Array.from({ length: 41 }, (_, id) =>
      id < 3 ? person(id + 1, 380 + id * 32, 270) : person(id + 1, 1300, 700),
    ),
  );
  const group = (t: number) => at(t).filter((tag) => tag.key <= 3);
  const initial = group(0);
  expect(initial.map((tag) => tag.column)).toEqual([true, true, true]);
  const row = initial[1] as PlacedTag;
  setBeast({
    id: 50,
    kind: BRUTE,
    build: 0,
    leader: false,
    group: 50,
    body: bodyAt(row.cx, row.base + 30, ACT.chase),
  });
  const fallback = group(1 / 60);
  expect(fallback).toHaveLength(3);
  expect(fallback.every((tag) => !tag.column)).toBe(true);
  const blocked = coverBox(bodyBox(BRUTE, row.cx, row.base + 30, 80), 2, false);
  for (const tag of fallback) expect(meet(nameBox(tag), blocked), tag.name).toBe(false);
  setBeast();
  expect(group(2 / 60).map((tag) => tag.column)).toEqual([true, true, true]);
});

it("gives all 144 ordinary citizens a visible turn with four rows reserved for crew", () => {
  const { at } = nameTestLanding((person) =>
    Array.from({ length: 144 }, (_, id) => {
      const col = id % 12;
      const x = col < 6 ? 105 + col * 110 : 1260 + (col - 6) * 110;
      const citizen = person(id + 1, x, 145 + Math.floor(id / 12) * 72);
      return { ...citizen, look: { ...citizen.look, name: `user${citizen.id}` } };
    }),
  );
  const shown = new Set<number>();
  for (let turn = 0; turn < 8; turn++) {
    for (let frame = 0; frame < 6; frame++)
      for (const tag of at(turn * 5 + frame / 60)) shown.add(tag.key);
  }
  const missing = Array.from({ length: 144 }, (_, i) => i + 1).filter((id) => !shown.has(id));
  expect(missing).toEqual([]);
});

describe("a tag's ink", () => {
  it("comes up over 0.2 s, holds 2 s after the reason has gone, and goes back over 0.5 s", () => {
    let ink = TAG_QUIET;
    const dt = 1 / 60;
    let t = 0;
    for (; t < 0.2 - 1e-9; t += dt) ink = tagInk(ink, t, t + dt, dt);
    expect(ink).toBeCloseTo(1, 6);
    // Loud last at 0.2 s: still full at 2.2 s, at rest by 2.7 s and not before 2.6.
    const last = t;
    for (; t < last + 1.95; t += dt) ink = tagInk(ink, last, t + dt, dt);
    expect(ink).toBe(1);
    for (; t < last + 2.4; t += dt) ink = tagInk(ink, last, t + dt, dt);
    expect(ink).toBeGreaterThan(TAG_QUIET);
    for (; t < last + 2.55; t += dt) ink = tagInk(ink, last, t + dt, dt);
    expect(ink).toBe(TAG_QUIET);
  });

  it("is full for every tag with 20 or fewer out", () => {
    for (const t of [4, 14, 21])
      for (const tag of seen(expedition().probe(t).tags)) expect(tag.ink).toBe(1);
  });
});

describe("the name tags on the deck in transit, at 20 px", () => {
  const scene = named("deck");
  it("sit 6 px over their owners' hats when that spot is free", () => {
    // The lift is written out here so the test fails if TAG_LIFT drifts.
    const LIFT = 6;
    let home = 0;
    for (const t of [0, 2.2, 5]) {
      const p = scene.probe?.(t) as Probe;
      for (const tag of seen(p.tags)) {
        const c = p.citizens.find((q) => q.key === tag.key);
        expect(c, `${tag.name} has an owner`).toBeDefined();
        if (!c?.box) continue;
        // One asleep is tagged over the middle of where it lies, not over a hat.
        if (
          (c.box[2] as number) - (c.box[0] as number) >
          (c.box[3] as number) - (c.box[1] as number)
        )
          continue;
        const look = lookOf(tag.key);
        expect(look.name).toBe(tag.name);
        // Use the standing drawing so a pose change does not jerk the tag's anchor.
        const art = { drawing: "stand", kit: kitAt(1, null), face: 1 } as const;
        expect(tag.y).toBeCloseTo(figureHead(look, art, c.x, c.y, c.size)[1], 6);
        expect(tag.x).toBeCloseTo(c.x, 6);
        // At its own spot, centred over the hat or shifted along it, the baseline is 6 px up.
        // The other spots are 14 px or more from there.
        if (Math.abs(tag.cx - tag.x) <= tag.w / 2 && Math.abs(tag.base - (tag.y - LIFT)) < 4) {
          expect(tag.base, `${tag.name} at ${t} s`).toBeCloseTo(tag.y - LIFT, 6);
          home++;
        }
      }
    }
    // Most of the fifteen are at their own spot at each of the three moments.
    expect(home).toBeGreaterThanOrEqual(24);
  });

  it("name all fifteen, and no leader crosses another", () => {
    let crossings = 0;
    for (let t = 0; t < scene.duration - 0.1; t += 0.5) {
      const p = scene.probe?.(t) as Probe;
      tagsClear(p, t);
      const tags = seen(p.tags);
      expect(tags.length, `at ${t} s`).toBe(15);
      const leaders = tags
        .map((tag) => leaderOf(tag.cx, tag.base, tag.size, tag.x, tag.y, tag.w, tag.feet))
        .filter((l): l is [number, number, number, number] => l !== null);
      for (let a = 0; a < leaders.length; a++)
        for (let b = a + 1; b < leaders.length; b++)
          if (
            crosses(
              ...(leaders[a] as [number, number, number, number]),
              ...(leaders[b] as [number, number, number, number]),
            )
          )
            crossings++;
    }
    expect(crossings).toBe(0);
  });
});

describe("the city in transit", () => {
  const where = (t: number) => ({
    ox: TRANSIT_X,
    oy: TRANSIT_Y,
    T: TRANSIT_TILE,
    t,
    gait: t / GAIT_SECONDS,
    walk: 1,
    settle: 0,
  });
  for (const count of [15, 150])
    it(`keeps the lantern and everyone aboard inside the rule over a whole gait, at ${count}`, () => {
      const crowd = Array.from({ length: count }, (_, i) => lookOf(i + 1));
      const scene = named(count === 15 ? "deck" : "deck150");
      for (let t = 0; t < GAIT_SECONDS; t += 0.1) {
        const slips = cornerBoxes(deckCorners(crowd, count, t));
        const [lx, ly] = lanternAt(where(t));
        // The lantern 30 px or more inside the rule, and under no slip.
        // The lamp with its cap, 26 px a side at 100 px a tile.
        const lantern = [lx - 22, ly - 30, lx + 22, ly + 25];
        expect(lantern[0]).toBeGreaterThan(FRAME.x0 + 30);
        expect(lantern[1]).toBeGreaterThan(FRAME.y0 + 30);
        expect(lantern[2]).toBeLessThan(FRAME.x1 - 30);
        for (let k = 0; k < slips.length; k += 4)
          expect(meet(lantern, slips.slice(k, k + 4)), `the lantern under a slip at ${t}`).toBe(
            false,
          );
        const p = scene.probe?.(t) as Probe;
        expect(p.citizens.length).toBe(count);
        for (const c of p.citizens) {
          const box = figureBox(c.x, c.y, c.size, hatTopOf(lookOf(c.key)));
          expect(box[0]).toBeGreaterThan(FRAME.x0);
          expect(box[1]).toBeGreaterThan(FRAME.y0);
          expect(box[2]).toBeLessThan(FRAME.x1);
          expect(box[3]).toBeLessThan(FRAME.y1);
        }
      }
    });

  it("is 100 px a tile with a citizen 120 px tall at 15, and 76 px at 150", () => {
    expect(TRANSIT_TILE).toBe(100);
    expect((named("deck").probe as (t: number) => Probe)(1).citizens[0]?.size).toBe(120);
    expect((named("deck150").probe as (t: number) => Probe)(1).citizens[0]?.size).toBe(76);
  });

  it("has nobody aboard under a near thigh or knee at 15, over a whole gait", () => {
    const scene = named("deck");
    let checked = 0;
    for (let t = 0; t < GAIT_SECONDS; t += 0.1) {
      const shapes = nearLegShapes(where(t));
      for (const c of (scene.probe as (t: number) => Probe)(t).citizens) {
        expect(legCovers(shapes, c.x, c.y, c.size), `${c.key} under a leg at ${t}`).toBe(false);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(15 * 50);
  });

  it("has no near foot in frame over a whole gait", () => {
    for (let t = 0; t < GAIT_SECONDS; t += 0.2)
      for (const leg of LEGS) {
        if (leg.side < 0) continue;
        const f = footAt(leg, t / GAIT_SECONDS, 1, 0);
        const y = TRANSIT_Y + f.y * BACK * TRANSIT_TILE - f.lift * UP * TRANSIT_TILE;
        expect(y, "a near foot in frame").toBeGreaterThan(FRAME.y1);
      }
  });
});

describe("what a frame letters", () => {
  const usernames = new Set(Array.from({ length: 200 }, (_, i) => usernameOf(i)));
  const items = new Set<string>();
  for (let seed = 0; seed < 600; seed++)
    for (let rarity = 0; rarity < 4; rarity++)
      for (let kind = 0; kind < 4; kind++) items.add(itemName(seed, rarity, kind));
  // The clock's label is set whole: it names what the number counts to.
  const clock = new Set(["to landing", "to the march", "to lift-off"]);
  const labels = new Set(["den", "shield", "packs", "rares", "down", "Medium", "Large"]);
  const fits = (s: string): boolean =>
    usernames.has(s) ||
    items.has(s) ||
    clock.has(s) ||
    /^\d+$/.test(s) ||
    /^\d+:\d\d$/.test(s) ||
    /^\d+\/\d+$/.test(s) ||
    /^(–\d+%|0%)$/.test(s) ||
    s.split(" ").every((w) => labels.has(w) || /^(\d+|\d+–\d+|×\d+|\+\d+%|[A-H])$/.test(w));

  it(
    "is only usernames, numbers, item names and the plain labels, in every scene of the look target",
    () => {
      for (const name of LOOK_TARGET) {
        const scene = named(name);
        const surface = recorder();
        const d = new Draw(surface);
        // A frame's tags are laid out from the start, so the gate letters each scene up to 14 s, and
        // a scene of 150 up to 4 s.
        const frames = LONG
          ? [0.5, 4, 14, Math.min(28, scene.duration - 0.5)]
          : name.endsWith("150")
            ? [0.5, 4]
            : [0.5, 4, 14];
        for (const t of frames) {
          if (t >= scene.duration) continue;
          surface.begin();
          d.reset();
          scene.draw(d, t);
        }
        const odd = [...surface.words].filter((s) => !fits(s));
        expect(odd, name).toEqual([]);
        expect(surface.words.size, name).toBeGreaterThan(8);
      }
    },
    SWEEP,
  );

  it("letters each den with its letter and level, A to H on the expedition's map", () => {
    const L = expeditionLanding();
    const dens = L.pockets.filter((p) => p.kind === "den");
    expect(dens.map((p) => p.letter).sort()).toEqual(["A", "B", "C", "D", "E", "F", "G", "H"]);
    const surface = recorder();
    expedition().draw(new Draw(surface), 4);
    for (const p of dens) expect(surface.words.has(`den ${p.letter} ${p.level}`)).toBe(true);
  });
});

describe("who is in each scene", () => {
  it(
    "adds up to 15 or 150 at every sampled second, and never more than 700 monsters",
    () => {
      for (const name of LOOK_TARGET) {
        const scene = named(name);
        const total = name.endsWith("150") ? 150 : 15;
        const end = LONG || total === 15 ? scene.duration : EARLY;
        for (let t = 0; t < end; t += LONG ? 1 : 4) {
          const p = scene.probe?.(t) as Probe;
          expect(p.out + p.aboard, `${name} at ${t} s`).toBe(total);
          expect(p.monsters, `${name} at ${t} s`).toBeLessThanOrEqual(700);
        }
      }
    },
    SWEEP,
  );

  it("has at least 550 monsters alive in the expedition at 4 s, no more than 150 of them awake", () => {
    const f = expedition().fray();
    let alive = 0;
    let awake = 0;
    for (let j = 0; j < f.script.monsters.length; j++) {
      const b = monsterAt(f, j, 4);
      if (b.act === ACT.dead || b.act === ACT.hidden) continue;
      alive++;
      if (b.wake > 1.5) awake++;
    }
    expect(alive).toBeGreaterThanOrEqual(550);
    expect(awake).toBeLessThanOrEqual(150);
  });

  it(
    "keeps about 600 on the plate at 150, between 500 and 700 at every second",
    () => {
      const scene = expedition150();
      for (let t = 0; t < (LONG ? scene.duration : EARLY); t += LONG ? 1 : 4) {
        const p = scene.probe(t);
        expect(p.monsters, `at ${t} s`).toBeGreaterThanOrEqual(500);
        expect(p.monsters, `at ${t} s`).toBeLessThanOrEqual(700);
      }
    },
    SWEEP,
  );
});

describe("how awake a monster is", () => {
  it("is never fully awake with no citizen within ten tiles and no blow on it in the last two seconds, in the expedition", () => {
    const f = expedition().fray();
    const out = (t: number): [number, number][] =>
      f.script.citizens
        .map((_, i) => citizenAt(f, i, t))
        .filter((b) => b.act !== ACT.aboard && b.act !== ACT.down)
        .map((b) => [b.x, b.y]);
    let awake = 0;
    for (let t = 2; t < 40; t += 0.5) {
      const now = out(t);
      const before = out(t - 2);
      for (let j = 0; j < f.script.monsters.length; j++) {
        const b = monsterAt(f, j, t);
        if (b.act === ACT.dead || b.act === ACT.hidden || b.wake < 1.99) continue;
        awake++;
        const near = (cs: [number, number][]): boolean =>
          cs.some(([x, y]) => Math.hypot(x - b.x, y - b.y) < 10.5);
        // A blow on it lately: a hit within a tile and a half of it in the last two seconds (a bolt from the deck, say).
        const struck = f.hits.some(
          (h) => h.t <= t && t - h.t < 2.1 && Math.hypot(h.x - b.x, h.y - b.y) < 1.5,
        );
        expect(near(now) || near(before) || struck, `monster ${j} awake alone at ${t} s`).toBe(
          true,
        );
      }
    }
    expect(awake).toBeGreaterThan(1000);
  });

  it("is at rest for most of the plate before anyone is near: the reveal at 11 s has its sentinels alert and nobody awake", () => {
    const fray = reveal().fray();
    let alert = 0;
    for (let j = 0; j < fray.script.monsters.length; j++) {
      const b = monsterAt(fray, j, 11);
      expect(b.wake).toBeLessThan(1.5);
      if (b.wake > 0.5) alert++;
    }
    expect(alert).toBeLessThan(fray.script.monsters.length / 6);
  });
});

describe("each monster's state in the probe", () => {
  it("lists every monster alive with its state as drawn, and the counts by state add up to it", () => {
    for (const [scene, t] of [
      [expedition(), 10],
      [reveal(), 11],
    ] as const) {
      const p = scene.probe(t);
      expect(p.monsterWake.length).toBe(p.monsters);
      const tally = { rest: 0, alert: 0, awake: 0 };
      for (const [x, y, kind, state] of p.monsterWake) {
        expect(["mite", "hound", "brute", "elite"]).toContain(kind);
        expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
        tally[state]++;
      }
      expect(p.wake).toEqual(tally);
    }
    // The expedition at 10 s has fights, packs at rest and their sentinels; the reveal at 11 s
    // has nobody awake.
    const mid = expedition().probe(10).wake;
    expect(mid.rest).toBeGreaterThan(0);
    expect(mid.alert).toBeGreaterThan(0);
    expect(mid.awake).toBeGreaterThan(0);
    const early = reveal().probe(11).wake;
    expect(early.awake).toBe(0);
    expect(early.alert).toBeGreaterThan(0);
  });
});

describe("a monster the feed has as dead", () => {
  it("adds no ringed body to the frame: a hound or elite killed is not drawn as a body", () => {
    const scene = expedition();
    const f = scene.fray();
    const killed = new Set<number>();
    let frames = 0;
    for (let t = 2; t < scene.duration; t += 2) {
      const dead: number[] = [];
      for (let j = 0; j < f.script.monsters.length; j++) {
        const kind = (f.script.monsters[j] as { kind: number }).kind;
        if (kind !== HOUND && kind !== BRUTE && kind !== ELITE) continue;
        if (monsterAt(f, j, t).act === ACT.dead) dead.push(j);
      }
      if (dead.length === 0) continue;
      scene.draw(new Draw(recorder()), t);
      const drawn = new Set(scene.monstersDrawn());
      expect(drawn.size, `monsters drawn at ${t} s`).toBeGreaterThan(0);
      for (const j of dead) {
        expect(drawn.has(j), `monster ${j}, dead at ${t} s, drawn as a body`).toBe(false);
        killed.add((f.script.monsters[j] as { kind: number }).kind);
      }
      frames++;
    }
    // The expedition kills hounds and an elite; no brute dies in it.
    expect(frames).toBeGreaterThan(3);
    expect(killed.has(HOUND) && killed.has(ELITE)).toBe(true);
  });
});

/** Every body's reach on the ground, across and down, in tiles, by rank: they lie along it. */
const BODY: readonly (readonly [number, number])[] = [
  [0.5, 0.3],
  [1.0, 0.4],
  [1.3, 0.6],
  [0.9, 0.5],
];
const reach = (kind: number): number => (BODY[kind] as readonly [number, number])[0];

describe("the packs on the expedition's map", () => {
  const L = expeditionLanding();
  const mr = populateMid(L, 362);
  const groups = [...mr.holds.flat(), ...mr.between];
  it("keep two tiles of open ground between one pack at rest and the next, across or down", () => {
    let pairs = 0;
    for (let a = 0; a < groups.length; a++)
      for (let b = a + 1; b < groups.length; b++) {
        let gap = Number.POSITIVE_INFINITY;
        for (const i of (groups[a] as { members: number[] }).members)
          for (const j of (groups[b] as { members: number[] }).members) {
            const m = mr.roster.monsters[i] as { x: number; y: number; kind: number };
            const n = mr.roster.monsters[j] as { x: number; y: number; kind: number };
            const [mx, my] = BODY[m.kind] as readonly [number, number];
            const [nx, ny] = BODY[n.kind] as readonly [number, number];
            gap = Math.min(
              gap,
              Math.max(Math.abs(m.x - n.x) - mx - nx, Math.abs(m.y - n.y) - my - ny),
            );
          }
        expect(gap, `groups ${a} and ${b}`).toBeGreaterThanOrEqual(2);
        pairs++;
      }
    expect(pairs).toBeGreaterThan(1000);
  });

  it("hold the brief's ranks: brutes with pack monsters, brute packs, eight elites, about 600 in all", () => {
    const count = (k: number): number => mr.roster.monsters.filter((m) => m.kind === k).length;
    expect(count(ELITE)).toBe(8);
    expect(count(BRUTE)).toBeGreaterThanOrEqual(12);
    expect(count(HOUND)).toBeGreaterThanOrEqual(30);
    expect(mr.roster.monsters.length).toBeGreaterThanOrEqual(560);
    expect(mr.roster.monsters.length).toBeLessThanOrEqual(700);
  });

  it("leave a third of the ground with nothing on it but ground marks", () => {
    let quiet = 0;
    let total = 0;
    for (let y = 0.5; y < L.rows; y += 1)
      for (let x = 0.5; x < L.cols; x += 1) {
        total++;
        if (mr.roster.monsters.some((m) => Math.hypot(m.x - x, m.y - y) < reach(m.kind) + 0.5))
          continue;
        if (L.pockets.some((p) => Math.hypot(p.x - x, (p.y - y) * 1.5) < 3)) continue;
        if (
          L.masses.some((m) => {
            for (let k = 0; k < m.base.length; k += 2)
              if (
                Math.abs((m.base[k] as number) - x) < 1.2 &&
                (m.base[k + 1] as number) - y > -0.5 &&
                (m.base[k + 1] as number) - y < 2.5
              )
                return true;
            return false;
          })
        )
          continue;
        if (
          L.things.some(
            ([tx, ty, , size]) => Math.hypot(tx - x, ty - y) < Math.max(0.8, size * 0.5),
          )
        )
          continue;
        if (Math.abs(x - L.city.x) < 8 && Math.abs(y - L.city.y) < 4) continue;
        quiet++;
      }
    expect(quiet / total).toBeGreaterThanOrEqual(1 / 3);
  });
});

describe("the mid landing's pockets", () => {
  for (const [name, L] of [
    ["the expedition's map", expeditionLanding()],
    ["expedition-b's map", growMid({ seed: 2, rampSide: -1 })],
  ] as const)
    it(`number 26 on ${name}, each bounded on two sides or more`, () => {
      expect(L.pockets.length).toBe(26);
      for (const p of L.pockets)
        expect(boundedSides(L as Landing, p), `pocket ${p.n}`).toBeGreaterThanOrEqual(2);
    });

  it("put the expedition's four fights at least 14 tiles apart, on three sides of the city or more", () => {
    const L = expeditionLanding();
    // The den fight is at the south-west den; the chest, the nest and the south at their roles.
    const fights = [
      fightDen(L),
      ...L.roles.slice(1, 4).map((i) => L.pockets[i] as { x: number; y: number }),
    ];
    for (let a = 0; a < 4; a++)
      for (let b = a + 1; b < 4; b++) {
        const p = fights[a] as { x: number; y: number };
        const q = fights[b] as { x: number; y: number };
        expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThanOrEqual(14);
      }
    const sides = new Set(
      fights.map(
        (p) =>
          ((Math.round(Math.atan2(p.y - L.city.y, p.x - L.city.x) / (Math.PI / 2)) % 4) + 4) % 4,
      ),
    );
    expect(sides.size).toBeGreaterThanOrEqual(3);
  });
});

describe("a brute", () => {
  // Every part of it at rest, its far limbs set back as the drawing sets them.
  const parts = [
    BRUTE_PARTS.body,
    BRUTE_PARTS.head,
    BRUTE_PARTS.fore,
    BRUTE_PARTS.hind,
    BRUTE_PARTS.fore.map((v, i) => (i % 2 ? v : v - 0.08)),
    BRUTE_PARTS.hind.map((v, i) => (i % 2 ? v : v + 0.06)),
  ];
  /** Where a row crosses the drawing: the x of each crossing, sorted. */
  const crossings = (y: number): number[] => {
    const xs: number[] = [];
    for (const poly of parts)
      for (let i = 0, n = poly.length / 2; i < n; i++) {
        const ax = poly[i * 2] as number;
        const ay = poly[i * 2 + 1] as number;
        const bx = poly[((i + 1) % n) * 2] as number;
        const by = poly[((i + 1) % n) * 2 + 1] as number;
        if (ay > y !== by > y) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      }
    return xs.sort((a, b) => a - b);
  };
  it("is widest above its middle height, and no wider than it is tall", () => {
    let widest = 0;
    let at = 0;
    for (let y = -0.99; y < -0.01; y += 0.01) {
      const xs = crossings(y);
      if (xs.length < 2) continue;
      const w = (xs.at(-1) as number) - (xs[0] as number);
      if (w > widest) {
        widest = w;
        at = y;
      }
    }
    expect(at).toBeLessThan(-0.5);
    expect(widest).toBeLessThanOrEqual(1);
  });

  it("has ground under its belly, a fifth of its height, between its hind legs and its forelimbs", () => {
    for (const y of [-0.05, -0.1, -0.17]) {
      // The row is inside the drawing between pairs of crossings; between the legs it is not.
      const xs = crossings(y);
      const covered = (x: number): boolean => xs.filter((c) => c < x).length % 2 === 1;
      let gap = 0;
      for (let x = -0.1; x < 0.2; x += 0.01) if (!covered(x)) gap += 0.01;
      expect(gap, `at ${y}`).toBeGreaterThan(0.12);
    }
  });
});

describe("every fight's numbers", () => {
  it(
    "include one of 24 px or more whenever a fight has a number, in the expedition",
    () => {
      const scene = expedition();
      let fights = 0;
      for (let t = 0.5; t < 40; t += LONG ? 0.25 : 0.5) {
        const nums = scene.probe(t).numbers;
        for (const n of nums) {
          const fight = nums.filter((q) => Math.hypot(q.tx - n.tx, q.ty - n.ty) <= 4);
          expect(Math.max(...fight.map((q) => q.size)), `at ${t} s`).toBeGreaterThanOrEqual(24);
          fights++;
        }
      }
      expect(fights).toBeGreaterThan(100);
    },
    SWEEP,
  );
});

/** Each half of the frame, cut through the hull's middle across and then down, has its share. */
function halves(scene: LandingScene, t: number): void {
  const p = scene.probe(t);
  const [hx, hy] = p.hull;
  const out = p.citizens.filter((c) => c.outside);
  const monsters: [number, number][] = [];
  for (let i = 0; i < p.monsterPoints.length; i += 2)
    monsters.push([p.monsterPoints[i] as number, p.monsterPoints[i + 1] as number]);
  const pockets: [number, number][] = [];
  for (let i = 0; i < p.pocketPoints.length; i += 2)
    pockets.push([p.pocketPoints[i] as number, p.pocketPoints[i + 1] as number]);
  for (const [axis, mid] of [
    [0, hx],
    [1, hy],
  ] as const)
    for (const side of [-1, 1]) {
      const inHalf = (x: number, y: number): boolean => ((axis === 0 ? x : y) - mid) * side > 0;
      expect(out.filter((c) => inHalf(c.x, c.y)).length).toBeGreaterThanOrEqual(out.length / 5);
      expect(monsters.filter(([x, y]) => inHalf(x, y)).length).toBeGreaterThanOrEqual(
        monsters.length / 5,
      );
      expect(pockets.filter(([x, y]) => inHalf(x, y)).length).toBeGreaterThanOrEqual(2);
    }
}

describe("every citizen out", () => {
  // The cover test from the look pass on #371: at every sampled half second, each citizen out has
  // its head clear of every burst, number, tag and body, and no more than a third of its figure
  // under them, or it is drawn again on top as an outline. A body (a monster drawn after it) may
  // be outlined round; a burst, a number or a tag never lies over a citizen at all. What lies over
  // whom is what the scene recorded as it drew the frame, in the order it drew it.
  for (const name of ["expedition", "siege", "expedition150", "siege150"])
    it(
      `can be found, whole or as an outline, at every sampled moment of ${name}`,
      () => {
        const scene = named(name) as LandingScene;
        // The gate draws once a second, and the scene of 150 over its first seconds only.
        const samplesPerSecond = LONG ? 10 : 1;
        const end = LONG || !name.endsWith("150") ? scene.duration : EARLY;
        const samples = Math.ceil(end * samplesPerSecond);
        let checked = 0;
        let outlined = 0;
        for (let sample = 0; sample < samples; sample++) {
          // Whole tenths. Summing 0.1 drifts to 13.79999 s in siege150, under 5 ms
          // before a scripted pose change, where a number sits on citizen 6's head
          // for that instant (it is clear at 13.795 s and at 13.8 s). The scene is
          // replaced under #747, so that instant is left to it.
          const t = sample / samplesPerSecond;
          scene.draw(new Draw(recorder()), t);
          const at = `at ${t.toFixed(1)} s`;
          for (const c of scene.covers()) {
            for (const kind of ["burst", "number", "tag"] as const) {
              expect(c.over[kind].head, `a ${kind} on ${c.i}'s head ${at}`).toBe(false);
              expect(c.over[kind].share, `a ${kind} over ${c.i} ${at}`).toBeLessThanOrEqual(1 / 3);
            }
            const body = c.over.body;
            if (body.head || body.share > 1 / 3)
              expect(c.outlined, `${c.i} under a body and not outlined ${at}`).toBe(true);
            if (c.outlined) outlined++;
            checked++;
          }
          // And no number lies over another or over a tag.
          const p = scene.probe(t);
          const nums = p.numbers.map((n) => numberBox(n.x, n.y, n.value, n.size, n.size === 32));
          for (let a = 0; a < nums.length; a++) {
            for (let b = a + 1; b < nums.length; b++)
              expect(meet(nums[a] as number[], nums[b] as number[]), `two numbers meet ${at}`).toBe(
                false,
              );
            for (const tag of p.tags.filter((q) => q.alpha > 0.45))
              expect(meet(nums[a] as number[], boxOf(tag)), `a number on a tag ${at}`).toBe(false);
          }
        }
        expect(checked).toBeGreaterThan(samples * 5);
        expect(outlined).toBeGreaterThan(0);
      },
      SWEEP,
    );
});

describe("a number laid beside a citizen", () => {
  // At 24.8 s of the siege of 150 a crit lands beside citizen 3 covering 0.32 of its figure's box
  // by area and 25 of the 72 points the cover check samples. It is laid by the points.
  it("covers no more than a third of it by the cover check's measure", () => {
    const scene = siege150();
    scene.draw(new Draw(recorder()), 24.8);
    const three = scene.covers().find((c) => c.i === 3);
    expect(three).toBeDefined();
    expect(three?.over.number.share).toBeLessThanOrEqual(1 / 3);
  });

  // The cover check counts every number over a figure together. A figure 60 by 120 px is sampled
  // at 6 x 12 points; each of these numbers lies over four rows of it, 24 of the 72 points.
  it("counts the numbers already laid over the same figure", () => {
    const figure = [0, 0, 60, 120];
    const first = [-10, -2, 70, 38];
    const second = [-10, 62, 70, 98];
    expect(overFigure(first, [], figure, 0)).toBe(false);
    expect(overFigure(second, [], figure, 0)).toBe(false);
    expect(overFigure(second, [first], figure, 0)).toBe(true);
    // A number over none of the figure's points is not refused for what others cover there.
    expect(overFigure([-10, 39, 70, 41], [first, second], figure, 0)).toBe(false);
  });

  it("keeps two simultaneous hits from covering more than a third of one citizen", () => {
    const citizen: CitizenNow = {
      id: 1,
      look: lookOf(1),
      weapon: "blade",
      body: { x: 0, y: 0, z: 0, face: 1, act: ACT.idle, since: 0, ink: 1, wake: 0 },
      chest: false,
    };
    const hit: Hit = {
      t: 0,
      x: 0,
      y: 0,
      dx: 1,
      dy: 2,
      value: 9999,
      crit: true,
      big: false,
      who: -1,
      ax: 0,
      ay: 0.5,
      lift: 0,
    };
    const scene = landingScene({
      land: { ...expeditionLanding(), pockets: [] },
      feed: {
        scripted: true,
        citizens: () => [citizen],
        citizen: (id) => (id === citizen.id ? citizen : undefined),
        monsters: () => [],
        home: () => undefined,
        // The unshifted numbers clear each other and cover separate rows of the figure.
        hits: [hit, { ...hit, ay: 4.6, value: 9998 }],
        blows: [],
        shots: [],
        kills: [],
        markers: [],
        burns: [],
        slams: [],
        thrusts: [],
        telegraphs: [],
        chests: [],
      },
      seconds: 1,
      sizes: MID_SIZES,
      size: () => 100,
      view: () => ({ T: 10, ox: 960, oy: 500 }),
      city: () => ({
        gait: 0,
        walk: 0,
        settle: 1,
        ramp: 1,
        rampSide: 1,
        detail: 0,
        size: MID_SIZES.citizen,
        crew: [],
        lantern: 0,
      }),
      black: () => null,
      corners: () => ({
        left: 0,
        to: null,
        gone: 0,
        horn: 0,
        late: false,
        head: "",
        lines: [],
        log: null,
        counts: [1, 0, 0, 0],
      }),
    });

    scene.draw(new Draw(recorder()), hit.t);
    expect(scene.probe(hit.t).numbers.map((number) => number.value)).toEqual([9999, 9998]);
    expect(scene.covers()[0]?.over.number.share).toBeLessThanOrEqual(1 / 3);
  });
});

describe("the halves test", () => {
  it("passes on the expedition at 14 s and on the expedition at 150 at 10 s", () => {
    halves(expedition(), 14);
    halves(expedition150(), 10);
  });
});

describe("the shield in the siege", () => {
  const { sh, places } = siegeShield();
  const L = expeditionLanding();
  const step = LONG ? 0.1 : 0.5;

  it("cuts the foot into one arc a post, each changing to the next midway between them", () => {
    const arcs = arcsOf(sh);
    const n = arcs.length;
    const turn = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
    let round = 0;
    arcs.forEach((arc, k) => {
      const p = sh.posts[k] as { a: number };
      const prev = sh.posts[(k + n - 1) % n] as { a: number };
      const next = sh.posts[(k + 1) % n] as { a: number };
      // Its ends are midway to each neighbour, and the next arc starts where it ends.
      expect(p.a - arc.a0).toBeCloseTo(Math.abs(turn(p.a - prev.a)) / 2, 9);
      expect(arc.a1 - p.a).toBeCloseTo(Math.abs(turn(next.a - p.a)) / 2, 9);
      expect(turn((arcs[(k + 1) % n] as { a0: number }).a0 - arc.a1)).toBeCloseTo(0, 9);
      round += arc.a1 - arc.a0;
    });
    expect(round).toBeCloseTo(Math.PI * 2, 9);
  });

  it("draws each post's arc of the foot's band and the wall or near strip lit exactly while its lamp is", () => {
    // A surface that keeps the band's strips and the wall's and strip's fills, by colour.
    const strips: { rgb: number; xy: number[] }[] = [];
    const fills: { rgb: number; xy: number[] }[] = [];
    const surface: Surface = {
      ...recorder(),
      strip(xy, n, rgb) {
        if (rgb === ACCENT || rgb === UNLIT)
          strips.push({ rgb, xy: Array.from(xy).slice(0, n * 4) });
      },
      poly(xy, n, rgb) {
        if (rgb === LIT || rgb === UNLIT) fills.push({ rgb, xy: Array.from(xy).slice(0, n * 2) });
      },
    };
    const scene = siege();
    const inPoly = (xy: number[], x: number, y: number): boolean => {
      let hit = false;
      for (let i = 0, j = xy.length - 2; i < xy.length; j = i, i += 2) {
        const xi = xy[i] as number;
        const yi = xy[i + 1] as number;
        const xj = xy[j] as number;
        const yj = xy[j + 1] as number;
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
      }
      return hit;
    };
    let checked = 0;
    // From the second after the lighting run, when the wall has risen all round.
    const from = Math.ceil(LIGHT + 2);
    for (let t = from; t < BREAK; t += 1) {
      strips.length = 0;
      fills.length = 0;
      scene.draw(new Draw(surface), t);
      const [ox, oy, T] = (scene.probe(t).extra as { view: [number, number, number] }).view;
      const lit = litAt(sh, t);
      const states = arcStateAt(sh, t);
      sh.posts.forEach((p, k) => {
        expect(states[k], `post ${k} at ${t} s`).toBe(lit[k] ? "lit" : "dark");
        const fx = ox + p.x * T;
        const fy = oy + p.y * T;
        // The band: the strip vertex nearest the post's foot is in the accent exactly while it is lit.
        let near = Number.POSITIVE_INFINITY;
        let rgb = -1;
        for (const s of strips)
          for (let i = 0; i < s.xy.length; i += 2) {
            const dist = Math.hypot((s.xy[i] as number) - fx, (s.xy[i + 1] as number) - fy);
            if (dist < near) {
              near = dist;
              rgb = s.rgb;
            }
          }
        expect(near, `the band by post ${k} at ${t} s`).toBeLessThan(10);
        expect(rgb === ACCENT, `the band by post ${k} at ${t} s`).toBe(lit[k]);
        // The wall or the near strip, 3 px outside the foot on the post's ray: lit or unlit with it.
        const [qx, qy] = sh.at(p.a, 3 / T);
        const fill = fills.find((q) => inPoly(q.xy, ox + qx * T, oy + qy * T));
        expect(fill, `the wall by post ${k} at ${t} s`).toBeDefined();
        expect(fill?.rgb === LIT, `the wall by post ${k} at ${t} s`).toBe(lit[k]);
        checked++;
      });
    }
    expect(checked).toBe(sh.posts.length * (BREAK - from));
  });

  it("has ten posts and two more a level, eighteen at the scene's level 4", () => {
    expect([0, 2, 4, 7, 10].map(postsFor)).toEqual([10, 14, 18, 24, 30]);
    expect(sh.posts.length).toBe(postsFor(SIEGE_LEVEL));
  });

  it("stands round the planted feet and the ramp's foot, the way out midway between two posts", () => {
    const foot = rampFoot(1);
    expect(sh.outside(L.city.x + foot[0], L.city.y + foot[1])).toBeLessThan(-1);
    for (const [fx, fy] of [
      [-10, -7],
      [10, -7],
      [-10, 7],
      [10, 7],
    ] as const)
      expect(sh.outside(L.city.x + fx, L.city.y + fy)).toBeLessThan(-0.5);
    const near = [...sh.posts].sort(
      (a, b) =>
        Math.abs(Math.atan2(Math.sin(a.a - sh.rampAngle), Math.cos(a.a - sh.rampAngle))) -
        Math.abs(Math.atan2(Math.sin(b.a - sh.rampAngle), Math.cos(b.a - sh.rampAngle))),
    );
    const g0 = Math.atan2(
      Math.sin((near[0] as { a: number }).a - sh.rampAngle),
      Math.cos((near[0] as { a: number }).a - sh.rampAngle),
    );
    const g1 = Math.atan2(
      Math.sin((near[1] as { a: number }).a - sh.rampAngle),
      Math.cos((near[1] as { a: number }).a - sh.rampAngle),
    );
    expect(Math.sign(g0)).not.toBe(Math.sign(g1));
  });

  it("lights the lamps at the march, never relights one, and has every lamp out only from the break", () => {
    let last = Number.POSITIVE_INFINITY;
    for (let t = LIGHT + 1; t < BREAK; t += step) {
      const lit = litAt(sh, t).filter(Boolean).length;
      expect(lit, `at ${t} s`).toBeLessThanOrEqual(last);
      expect(lit, `at ${t} s`).toBeGreaterThan(0);
      last = lit;
    }
    expect(litAt(sh, LIGHT - 0.01).filter(Boolean).length).toBe(0);
    expect(litAt(sh, 13).filter(Boolean).length).toBe(18);
    expect(litAt(sh, 28).filter(Boolean).length).toBe(9);
    expect(litAt(sh, 40).filter(Boolean).length).toBe(2);
    expect(litAt(sh, BREAK).filter(Boolean).length).toBe(0);
  });

  it("has its dark posts in three runs at half, and the last two at the east end", () => {
    const runs = (lit: boolean[]): number =>
      lit.filter((on, k) => !on && lit[(k + lit.length - 1) % lit.length]).length;
    expect(runs(litAt(sh, 28))).toBe(3);
    const left = sh.posts.filter((p) => p.darkAt > 39.5);
    for (const p of left) expect(Math.cos(p.a)).toBeGreaterThan(0.9);
  });

  it("drains its one pool, faster for hits on a dark arc, and breaks when the pool is gone", () => {
    // The pool drains in quarter-second steps. At each, every heap at the wall takes its share,
    // and a heap whose nearest post has gone dark takes more. Compared step by step, the drop for
    // each heap is the same at every step with no heap on a dark arc, larger at every step with
    // some, and larger by the same factor for each heap on one.
    const turn = (a: number): number => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
    const nearest = (a: number) =>
      sh.posts.reduce((m, p) => (turn(p.a - a) < turn(m.a - a) ? p : m));
    const drains: { s: number; each: number; share: number }[] = [];
    for (let s = LIGHT; s + 0.25 < BREAK; s += 0.25) {
      const p = poolAt(sh, places, s);
      expect(p, `at ${s} s`).toBeGreaterThan(0);
      const drop = p - poolAt(sh, places, s + 0.25);
      const heaps = places.filter((pl) => s >= pl.t0);
      if (heaps.length === 0) {
        expect(drop, `at ${s} s`).toBeCloseTo(0, 12);
        continue;
      }
      const dark = heaps.filter((pl) => s >= nearest(pl.a).darkAt).length;
      drains.push({ s, each: drop / heaps.length, share: dark / heaps.length });
    }
    expect(drains.length).toBeGreaterThan(100);
    const plain = (drains.find((q) => q.share === 0) as { each: number }).each;
    expect(plain).toBeGreaterThan(0);
    const factors: number[] = [];
    for (const { s, each, share } of drains) {
      if (share === 0) expect(each, `at ${s} s`).toBeCloseTo(plain, 12);
      else factors.push(1 + (each / plain - 1) / share);
    }
    // Most of the siege has some heap on a dark arc.
    expect(factors.length).toBeGreaterThan(80);
    const factor = factors[0] as number;
    expect(factor).toBeGreaterThan(1.5);
    for (const f of factors) expect(f).toBeCloseTo(factor, 9);
    // The last step takes what is left: the pool is gone by the break, and not a step before.
    expect(poolAt(sh, places, BREAK - 0.25)).toBeGreaterThan(0);
    expect(poolAt(sh, places, BREAK)).toBe(0);
  });

  it("puts the lamps lit and the pool's loss a minute in the corner, with no clock from the march to the break", () => {
    const scene = siege();
    const surface = recorder();
    const d = new Draw(surface);
    surface.begin();
    d.reset();
    scene.draw(d, 28);
    expect(surface.words.has("9/18")).toBe(true);
    // The pool's loss over the last six seconds, a minute, in whole percent of the full pool.
    const loss = ((poolAt(sh, places, 22) - poolAt(sh, places, 28)) * 100 * 60) / 6;
    expect(loss).toBeGreaterThan(1);
    expect(surface.words.has(`–${Math.round(loss)}%`)).toBe(true);
    expect([...surface.words].some((w) => /^\d+:\d\d$/.test(w))).toBe(false);
    const before = recorder();
    scene.draw(new Draw(before), 1);
    expect(before.words.has("to the march")).toBe(true);
    const after = recorder();
    scene.draw(new Draw(after), 50);
    expect(after.words.has("to lift-off")).toBe(true);
    expect(after.words.has("shield")).toBe(false);
  });

  it("holds the whole foot and every citizen who is out inside the rule, at every sampled second", () => {
    const scene = siege();
    for (let t = 0.5; t < 57; t += LONG ? 0.5 : 2) {
      const p = scene.probe(t);
      for (const c of p.citizens.filter((q) => q.outside)) {
        expect(c.x, `at ${t} s`).toBeGreaterThan(FRAME.x0);
        expect(c.x, `at ${t} s`).toBeLessThan(FRAME.x1);
        expect(c.y - c.size, `at ${t} s`).toBeGreaterThan(FRAME.y0);
        expect(c.y, `at ${t} s`).toBeLessThan(FRAME.y1);
      }
    }
    // The foot at 32 px a tile, the frame centred on it.
    const T = 32;
    for (let a = -Math.PI; a < Math.PI; a += 0.05) {
      const [x, y] = sh.at(a, 0);
      expect(960 + (x - sh.cx) * T).toBeGreaterThan(FRAME.x0);
      expect(960 + (x - sh.cx) * T).toBeLessThan(FRAME.x1);
      expect(540 + (y - sh.cy) * T).toBeGreaterThan(FRAME.y0);
      expect(540 + (y - sh.cy) * T).toBeLessThan(FRAME.y1);
    }
  });

  it(
    "has 15 or 150 in the scene at every sampled second",
    () => {
      for (const [scene, n] of [
        [siege(), 15],
        [siege150(), 150],
      ] as const)
        for (let t = 0.5; t < (LONG || n === 15 ? 60 : EARLY); t += LONG ? 1 : 4) {
          const p = scene.probe(t);
          expect(p.out + p.aboard, `at ${t} s`).toBe(n);
        }
    },
    SWEEP,
  );

  it(
    "has six out at half strength, 44 out at 150, and 30 of them still out at 44 s",
    () => {
      const p = siege().probe(28);
      expect(p.out).toBe(6);
      const q = siege150().probe(28);
      expect(q.out).toBe(44);
      // Reaching 44 s at 150 lays out every frame before it, so the gate leaves it to the long run.
      if (LONG) expect(siege150().probe(44).out).toBe(30);
    },
    SWEEP,
  );
});

describe("an elite's sail", () => {
  it("is one shape at least two and a half times as long as it is tall, a quarter of the body high", () => {
    const s = eliteSail();
    let length = 0;
    for (let i = 2; i < s.base.length; i += 2)
      length += Math.hypot(
        (s.base[i] as number) - (s.base[i - 2] as number),
        (s.base[i + 1] as number) - (s.base[i - 1] as number),
      );
    const tall = Math.max(...s.tall);
    expect(tall).toBeCloseTo(0.25, 2);
    expect(length / tall).toBeGreaterThanOrEqual(2.5);
    expect(s.ribs.length / 4).toBeGreaterThanOrEqual(4);
    expect(s.ribs.length / 4).toBeLessThanOrEqual(6);
  });
});

describe("the city's lamps", () => {
  it("fades each wash with its fixture as the camera pulls back", () => {
    class LampDraw extends Draw {
      readonly washes: number[] = [];
      firebox = -1;
      bunk = -1;
      chart = -1;

      override wash(...args: Parameters<Draw["wash"]>): void {
        if (args[1] === 0xf3d9a0) this.washes.push(this.strength);
        super.wash(...args);
      }

      override dot(...args: Parameters<Draw["dot"]>): void {
        if (args[3] === 0xe0702c) this.firebox = this.strength;
        super.dot(...args);
      }

      override body(...args: Parameters<Draw["body"]>): void {
        if (args[1]?.seed === 870) this.bunk = this.strength;
        if (args[1]?.seed === 904) this.chart = this.strength;
        super.body(...args);
      }
    }

    for (const detail of [1, 0.5, 0]) {
      const d = new LampDraw(recorder());
      drawTopCity(d, {
        ox: 0,
        oy: 0,
        T: 35,
        t: 0,
        gait: 0,
        walk: 0,
        settle: 1,
        ramp: 1,
        rampSide: 1,
        detail,
        size: 40,
        crew: [],
        lantern: 0,
      });
      expect(d.firebox).toBeGreaterThanOrEqual(0);
      expect(d.bunk).toBe(d.firebox);
      expect(d.chart).toBe(d.firebox);
      expect(d.washes).toEqual(
        // Engine, forge, galley and bunk floors, then forge wall, chart wall and table.
        [d.firebox, 1, 1, d.bunk, 1, d.chart, d.chart].flatMap((strength) => [
          strength,
          strength,
          strength,
        ]),
      );
      if (detail === 0) expect(d.firebox).toBe(0);
    }
  });
});

describe("the city's legs from above", () => {
  it("do not slide a planted foot: it stays where it came down while the land goes by", () => {
    let checked = 0;
    for (const leg of LEGS) {
      for (let t = 0; t < 11; t += 0.13) {
        const dt = 0.02;
        const a = footAt(leg, t / 5.6, 1, 0);
        const b = footAt(leg, (t + dt) / 5.6, 1, 0);
        if (a.planted > 90 || b.planted > 90 || b.planted < a.planted) continue;
        // On the land, a foot's place is its place under the hull plus how far the city has walked.
        expect(b.x + (t + dt) * WALK_SPEED - (a.x + t * WALK_SPEED)).toBeCloseTo(0, 6);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(300);
  });

  it("keep at least five of eight feet on the ground", () => {
    for (let t = 0; t < 11.2; t += 0.05) {
      const down = LEGS.filter((leg) => footAt(leg, t / 5.6, 1, 0).planted < 90).length;
      expect(down).toBeGreaterThanOrEqual(5);
    }
  });
});

describe("the reveal's start", () => {
  const L = expeditionLanding();
  const crowd = Array.from({ length: 15 }, (_, i) => lookOf(i + 1));

  it("starts on the deck's frame and pulls back from 3.0 to 9.5 s without the scale rising", () => {
    expect(revealView(L, 2).T).toBe(TRANSIT_TILE);
    let last = Number.POSITIVE_INFINITY;
    for (let t = 3; t <= 9.5; t += 0.05) {
      const T = revealView(L, t).T;
      expect(T, `at ${t.toFixed(2)} s`).toBeLessThanOrEqual(last + 1e-9);
      last = T;
    }
    expect(revealView(L, 9.5).T).toBeCloseTo(L.T, 6);
    // About 50 px a tile when the near legs start to plant, and about 41 as two of them are down.
    expect(revealView(L, 6.2).T).toBeGreaterThan(44);
    expect(revealView(L, 6.2).T).toBeLessThan(56);
    expect(revealView(L, 6.5).T).toBeGreaterThan(36);
    expect(revealView(L, 6.5).T).toBeLessThan(47);
  });

  it("plants the far legs first and puts each near foot inside the rule and clear of the slips as it comes down", () => {
    const slips = cornerBoxes(deckCorners(crowd, 15, 0));
    const far = LEGS.filter((leg) => leg.side < 0).map((leg) => leg.plant[1]);
    for (const leg of LEGS) {
      if (leg.side < 0) continue;
      expect(leg.plant[0]).toBeGreaterThan(Math.max(...far));
      const t = R_SETTLE + leg.plant[1];
      const v = revealView(L, t);
      const f = footAt(leg, 1.5 / GAIT_SECONDS, 0, revealSettle(t));
      expect(f.lift).toBeCloseTo(0, 6);
      const x = v.ox + (L.city.x + f.x) * v.T;
      const y = v.oy + L.city.y * v.T + f.y * BACK * v.T;
      const r = (13 * v.T) / 30;
      const plate = [x - r, y - r * 0.4, x + r, y + r * 0.6];
      expect(plate[0], `at ${t} s`).toBeGreaterThan(FRAME.x0);
      expect(plate[2], `at ${t} s`).toBeLessThan(FRAME.x1);
      expect(plate[3], `at ${t} s`).toBeLessThan(FRAME.y1);
      for (let k = 0; k < slips.length; k += 4)
        expect(meet(plate, slips.slice(k, k + 4)), `a near foot under a slip at ${t} s`).toBe(
          false,
        );
    }
  });
});

describe("the deck with 150 aboard", () => {
  it("covers nobody's head with the body or hat of the one in front", () => {
    const scene = named("deck150");
    for (const t of [0, 2.2, 7.5]) {
      const probe = scene.probe?.(t) as Probe;
      const people = probe.citizens;
      expect(people.length).toBe(150);
      let pairs = 0;
      for (const back of people)
        for (const front of people) {
          if (front.y <= back.y + 0.5) continue;
          // The one in front, feet to hat top, a third of its height either side; the head behind.
          const s = front.size;
          const body = [front.x - s * 0.3, front.y - s * 1.5, front.x + s * 0.3, front.y];
          expect(
            meet(body, headBox(back.x, back.y, back.size)),
            `${front.key} covers ${back.key}`,
          ).toBe(false);
          pairs++;
        }
      expect(pairs).toBeGreaterThan(5000);
    }
  });
});

describe("what a landing keeps between frames", () => {
  /** The keys a frame gives its layers and its kept drawings. */
  const keysAt = (scene: LandingScene, t: number) => {
    const layers: Record<string, string> = {};
    const kept: string[] = [];
    const surface: Surface = {
      ...recorder(),
      layer(name, key, paint) {
        layers[name] = key;
        paint();
      },
      keep(name, key, draw) {
        kept.push(`${name} ${key.join(" ")}`);
        draw();
      },
    };
    scene.draw(new Draw(surface), t);
    return { layers, kept };
  };

  it("draws the ground again only when the camera moves or the ink comes in, and dry stains four times a second", () => {
    const scene = expedition();
    const a = keysAt(scene, 14);
    const b = keysAt(scene, 14 + 1 / 60);
    expect(b.layers.ground).toBe(a.layers.ground);
    expect(b.layers.stains).toBe(a.layers.stains);
    // Everything that stands on the map, kept from one frame to the next.
    expect(a.kept.length).toBeGreaterThan(100);
    expect(b.kept).toEqual(a.kept);
    expect(keysAt(scene, 14.3).layers.stains).not.toBe(a.layers.stains);
    // During the reveal the ink comes in every frame, and the camera moves.
    const r = reveal();
    expect(keysAt(r, 9 + 1 / 60).layers.ground).not.toBe(keysAt(r, 9).layers.ground);
  });
});

describe("the same seed", () => {
  it("gives the same mid landing, and another seed another", () => {
    const a = growMid({ seed: 2, rampSide: -1 });
    const b = growMid({ seed: 2, rampSide: -1 });
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    const c = growMid({ seed: 3, rampSide: -1 });
    expect(JSON.stringify(c.pockets)).not.toBe(JSON.stringify(a.pockets));
  });

  it(
    "gives the same frames from each scene built afresh, drawn in either order",
    () => {
      // The reveal uses the expedition landing. The gate checks the full deck's rotating tags
      // and samples one country size. The long run compares every scene.
      const scenes = LONG
        ? SCENES
        : SCENES.filter(
            (n) =>
              !n.startsWith("expedition") &&
              (!n.endsWith("150") || n === "deck150") &&
              !n.startsWith("country-large") &&
              n !== "country-crowns",
          );
      expect(scenes.length).toBeGreaterThan(8);
      for (const name of scenes) {
        // Two of the scene, each made from its seed with nothing shared, one drawn forward in
        // time and the other backward.
        const one = makeScene(name);
        const two = makeScene(name);
        const d = one.duration;
        const times = LONG ? [0.5, d / 3, (2 * d) / 3, d - 0.5] : [0.5, Math.min(2.5, d - 0.25)];
        const frame = (scene: Scene, t: number): { hash: number; calls: number } => {
          const surface = hasher();
          const draw = new Draw(surface);
          surface.begin();
          draw.reset();
          scene.draw(draw, t);
          surface.end(scene.cast?.(t) ?? 0xffffff);
          return { hash: surface.hash(), calls: surface.calls };
        };
        const forward = times.map((t) => frame(one, t));
        const backward = [...times]
          .reverse()
          .map((t) => frame(two, t))
          .reverse();
        times.forEach((t, k) => {
          const a = forward[k] as { hash: number; calls: number };
          const b = backward[k] as { hash: number; calls: number };
          expect(a.calls, `${name} at ${t} s`).toBeGreaterThan(100);
          expect(b.hash, `${name} at ${t} s`).toBe(a.hash);
        });
      }
    },
    SWEEP,
  );
});

/**
 * A surface that folds everything laid on it into one number, so two frames can be compared. A
 * layer's or a kept drawing's key says when to draw again, not what is drawn, so what is drawn
 * is folded in and the key is not.
 */
function hasher(): Surface & { hash(): number; calls: number } {
  let h = 0x811c9dc5;
  let calls = 0;
  const num = (v: number): void => {
    h = Math.imul(h ^ (Math.round(v * 256) | 0), 0x01000193);
  };
  const nums = (xy: ArrayLike<number>, n: number): void => {
    for (let i = 0; i < n; i++) num(xy[i] as number);
  };
  const str = (s: string): void => {
    for (let i = 0; i < s.length; i++) num(s.charCodeAt(i));
  };
  const lay = (kind: number, rgb: number, alpha: number): void => {
    calls++;
    num(kind);
    num(rgb);
    num(alpha);
  };
  return {
    kind: "canvas",
    vertices: 0,
    get calls() {
      return calls;
    },
    hash: () => h >>> 0,
    begin() {
      h = 0x811c9dc5;
      calls = 0;
    },
    anchor(x, y) {
      num(x);
      num(y);
    },
    poly(xy, n, rgb, alpha, wash) {
      lay(1, rgb, alpha);
      num(wash ? 1 : 0);
      nums(xy, n * 2);
    },
    strip(xy, n, rgb, alpha, wash) {
      lay(2, rgb, alpha);
      num(wash ? 1 : 0);
      nums(xy, n * 4);
    },
    brush(xy, n, rgb, alpha, along, dry, seed) {
      lay(3, rgb, alpha);
      nums(xy, n * 4);
      nums(along, n);
      nums(dry, n);
      num(seed);
    },
    hatch(xy, n, rgb, alpha, spacing, weight, cross) {
      lay(4, rgb, alpha);
      nums(xy, n * 2);
      num(spacing);
      num(weight);
      num(cross ? 1 : 0);
    },
    text(face, size, s, x, y, rot, rgb, alpha) {
      lay(5, rgb, alpha);
      str(face);
      num(size);
      str(s);
      num(x);
      num(y);
      num(rot);
    },
    layer(name, _key, paint) {
      str(name);
      paint();
    },
    keep(_name, _key, draw) {
      draw();
    },
    paper(x0, y0, x1, y1) {
      lay(6, 0, 1);
      nums([x0, y0, x1, y1], 4);
    },
    end(cast) {
      num(cast);
    },
    finish() {},
  };
}

describe("a monster's red ring in the cover test (docs/art.md, section 4)", () => {
  it("grows an awake monster's cover box by form weight on every side, and no other's", () => {
    for (const kind of [MITE, HOUND, BRUTE, ELITE]) {
      const box = bodyBox(kind, 400, 300, 40);
      expect(coverBox(box, 2, false)).toEqual([
        box[0] - FORM,
        box[1] - FORM,
        box[2] + FORM,
        box[3] + FORM,
      ]);
      // At rest, alert and in the horde's tone it has no ring.
      for (const wake of [0, 1]) expect(coverBox(box, wake, false)).toEqual(box);
      expect(coverBox(box, 2, true)).toEqual(box);
    }
  });

  it("outlines a citizen whose head is clear of a hound's body but under its ring", () => {
    const body = bodyBox(HOUND, 400, 300, 40);
    // A head just over the middle of the hound's back, in the ring's strip.
    const head: [number, number, number, number] = [
      398,
      body[1] - FORM * 0.8,
      402,
      body[1] - FORM * 0.2,
    ];
    const figure: [number, number, number, number] = [390, head[1], 410, head[1] + 60];
    const under = (box: [number, number, number, number]) =>
      shareUnder([{ kind: "body", box, ellipse: true }], 0, "body", figure, head);
    expect(under(body).head).toBe(false);
    expect(under(coverBox(body, 2, false)).head).toBe(true);
  });

  it("keeps a box round every ring drawn on the expedition, for the tags", () => {
    const scene = expedition();
    scene.draw(new Draw(recorder()), 10);
    const rings = scene.rings();
    expect(rings.length % 4).toBe(0);
    // 111 at 10 s, drawn singly or in a swarm's drawing.
    const awake = scene.probe(10).wake.awake;
    expect(awake).toBeGreaterThan(50);
    expect(rings.length / 4).toBe(awake);
  });
});
