// The live viewer's scene: the world as the viewer messages have it, drawn
// with the look target's renderer (docs/art.md, sections 7, 11 and 12). The
// cycle's beats choose the shot. In transit the frame is the deck, with
// everyone aboard where the sim has them. As the legs plant the walk stops,
// the hull settles and the camera pulls back on the mast to the whole
// landing while the map is inked outward from the city, on the reveal's
// clock (expeditions.ts). The landing stays whole in frame until lift-off,
// and then the reveal runs backwards and the camera closes on the deck.
//
// Every moment is drawn at `t`, seconds on the sim's clock (its tick, plus the
// part of a tick since), so a tick always gives the same camera and the same
// corners, however the page came to it.

import {
  type BeatSpan,
  beat,
  breakAt,
  type Cycle,
  cityOf,
  LEGS_PLANT,
  landed,
  landingFor,
  landingLevels,
  liftAt,
  MARCH,
  type Message,
  nextStart,
  RAMP_DOWN,
  TICKS_PER_SECOND,
  type World,
} from "@idlin/sim";
import { GAIT_SECONDS } from "./city.ts";
import {
  crewPlaces,
  drawTransitPlan,
  placeBox,
  TRANSIT_TILE,
  TRANSIT_X,
  TRANSIT_Y,
  tagAnchor,
  transitSize,
} from "./deck.ts";
import type { Draw } from "./draw.ts";
import { R_HALT, R_MOVE, revealMove, revealSettle, revealView } from "./expeditions.ts";
import { standing, walking } from "./figure.ts";
import { clamp, lerp, smooth } from "./geom.ts";
import { unfinishedEdge, type View } from "./land.ts";
import { type LandingProbe, type LandingScene, landingScene, type Stage } from "./landing.ts";
import { type AboardNow, MessageFeed } from "./message.ts";
import type { Probe } from "./scenes.ts";
import { type SiteLanding, siteLanding, sizeLabel } from "./sitemap.ts";
import {
  BACK,
  type Corners,
  cornerBoxes,
  drawCorners,
  drawFrameRule,
  drawPlacedTags,
  LiveTags,
  type PlacedTag,
  type TagWant,
  tagSize,
} from "./stage.ts";
import {
  type Crew,
  drawTopCity,
  HULL_DEEP,
  halfWidth,
  hullRide,
  lanternAt,
  type Station,
  stayLines,
  type TopCity,
  WALK_SPEED,
} from "./topcity.ts";
import type { Reveal } from "./vale.ts";

/** Seconds of a tick. */
const TICK = 1 / TICKS_PER_SECOND;
/** The walk slows to a stop over this long before the legs plant. */
const HALT = R_HALT;
/** The camera has pulled back to the whole landing this long after the plant. */
const REVEALED = R_MOVE[1] - R_HALT;
/** The ramp comes down over this long, ending as the sim lowers it. */
const LOWER = 2;
/** Leaving: the reveal runs backwards and the camera closes on the deck in this long from lift-off. */
const LEAVE = 4;
/** With more than this many aboard in transit, at most 24 are named at once. */
const NAMED = 40;

/**
 * The second of the reveal that the city and the camera are at, `since` seconds after lift-off:
 * the reveal's move from the deck to the landing run backwards over LEAVE, and on past its start.
 */
const leaving = (since: number): number => R_MOVE[1] - (since * (R_MOVE[1] - R_MOVE[0])) / LEAVE;
/** How far the city walks again `since` seconds after lift-off, 0 to 1: the reveal's halt run backwards. */
const walkAfterLift = (since: number): number =>
  1 - smooth(R_HALT - 0.5, R_HALT + 0.2, leaving(since));
/** Seconds from lift-off until the legs take their first step. */
const WALK_OFF = ((R_MOVE[1] - R_HALT - 0.2) * LEAVE) / (R_MOVE[1] - R_MOVE[0]);

/** What the shot is at a moment. */
export type Shot = "none" | "transit" | "reveal" | "landing" | "leaving";

