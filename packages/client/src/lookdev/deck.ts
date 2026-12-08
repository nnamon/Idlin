// The city in transit (docs/art.md, sections 7 and 12): the deck from above
// at 100 px a tile, filling the frame, walking prow first to the right, with
// the land drawn in plan under it at 40% ink and one cool wash, sliding left.
// The legs run out of the frame: the knees show along the rim and the far
// feet come down in the strip of land above the far walls.

import { GAIT_SECONDS } from "./city.ts";
import { type Draw, FORM, HAIR, INK, PAPER } from "./draw.ts";
import { hatTopOf, type Look, lookOf } from "./figure.ts";
import { RARITY } from "./fx.ts";
import { hash, lerp, mix, noise1 } from "./geom.ts";
import { figureHead } from "./live-citizen.ts";
import { itemName } from "./names.ts";
import type { Scene } from "./scenes.ts";
import {
  BACK,
  type Corners,
  cornerBoxes,
  drawCorners,
  drawFrameRule,
  drawPlacedTags,
  FRAME,
  figureBox,
  type TagAsk,
  TagTimeline,
  type TagWant,
  tagSize,
  UP,
} from "./stage.ts";
import {
  BELLY_WALK,
  type Crew,
  crewDrawings,
  crowdStations,
  drawTopCity,
  footAt,
  HULL_DEEP,
  LEGS,
  lanternAt,
  nearLegShapes,
  type Station,
  stayLines,
  type TopCity,
  WALK_SPEED,
} from "./topcity.ts";

const LAND = 0xa9b4b0;
/** Pixels a tile in transit, and where the ground under the hull's middle is on screen. */
export const TRANSIT_TILE = 100;
export const TRANSIT_X = 955;
/**
 * The deck's middle sits at y 565 while walking, just below the picture's
 * middle; the ground under it is below by the hull's height. That puts the
 * lantern at about y 85, its cap 30 px or more inside the rule and clear of
 * the slips, and the hull's near side whole above the bottom rule.
 */
export const TRANSIT_DECK_Y = 565;
/** A citizen aboard in transit: near size with 40 or fewer, 0.85 of a tile and at most 76 px with more. */
export const transitSize = (count: number): number =>
  count > 40 ? Math.min(76, 0.85 * TRANSIT_TILE) : 120;
export const TRANSIT_Y = TRANSIT_DECK_Y + (BELLY_WALK + HULL_DEEP) * UP * TRANSIT_TILE;

/** The bench result the log shows in transit. */
export const BENCH_ITEM = itemName(18, 2, 0);
/** An item's colour in lettering: its rarity's, darkened until it holds against the paper. */
export const itemInk = (rarity: number): number => mix(RARITY[rarity] as number, INK, 0.38);

/**
 * The land going by under the city, in plan: washes, a stream, a track,
 * field lines and ground marks, nothing at contour weight and nothing over
 * half a tile tall. `travel` is how far the city has walked, in tiles.
 * `bend` turns the stream by `slope` tiles across for each tile along, about
 * the place `at` tiles along from `ox` on screen.
 */
