// A transit raid as the viewer message has it. The lookdev rig supplies ink
// and geometry. Its cast and timed fights are kept out of the live scene.
import {
  BOARDING,
  CUT_TICKS as CUT,
  cityOf,
  DIRECTIONS,
  type Message,
  RAID,
  RAID_CAPTAIN_START,
  RAID_CAPTAIN_TICKS,
  RAID_OVER,
  raidCrossings,
  TICKS_PER_SECOND,
  type World,
} from "@idlin/sim";
import { beastPose, drawBrute, drawElite, drawHound } from "./beasts.ts";
import { CITIZEN_TALL } from "./citizen-rig.ts";
import { citizenPose, drawingFor, NO_HAUL } from "./citizen-sheet.ts";
import { crewPlaces, type Place, placeBox, tagAnchor } from "./deck.ts";
import { CONTOUR, type Draw, FORM, HEAVY, INK, PAPER, shade } from "./draw.ts";
import { pose } from "./figure.ts";
import { ACT, BRUTE, ELITE } from "./fray.ts";
import {
  BURST_HOLD,
  drawBurst,
  drawMarker,
  drawNumber,
  drawSwing,
  numberBox,
  swingAt,
} from "./fx.ts";
import { clamp, hash, lerp, smooth } from "./geom.ts";
import { deckFigure, drawLiveCitizen, groundFigure } from "./live-citizen.ts";
import type { MessageFeed } from "./message.ts";
import { columnRows, crewSides } from "./name-columns.ts";
import { along, crate, drawRope, liveRig, raidView, ropePoints } from "./raid.ts";
import {
  BACK,
  Boxes,
  type Corners,
  cornerBoxes,
  FRAME,
  NUMBER,
  type PlacedTag,
  tagSize,
  UP,
} from "./stage.ts";
import { measure } from "./surface.ts";
import {
  type Crew,
  footAt,
  HULL_DEEP,
  halfWidth,
  hullRide,
  LEGS,
  lanternAt,
  type TopCity,
} from "./topcity.ts";
import { deckPlace } from "./world.ts";

const TICK = 1 / TICKS_PER_SECOND;
const ARRIVE = 7;
const DEPART = 4;
const GUN_X = [-6.85, 6.85] as const;

type Point = [number, number];
type View = Pick<TopCity, "T" | "ox" | "oy">;
type Raid = NonNullable<World["raid"]>;
type Line = Raid["lines"][number];

type Fall = { t: number; x: number; y: number; id: number; elite: boolean; away: boolean };

interface Crossing {
  u: number;
  seed: number;
  captain: boolean;
}

interface Rope {
  i: number;
  line: Line;
  hatch: Point;
  rail: Point;
  pts: number[];
  hooked: boolean;
  riders: Crossing[];
}

const riderSeed = (line: number, rider: number): number => 1800 + line * 401 + rider;

function crossings(line: Line, i: number, tick: number, captain: boolean): Crossing[] {
  const riders = line.riders.map((progress, j) => ({
    u: progress / 1000,
    seed: riderSeed(i, line.sent + j),
    captain: false,
  }));
  if (captain)
    riders.push({
      u: clamp((tick - RAID_CAPTAIN_START) / RAID_CAPTAIN_TICKS, 0, 0.96),
      seed: 1500 + i,
      captain: true,
    });
  return riders;
}

const inside = ([x0, y0, x1, y1]: readonly number[]): boolean =>
  (x0 as number) >= FRAME.x0 &&
  (y0 as number) >= FRAME.y0 &&
  (x1 as number) <= FRAME.x1 &&
  (y1 as number) <= FRAME.y1;

/** The camera opens as the rig comes up and closes after it has cast off. */
function alongsideView(base: View, age: number, sinceEnd: number): { view: View; place: Point } {
  const open = smooth(0, ARRIVE, age) * (1 - smooth(0.7, DEPART, sinceEnd));
  const wide = raidView(11);
  const place: Point = [lerp(-18, -3, smooth(0, ARRIVE, age)) + Math.max(0, sinceEnd) * 6.5, 11.1];
  return {
    view: {
      T: base.T * (wide.T / base.T) ** open,
      ox: lerp(base.ox, wide.ox, open),
      oy: lerp(base.oy, wide.oy, open),
    },
    place,
  };
}

export class LiveRaid {
  private start = -1;
  private crews: readonly (readonly number[])[] = [];
  private falls: Fall[] = [];
  private cutAdvances: number[] = [];
  drawn: number[] = [];
  contacts = { landed: 0, drawn: 0 };

