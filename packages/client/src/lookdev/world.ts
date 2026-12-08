// The live viewer's scene: the world as the viewer messages have it, drawn
// with the look target's renderer (docs/art.md, sections 7, 11 and 12). The
// cycle's beats choose the shot. In transit the frame is the deck, with
// everyone aboard where the sim has them. As the legs plant the walk stops,
// the hull settles and the camera pulls back on the mast to the whole
// landing while the map is inked outward from the city, on the reveal's
// clock (expeditions.ts). The frame closes with the horde during the march.
// At lift-off the reveal runs backwards and the camera closes on the deck.
//
// Every moment is drawn at `t`, seconds on the sim's clock (its tick, plus the
// part of a tick since). The march camera updates on viewer messages and
// holds while the citizens' steps are drawn between ticks.

import {
  type BeatSpan,
  beat,
  breakAt,
  type CitySize,
  type Cycle,
  cityOf,
  type Duty,
  deckOnLanding,
  LEGS_PLANT,
  landed,
  landingFor,
  landingLevels,
  liftAt,
  MARCH,
  type Message,
  nextStart,
  type OffWatch,
  postsOf,
  RAMP_DOWN,
  rampDown,
  siegeAt,
  TICKS_PER_SECOND,
  type World,
} from "@idlin/sim";
import { beastPose, drawElite, drawHound } from "./beasts.ts";
import { type Act, GAIT_SECONDS } from "./city.ts";
import {
  crewPlaces,
  drawTransitPlan,
  TRANSIT_TILE,
  TRANSIT_X,
  TRANSIT_Y,
  tagAnchor,
  transitSize,
  transitTagAsk,
} from "./deck.ts";
import { CONTOUR, type Draw, FORM, INK, PAPER } from "./draw.ts";
import { R_HALT, R_MOVE, revealMove, revealSettle, revealView } from "./expeditions.ts";
import { standing, walking } from "./figure.ts";
import { ACT, ELITE } from "./fray.ts";
import { frontLayer } from "./front.ts";
import { clamp, lerp, smooth } from "./geom.ts";
import { unfinishedEdge, type View } from "./land.ts";
import { type LandingProbe, type LandingScene, landingScene, type Stage } from "./landing.ts";
import { MarchCamera } from "./march-camera.ts";
import { type AboardNow, MessageFeed } from "./message.ts";
import type { Probe } from "./scenes.ts";
import { type SiteLanding, siteLanding, sizeLabel } from "./sitemap.ts";
import {
  BACK,
  type Corners,
  citizenFor,
  drawCorners,
  drawFrameRule,
  drawPlacedTags,
  LiveTags,
  type PlacedTag,
  type TagAsk,
  UP,
} from "./stage.ts";
import {
  type Crew,
  drawTopCity,
  HULL_DEEP,
  halfWidth,
  heldAt,
  hullRide,
  lanternAt,
  STATION,
  STATIONS,
  type Station,
  type TopCity,
  WALK_SPEED,
  WORK_DRAWINGS,
  type WorkingPart,
  workedAt,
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
  aboard: { id: number; x: number; y: number; size: number; tagHome?: { x: number; y: number } }[];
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
  camera: MarchCamera;
  /** The sim's clock when its legs planted, and when it lifted off if it has. */
  plant: number;
  lift: number;
  /** The beats it was in by then, for its corners. */
  rampAt: number;
  march: number;
  broke: number;
  liftAt: number;
  /** The tick its cycle started, which the black's ticks count from. */
  start: number;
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
  private readonly transitCover = new Set<number>();
  private outlineTick = Number.NEGATIVE_INFINITY;
  private outlinePrevious = new Map<number, { touched: boolean; shown: boolean }>();
  private outlineCurrent = new Map<number, { touched: boolean; shown: boolean }>();
  private lastShot: Shot = "none";
  private deckRaidDrawn: number[] = [];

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
    // Match the frame clock so new drops are visible at fraction zero of their tick.
    const at = world.tick / TICKS_PER_SECOND;
    this.feed.take(message, at);
    const cycle = world.cycle;
    if (!cycle) return;
    const down = landed(cycle, world.tick);
    const liftTick = liftAt(cycle);
    const justLifted =
      cycle.broke > 0 && world.tick >= liftTick && world.tick < liftTick + LEAVE / TICK;
    if (down || justLifted) {
      const sim = landingFor(cycle.city, cycle.landing);
      const land = siteLanding(sim);
      const plant = (cycle.start + LEGS_PLANT) * TICK;
      const previousStop = this.stop;
      if (!this.stop || this.stop.land !== land || this.stop.plant !== plant) {
        // A new landing is a new map object and a new scene: nothing drawn for the last carries over.
        this.stop = this.makeStop(sim, land, plant);
      }
      const stop = this.stop;
      stop.start = cycle.start;
      stop.rampAt = (cycle.start + RAMP_DOWN) * TICK;
      stop.march = (cycle.start + MARCH) * TICK;
      stop.broke = cycle.broke > 0 ? breakAt(cycle) * TICK : Number.POSITIVE_INFINITY;
      stop.liftAt = liftAt(cycle) * TICK;
      stop.lift = justLifted ? liftTick * TICK : Number.POSITIVE_INFINITY;
      if (justLifted) this.lifted = stop.lift;
      const siege = siegeAt(cycle);
      const tick = Math.min(world.tick, siege - 1) - stop.start;
      // A viewer joining during siege gets the end of the march as its first shot.
      if (stop !== previousStop || (tick >= MARCH && world.tick < siege)) {
        const out =
          tick < MARCH
            ? []
            : this.feed
                .citizens(at)
                .filter(({ body }) => body.act !== ACT.aboard)
                .map(({ body }) => body);
        stop.camera.take(tick, justLifted ? [] : out);
      }
    } else if (before?.cycle && landed(before.cycle, before.tick) && this.stop) {
      this.stop.lift = at;
      this.lifted = at;
    }
  }

  private makeStop(sim: ReturnType<typeof landingFor>, land: SiteLanding, plant: number): Stop {
    // The legs keep their step from one landing to the next.
    const base = this.stop && Number.isFinite(this.stop.lift) ? this.stop.rest : 0;
    const stop: Stop = {
      base,
      rest: base + walkedBy(plant, this.walkSpan().start, plant),
      land,
      camera: new MarchCamera(sim, { T: land.T, ox: land.ox, oy: land.oy }),
      plant,
      lift: Number.POSITIVE_INFINITY,
      rampAt: plant + (RAMP_DOWN - LEGS_PLANT) * TICK,
      march: plant + (MARCH - LEGS_PLANT) * TICK,
      broke: Number.POSITIVE_INFINITY,
      liftAt: Number.POSITIVE_INFINITY,
      start: plant / TICK - LEGS_PLANT,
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
      size: (t) => {
        const T = stop.camera.view().T;
        const size = t >= stop.march ? lerp(40, citizenFor(T), clamp((T - land.T) / 2)) : 40;
        return lerp(this.aboardSize(), size, this.pulled(stop, t));
      },
      city: (t) => {
        const pose = this.cityPose(t);
        const e = this.pulled(stop, t);
        const size = (this.aboardSize() * this.landingView(stop, t).T) / TRANSIT_TILE;
        return {
          ...pose,
          rampSide: land.rampSide,
          detail: 1 - e,
          headPullback: 1 - this.pulled(stop, Math.floor(t / TICK + 1e-6) * TICK),
          outline: (id, covered) => this.deckOutline(t, id, covered),
          size,
          crew: this.crew(t),
          works: this.works(t),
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
      // The horde's black, as the sim has it at the latest message's tick.
      siege: frontLayer(
        sim,
        land,
        (t) => this.frontTick(stop, t),
        (t) => this.feed.drowning(t),
        (f, t) =>
          lanternAt({
            ...this.cityPose(t),
            ox: f.sx(land.city.x),
            oy: f.sy(land.city.y),
            T: f.v.T,
            t,
          }),
      ),
      heaps: true,
      lettering: (t) => {
        const e = this.pulled(stop, t);
        return e <= 0.001 || e >= 0.999 ? 1 : clamp(Math.abs(e - 0.5) * 2 - 0.6) / 0.4;
      },
      deckNames: (t) => {
        const e = this.pulled(stop, t);
        if (e <= 0.001) return "deck";
        if (e < 0.999) return "moving";
        return Math.max(0, Math.floor((t - stop.plant - REVEALED) / 5));
      },
      parked: (t) => t < stop.lift,
      called: (t) => this.feed.called(t),
      route: (id) => this.feed.route(id),
      winchOrigin: deckOnLanding(sim),
      shooters: (t) =>
        this.feed.shots.filter((shot) => shot.t0 <= t && t < shot.t1).map((shot) => shot.who),
      corners: (t) => this.corners(t),
    };
    stop.scene = landingScene(stage);
    return stop;
  }

  /**
   * The tick of the landing's cycle the black is drawn at, at `t`: the latest message's, or the
   * one `t` is in if that is earlier. Null with no message yet.
   */
  private frontTick(stop: Stop, t: number): number | null {
    const latest = this.feed.latest;
    if (!latest) return null;
    return Math.min(latest.tick, Math.floor(t / TICK + 1e-6)) - stop.start;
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

  /** From the deck to the map, in with the horde, and back to the deck. */
  private landingView(stop: Stop, t: number): View {
    const L = stop.land;
    const pulled = this.pulled(stop, t);
    const wide = { T: L.T, ox: L.ox, oy: L.oy };
    const march = t >= stop.march ? stop.camera.view() : wide;
    if (pulled >= 1) return march;
    const reveal = revealView(L, this.revealAt(stop, t));
    return {
      T: reveal.T + (march.T - wide.T) * pulled,
      ox: reveal.ox + (march.ox - wide.ox) * pulled,
      oy: reveal.oy + (march.oy - wide.oy) * pulled,
    };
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
    const { cycle, tick } = world;
    const watch: Watch =
      cycle && landed(cycle, tick) ? (rampDown(cycle, tick) ? "landing" : "muster") : "transit";
    // A connection made after a late lift can start in a new cycle with no
    // view of the previous landing. Show the line's berth on the transit shot.
    return crewOf(this.feed.aboard(t, this.shotAt(t) === "transit"), cycle?.city ?? 1, t, watch);
  }

  /** The working parts' drawings at `t`, from who works them at the sim's tick. */
  private works(t: number): Record<WorkingPart, number> {
    const world = this.feed.latest;
    const none = { bellows: 0, wheel: 0, crane: 0, engine: 0 };
    if (!world) return none;
    return worksOf(this.feed.aboard(t), world.cycle?.city ?? 1, world.tick);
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
    const log = this.feed.liftLog(t) ?? this.feed.log;
    const stand = stop && t < stop.lift && landed(cycle, world.tick) ? stop : null;
    // The landing ahead or underfoot, named by its input: no map is made for a corner.
    const [low, high] = landingLevels(cycle.landing);
    const head = `${sizeLabel(cycle.landing.size)} ${low}–${high}`;
    const base = { horn: 1, head, lines: [], log, counts } as const;
    if (!stand) {
      // In transit: the time to the next landing, the one ahead in the upper right.
      const { from, plant } = this.walkSpan();
      const raid = world.raid;
      const ended = raid && raid.end !== 0;
      return {
        ...base,
        lines: ended
          ? [
              `${raid.lines.filter((line) => line.cut === 150).length} lines cut`,
              `${raid.stolen} salvage stolen`,
            ]
          : base.lines,
        log:
          log ??
          (ended
            ? {
                who: "Raid over",
                rgb: INK,
                what: `${raid.credit.reduce((sum, c) => sum + c.hatchKills, 0)} at the hatches · ${raid.credit.reduce((sum, c) => sum + c.shots, 0) / 2} shot · ${raid.credit.reduce((sum, c) => sum + c.crates, 0)} crates back · ${raid.credit.reduce((sum, c) => sum + c.captains, 0)} captains`,
                whatRgb: INK,
              }
            : null),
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

  /** Decide the outline once per tick. A brief touch keeps it through the next tick. */
  private deckOutline(t: number, id: number, covered: boolean): boolean {
    const tick = Math.floor(t / TICK + 1e-6);
    if (tick !== this.outlineTick) {
      const previous = this.outlinePrevious;
      this.outlinePrevious = this.outlineCurrent;
      this.outlineCurrent = previous;
      this.outlineCurrent.clear();
      if (tick !== this.outlineTick + 1) this.outlinePrevious.clear();
      this.outlineTick = tick;
    }
    const current = this.outlineCurrent.get(id);
    if (current) {
      current.touched ||= covered;
      return current.shown;
    }
    const shown = covered || this.outlinePrevious.get(id)?.touched === true;
    this.outlineCurrent.set(id, { touched: covered, shown });
    return shown;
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
      outline: (id, covered) => this.deckOutline(t, id, covered),
      size,
      crew: this.crew(t),
      works: this.works(t),
      lantern: 0,
    };
  }

  /** The tags aboard in transit, laid out once a drawn frame, as deck.ts lays them. */
  private transitAsk(t: number): TagAsk {
    return transitTagAsk(
      this.transitCity(t),
      this.corners(t),
      this.transitCover,
      this.feed.called(t),
    );
  }

  /** The live rig and its fighters use the transit camera until the raid gets its own. */
  private drawRaid(d: Draw, c: TopCity): void {
    this.deckRaidDrawn = [];
    const world = this.feed.latest;
    const raid = world?.raid;
    if (!world?.cycle || !raid || raid.end !== 0) return;
    const size = cityOf(world.cycle.city);
    const height = hullRide(c.t, c.gait, c.walk, c.settle).belly + HULL_DEEP;
    const at = (x: number, y: number): [number, number] => {
      const [hx, hy] = deckPlace(x, y, size, 0);
      return [c.ox + hx * c.T, c.oy + (hy * BACK - height * UP) * c.T];
    };
    const [center, deck] = at(size.width / 2 - 0.5, size.height - 1);
    const rigY = deck + c.T * 2.45;
    const rigLeft = center - 2.9 * c.T;
    const rigRight = center + 2.9 * c.T;
    for (const [i, line] of raid.lines.entries()) {
      if (line.cut >= 150) continue;
      const [x, y] = at(line.x, line.y);
      const root = clamp((x - rigLeft) / (rigRight - rigLeft));
      const end = lerp(rigLeft + 15, rigRight - 15, root);
      d.curve([x, y, lerp(x, end, 0.6), lerp(y, rigY, 0.6) + 8, end, rigY], CONTOUR, 630 + i);
      d.path([x - 4, y, x, y - 4, x + 4, y, x, y + 4], FORM, 680 + i, true);
    }
    const hull = [rigLeft, rigY, rigLeft + 35, rigY + 36, rigRight - 45, rigY + 36, rigRight, rigY];
    d.fill(hull, PAPER, 1);
    d.wash(hull, 0xb4937d, 0.75);
    d.hatch(hull, 2, INK, 0.35);
    d.path(hull, CONTOUR, 661, true);
    const carriers = new Set(raid.boarders.filter((a) => a.crate).map((a) => a.id));
    for (const a of this.feed.monsters(c.t)) {
      const b = a.body;
      const [x, y] = at(b.x - 0.5, b.y - 0.5);
      // A tile can hold fighters side by side. Offset their feet within it.
      const foot = x + ((a.id % 5) - 2) * 5;
      const pose = beastPose({
        face: b.face,
        stride: (c.t * 1.5 + a.id * 0.37) % 1,
        wake: b.wake,
        ink: b.ink,
        speed: b.act === ACT.chase ? 1 : 0,
        coil: b.act === ACT.coil ? clamp(b.since / 0.5) : 0,
        lunge: b.act === ACT.lunge ? 1 - clamp(b.since / 0.5) : 0,
      });
      if (a.kind === ELITE) drawElite(d, foot, y, c.size, pose, a.id);
      else drawHound(d, foot, y, c.size * 0.6, pose, a.build, a.id);
      if (carriers.has(a.id)) {
        const crate = [foot - 6, y - 19, foot + 6, y - 19, foot + 6, y - 8, foot - 6, y - 8];
        d.fill(crate, PAPER, 1);
        d.path(crate, FORM, a.id, true);
      }
      this.deckRaidDrawn.push(a.id);
    }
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
      const c = this.transitCity(t);
      drawTransitPlan(d, c.ox, c.oy, c.T, c.gait * GAIT_SECONDS * WALK_SPEED, 1);
      const { aboard } = drawTopCity(d, c);
      this.drawRaid(d, c);
      this.transitCover.clear();
      for (const a of aboard) if (a.outlined) this.transitCover.add(a.look.id);
      tags.advance(t);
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
        aboard: crewPlaces(c).map((p) => ({
          id: p.look.id,
          x: p.x,
          y: p.y,
          size: p.size,
          tagHome: tagAnchor(p),
        })),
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

  /** The monsters drawn in the most recent frame, by id. */
  monstersDrawn(): readonly number[] {
    if (this.lastShot === "transit") return this.deckRaidDrawn;
    return this.lastShot === "none" ? [] : (this.stop?.scene.monstersDrawn() ?? []);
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

/** Where the crew's places are as the cycle stands: the transit's posts, the muster at the ramp, or the rail on a landing. */
export type Watch = "transit" | "muster" | "landing";

/** The look target's station for each duty (topcity.ts), the second bench and the guns' second hands apart. */
const DUTY_STATION: Readonly<Record<Duty, number>> = {
  aft_gun: STATION.aftGun,
  engine: STATION.stoker,
  forge: STATION.smith,
  bellows: STATION.bellows,
  bench: STATION.bench,
  crane: STATION.crane,
  hold: STATION.carrier,
  galley: STATION.cook,
  chart: STATION.navigator,
  wheel: STATION.helm,
  fore_gun: STATION.foreGun,
  lookout: STATION.lookout,
};
/** Where the carrier stands at the hold: beside the hatch under the crane, in hull tiles. */
const HOLD_SPOT = { x: 0.35, y: 1.05 } as const;
/**
 * Where the carrier sets its load down at the forge end of its round: at the front of the forge
 * room facing the anvil, its bundle showing, clear of the anvil, the smith and the stoker.
 */
const FORGE_END = { x: -3.25, y: -0.45, face: 1 } as const;
/** How a place off watch is drawn: asleep in a bunk, sitting by the wall or on the open deck, leaning on the rail. */
const OFF_ACT: Readonly<Record<OffWatch, Act>> = {
  bunk: "sleep",
  wall: "sit",
  rail: "rail",
  deck: "sit",
};

const stationsOf = new Map<number, readonly (Station | null)[]>();

/**
 * Each seat of city `size` as the drawn deck stands its citizen: a duty post at its station in the
 * look target, its act and facing; a place off watch on its tile, one of a tile's two a little
 * behind the other, in the act for the place.
 */
function seatStations(size: CitySize): readonly (Station | null)[] {
  const kept = stationsOf.get(size);
  if (kept) return kept;
  const city = cityOf(size);
  const { seats } = postsOf(size);
  const benches = seats.flatMap((s, i) => (s.name === "bench" ? [i] : []));
  const out = seats.map((s, i): Station | null => {
    if (!s.duty) {
      if (s.rank === 0) return null;
      const [x, y] = deckPlace(s.x, s.y, city, s.k === 0 ? -1 : 1);
      const out = s.x < city.width / 2 ? -1 : 1;
      const face = s.name === "rail" ? out : s.k === 0 ? 1 : -1;
      return { x, y, act: OFF_ACT[s.name as OffWatch], face, range: 0, z: 0 };
    }
    const name = s.name as Duty;
    const at =
      name === "bench" && benches.indexOf(i) === 1
        ? STATION.bench2
        : (DUTY_STATION[name] as number);
    const st = STATIONS[at] as Station;
    if (name === "hold") return { ...st, ...HOLD_SPOT, act: "idle", range: 0 };
    if ((name === "aft_gun" || name === "fore_gun") && s.k === 1) {
      // The gun's second hand, behind it and a step in from the end.
      const x = st.x - st.face * 0.5;
      return { ...st, x, y: Math.max(-(halfWidth(x) - 0.4), st.y - 0.6) };
    }
    return st;
  });
  stationsOf.set(size, out);
  return out;
}

/**
 * The crew as the city drawing stands them (`size` is the sim's city, its deck's top-left tile at
 * 0, 0). A citizen standing on the tile of the seat it holds is drawn at that seat's station in its
 * act: its post in transit and on a landing; at the ramp's head standing for the muster, or at the
 * rail on a landing, by its spot. Walking, it walks from tile to tile as the sim steps it, a step
 * onto or off its seat's tile ending or starting at the station. Anywhere else it stands on its
 * tile, two to a tile one a little behind the other, and lies down while it rests after a down.
 */
export function crewOf(
  aboard: readonly AboardNow[],
  size: CitySize,
  t: number,
  watch: Watch = "transit",
): Crew[] {
  const city = cityOf(size);
  const { seats } = postsOf(size);
  const stations = seatStations(size);
  const share = new Map<string, number>();
  const second = new Set<number>();
  for (const a of aboard) {
    const key = `${Math.round(a.x)},${Math.round(a.y)}`;
    const n = share.get(key) ?? 0;
    if (n > 0) second.add(a.id);
    share.set(key, n + 1);
  }
  const places = aboard.map((a) => {
    const held = a.spot >= 0 ? a.spot : a.post;
    const seat = seats[held];
    let station = seat ? (stations[held] ?? null) : null;
    if (station && a.spot >= 0 && seat) {
      // A spot on a landing: standing toward the ramp at the muster, at the rail after.
      const [x, y] = deckPlace(seat.x, seat.y, city, seat.k === 0 ? -1 : 1);
      const out = seat.x < city.width / 2 ? -1 : 1;
      station =
        watch === "muster"
          ? { x, y, act: "idle", face: -out, range: 0, z: 0 }
          : { x, y, act: "rail", face: out, range: 0, z: 0 };
    }
    if (station?.act === "cook" && !a.manning) station = { ...station, act: "idle", face: a.face };
    const atStation =
      !a.walking && !a.resting && station !== null && seat?.x === a.tileX && seat.y === a.tileY;
    return { seat, station, atStation };
  });
  const kOf = (a: AboardNow): number =>
    (share.get(`${Math.round(a.x)},${Math.round(a.y)}`) ?? 1) > 1 ? (second.has(a.id) ? 1 : -1) : 0;
  // Where those at their station are drawn, and the anvil or firebox they work. A station can stand
  // on a neighbouring tile's ground, as the gun's second hand does, so the others are kept clear of
  // where they are drawn. Only in transit: on a landing those at the rail and the muster stand at
  // the deck's edge, and walkers go by them to and from the ramp, which is drawn from that edge.
  const working = places.flatMap((p): (readonly [number, number])[] => {
    // The lookout is up in the nest, over nobody's head.
    if (watch !== "transit" || !p.atStation || !p.station || p.station.z > 0) return [];
    const at = workedAt(p.station.act);
    return at ? [[p.station.x, p.station.y], at] : [[p.station.x, p.station.y]];
  });
  // What one standing off its post also keeps clear of, though a walker may pass in front of it: the
  // wheel the helmsman holds at arm's length.
  const kept = [
    ...working,
    ...places.flatMap((p): (readonly [number, number])[] => {
      if (watch !== "transit" || !p.atStation || !p.station) return [];
      const at = heldAt(p.station.act);
      return at ? [at] : [];
    }),
  ];
  // Where a place stands once stepped round those at work and held inside the rail.
  const settle = ([px, py]: readonly [number, number]): [number, number] =>
    stepAround(px, py, working);
  /**
   * Whether tile (x, y)'s spot `k`, where it settles, is in the way of any of `of`: those at work
   * and what they work, and for one standing still, the wheel as well.
   */
  const inTheWay = (x: number, y: number, k: number, of = kept): boolean => {
    const spot = settle(deckPlace(x, y, city, k));
    return of.some((w) => overlap(spot, w) < 1);
  };
  /** A place on tile (x, y) clear of `of` near it and of the places already `taken` on it. */
  const placeOn = (
    x: number,
    y: number,
    taken: readonly (readonly [number, number])[],
    of = kept,
  ): [number, number] => {
    const middle = deckPlace(x, y, city, 0);
    const near = of.filter((w) => overlap(middle, w) < 5);
    return besidePost(x, y, city, near, taken, settle);
  };
  /**
   * Where a walker's step onto or off tile (x, y) starts or ends: its spot `k`, or if that is on
   * someone at work, beside them, where one standing on the tile alone would be. A walker passes in
   * front of the wheel.
   */
  const clearOf = (x: number, y: number, k: number): [number, number] | null =>
    inTheWay(x, y, k, working) ? placeOn(x, y, [], working) : null;
  // The carrier's round ends at the forge on the carry end aft, the galley's forward.
  const forgeEnd = [...postsOf(size).carry].sort((p, q) => p.x - q.x)[0];
  // Those standing still off their station: first those whose own spot is clear, then those moved
  // clear of a post, each to a place on its tile that nobody before it stands on.
  const still = aboard.map((a, i) => {
    if (a.walking || a.resting || places[i]?.atStation) return false;
    const carrying = places[i]?.seat?.name === "hold" && a.spot < 0;
    return !(carrying && forgeEnd?.x === a.tileX && forgeEnd.y === a.tileY);
  });
  const taken = new Map<string, [number, number][]>();
  const takenOn = (a: AboardNow): [number, number][] => {
    const key = `${a.tileX},${a.tileY}`;
    let list = taken.get(key);
    if (!list) {
      list = [];
      taken.set(key, list);
    }
    return list;
  };
  const onTop = (p: readonly [number, number], q: readonly [number, number]): boolean =>
    Math.hypot(p[0] - q[0], (p[1] - q[1]) * BACK) < 0.3;
  const placed = aboard.map((a, i) => {
    if (!still[i]) return false;
    const own = settle(deckPlace(a.tileX, a.tileY, city, kOf(a)));
    const on = takenOn(a);
    if (inTheWay(a.tileX, a.tileY, kOf(a)) || on.some((q) => onTop(own, q))) return true;
    on.push(own);
    return false;
  });
  const standOff = aboard.map((a, i) => {
    if (!placed[i]) return null;
    const on = takenOn(a);
    const at = placeOn(a.tileX, a.tileY, on);
    on.push(settle(at));
    return at;
  });
  return aboard.map((a, i) => {
    const k = kOf(a);
    const { seat, station } = places[i] as (typeof places)[number];
    const onSeat = (x: number, y: number): boolean => seat?.x === x && seat.y === y;
    const carrier = seat?.name === "hold" && a.spot < 0;
    const atForge = (x: number, y: number): boolean =>
      carrier && forgeEnd?.x === x && forgeEnd.y === y;
    const anchor = (x: number, y: number): [number, number] =>
      station && onSeat(x, y)
        ? [station.x, station.y]
        : atForge(x, y)
          ? [FORGE_END.x, FORGE_END.y]
          : (clearOf(x, y, k) ?? deckPlace(x, y, city, k));
    const plain = (x: number, y: number, act: Station["act"] = "idle"): Station => ({
      x,
      y,
      act,
      face: a.face,
      range: 0,
      z: 0,
    });
    if (a.resting) {
      const [x, y] = deckPlace(a.x, a.y, city, k);
      return { look: a.look, station: plain(x, y, "sleep") };
    }
    if (a.walking) {
      const [fx, fy] = anchor(a.fromX, a.fromY);
      const [tx, ty] = anchor(a.tileX, a.tileY);
      const walk = walking((a.x + a.y) * 1.6, 1, a.face);
      const pose = carrier ? { ...walk, haul: 0.75, tool: "none" as const } : walk;
      // A post's station and the carrier's place at the forge are where it stands, as drawn.
      const fixed = (x: number, y: number): boolean =>
        (station !== null && onSeat(x, y)) || atForge(x, y);
      const weight =
        (fixed(a.fromX, a.fromY) ? a.done : 1) * (fixed(a.tileX, a.tileY) ? 1 - a.done : 1);
      const [wx, wy] = stepAround(lerp(fx, tx, a.done), lerp(fy, ty, a.done), working, weight);
      return { look: a.look, station: plain(wx, wy), pose };
    }
    if (station && onSeat(a.tileX, a.tileY)) {
      if (carrier)
        return {
          look: a.look,
          station,
          pose: { ...standing(a.id, t, station.face), haul: 0.75, tool: "none" },
        };
      if (station.act === "idle")
        return { look: a.look, station, pose: standing(a.id, t, station.face) };
      return { look: a.look, station };
    }
    if (atForge(a.tileX, a.tileY)) {
      const { x, y, face } = FORGE_END;
      return {
        look: a.look,
        station: { ...plain(x, y), face },
        pose: { ...standing(a.id, t, face), haul: 0.75, tool: "none" },
      };
    }
    const [sx, sy] = standOff[i] ?? deckPlace(a.x, a.y, city, k);
    const [x, y] = stepAround(sx, sy, working);
    return { look: a.look, station: plain(x, y), pose: standing(a.id, t, a.face) };
  });
}

/**
 * How far a figure standing at `a` is from `b`, someone at work or what they work, drawn, against
 * how far it must be for neither to hide the other: a figure's width with its arms or bundle out
 * aside, or two thirds of a figure's height before or behind, so the one behind shows its head
 * and shoulders (the deck's depth is drawn at BACK; a tile is 100 px and a figure 120 px in
 * transit). Under 1, one is in the other's way. The anvil counts as a figure, for the hammer
 * that comes up over it.
 */
const overlap = (a: readonly [number, number], b: readonly [number, number]): number =>
  Math.max(Math.abs(a[0] - b[0]) / 0.55, (Math.abs(a[1] - b[1]) * BACK) / 0.8);

/**
 * One off its post at (x, y), standing or walking, near someone at work or what they work
 * (`working`): kept on the inboard side of them, toward the deck's middle line where the open deck
 * is, far enough to be out of their way (`overlap`). It eases over from 1.4 tiles off and is all
 * the way over within a figure's width, so a walker passing moves smoothly from frame to frame;
 * `weight` 0 to 1 eases it in and out at a step onto or off its own post.
 */
function stepAround(
  x: number,
  y: number,
  working: readonly (readonly [number, number])[],
  weight = 1,
): [number, number] {
  let out = y;
  for (const [wx, wy] of working) {
    const aside = clamp((1.4 - Math.abs(x - wx)) / 0.85) * weight;
    if (aside <= 0) continue;
    const inboard = wy > 0 ? -1 : 1;
    const clear = wy + (inboard * 0.8) / BACK;
    // Already inboard of that, it is out of their way.
    if ((out - clear) * inboard >= 0) continue;
    out = lerp(out, clear, aside * aside * (3 - 2 * aside));
  }
  const reach = Math.max(0.2, halfWidth(x) - 0.4);
  return [x, clamp(out, -reach, reach)];
}

/**
 * Where one standing on tile (x, y) of `city` is drawn when its own spot is on someone at their
 * station or what they work (`held`, those near the tile, hull tiles): of nine places over the
 * tile, its middle, edges and corners, the one nearest the middle that is in nobody's way once it
 * `settle`s, or if none is, the least in the way; and of those, the first that does not settle on
 * a place already `taken` on the tile. None of the nine is half a tile or more along the deck from
 * the middle, so one is drawn over its own tile, and the places of two tiles side by side never
 * pass each other: a step from one to the other is never drawn going the other way.
 */
function besidePost(
  x: number,
  y: number,
  city: { width: number; height: number },
  held: readonly (readonly [number, number])[],
  taken: readonly (readonly [number, number])[],
  settle: (p: [number, number]) => [number, number],
): [number, number] {
  const along = 14 / city.width;
  const across = 4.6 / city.height;
  const [cx, cy] = deckPlace(x, y, city, 0);
  const places: [number, number][] = [];
  for (const j of [-1, 0, 1])
    for (const i of [-1, 0, 1]) {
      const hx = clamp(cx + i * along * 0.49, -6.9, 6.6);
      const reach = Math.max(0.2, halfWidth(hx) - 0.4);
      places.push([hx, clamp(cy + j * across * 0.5, -reach, reach)]);
    }
  const room = (p: [number, number]): number =>
    Math.min(Number.POSITIVE_INFINITY, ...held.map((h) => overlap(p, h)));
  // Clear of all of them where it settles and nearest the tile's middle; failing that, the least in
  // the way.
  const ranked = places
    .map((c, i) => ({
      c,
      i,
      room: room(settle(c)),
      off: Math.hypot(c[0] - cx, (c[1] - cy) * BACK),
    }))
    .sort((a, b) => {
      const clear = Number(b.room >= 1) - Number(a.room >= 1);
      if (clear !== 0) return clear;
      return (a.room >= 1 ? a.off - b.off : b.room - a.room) || a.i - b.i;
    });
  for (const { c } of ranked) {
    const [sx, sy] = settle(c);
    if (!taken.some(([tx, ty]) => Math.hypot(sx - tx, (sy - ty) * BACK) < 0.3)) return c;
  }
  return (ranked[ranked.length - 1] as (typeof ranked)[number]).c;
}

/**
 * The working parts' drawings at `tick` (topcity.ts, `works`): each part whose post's citizen
 * stands at it changes drawing every few ticks, and the rest hold their first.
 */
export function worksOf(
  aboard: readonly AboardNow[],
  size: CitySize,
  tick: number,
): Record<WorkingPart, number> {
  const { seats } = postsOf(size);
  const works: Record<WorkingPart, number> = { bellows: 0, wheel: 0, crane: 0, engine: 0 };
  for (const a of aboard) {
    if (a.walking || a.resting || a.spot >= 0) continue;
    const seat = seats[a.post];
    if (!seat || seat.x !== a.tileX || seat.y !== a.tileY) continue;
    const part = PART_OF[seat.name];
    if (!part) continue;
    works[part] = Math.floor(tick / WORK_BEAT[part]) % WORK_DRAWINGS[part];
  }
  return works;
}

/** The working part each duty works. */
const PART_OF: Partial<Record<Duty | OffWatch, WorkingPart>> = {
  bellows: "bellows",
  wheel: "wheel",
  crane: "crane",
  engine: "engine",
};
/** Ticks between a working part's drawings while its citizen works it. */
const WORK_BEAT: Readonly<Record<WorkingPart, number>> = {
  bellows: 5,
  wheel: 10,
  crane: 15,
  engine: 3,
};