export function drawTransitPlan(
  d: Draw,
  ox: number,
  oy: number,
  T: number,
  travel: number,
  strength: number,
  bend: { slope: number; at: number } = { slope: 0, at: 0 },
): void {
  if (strength <= 0.01) return;
  const base = d.strength;
  const x0 = Math.floor(travel + (FRAME.x0 - ox) / T) - 2;
  const x1 = Math.ceil(travel + (FRAME.x1 - ox) / T) + 2;
  const y0 = Math.floor((FRAME.y0 - oy) / T) - 1;
  const y1 = Math.ceil((FRAME.y1 - oy) / T) + 1;
  const sx = (wx: number): number => ox + (wx - travel) * T;
  const sy = (wy: number): number => oy + wy * T;
  // A stream and a track across the land.
  const streamY = (wx: number): number =>
    3.2 + 2.2 * noise1(wx / 11, 405) + bend.slope * (wx - travel - bend.at);
  const trackY = (wx: number): number => -5.2 + 1.6 * noise1(wx / 9, 406);
  const clear = (wx: number, wy: number, r: number): boolean =>
    Math.abs(wy - streamY(wx)) > r + 0.8 && Math.abs(wy - trackY(wx)) > r + 0.6;
  // Fields and woods, one to a cell of six tiles by five: a field is a skewed plot with a hedge
  // round it and furrows across it; a wood is a scalloped edge with crowns inside, in the cool wash.
  for (let cx = Math.floor(x0 / 6) * 6; cx <= x1; cx += 6)
    for (let cy = Math.floor(y0 / 5) * 5; cy <= y1; cy += 5) {
      const k = hash(cx, cy, 401);
      const px = cx + 3 + (hash(cx, cy, 402) - 0.5) * 1.6;
      const py = cy + 2.5 + (hash(cx, cy, 403) - 0.5) * 1.2;
      const wide = 2.0 + hash(cx, cy, 404) * 0.8;
      const deep = 1.5 + hash(cx, cy, 418) * 0.6;
      if (!clear(px, py, deep)) continue;
      if (k < 0.3) continue;
      const seed = cx * 31 + cy * 7;
      if (k < 0.72) {
        // A field.
        const skew = (hash(cx, cy, 419) - 0.5) * 0.9;
        const plot = [
          px - wide + skew,
          py - deep,
          px + wide + skew,
          py - deep + 0.2,
          px + wide - skew,
          py + deep,
          px - wide - skew,
          py + deep - 0.15,
        ];
        const scr: number[] = [];
        for (let i = 0; i < plot.length; i += 2)
          scr.push(sx(plot[i] as number), sy(plot[i + 1] as number));
        d.strength = base * strength;
        d.wash(scr, k < 0.5 ? LAND : 0xc9c39f, 0.2 + k * 0.12);
        d.strength = base * strength * 0.4;
        d.path(scr, FORM, seed, true);
        // Furrows, one way or the other.
        const across = hash(cx, cy, 420) < 0.5;
        for (let u = 0.15; u < 0.9; u += 0.14) {
          if (across) {
            const ax = lerp(plot[0] as number, plot[6] as number, u);
            const ay = lerp(plot[1] as number, plot[7] as number, u);
            const bx = lerp(plot[2] as number, plot[4] as number, u);
            const by = lerp(plot[3] as number, plot[5] as number, u);
            d.line(
              sx(lerp(ax, bx, 0.06)),
              sy(lerp(ay, by, 0.06)),
              sx(lerp(ax, bx, 0.94)),
              sy(lerp(ay, by, 0.94)),
              HAIR,
              seed + Math.round(u * 40),
            );
          } else {
            const ax = lerp(plot[0] as number, plot[2] as number, u);
            const ay = lerp(plot[1] as number, plot[3] as number, u);
            const bx = lerp(plot[6] as number, plot[4] as number, u);
            const by = lerp(plot[7] as number, plot[5] as number, u);
            d.line(
              sx(lerp(ax, bx, 0.08)),
              sy(lerp(ay, by, 0.08)),
              sx(lerp(ax, bx, 0.92)),
              sy(lerp(ay, by, 0.92)),
              HAIR,
              seed + Math.round(u * 40),
            );
          }
        }
      } else {
        // A wood.
        const edge: number[] = [];
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2;
          const lobe = i % 2 ? 0.86 : 1;
          const reach = lobe * (0.85 + 0.25 * noise1(i * 0.7 + cx, cy + 3));
          edge.push(sx(px + Math.cos(a) * wide * reach), sy(py + Math.sin(a) * deep * reach));
        }
        d.strength = base * strength;
        d.wash(edge, LAND, 0.5, true);
        d.strength = base * strength * 0.4;
        d.curve(edge, FORM, seed, true);
        for (let n = 0; n < 5; n++) {
          const tx = px + (hash(seed, n, 421) - 0.5) * wide * 1.2;
          const ty = py + (hash(seed, n, 422) - 0.5) * deep * 1.1;
          const r = (0.35 + hash(seed, n, 423) * 0.2) * T;
          const crown: number[] = [];
          for (let i = 0; i < 9; i++) {
            const a = Math.PI * 0.9 + (i / 8) * Math.PI * 1.2;
            crown.push(sx(tx) + Math.cos(a) * r, sy(ty) + Math.sin(a) * r * 0.8);
          }
          d.curve(crown, HAIR, seed + n);
        }
      }
    }
  d.strength = base * strength;
  const stream: number[] = [];
  const banks: number[][] = [[], []];
  for (let wx = x0; wx <= x1; wx += 0.5) {
    const y = streamY(wx);
    const w = 0.35 + 0.12 * noise1(wx / 3, 407);
    stream.push(sx(wx), sy(y - w));
    banks[0]?.push(sx(wx), sy(y - w));
    banks[1]?.push(sx(wx), sy(y + w));
  }
  for (let wx = x1; wx >= x0; wx -= 0.5) {
    const y = streamY(wx);
    const w = 0.35 + 0.12 * noise1(wx / 3, 407);
    stream.push(sx(wx), sy(y + w));
  }
  d.wash(stream, LAND, 0.55);
  d.strength = base * strength * 0.4;
  d.curve(banks[0] as number[], FORM, 408);
  d.curve(banks[1] as number[], FORM, 409);
  const track: number[] = [];
  for (let wx = x0; wx <= x1; wx += 0.5) track.push(sx(wx), sy(trackY(wx) - 0.28));
  for (let wx = x1; wx >= x0; wx -= 0.5) track.push(sx(wx), sy(trackY(wx) + 0.28));
  d.strength = base * strength;
  d.fill(track, PAPER, 0.55);
  d.strength = base * strength * 0.4;
  for (let wx = x0; wx < x1; wx += 1.3) {
    if (hash(Math.round(wx * 10), 410) < 0.3) continue;
    d.line(
      sx(wx),
      sy(trackY(wx) - 0.3),
      sx(wx + 0.9),
      sy(trackY(wx + 0.9) - 0.3),
      FORM,
      Math.round(wx * 10),
    );
    d.line(
      sx(wx + 0.3),
      sy(trackY(wx + 0.3) + 0.3),
      sx(wx + 1.1),
      sy(trackY(wx + 1.1) + 0.3),
      FORM,
      Math.round(wx * 10) + 1,
    );
  }
  // Ground marks in clumps, with bare paper between them.
  for (let wx = x0; wx <= x1; wx++)
    for (let wy = y0; wy <= y1; wy++) {
      const k = hash(wx, wy, 413);
      const density = noise1(wx / 4 + wy * 0.37, 414);
      if (k > 0.2 + density * 0.35) continue;
      const px = sx(wx + hash(wx, wy, 415));
      const py = sy(wy + hash(wx, wy, 416));
      if (Math.abs(wy + 0.5 - streamY(wx)) < 0.7) continue;
      const kind = hash(wx, wy, 417);
      if (kind < 0.7) {
        for (let b = 0; b < 3; b++)
          d.line(
            px + b * 3,
            py,
            px + b * 3 + (b - 1) * 2,
            py - 6 - hash(wx, b, wy) * 4,
            FORM,
            wx * 31 + wy * 7 + b,
          );
      } else if (kind < 0.88) {
        d.curve(d.round(px, py, 5, 3.5, 7, wx + wy).slice(), HAIR, wx * 13 + wy);
      } else d.dot(px, py, 2.2, INK, 0.8);
    }
  d.strength = base;
}