  take(before: World | null, message: Message, at: number): void {
    const world = message.world;
    const raid = world.raid;
    const start = world.cycle?.start ?? -1;
    if (!raid || !before || world.tick !== before.tick + 1 || this.start !== start) {
      this.falls = [];
      this.cutAdvances = [];
    }
    this.start = start;
    this.crews = message.raidCrews ?? [];
    if (
      !raid ||
      !before?.raid ||
      before.raid.end !== 0 ||
      world.tick !== before.tick + 1 ||
      before.cycle?.start !== start
    )
      return;

    for (const [i, line] of raid.lines.entries())
      if (line.cut > (before.raid.lines[i]?.cut ?? 0)) this.cutAdvances[i] = world.tick - start;

    this.falls = this.falls.filter((fall) => at - fall.t < 2.4);
    const actors = new Map(world.actors.map((a) => [a.id, a]));
    const knocked = new Map(message.knocks.map((k) => [k.target, k]));
    const gone = new Set(before.raid.boarders.map((b) => b.id));
    for (const a of before.actors) {
      if (!gone.has(a.id) || actors.has(a.id)) continue;
      const k = knocked.get(a.id);
      const struck = message.blows.some((b) => b.target === a.id);
      if (raid.end !== 0 || (!k && !struck)) continue;
      this.falls.push({
        t: at,
        x: k?.fromX ?? a.x,
        y: k?.fromY ?? a.y,
        id: a.id,
        elite: a.kind === "elite",
        away: k !== undefined && !k.stopped && a.kind !== "elite",
      });
    }
  }