/** What the tests and the capture ask of a moment, without drawing it. */
export interface WorldProbe {
  shot: Shot;
  view: View;
  /** Citizens on the deck, as drawn: who, feet on screen, height. */
  aboard: { id: number; x: number; y: number; size: number }[];
  /** Citizens drawn off the deck, those on the ramp among them: who, feet on screen, height. */
  out: { id: number; x: number; y: number; size: number }[];
  tags: readonly PlacedTag[];
  corners: Corners | null;
  /** On a landing: what landing.ts says of the moment. */
  landing?: Probe & LandingProbe;
}

/** A landing the city stood on, and what the scene keeps for it. */
interface Stop {
  land: SiteLanding;
  scene: LandingScene;
  /** The sim's clock when its legs planted, and when it lifted off if it has. */
  plant: number;
  lift: number;
  /** The beats it was in by then, for its corners. */
  rampAt: number;
  march: number;
  broke: number;
  liftAt: number;
  /** Tiles the city had walked when it lifted off the landing before, and when this one's legs planted. */
  base: number;
  rest: number;
}

export class WorldScene {
  readonly feed = new MessageFeed();
  /** The landing the city stands on, or last stood on. */
  private stop: Stop | null = null;
  /** When the city last lifted off, on the sim's clock, if this scene saw it. */
  private lifted = Number.NEGATIVE_INFINITY;
  private transitTags: LiveTags | null = null;
  private lastShot: Shot = "none";

  constructor() {
    this.feed.deckSpot = (x, y, t) => this.deckSpot(x, y, t);
  }

  /**
   * Takes the world server's message for a tick. The landing the city sets down on is made here,
   * as the message for the plant comes, and not while a frame is drawn.
   */
  take(message: Message): void {
    const before = this.feed.latest;
    const world = message.world;
    const at = world.tick * TICK;
    this.feed.take(message, at);
    const cycle = world.cycle;
    if (!cycle) return;
    const down = landed(cycle, world.tick);
    if (down) {
      const sim = landingFor(cycle.city, cycle.landing);
      const land = siteLanding(sim);
      const plant = (cycle.start + LEGS_PLANT) * TICK;
      if (!this.stop || this.stop.land !== land || this.stop.plant !== plant) {
        // A new landing is a new map object and a new scene: nothing drawn for the last carries over.
        this.stop = this.makeStop(land, plant);
      }
      const stop = this.stop;
      stop.rampAt = (cycle.start + RAMP_DOWN) * TICK;
      stop.march = (cycle.start + MARCH) * TICK;
      stop.broke = cycle.broke > 0 ? breakAt(cycle) * TICK : Number.POSITIVE_INFINITY;
      stop.liftAt = liftAt(cycle) * TICK;
      stop.lift = Number.POSITIVE_INFINITY;
    } else if (before?.cycle && landed(before.cycle, before.tick) && this.stop) {
      this.stop.lift = at;
      this.lifted = at;
    }
  }

  private makeStop(land: SiteLanding, plant: number): Stop {
    // The legs keep their step from one landing to the next.
    const base = this.stop && Number.isFinite(this.stop.lift) ? this.stop.rest : 0;
    const stop: Stop = {
      base,
      rest: base + walkedBy(plant, this.walkSpan().start, plant),
      land,
      plant,
      lift: Number.POSITIVE_INFINITY,
      rampAt: plant + (RAMP_DOWN - LEGS_PLANT) * TICK,
      march: plant + (MARCH - LEGS_PLANT) * TICK,
      broke: Number.POSITIVE_INFINITY,
      liftAt: Number.POSITIVE_INFINITY,
      scene: null as unknown as LandingScene,
    };
    const edge = unfinishedEdge(land);
    const stage: Stage = {
      land,
      feed: this.feed,
      live: true,
      seconds: Number.POSITIVE_INFINITY,
      sizes: land.sizes,
      view: (t) => this.landingView(stop, t),
      size: (t) => lerp(this.aboardSize(), land.sizes.citizen, this.pulled(stop, t)),
      city: (t) => {
        const pose = this.cityPose(t);
        const e = this.pulled(stop, t);
        const size = lerp(this.aboardSize(), land.sizes.citizen, e);
        return {
          ...pose,
          rampSide: land.rampSide,
          detail: 1 - e,
          size,
          crew: this.crew(t),
          lantern: 0.2,
        };
      },
      // The ground is kept while the reveal object stays the same, so once the map is inked the
      // same one is given every frame.
      reveal: (t) => {
        const since = t - stop.plant;
        if (t >= stop.lift)
          return this.inked(stop, REVEALED * (1 - clamp((t - stop.lift) / LEAVE)), edge);
        if (since >= REVEALED + 1.2) return edge;
        return this.inked(stop, since, edge);
      },
      black: () => null,
      heaps: true,
      lettering: (t) => {
        const e = this.pulled(stop, t);
        return e <= 0.001 || e >= 0.999 ? 1 : clamp(Math.abs(e - 0.5) * 2 - 0.6) / 0.4;
      },
      corners: (t) => this.corners(t),
    };
    stop.scene = landingScene(stage);
    return stop;
  }