/** The deck in transit, with `count` aboard. */
export function deckScene(count: number): Scene {
  const crowd: Look[] = Array.from({ length: count }, (_, i) => lookOf(i + 1));
  const stations: Station[] = crowdStations(count);
  const size = transitSize(count);
  const crew: Crew[] = crowd.map((look, i) => ({ look, station: stations[i] as Station }));
  const corners = (t: number): Corners => deckCorners(crowd, count, t);
  const city = (t: number): TopCity => ({
    ox: TRANSIT_X,
    oy: TRANSIT_Y,
    T: TRANSIT_TILE,
    t,
    gait: t / GAIT_SECONDS,
    walk: 1,
    settle: 0,
    ramp: 0,
    rampSide: 1,
    detail: 1,
    size,
    crew,
    lantern: 0,
  });
  const tags = new TagTimeline((t) => transitTagAsk(city(t), corners(t)));
  return {
    duration: GAIT_SECONDS * 4,
    draw(d: Draw, t: number): void {
      const c = city(t);
      drawTransitPlan(d, c.ox, c.oy, c.T, t * WALK_SPEED, 1);
      drawTopCity(d, c);
      drawCorners(d, corners(t));
      drawPlacedTags(d, tags.get(t));
      drawFrameRule(d);
    },
    probe(t: number) {
      const c = city(t);
      const places = crewPlaces(c);
      return {
        out: 0,
        aboard: count,
        monsters: 0,
        citizens: places.map((p) => ({
          key: p.look.id,
          x: p.x,
          y: p.y,
          size: p.size,
          outside: false,
          box: placeBox(p),
        })),
        get tags() {
          return tags.get(t);
        },
        // For the capture: the camera, the hull, the lantern, and each knee and foot in frame.
        extra: transitFacts(c),
      };
    },
  };
}