  frame(base: TopCity, feed: MessageFeed, corners: Corners, t: number) {
    const world = feed.latest;
    const raid = world?.raid;
    const cycle = world?.cycle;
    if (!world || !raid || !cycle) return null;
    const since = (cycleTick: number): number => t - (cycle.start + cycleTick) / TICKS_PER_SECOND;
    const endedAt = raid.endedAt || (raid.end === 3 ? RAID_OVER : 0);
    const sinceEnd = endedAt ? since(endedAt) : Infinity;
    if (raid.end !== 0 && sinceEnd >= DEPART) return null;
    const tick = world.tick - cycle.start;
    const time = t - cycle.start / TICKS_PER_SECOND;
    const { view, place } = alongsideView(
      base,
      t - (cycle.start + RAID) * TICK,
      raid.end ? sinceEnd : -1,
    );
    const size = base.size * (view.T / base.T) ** 0.65;
    const city = cityOf(cycle.city);
    const H = hullRide(base.t, base.gait, base.walk, base.settle).belly + HULL_DEEP;
    const project = (x: number, y: number, z = 0): Point => [
      view.ox + x * view.T,
      view.oy + (y * BACK - (H + z) * UP) * view.T,
    ];
    const at = (x: number, y: number, k = 0): Point => project(...deckPlace(x, y, city, k));
    const gunners = new Set(this.crews.flat());
    const byId = new Map(world.actors.map((a) => [a.id, a]));
    const boarders = new Map(raid.boarders.map((b) => [b.id, b]));

    const sorted = raid.lines
      .map((line, i) => ({ line, i }))
      .sort((a, b) => a.line.x - b.line.x || b.line.y - a.line.y);
    const waiting = Array.from({ length: 3 }, () => ({ count: 0, captain: false }));
    const stations = sorted.map(({ line, i }, j) => {
      const wagon = Math.min(2, Math.floor((j * 3) / sorted.length));
      const captain = i % 3 === 0 && i + 2 < raid.lines.length;
      const crossing =
        line.cut < CUT &&
        captain &&
        (line.captain === 1 || (line.captain === 0 && tick >= RAID_CAPTAIN_START));
      const riders = crossings(line, i, line.cutAt || tick, crossing || line.captainFell);
      const load = waiting[wagon] as (typeof waiting)[number];
      if (raid.end === 0) {
        load.count += Math.max(0, raidCrossings(raid, i) - line.sent - line.riders.length);
        load.captain ||=
          captain && line.captain === 0 && tick < RAID_CAPTAIN_START && line.cut < CUT;
      }
      return { line, i, wagon, j, riders };
    });
    const rig = liveRig(Math.floor(t / TICK + 1e-6) * TICK, view, place, waiting);
    const opening = smooth(-4, 0, since(BOARDING));
    const ropes: Rope[] = stations.map(({ line, i, wagon, j, riders }) => {
      const [hx] = deckPlace(line.x, line.y, city, 0);
      const hatch = at(line.x, line.y);
      const rail = project(hx, halfWidth(hx) * 0.97, 0.26);
      const arm = rig.arm(wagon);
      const f = sorted.length / 3;
      arm[0] += ((j + 0.5) / f - wagon - 0.5) * view.T * 0.75;
      const tip: Point = [
        lerp(arm[0], rail[0], opening),
        lerp(arm[1], rail[1], opening) - Math.sin(opening * Math.PI) * 68,
      ];
      return {
        line,
        i,
        hatch,
        rail,
        pts: ropePoints(arm, tip, 10 + (1 - opening) * 25),
        hooked: opening === 1,
        riders,
      };
    });

    const bearingTo = (gun: 0 | 1, [x, y]: Point | ReturnType<typeof along>): number => {
      const [gx, gy] = project(GUN_X[gun], 0, 0.18);
      return Math.atan2((y - gy) / BACK, x - gx);
    };
    const aim = ([0, 1] as const).map((gun) => {
      const cutting = ropes.find((r) => r.i === raid.cuttingLines[gun]);
      if (cutting) return bearingTo(gun, along(cutting.pts, 0.57));
      const fire = ropes.find(
        (r) => r.line.gun === gun && r.line.shot && since(r.line.shot.tick) < 0.45,
      );
      const target = fire ?? ropes.find((r) => r.line.gun === gun && r.line.cut < CUT);
      const point: Point | ReturnType<typeof along> = target
        ? along(target.pts, fire?.line.shot ? fire.line.shot.progress / 1000 : 0.57)
        : [view.ox + place[0] * view.T, view.oy + place[1] * BACK * view.T];
      return bearingTo(gun, point);
    });
    const hits = feed.hits
      .filter((hit) => t >= hit.t && t - hit.t < 0.6)
      .sort((a, b) => b.value - a.value);
    const strikes = new Map<number, (typeof hits)[number]>();
    for (const hit of hits) {
      if (hit.who > 0 && t - hit.t < 0.42 && !strikes.has(hit.who)) strikes.set(hit.who, hit);
    }
    const lead = strikes.values().next().value;
    const load = feed.raidLoot(t);
    const routes: { who: number; target: number; crate: boolean }[] = [];
    const targets = world.actors.filter((actor) => boarders.has(actor.id));
    const crew = base.crew.map((member): Crew => {
      const id = member.look.id;
      const gun = this.crews.findIndex((each) => each.includes(id));
      if (gun >= 0 && raid.end === 0) {
        const index = this.crews[gun]?.indexOf(id) ?? 0;
        const side = gun === 0 ? -1 : 1;
        const bearing = aim[gun] as number;
        const [gx, gy] = project(GUN_X[gun as 0 | 1], 0, 0.18);
        const x = GUN_X[gun as 0 | 1] - side * (index === 0 ? 0.48 : 1.54);
        const y = index === 0 ? 0.67 : -0.17;
        const [px, py] = project(x, y);
        const grip: Point = [
          gx + Math.cos(bearing) * view.T * 0.26,
          gy + Math.sin(bearing) * BACK * view.T * 0.26 - view.T * 0.06,
        ];
        const face = index === 0 ? (grip[0] < px ? -1 : 1) : side;
        const p = pose({ face, tool: "none" });
        const snap = (n: number) => Math.round((n * CITIZEN_TALL) / size / 4) * 4;
        const hand: Point =
          index === 0 ? [snap(face * (grip[0] - px)), snap(grip[1] - py)] : [70, -92];
        const art = deckFigure(member.look, p, true, false);
        return {
          ...member,
          station: { ...member.station, x, y, z: 0, range: 0, act: "gunner", face },
          pose: p,
          art: {
            ...art,
            drawing: index === 0 ? "stand" : "workChest",
            work: { near: hand, far: [hand[0] - 16, hand[1] - 13], angle: 0, tool: null },
          },
        };
      }
      const actor = byId.get(id);
      if (!actor || actor.hp <= 0 || raid.end !== 0) return member;
      const strike = strikes.get(id);
      const goal = actor.path.at(-1) ?? actor;
      const walking = actor.moveTicksLeft > 0 || actor.path.length > 0;
      if (!actor.windup && walking) {
        const from = actor.moveTicksLeft > 0 ? { x: actor.fromX, y: actor.fromY } : actor;
        const distance = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
          Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
        // Deckhand reconsiders after each step. Its next tile can still leave
        // room between it and the carrier it is closing on.
        const carrier = targets.find(
          (b) =>
            boarders.get(b.id)?.crate &&
            distance(goal, b) <= 2 &&
            distance(from, b) > distance(goal, b),
        );
        const target = carrier ?? targets.find((b) => distance(goal, b) <= 1);
        if (target)
          routes.push({
            who: id,
            target: target.id,
            crate: boarders.get(target.id)?.crate === true,
          });
      }
      if (!actor.windup && !strike) return member;
      const citizen = feed.citizen(id, t);
      if (!citizen) return member;
      const direction = DIRECTIONS[actor.aim];
      const face = strike?.dx || direction?.[0] || citizen.body.face;
      const art = groundFigure(
        {
          ...citizen,
          body: {
            ...citizen.body,
            face,
            act: actor.weapon === "bow" ? ACT.shoot : ACT.swing,
            since: 0,
          },
        },
        NO_HAUL,
      );
      if (!strike || (actor.windup && strike !== lead)) return { ...member, art };
      const drawing =
        actor.weapon === "bow"
          ? "loose"
          : actor.weapon === "spear"
            ? "thrustContact"
            : actor.weapon === "maul"
              ? "maulContact"
              : "contact";
      return { ...member, art: { ...art, drawing } };
    });
    const c: TopCity = {
      ...base,
      ...view,
      size,
      crew,
      gunAim: [aim[1] as number, aim[0] as number],
    };
    const places = crewPlaces(c);
    const gunBoxes = places.filter((p) => gunners.has(p.look.id)).map(placeBox);
    const boxes = places.map(placeBox);
    const byPlace = new Map(places.map((p) => [p.look.id, p]));
    const byCrew = new Map(crew.map((member) => [member.look.id, member]));
    const approaching = new Set(routes.map((route) => route.who));
    const route = routes.find((r) => r.crate) ?? routes[0];
    const walker = route && byPlace.get(route.who);
    const crowded = base.crew.length > 40;
    const freshLoot = load && load.rarity > 0 && load.rarity <= 3 && load.age < 0.35;
    const focus =
      (!crowded && route?.crate ? route.who : undefined) ??
      (freshLoot ? load.owner : undefined) ??
      lead?.who ??
      load?.owner ??
      route?.who;
    const fighter = (p: Place): boolean => {
      const id = p.look.id;
      return (
        gunners.has(id) || strikes.has(id) || approaching.has(id) || (byId.get(id)?.windup ?? 0) > 0
      );
    };
    const called = new Set(feed.called(t));
    const turn = Math.floor(time / 5);
    const first = places.filter(fighter);
    const other = places.filter((p) => !first.includes(p));
    const rotate = (list: Place[], n: number) =>
      list.map((_, i) => list[(i + n) % list.length] as Place);
    const priority = [
      ...places.filter((p) => called.has(p.look.id)),
      ...places.filter((p) => p.look.id === focus),
      ...rotate(first, turn * 17),
      ...rotate(other, turn * 4).slice(0, 4),
    ];
    const rows = columnRows(
      [...new Set(priority)].slice(0, 24).map((p): PlacedTag => {
        const anchor = tagAnchor(p);
        const call = called.has(p.look.id);
        const size = tagSize(call);
        return {
          key: p.look.id,
          name: p.look.name,
          rgb: p.look.cloak,
          x: anchor.x,
          y: anchor.y,
          cx: 0,
          base: 0,
          size,
          w: measure("roman", size, p.look.name),
          alpha: 1,
          ink: 1,
          column: true,
          called: call,
          feet: call || p.look.id === focus ? anchor.feet : null,
        };
      }),
    );
    const [lx, ly] = lanternAt(c);
    const feet = LEGS.map((leg) => {
      const foot = footAt(leg, c.gait, c.walk, c.settle);
      const x = c.ox + foot.x * c.T;
      const y = c.oy + (foot.y * BACK - foot.lift * UP) * c.T;
      return [x - c.T * 0.5, y - c.T * 0.25, x + c.T * 0.5, y + c.T * 0.35];
    });
    const slips = Boxes.of(cornerBoxes(corners));
    const full = [...feet, ...rig.boxes, [lx - 16, ly - 16, lx + 16, ly + 16]].every(
      (box) =>
        inside(box) &&
        !slips.meets(box[0] as number, box[1] as number, box[2] as number, box[3] as number),
    );
    const names = crewSides(
      c,
      rows,
      Boxes.of([...cornerBoxes(corners), ...rig.boxes.flat(), ...boxes.flat()]),
    );
    const focusTag = names?.tags.find((tag) => tag.key === focus && !tag.called);
    const active = opening > 0 && raid.end === 0;
    const monsters = feed
      .monsters(t)
      .filter((a) => boarders.has(a.id))
      .sort((a, b) => a.body.y - b.body.y);
    const monsterFeet = ({ id, body }: (typeof monsters)[number]): Point =>
      at(body.x - 0.5 + ((id % 5) - 2) * 0.12, body.y - 0.5);
    const drawBoarder = (d: Draw, a: (typeof monsters)[number]): void => {
      const b = a.body;
      const [x, y] = monsterFeet(a);
      const ps = beastPose({
        face: b.face,
        stride: (t * 1.5 + a.id * 0.37) % 1,
        wake: 2,
        ink: b.ink,
        speed: b.act === ACT.chase ? 0.9 : 0,
        coil: b.act === ACT.coil ? clamp(b.since / 0.5) : 0,
        lunge: b.act === ACT.lunge ? 1 - clamp(b.since / 0.5) : 0,
      });
      if (a.kind === ELITE) drawElite(d, x, y, size * 1.55, ps, a.id);
      else if (a.kind === BRUTE) drawBrute(d, x, y, size * 1.23, ps, a.id);
      else drawHound(d, x, y, size * 0.5, ps, a.build, a.id);
    };
    const pursued = route && monsters.find((a) => a.id === route.target);
    c.raidDeck = (d) => {
      this.drawn = [];
      if (active)
        for (const rope of ropes) {
          const {
            line,
            hatch: [x, y],
            rail,
            hooked,
            i,
          } = rope;
          const closed = line.cut === CUT;
          const r = view.T * 0.22;
          if (hooked && !closed)
            drawRope(d, ropePoints(rail, [x, y], 1.4), true, 7300 + i * 20, false);
          const hatch = [
            x - r,
            y - r * 0.58,
            x + r,
            y - r * 0.58,
            x + r,
            y + r * 0.58,
            x - r,
            y + r * 0.58,
          ];
          d.body(hatch, {
            smooth: false,
            spot: !closed,
            wash: 0xa77749,
            washAlpha: 0.9,
            weight: CONTOUR,
            seed: 7400 + i,
          });
          if (!closed) d.line(x - r * 0.7, y, x + r * 0.7, y, FORM, 7450 + i);
        }
      for (const a of monsters) {
        drawBoarder(d, a);
        this.drawn.push(a.id);
      }
      this.drawn.sort((a, b) => a - b);
    };
    return {
      city: c,
      places,
      gunBoxes,
      names,
      full,
      leaders: first.map((p) => p.look.id),
      ground: (d: Draw) => rig.ground(d),
      draw: (d: Draw) => {
        rig.draw(d, size);
        for (const rope of ropes) {
          const { i, line, pts } = rope;
          if (active && line.cut < CUT) {
            drawRope(d, pts, rope.hooked, 7600 + i * 30);
            for (const rider of rope.riders) {
              const [x, y, angle] = along(pts, rider.u);
              d.push();
              d.move(x, y + 3);
              d.turn(angle);
              const ps = beastPose({
                face: 1,
                stride: (time * 1.6 + rider.seed * 0.3) % 1,
                speed: 0.8,
              });
              if (rider.captain) drawElite(d, 0, 0, size * 1.42, ps, rider.seed);
              else drawHound(d, 0, 0, size * 0.46, ps, rider.seed % 3, rider.seed);
              d.pop();
            }
            const advanced = this.cutAdvances[i];
            const cutAge = advanced === undefined ? Infinity : since(advanced);
            if (cutAge >= 0 && cutAge <= BURST_HOLD) {
              const [x, y] = along(pts, 0.57);
              drawBurst(d, x, y, cutAge, size * 0.26, 7770 + i);
            }
          }
          const dropRider = (rider: Crossing, age: number): void => {
            const [x, y] = along(pts, rider.u);
            fallBody(
              d,
              x,
              y,
              view.oy + view.T * (3.35 + hash(rider.seed, i) * 0.65),
              size * 0.54,
              age,
              rider.seed,
              rider.captain,
            );
          };
          const cutAge = line.cutAt ? since(line.cutAt) : Infinity;
          if (cutAge >= 0 && cutAge < 2.4) {
            if (cutAge < 1.2) {
              const [x, y] = along(pts, 0.57);
              const q = smooth(0, 1.2, cutAge);
              const [ax, ay] = along(pts, 0);
              const [bx, by] = along(pts, 1);
              drawRope(
                d,
                ropePoints([ax, ay], [lerp(x, ax, 0.14 + q * 0.59), lerp(y, ay + 56, q)], 8),
                true,
                7800 + i,
                false,
              );
              drawRope(
                d,
                ropePoints([bx, by], [lerp(x, bx, 0.14 + q * 0.59), lerp(y, by + 70, q)], 6),
                true,
                7830 + i,
                false,
              );
              drawBurst(d, x, y, cutAge, size * 0.8, 7870 + i);
            }
            for (const rider of rope.riders) dropRider(rider, cutAge);
          }
          if (line.shot) {
            const age = since(line.shot.tick);
            const u = line.shot.progress / 1000;
            if (age >= 0 && age < 0.45) {
              const [x, y] = along(pts, u);
              const bearing = bearingTo(line.gun, [x, y]);
              const [gx, gy] = project(GUN_X[line.gun], 0, 0.18);
              const mx = gx + Math.cos(bearing) * view.T * 1.15;
              const my = gy + Math.sin(bearing) * BACK * view.T * 1.15 - view.T * 0.06;
              drawBurst(d, mx, my, age, size * 0.62, 7900 + i);
              drawBurst(d, x, y, age, size * 0.5, 7901 + i);
              const ink = d.ink;
              d.ink = 0xa04f29;
              for (let k = 0; k < 6; k++)
                d.line(
                  lerp(mx, x, k / 6),
                  lerp(my, y, k / 6),
                  lerp(mx, x, (k + 0.45) / 6),
                  lerp(my, y, (k + 0.45) / 6),
                  CONTOUR,
                  7920 + i * 6 + k,
                );
              d.ink = ink;
            }
            if (age < 2.4)
              dropRider({ u, seed: riderSeed(i, line.shot.rider), captain: false }, age);
          }
        }

        if (sinceEnd < 2.4)
          for (const body of raid.departed) {
            const [x, y] = at(body.x - 0.5, body.y - 0.5);
            fallBody(d, x, y, view.oy + view.T * 3.8, size * 0.48, sinceEnd, body.id, body.captain);
          }
        for (const f of this.falls) {
          const age = t - f.t;
          if (age >= 2.4) continue;
          const [x, y] = at(f.x, f.y);
          if (f.away) fallBody(d, x, y, view.oy + view.T * 5.3, size * 0.48, age, f.id, f.elite);
          else if (age < 1.1) {
            d.wash(d.round(x, y, size * 0.22, size * 0.11, 12, f.id), INK, 0.75 * (1 - age / 1.1));
          }
        }
        for (const gun of this.crews) {
          const loader = gun[1] === undefined ? undefined : byPlace.get(gun[1]);
          if (!loader || raid.end !== 0) continue;
          const face = byCrew.get(loader.look.id)?.art?.face ?? 1;
          const x = loader.x + face * size * 0.26;
          const y = loader.y - size * 0.38;
          const r = size * 0.13;
          d.body(d.round(x, y, r, r, 10, loader.look.id), {
            wash: 0x8e5b36,
            washAlpha: 1,
            weight: CONTOUR,
            seed: loader.look.id,
          });
          const ink = d.ink;
          d.ink = PAPER;
          d.line(x - r * 0.5, y - r * 0.3, x + r * 0.5, y + r * 0.25, FORM, loader.look.id);
          d.ink = ink;
        }
        let leadHand: Point | undefined;
        const striker = lead && byPlace.get(lead.who);
        const art = striker && byCrew.get(striker.look.id)?.art;
        if (crowded && striker && art) {
          drawLiveCitizen(d, striker.look, art, striker.x, striker.y, striker.size);
          const px = Math.floor(striker.size);
          const drawing = drawingFor(art.drawing, art.kit.family, px);
          const grip = citizenPose(drawing, art.kit.family, art.kit.coat).anchors.hand;
          if (grip)
            leadHand = [
              striker.x + (grip.x * art.face * px) / CITIZEN_TALL,
              striker.y + (grip.y * px) / CITIZEN_TALL,
            ];
        }
        this.contacts = drawFight(
          d,
          hits,
          t,
          at,
          byPlace,
          names?.tags ?? [],
          corners,
          lead,
          leadHand,
        );
        for (const carrier of monsters) {
          if (!boarders.get(carrier.id)?.crate) continue;
          if (carrier === pursued) drawBoarder(d, carrier);
          const {
            id,
            body: { face },
          } = carrier;
          const [x, y] = monsterFeet(carrier);
          const cx = x + face * size * 0.59;
          const cy = y - size * 0.24;
          d.line(x + face * size * 0.15, y - size * 0.41, cx, cy - size * 0.21, CONTOUR, id);
          crate(d, cx, cy, size * 0.27, id);
        }
        if (walker && pursued && (route?.crate || !crowded)) {
          const walkingArt = byCrew.get(walker.look.id)?.art;
          if (route?.crate && walkingArt)
            drawLiveCitizen(d, walker.look, walkingArt, walker.x, walker.y, walker.size);
          trail(d, walker, monsterFeet(pursued));
        }
        const owner = load ? byPlace.get(load.owner) : undefined;
        if (load && owner) {
          const x = owner.x + owner.size * 0.22;
          const y = owner.y + 5;
          const ink = d.ink;
          d.ink = PAPER;
          d.line(owner.x, owner.y, x, y, FORM, load.seed);
          d.ink = ink;
          drawMarker(
            d,
            x,
            y,
            load.rarity,
            load.rarity === 0 ? size * 0.18 : size * 0.38,
            load.age,
            t,
            load.seed,
            "",
            undefined,
            1,
          );
        }
        if (focusTag?.feet) {
          const [x, y, h] = focusTag.feet;
          const side = Math.sign(x - focusTag.cx);
          const sx = focusTag.cx + side * (focusTag.w * 0.5 + 6);
          const ink = d.ink;
          d.ink = focusTag.rgb;
          d.line(sx, focusTag.base - focusTag.size * 0.35, x, y + 5, FORM, focusTag.key, 0.65);
          d.curve(d.round(x, y + 2, h * 0.26, h * 0.085, 10).slice(), FORM, focusTag.key, true);
          d.ink = ink;
        }
        this.drawn.sort((a, b) => a - b);
      },
    };
  }
}