  /** What the frame shows at `t`. */
  shotAt(t: number): Shot {
    const world = this.feed.latest;
    if (!world?.cycle) return "none";
    const stop = this.stop;
    if (stop && t >= stop.lift) return t < stop.lift + LEAVE ? "leaving" : "transit";
    if (stop && landed(world.cycle, world.tick))
      return t < stop.plant + REVEALED ? "reveal" : "landing";
    return "transit";
  }

  /** The second of the reveal (expeditions.ts) that a landing is at, at `t`. */
  private revealAt(stop: Stop, t: number): number {
    return t >= stop.lift ? leaving(t - stop.lift) : t - stop.plant + R_HALT;
  }

  /** How far the camera has pulled back from the deck toward the landing, 0 to 1. */
  private pulled(stop: Stop, t: number): number {
    return revealMove(this.revealAt(stop, t));
  }

  /** A citizen's height aboard in transit. */
  private aboardSize(): number {
    return transitSize(this.feed.counts()[1]);
  }

  /**
   * When the city last lifted off, as this scene saw it or else as the cycle has it, and when its
   * legs plant next, or planted on the landing it stands on. `start` is when the lift-off its walk
   * runs from was: the same, but for the first cycle of a world, which starts walking.
   */
  private walkSpan(): { from: number; start: number; plant: number } {
    const world = this.feed.latest;
    const cycle = world?.cycle;
    if (!world || !cycle) return { from: 0, start: 0, plant: Number.POSITIVE_INFINITY };
    // After a break that came early the cycle keeps its 0:00 until the next one.
    const gone = world.tick >= liftAt(cycle);
    const next = gone ? nextStart(cycle) : cycle.start;
    const seen = Number.isFinite(this.lifted);
    const from = seen ? this.lifted : (gone ? liftAt(cycle) : cycle.start) * TICK;
    const start = !seen && cycle.count === 1 && !gone ? from - WALK_OFF - LEAVE : from;
    return { from, start, plant: (next + LEGS_PLANT) * TICK };
  }

  /**
   * The city's walk, settle and ramp at `t`. From lift-off the reveal runs backwards: the ramp
   * goes up, the hull rises off its knees and the legs walk off. In transit it walks, and slows
   * to a stop over the last HALT seconds before the legs plant. On a landing it settles on the
   * reveal's clock, and the ramp comes down as the sim lowers it.
   */
  private cityPose(t: number): Pick<TopCity, "gait" | "walk" | "settle" | "ramp"> {
    const world = this.feed.latest;
    const cycle = world?.cycle ?? null;
    const stop = this.stop;
    const down = stop && t < stop.lift && cycle && landed(cycle, world?.tick ?? 0);
    const span = this.walkSpan();
    const from = span.start;
    const plant = down ? stop.plant : span.plant;
    const since = t - from;
    const toPlant = t - plant;
    const base = down ? stop.base : stop && t >= stop.lift ? stop.rest : 0;
    const pose = {
      gait: (base + walkedBy(t, from, plant)) / GAIT_SECONDS,
      walk: walkAfterLift(since) * (1 - smooth(-0.5, 0.2, toPlant)),
      settle: revealSettle(leaving(since)),
      ramp: 1 - clamp(since / 1.2),
    };
    if (down) {
      pose.settle = revealSettle(this.revealAt(stop, t));
      pose.ramp = clamp((t - (stop.rampAt - LOWER)) / LOWER);
    }
    return pose;
  }