/** With more than this many aboard in transit, 24 at a time are named and who moves on. */
export const DECK_NAMED = 40;

/**
 * What the tags aboard in transit ask at `c.t`, with the corners `corners`: one for everyone with
 * forty or fewer aboard, 24 at a time with more. No tag lies over anyone aboard, its owner
 * included, or over the lantern. A tag moved off its owner's hat keeps off the other owners' own
 * spots and stays nearer its owner than any other figure, so a name never reads as a neighbour's.
 */
export function transitTagAsk(
  c: TopCity,
  corners: Corners,
  covered?: ReadonlySet<number>,
  called: readonly number[] = [],
): TagAsk {
  const places = crewPlaces(c);
  const taken = cornerBoxes(corners);
  const heads: number[] = [];
  const figures: number[] = [];
  for (const p of places) {
    const box = placeBox(p);
    taken.push(...box);
    figures.push(p.look.id, ...box);
    const { x, y } = tagAnchor(p);
    heads.push(x, y);
  }
  const [lx, ly] = lanternAt(c);
  const ls = Math.max(5, 0.26 * c.T);
  taken.push(lx - ls * 1.3, ly - ls * 1.6, lx + ls * 1.3, ly + ls * 1.3);
  const count = places.length;
  // With more than forty aboard, who is named moves on every five seconds.
  const order = places.map((_, i) => i);
  if (count > DECK_NAMED) {
    const turn = Math.floor((c.t + 2.5) / 5);
    order.sort(
      (a, b) =>
        Number(called.includes(places[b]?.look.id ?? -1)) -
          Number(called.includes(places[a]?.look.id ?? -1)) ||
        ((a + turn * 47) % count) - ((b + turn * 47) % count),
    );
  }
  const wants: TagWant[] = order.slice(0, count > DECK_NAMED ? 24 : count).map((i) => {
    const p = places[i] as Place;
    return {
      key: p.look.id,
      ...tagAnchor(p),
      name: p.look.name,
      rgb: p.look.cloak,
      size: tagSize(called.includes(p.look.id)),
      called: called.includes(p.look.id),
      rank: covered?.has(p.look.id) ? -1 : 0,
      keepVisible: covered !== undefined && count <= DECK_NAMED,
      deck: { coveredHead: covered?.has(p.look.id) ? p.head : undefined },
    };
  });
  return {
    wants,
    taken,
    must: count <= DECK_NAMED,
    lines: stayLines(c),
    homes: true,
    heads,
    figures,
  };
}