/** Footing between a mover and the boarder at the end of its route. */
function trail(d: Draw, walker: Place, [tx, ty]: Point): void {
  const { x, y, look } = walker;
  const dx = tx - x;
  const dy = ty - y;
  const count = clamp(Math.round(Math.hypot(dx, dy) / 15), 2, 6);
  const ink = d.ink;
  const colour = shade(look.cloak, 0.2);
  for (let i = 0; i < count; i++) {
    const a = (i + 0.25) / count;
    const b = (i + 0.8) / count;
    const ax = lerp(x, tx, a);
    const ay = lerp(y + 7, ty + 7, a);
    const bx = lerp(x, tx, b);
    const by = lerp(y + 7, ty + 7, b);
    d.ink = PAPER;
    d.line(ax, ay, bx, by, HEAVY, look.id + i);
    d.ink = colour;
    d.line(ax, ay, bx, by, CONTOUR, look.id + i);
  }
  const footing = d.round(tx, ty + 2, 12, 4.5, 10, look.id);
  d.ink = PAPER;
  d.curve(footing, HEAVY, look.id, true);
  d.ink = colour;
  d.curve(footing, CONTOUR, look.id, true);
  d.ink = ink;
}

function fallBody(
  d: Draw,
  x: number,
  y: number,
  ground: number,
  size: number,
  age: number,
  id: number,
  elite: boolean,
): void {
  if (age < 0 || age >= 2.4) return;
  const q = clamp(age / 0.65);
  const drift = size * (0.7 + hash(id, 50));
  const fx = x - q * drift;
  const fy = lerp(y, ground, q ** 1.55);
  d.wash(d.round(x - drift, ground, size * 0.85, size * 0.22, 12, id), INK, 0.25 + q * 0.32);
  d.push();
  d.move(fx, fy);
  d.turn(Math.sin(Math.PI * q) * 1.5);
  const ps = beastPose({ face: -1, wake: 2, rest: q, dead: true });
  if (elite) drawElite(d, 0, 0, size * 2.6, ps, id);
  else drawHound(d, 0, 0, size, ps, id % 3, id);
  d.pop();
}