  /** The camera on a landing at `t`: the reveal's, from the deck to the whole map and back. */
  private landingView(stop: Stop, t: number): View {
    const L = stop.land;
    // Landed, the map's own camera exactly, so what is kept for it is kept.
    if (this.pulled(stop, t) >= 1) return { T: L.T, ox: L.ox, oy: L.oy };
    return revealView(L, this.revealAt(stop, t));
  }

  /**
   * How much of the map is inked `since` seconds after the plant: outward from the city, just
   * inside the frame as it widens, the washes half a second behind the line, and the last two
   * tiles of the map trailing off as an unfinished drawing does.
   */
  private inked(stop: Stop, since: number, edge: Reveal): Reveal {
    const L = stop.land;
    const v = revealView(L, since + R_HALT);
    const done = (lag: number): number => smooth(REVEALED - 0.8 + lag, REVEALED + 0.5 + lag, since);
    const make = (lag: number, inset: number, soft: number) => {
      const reach = (since - lag) * 7 + 1;
      const finished = done(lag);
      return (x: number, y: number): number => {
        const px = v.ox + x * v.T;
        const py = v.oy + y * v.T;
        const rim = Math.min(px - 20, 1900 - px, py - 20, 1060 - py);
        const inside = Math.max(clamp((rim - inset) / soft), finished);
        const near = clamp((reach - Math.hypot(x - L.city.x, (y - L.city.y) * 1.5)) / 2.5);
        return Math.min(inside, near);
      };
    };
    const ink = make(0, 30, 120);
    const flood = make(0.5, 120, 160);
    return {
      ink: (x, y) => Math.min(ink(x, y), edge.ink(x, y)),
      flood: (x, y) => Math.min(flood(x, y), edge.flood(x, y)),
    };
  }

  /** Everyone on the deck as the city drawing places them, from where they stand on it. */
  private crew(t: number): Crew[] {
    const world = this.feed.latest;
    if (!world) return [];
    return crewOf(this.feed.aboard(t), cityOf(world.cycle?.city ?? 1), t);
  }

  /**
   * Where the drawn deck has a citizen standing at deck place (x, y) at `t`: the ground under it
   * on the landing's map, and the deck's height there. A citizen on the ramp is drawn from here
   * down to its place on the ground (message.ts).
   */
  private deckSpot(x: number, y: number, t: number): [number, number, number] | null {
    const world = this.feed.latest;
    const stop = this.stop;
    if (!world || !stop) return null;
    const [hx, hy] = deckPlace(x, y, cityOf(world.cycle?.city ?? 1), 0);
    const pose = this.cityPose(t);
    const H = hullRide(t, pose.gait, pose.walk, pose.settle).belly + HULL_DEEP;
    return [stop.land.city.x + hx, stop.land.city.y + hy * BACK, H];
  }

  /** The four corners at `t`, from the cycle's beats and the feed's counts. */
  corners(t: number): Corners {
    const world = this.feed.latest as World;
    const cycle = world.cycle as Cycle;
    const span = beat(world) as BeatSpan;
    const stop = this.stop;
    const counts = this.feed.counts();
    const log = this.feed.log;
    const stand = stop && t < stop.lift && landed(cycle, world.tick) ? stop : null;
    // The landing ahead or underfoot, named by its input: no map is made for a corner.
    const [low, high] = landingLevels(cycle.landing);
    const head = `${sizeLabel(cycle.landing.size)} ${low}–${high}`;
    const base = { horn: 1, head, lines: [], log, counts } as const;
    if (!stand) {
      // In transit: the time to the next landing, the one ahead in the upper right.
      const { from, plant } = this.walkSpan();
      return {
        ...base,
        left: plant - t,
        to: "landing",
        gone: clamp((t - from) / (plant - from)),
        late: false,
      };
    }
    if (span.beat === "break")
      return {
        ...base,
        left: stand.liftAt - t,
        to: "lift-off",
        gone: clamp((t - stand.broke) / (stand.liftAt - stand.broke)),
        late: true,
      };
    if (t >= stand.march)
      // From the march to the break the slip would hold the shield, which the sim does not have yet.
      return { ...base, left: 0, to: null, gone: 0, late: false };
    return {
      ...base,
      left: stand.march - t,
      to: "march",
      gone: clamp((t - stand.plant) / (stand.march - stand.plant)),
      late: false,
    };
  }