/** What the capture records of a transit frame (the art brief on #439, section 2). */
export function transitFacts(c: TopCity): Record<string, unknown> {
  const [lx, ly] = lanternAt(c);
  const inFrame = (x: number, y: number): boolean =>
    x > FRAME.x0 && x < FRAME.x1 && y > FRAME.y0 && y < FRAME.y1;
  const shapes = nearLegShapes(c);
  // The near knees are the third shape of each near leg; the far ones are not traced.
  const knees: number[][] = [];
  for (let k = 2; k < shapes.length; k += 3) {
    const s = shapes[k] as number[];
    const x = ((s[0] as number) + (s[2] as number)) / 2;
    const y = ((s[1] as number) + (s[5] as number)) / 2;
    if (inFrame(x, y)) knees.push([Math.round(x), Math.round(y)]);
  }
  const feet = LEGS.map((leg) => {
    const f = footAt(leg, c.gait, c.walk, c.settle);
    const x = c.ox + f.x * c.T;
    const y = c.oy + f.y * BACK * c.T - f.lift * UP * c.T;
    return {
      side: leg.side > 0 ? "near" : "far",
      x: Math.round(x),
      y: Math.round(y),
      planted: f.planted < 90,
    };
  }).filter((f) => inFrame(f.x, f.y));
  return {
    tile: c.T,
    hull: [Math.round(c.ox - 7.5 * c.T), Math.round(c.ox + 7.6 * c.T)],
    lantern: [Math.round(lx), Math.round(ly)],
    knees,
    feet,
  };
}

/** The corners in transit: 42 seconds to the landing, the landing ahead, one bench result. */
export const deckCorners = (crowd: readonly Look[], count: number, t: number): Corners => ({
  left: 42 - t,
  to: "landing",
  gone: (138 + t) / 180,
  horn: 1,
  late: false,
  head: "Medium 23–68",
  lines: ["packs ×2", "rares +40%"],
  log: {
    who: (crowd[6] as Look).name,
    rgb: (crowd[6] as Look).cloak,
    what: BENCH_ITEM,
    whatRgb: itemInk(2),
  },
  counts: [0, count, 0, 31],
});

/** A citizen aboard on screen: feet, height, and which way its head lies if it is asleep. */
export interface Place {
  look: Look;
  x: number;
  y: number;
  size: number;
  /** 0 standing; -1 or 1 lying asleep with its head to that side. */
  lie: number;
  head?: [number, number, number, number];
  /** Projected position before spacing heads apart in the wide view. */
  deckY?: number;
  aboard?: boolean;
  tagY?: number;
}

/**
 * The whole of a citizen aboard on screen, from its hat to its feet, or along the deck where it
 * lies asleep: what no tag may lie over (docs/art.md, section 11).
 */
export function placeBox(p: Place): [number, number, number, number] {
  if (p.head && p.aboard) return [p.head[0], p.head[1], p.head[2], p.y + 2];
  if (p.head && p.lie === 0) return figureBox(p.x, p.y, p.size, (p.y - p.head[1]) / p.size);
  if (p.lie === 0) return figureBox(p.x, p.y, p.size, hatTopOf(p.look) - 0.02);
  const s = p.size;
  return p.lie < 0
    ? [p.x - s * 1.15, p.y - s * 0.55, p.x + s * 0.2, p.y + s * 0.2]
    : [p.x - s * 0.2, p.y - s * 0.55, p.x + s * 1.15, p.y + s * 0.2];
}

/**
 * Where a citizen aboard's tag is anchored: over its hat, with its feet for the spots beside it;
 * or over the middle of it where it lies asleep, with the spots beside it at that height.
 */
export function tagAnchor(p: Place): { x: number; y: number; feet: [number, number, number] } {
  if (p.tagY !== undefined && p.lie === 0) return { x: p.x, y: p.tagY, feet: [p.x, p.y, p.size] };
  if (p.lie === 0) return { x: p.x, y: p.y - p.size * hatTopOf(p.look), feet: [p.x, p.y, p.size] };
  const [x0, y0, x1] = placeBox(p);
  const h = (x1 - x0) / 0.64;
  return { x: (x0 + x1) / 2, y: y0, feet: [(x0 + x1) / 2, y0 + h * 0.66, h] };
}

/** Where everyone aboard stands on screen, without drawing: the same sums the drawing does. */
export function crewPlaces(c: TopCity): Place[] {
  return crewDrawings(c).map(({ member: m, x, y, deckY, p, art, size }) => {
    return {
      look: m.look,
      x,
      y,
      deckY,
      size,
      lie: art.drawing === "down" ? -p.face : 0,
      ...(c.raidCrew
        ? {}
        : {
            head: figureHead(m.look, art, x, y, size),
            tagY: figureHead(m.look, { ...art, drawing: "stand" }, x, y, size)[1],
          }),
      aboard: art.aboard === true,
    };
  });
}
