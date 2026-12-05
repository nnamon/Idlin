// Mockup hack for #530 (not for main): six seconds of transit at 100 px a
// tile, made twice, for the art director's open question on how the land
// moves under the walking city.
//
//   T1  the land moves on the tick, on the city's drawings: 4.4 px a tick.
//   T2  the land moves on every frame, and the planted feet are carried
//       with it, so a planted leg is redrawn on every frame.
//
// In both, the rest is on the tick: a leg in the air, the hull's ride, the
// footfall's dust, the swing of hung things, and the figures on the deck.
// The gait is the direction's: a leg is in the air 17 ticks (off the ground
// in 3, carried for 11, held over its mark for 2, down in 1) and planted for
// 39, legs 7 ticks apart, so a foot lands every 0.7 s somewhere round the
// hull. On the tick after a footfall the hull drops 0.06 of a tile and comes
// back over three ticks with one overshoot of 2 px. Hung things swing after
// a footfall for three ticks and hang still for the rest.
//
// What is held: the deck's clockwork (gauges, fire, pump, smoke, flags) is
// drawn at one moment throughout. Citizens at idle, sitting, asleep, at the
// rail, at the map and in the nest change drawing every 4 s, offset by id;
// the rest (smith, bench, cook, stoker, carrier, helm, gunners) change on
// every tick.

import { CONTOUR, type Draw, FORM, INK, PAPER } from "./draw.ts";
import { lookOf, type Look } from "./figure.ts";
import { hash } from "./geom.ts";
import type { Scene } from "./scenes.ts";
import { BACK, cornerBoxes, drawCorners, drawFrameRule, drawPlacedTags, TagTimeline, tagSize } from "./stage.ts";
import type { TagWant } from "./stage.ts";
import type { Act } from "./city.ts";
import {
  BELLY_WALK,
  type Crew,
  crowdStations,
  drawTopCity,
  type Foot,
  LEGS,
  lanternAt,
  type Station,
  stayLines,
  type TopCity,
  TRANSIT,
} from "./topcity.ts";
import {
  crewPlaces,
  deckCorners,
  drawTransitPlan,
  placeBox,
  tagAnchor,
  TRANSIT_TILE,
  TRANSIT_X,
  TRANSIT_Y,
  transitSize,
} from "./deck.ts";

export type TransitMode = "T1" | "T2";

/** Ticks a gait cycle, and ticks a foot is in the air. */
const CYCLE = 56;
const AIR = 17;
/** Tiles the land moves a tick: 4.4 px at 100 px a tile. */
const V = 0.044;
/** Where a foot comes down and where it leaves the ground, along the hull from its rest. */
const FRONT = 0.88;
const BACK_MARK = FRONT - V * (CYCLE - AIR + 1);
const LIFT = 0.55;
/**
 * The scene's first tick on the gait clock. With 49 the two middle far legs step in the clip: the
 * one left of the mast lifts on tick 0 and lands on 16, the one right of it lifts on 14 and lands
 * on 30.
 */
const START = 49;

const ease = (u: number): number => u * u * (3 - 2 * u);

/** Where the leg is in its cycle on tick `n`: 0 to 16 in the air (16 the down drawing), 16 to 55 planted. */
const phaseOf = (leg: number, n: number): number => {
  const off = Math.round(((LEGS[leg] as (typeof LEGS)[number]).phase * CYCLE) % CYCLE);
  return (((n + off) % CYCLE) + CYCLE) % CYCLE;
};

/** A foot on tick `n`, with `frac` of the way to the next tick for a planted foot (T2 only). */
function footOn(leg: number, n: number, frac: number): Foot {
  const def = LEGS[leg] as (typeof LEGS)[number];
  const out = Math.sign(def.x) || 1;
  const rx = def.x * 1.6 + out * 2.0;
  const ry = def.side * def.reach;
  const a = phaseOf(leg, n);
  let x: number;
  let lift = 0;
  let planted = 99;
  if (a < 3) {
    x = BACK_MARK;
    lift = LIFT * [0.22, 0.55, 0.85][a]!;
  } else if (a < 14) {
    const u = (a - 2) / 12;
    x = BACK_MARK + (FRONT + 2 * V - BACK_MARK) * ease(u);
    lift = LIFT * (0.9 + 0.1 * Math.sin(Math.PI * u));
  } else if (a < 16) {
    x = FRONT + V * (16 - a);
    lift = LIFT * (a === 14 ? 0.45 : 0.3);
  } else {
    // On the ground: it goes back with the land.
    x = FRONT - V * (a - 16 + frac);
    planted = (a - 16) / 10;
  }
  return { x: rx + x, y: ry, lift, planted };
}

/** The hull's belly and the swing of hung things on tick `n`: they answer the last footfall. */
function rideOn(n: number): { belly: number; sway: number } {
  let belly = BELLY_WALK;
  let sway = 0;
  for (let i = 0; i < LEGS.length; i++) {
    const since = phaseOf(i, n) - 16;
    belly += [0, -0.06, -0.02, 0.02][since] ?? 0;
    const side = (LEGS[i] as (typeof LEGS)[number]).x > 0 ? 1 : -1;
    sway += ([0, 0.1, -0.06, 0.03][since] ?? 0) * side;
  }
  return { belly, sway };
}