  /** The transit frame's city at `t`. */
  private transitCity(t: number): TopCity {
    const size = this.aboardSize();
    return {
      ox: TRANSIT_X,
      oy: TRANSIT_Y,
      T: TRANSIT_TILE,
      t,
      ...this.cityPose(t),
      rampSide: 1,
      detail: 1,
      size,
      crew: this.crew(t),
      lantern: 0,
    };
  }

  /** The tags aboard in transit, laid out once a drawn frame, as deck.ts lays them. */
  private transitAsk(t: number) {
    const c = this.transitCity(t);
    const places = crewPlaces(c);
    const taken = cornerBoxes(this.corners(t));
    // No tag lies over anyone aboard, its owner included: hat to feet.
    for (const p of places) taken.push(...placeBox(p));
    // The lantern is never under a tag.
    const [lx, ly] = lanternAt(c);
    const ls = Math.max(5, 0.26 * c.T);
    taken.push(lx - ls * 1.3, ly - ls * 1.6, lx + ls * 1.3, ly + ls * 1.3);
    const count = places.length;
    // With more than forty aboard, who is named moves on every five seconds.
    const order = places.map((_, i) => i);
    if (count > NAMED) {
      const turn = Math.floor((t + 2.5) / 5);
      order.sort((a, b) => ((a + turn * 47) % count) - ((b + turn * 47) % count));
    }
    const wants: TagWant[] = order.slice(0, count > NAMED ? 24 : count).map((i) => {
      const p = places[i] as (typeof places)[number];
      return {
        key: p.look.id,
        ...tagAnchor(p),
        name: p.look.name,
        rgb: p.look.cloak,
        size: tagSize(),
      };
    });
    return { wants, taken, must: count <= NAMED, lines: stayLines(c) };
  }

  /** Draws the world as it is at `t`. */
  draw(d: Draw, t: number): void {
    const shot = this.shotAt(t);
    if (shot === "none") {
      drawFrameRule(d);
      this.lastShot = shot;
      return;
    }
    if (shot === "transit") {
      if (this.lastShot !== "transit" || !this.transitTags)
        this.transitTags = new LiveTags((at) => this.transitAsk(at));
      const tags = this.transitTags;
      tags.advance(t);
      const c = this.transitCity(t);
      drawTransitPlan(d, c.ox, c.oy, c.T, c.gait * GAIT_SECONDS * WALK_SPEED, 1);
      drawTopCity(d, c);
      drawCorners(d, this.corners(t));
      drawPlacedTags(d, tags.get());
      drawFrameRule(d);
      this.lastShot = shot;
      return;
    }
    const stop = this.stop as Stop;
    // The land of the march under the city, going as the landing is inked over it, and coming
    // back as the city leaves.
    const since = t - stop.plant;
    const under =
      shot === "leaving"
        ? smooth(LEAVE * 0.4, LEAVE, t - stop.lift)
        : 1 - smooth(0, R_MOVE[0] + 2 - R_HALT, since);
    if (under > 0.01) {
      const v = this.landingView(stop, t);
      const pose = this.cityPose(t);
      drawTransitPlan(
        d,
        v.ox + stop.land.city.x * v.T,
        v.oy + stop.land.city.y * v.T,
        v.T,
        pose.gait * GAIT_SECONDS * WALK_SPEED,
        under,
      );
    }
    stop.scene.draw(d, t);
    this.lastShot = shot;
  }

  /** What a moment holds, without drawing it. */
  probe(t: number): WorldProbe {
    const shot = this.shotAt(t);
    if (shot === "none")
      return { shot, view: { T: 0, ox: 0, oy: 0 }, aboard: [], out: [], tags: [], corners: null };
    if (shot === "transit") {
      const c = this.transitCity(t);
      return {
        shot,
        view: { T: c.T, ox: c.ox, oy: c.oy },
        aboard: crewPlaces(c).map((p) => ({ id: p.look.id, x: p.x, y: p.y, size: p.size })),
        out: [],
        tags: this.transitTags?.get() ?? [],
        corners: this.corners(t),
      };
    }
    const stop = this.stop as Stop;
    const probe = stop.scene.probe(t);
    // landing.ts keys those aboard 1000 past their id, apart from those out.
    const placed = (outside: boolean) =>
      probe.citizens
        .filter((c) => c.outside === outside)
        .map((c) => ({ id: outside ? c.key : c.key - 1000, x: c.x, y: c.y, size: c.size }));
    return {
      shot,
      view: this.landingView(stop, t),
      aboard: placed(false),
      out: placed(true),
      tags: probe.tags,
      corners: this.corners(t),
      landing: probe,
    };
  }

