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
  createCity,
  landed,
  landingFor,
  MARCH,
  PACK_KINDS,
  RAMP_DOWN,
  readMessage,
  SIGHTING,
  step,
  terrainOf,
  tickMessage,
  type World,
} from "@idlin/sim";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { shippedPrograms } from "../../../sim/src/testing.ts";
import { TRANSIT_TILE } from "./deck.ts";
import { Draw } from "./draw.ts";
import * as oldFigure from "./figure.ts";
import * as sheetFigure from "./live-citizen.ts";
import { type SiteLanding, siteLanding } from "./sitemap.ts";
import { FRAME, tagSize } from "./stage.ts";
import type { Face, Surface } from "./surface.ts";
import { type WorldProbe, WorldScene } from "./world.ts";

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

const programs = shippedPrograms();
const crowd = readFileSync(
  new URL("../../../../content/chat/crowd-15.txt", import.meta.url),
  "utf8",
);

/** What the scene showed at each moment asked for, and what the world held then. */
interface Seen {
  tick: number;
  probe: WorldProbe;
  words: Set<string>;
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
  figures: { id: number; aboard: boolean; cover: boolean; x: number; y: number; size: number }[];
  oldFigures: number;
}

const seen = new Map<number, Seen>();
const scene = new WorldScene();
/** The moments looked at, in ticks from the first 0:00. */
const AT = [
  1200, 1500, 1800, 1840, 1880, 2600, 3000, 3300, 5800, 7020, 7270, 7290, 7310, 9610,
] as const;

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
  const chat = new Chat({ crowd: parseCrowd(crowd), start: world.tick });
  for (const at of AT) {
    // The scene is handed the ticks before each moment, and draws the last second of them as a
    // page would, three frames a tick; and every tick while the ramp is watched.
    while (world.tick < at) {
      const events = step(world, chat.take(world.tick));
      const watched = rampWatch(world);
      if (world.tick > at - 40 || watched)
        scene.take(readMessage(tickMessage(world, events), null, programs));
      if (watched) watchRamp(world, watched);
      else lastFeet = null;
      if (world.tick > at - 10)
        for (const k of [0, 1, 2]) scene.draw(new Draw(recorder()), (world.tick + k / 3) / 10);
    }
    const surface = recorder();
    const old = vi.spyOn(oldFigure, "drawCitizen");
    const sheet = vi.spyOn(sheetFigure, "drawLiveCitizen");
    scene.draw(new Draw(surface), at / 10);
    const figures = sheet.mock.calls.map(([, look, art, x, y, size, cover]) => ({
      x,
      y,
      size,
      id: look.id,
      aboard: art.aboard === true,
      cover: cover === true,
    }));
    const oldFigures = old.mock.calls.length;
    old.mockRestore();
    sheet.mockRestore();
    seen.set(at, {
      tick: at,
      probe: scene.probe(at / 10),
      words: surface.words,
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
}, 120_000);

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

  it("outlines the fighter behind the transit mast at the same feet", () => {
    const { citizens, figures } = at(1200);
    const id = citizens.find((c) => c.name === "moss_and_mud")?.id;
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
    // about, so at some ticks every citizen out is mid-step and none can be checked.
    const { probe, citizens, left, top, land } = at(3300);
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
      if (!drawn || c.moving || c.ramp) continue;
      expect(drawn.x).toBeCloseTo(land.ox + (c.x - left + 0.5) * land.T, 6);
      expect(drawn.y).toBeCloseTo(land.oy + (c.y - top + 0.5) * land.T, 6);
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
    // The stand-in breaks the shield at 11:37 and lift-off is 30 seconds on.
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