/** The dust of a footfall, one drawing a tick for four ticks, at 100 px a tile. */
function footfallOn(d: Draw, f: Foot, leg: number): void {
  const m = Math.round(f.planted * 10);
  if (m > 3) return;
  const key = leg * 37 + 5;
  const r = [44, 66, 88, 104][m] as number;
  const every = m < 2 ? 1 : m === 2 ? 2 : 4;
  for (let i = 0; i < 12; i += every) {
    const a = (i / 12) * Math.PI * 2 + hash(key, i) * 0.4;
    const r0 = r * (0.8 + hash(i, key) * 0.1);
    const r1 = r * (m === 3 ? 0.9 : 1.0 + hash(i, key + 1) * 0.16);
    d.line(
      Math.cos(a) * r0,
      Math.sin(a) * r0 * BACK * 0.55,
      Math.cos(a) * r1,
      Math.sin(a) * r1 * BACK * 0.55,
      a > Math.PI || m > 1 ? FORM : CONTOUR,
      key + i,
    );
  }
  for (let i = 0; i < 4; i++) {
    const side = i % 2 ? 1 : -1;
    const px = side * (30 + m * 22 + i * 9);
    const py = -6 - m * 9 * (0.5 + hash(i, key + 2));
    if (m < 3) {
      const pr = 8 + m * 5 + i * 2;
      d.fill(d.round(px, py, pr, pr * 0.7, 8, key + i), PAPER, 0.7, true);
      d.curve(d.round(px, py, pr, pr * 0.7, 8, key + i).slice(), FORM, key + 20 + i, true);
    } else d.dot(px, py + 10, 2.2, INK, 0.8);
  }
}

const HELD_ACTS: ReadonlySet<Act> = new Set(["idle", "sit", "sleep", "rail", "map", "lookout"]);

export function transitScene(mode: TransitMode): Scene {
  const count = 15;
  const crowd: Look[] = Array.from({ length: count }, (_, i) => lookOf(i + 1));
  const stations: Station[] = crowdStations(count);
  const size = transitSize(count);
  const crew: Crew[] = crowd.map((look, i) => ({ look, station: stations[i] as Station }));
  const tickOf = (t: number): number => Math.floor(t * 10 + 1e-6);
  /** Sets the hooks for scene time `t`, and gives the city on that tick. */
  const set = (t: number): TopCity => {
    const n = tickOf(t) + START;
    const frac = mode === "T2" ? t * 10 - tickOf(t) : 0;
    TRANSIT.foot = (leg) => footOn(leg, n, frac);
    TRANSIT.ride = rideOn(n);
    TRANSIT.footfall = footfallOn;
    TRANSIT.crewT = (id, act) =>
      HELD_ACTS.has(act) ? Math.floor(n / 40 + hash(id, 77)) * 4 : n / 10;
    return {
      ox: TRANSIT_X,
      oy: TRANSIT_Y,
      T: TRANSIT_TILE,
      // The deck's clockwork is held at one moment.
      t: 1,
      gait: 0,
      walk: 1,
      settle: 0,
      ramp: 0,
      rampSide: 1,
      detail: 1,
      size,
      crew,
      lantern: 0,
    };
  };
  const tags = new TagTimeline((t) => {
    const c = { ...set(t), t: (tickOf(t) + START) / 10 };
    const places = crewPlaces(c);
    const taken = cornerBoxes(deckCorners(crowd, count, tickOf(t) / 10));
    for (const p of places) taken.push(...placeBox(p));
    const [lx, ly] = lanternAt(c);
    const ls = Math.max(5, 0.26 * c.T);
    taken.push(lx - ls * 1.3, ly - ls * 1.6, lx + ls * 1.3, ly + ls * 1.3);
    const wants: TagWant[] = places.map((p) => ({
      key: p.look.id,
      ...tagAnchor(p),
      name: p.look.name,
      rgb: p.look.cloak,
      size: tagSize(),
    }));
    return { wants, taken, must: true, lines: stayLines(c) };
  });
  return {
    duration: 6,
    draw(d: Draw, t: number): void {
      const n = tickOf(t) + START;
      const travel = mode === "T2" ? (t * 10 + START) * V : n * V;
      const c = set(t);
      drawTransitPlan(d, c.ox, c.oy, c.T, travel, 1);
      drawTopCity(d, c);
      drawCorners(d, deckCorners(crowd, count, tickOf(t) / 10));
      // Tags are placed on the tick.
      drawPlacedTags(d, tags.get(tickOf(t) / 10));
      drawFrameRule(d);
    },
  };
}

/** For the clip notes: on which scene ticks each leg lands, in frame or not. */
export function transitFootfalls(): { leg: number; tick: number }[] {
  const out: { leg: number; tick: number }[] = [];
  for (let s = 0; s < 60; s++)
    for (let i = 0; i < LEGS.length; i++) if (phaseOf(i, s + START) === 16) out.push({ leg: i, tick: s });
  return out;
}