function drawFight(
  d: Draw,
  hits: readonly MessageFeed["hits"][number][],
  t: number,
  at: (x: number, y: number) => Point,
  places: ReadonlyMap<number, Place>,
  tags: readonly PlacedTag[],
  corners: Corners,
  lead: MessageFeed["hits"][number] | undefined,
  leadHand: Point | undefined,
) {
  const count = { landed: 0, drawn: 0 };
  if (!hits.length) return count;
  const crew = [...places.values()];
  const heads = Boxes.of(crew.flatMap((p) => p.head ?? placeBox(p)));
  const taken = Boxes.of([...crew.flatMap(placeBox), ...cornerBoxes(corners)]);
  for (const tag of tags)
    taken.add(tag.cx - tag.w / 2 - 6, tag.base - tag.size, tag.cx + tag.w / 2 + 6, tag.base + 8);
  const seen = new Set<string>();
  const leadFeet = lead && at(lead.x - 0.5, lead.y - 0.5);
  const latest = Math.floor(t * TICKS_PER_SECOND + 1e-6) / TICKS_PER_SECOND;
  const fresh = hits.filter((hit) => hit.who > 0 && hit.t === latest);
  count.landed = fresh.length;
  // Put fresh contacts ahead of old ink at the hatch. Lay the lead stroke
  // last so it stays visible through the rest of the exchange.
  const visible = [...new Set([lead, ...fresh, ...hits.slice(0, 24)])];
  let leadStroke: (() => boolean) | undefined;
  let leadNumber: (() => void) | undefined;
  for (const hit of visible) {
    if (!hit) continue;
    const [x, feet] = at(hit.x - 0.5, hit.y - 0.5);
    const source = places.get(hit.who);
    const span = source?.size ?? crew[0]?.size ?? 45;
    const y = feet - hit.lift * span;
    const age = t - hit.t;
    const strength = d.strength;
    const close = leadFeet && Math.hypot(x - leadFeet[0], feet - leadFeet[1]) < span * 1.65;
    if (leadHand && hit !== lead) d.strength *= close ? 0.25 : 0.62;
    if (!heads.meets(x - 5, y - 5, x + 5, y + 5))
      drawBurst(d, x, y, age, span * 0.52, hit.who * 7 + 1);
    if (source && age < 0.42) {
      const stroke = (): boolean => {
        if (hit === lead && leadHand) {
          const [sx, sy] = leadHand;
          const dx = x - sx;
          const dy = y - sy;
          const bend = Math.min(span * 0.25, Math.hypot(dx, dy) * 0.26);
          const sweep = [sx, sy, sx + dx * 0.45, sy + dy * 0.45 + bend, x, y];
          const ink = d.ink;
          const strength = d.strength;
          d.strength *= 1 - smooth(0.25, 0.42, age);
          d.ink = PAPER;
          d.curve(sweep, HEAVY, hit.who);
          d.ink = shade(source.look.cloak, 0.2);
          d.curve(sweep, CONTOUR, hit.who);
          d.ink = ink;
          d.strength = strength;
          return true;
        }
        const sx = source.x;
        const sy = source.y - span * 0.31;
        const r = Math.max(span * 0.56, Math.hypot(x - sx, y - sy) / 0.92);
        const angle = Math.atan2(y - sy, x - sx);
        for (const sweep of [1.65, -1.65, 1.1, -1.1, 0.7, -0.7]) {
          const turn = angle - sweep / 2;
          const wet = Math.min(9, span * 0.12);
          let clear = true;
          for (let i = 0; i <= 16; i++) {
            const [px, py, w] = swingAt(sx, sy, r, turn, sweep, i / 16, wet);
            if (heads.meets(px - w, py - w, px + w, py + w)) {
              clear = false;
              break;
            }
          }
          if (!clear) continue;
          drawSwing(d, sx, sy, r, turn, sweep, age, source.look.cloak, source.look.id, wet);
          return true;
        }
        // Follow the weapon to the contact in short strokes in a press. The
        // gaps keep the heads readable even when there is no room for an arc.
        const tx = x === sx && y === sy ? x + hit.dx * span * 0.25 : x;
        const ty = x === sx && y === sy ? y + hit.dy * span * 0.25 : y;
        const side = hit.dy > 0 ? -1 : 1;
        const startX = sx + (Math.sign(tx - sx) || side) * span * 0.14;
        const startY = sy + 4;
        const endY = ty + 7;
        let length = 0;
        for (let i = 0; i < 10; i++) {
          const a = i / 10;
          const b = (i + 1) / 10;
          const ax = lerp(startX, tx, a);
          const ay = lerp(startY, endY, a) + Math.sin(a * Math.PI) * span * 0.18;
          const bx = lerp(startX, tx, b);
          const by = lerp(startY, endY, b) + Math.sin(b * Math.PI) * span * 0.18;
          if (
            heads.meets(
              Math.min(ax, bx) - 2,
              Math.min(ay, by) - 2,
              Math.max(ax, bx) + 2,
              Math.max(ay, by) + 2,
            )
          )
            continue;
          const ink = d.ink;
          d.ink = PAPER;
          d.line(ax, ay, bx, by, CONTOUR, hit.who + i);
          d.ink = source.look.cloak;
          d.line(ax, ay, bx, by, FORM, hit.who + i);
          d.ink = ink;
          length += Math.hypot(bx - ax, by - ay);
        }
        return length >= span * 0.23;
      };
      if (hit === lead) leadStroke = stroke;
      else if (stroke() && hit.t === latest) count.drawn++;
    }
    d.strength = strength;
    const key = `${hit.x},${hit.y}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const size = hit === lead ? NUMBER.top : hit.crit ? NUMBER.crit : NUMBER.blow;
    const offsets: Point[] = [
      [0, -1],
      [1, -0.75],
      [-1, -0.75],
      [1.8, 0],
      [-1.8, 0],
      [0, -1.8],
    ];
    if (hit === lead && leadHand) offsets.push([-2.8, 0], [2.8, 0], [0, 1.45]);
    for (const [dx, dy] of offsets) {
      const nx = x + span * dx * 0.7;
      const ny = y + span * dy - age * 16;
      const box = numberBox(nx, ny, hit.value, size, hit.crit);
      if (!inside(box) || taken.meets(...box)) continue;
      taken.add(...box);
      const number = () =>
        drawNumber(d, nx, ny, hit.value, size, hit.crit, 1 - smooth(0.42, 0.6, age));
      if (hit === lead && leadHand) leadNumber = number;
      else number();
      break;
    }
  }
  if (leadStroke?.() && lead?.t === latest) count.drawn++;
  leadNumber?.();
  return count;
}