  /** The monsters drawn on the landing in the frame drawn last, by id; none in transit. */
  monstersDrawn(): readonly number[] {
    return this.lastShot === "transit" || this.lastShot === "none"
      ? []
      : (this.stop?.scene.monstersDrawn() ?? []);
  }

  /** The landing the city stands on or last stood on, as drawn. */
  get landing(): SiteLanding | null {
    return this.stop?.land ?? null;
  }
}

/**
 * Tiles walked `s` seconds after starting from a stand, easing up to speed over the first LEAVE.
 * Nothing before the start.
 */
const walkedFrom = (s: number): number =>
  s <= 0 ? 0 : s < LEAVE ? (s * s) / (2 * LEAVE) : s - LEAVE / 2;

/** Seconds of walk done by `s` seconds from the plant, slowing to a stop over the last HALT. */
const walkedTo = (s: number): number => {
  const u = clamp(s + HALT, 0, HALT);
  return u - (u * u) / (2 * HALT);
};

/**
 * Tiles walked by `t` since lift-off at `from`: the legs take their first step WALK_OFF after it,
 * come up to speed, and slow to a stop for the plant at `plant`.
 */
const walkedBy = (t: number, from: number, plant: number): number =>
  walkedFrom(Math.min(t, plant - HALT) - from - WALK_OFF) + walkedTo(Math.min(t - plant, 0));

/**
 * Where a deck place (world tiles, `city`'s top-left deck tile at 0, 0) is on the drawn deck, in
 * hull tiles: the sim's tiles laid along the drawn deck, and with `k` of -1 or 1 one of two on a
 * tile a little behind or ahead of the other. A place off the deck, on the ramp, is held to the
 * deck's edge.
 */
export function deckPlace(
  x: number,
  y: number,
  city: { width: number; height: number },
  k: number,
): [number, number] {
  const along = 14 / city.width;
  const across = 4.6 / city.height;
  const hx = clamp((x + 0.5 - city.width / 2) * along + k * 0.26, -6.9, 6.6);
  const reach = Math.max(0.2, halfWidth(hx) - 0.4);
  return [hx, clamp((y + 0.5 - city.height / 2) * across + k * 0.2, -reach, reach)];
}

/**
 * The crew as the city drawing stands them: each deck tile (`city` is the sim's hull, its top-left
 * tile at 0, 0) laid along the drawn deck, two to a tile one a little behind the other, walking
 * between tiles as the sim steps them, lying down while they rest after a down.
 */
export function crewOf(
  aboard: readonly AboardNow[],
  city: { width: number; height: number },
  t: number,
): Crew[] {
  const share = new Map<string, number>();
  const second = new Set<number>();
  for (const a of aboard) {
    const key = `${Math.round(a.x)},${Math.round(a.y)}`;
    const n = share.get(key) ?? 0;
    if (n > 0) second.add(a.id);
    share.set(key, n + 1);
  }
  return aboard.map((a) => {
    const pair = (share.get(`${Math.round(a.x)},${Math.round(a.y)}`) ?? 1) > 1;
    const k = pair ? (second.has(a.id) ? 1 : -1) : 0;
    const [hx, hy] = deckPlace(a.x, a.y, city, k);
    const station: Station = {
      x: hx,
      y: hy,
      act: a.resting ? "sleep" : "idle",
      face: a.face,
      range: 0,
      z: 0,
    };
    if (a.resting) return { look: a.look, station };
    const pose = a.walking ? walking((a.x + a.y) * 1.6, 1, a.face) : standing(a.id, t, a.face);
    return { look: a.look, station, pose };
  });
}
