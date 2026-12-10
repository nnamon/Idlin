// The horde's black on a live landing (docs/slice.md, section 1, the front
// and the march; docs/art.md, section 3, the horde). The simulation works out
// the tick the black takes each tile (packages/sim/src/front.ts), and this
// draws the ground it holds at the tick of the latest message, the way the
// look target's siege draws its black: spot black with one heavy edge crowded
// with bodies, the red-brown hatch and the bruise ahead of it, heads, backs
// and eyes behind, and the map's tall things showing through in paper line.
//
// Ground the black never takes before the break (the strip and the yard)
// stays clear. Rock and water take the latest tick of the ground round them,
// so the black closes over them only once it holds everything beside them,
// and the frame beyond the map is black from the sighting.

import { frontOf, type landingFor, MARCH, SIGHTING, takenAt } from "@idlin/sim";
import { BLOW, type Draw, HEAVY, INK } from "./draw.ts";
import { type BankCut, drawDrowning, drawPress } from "./front-press.ts";
import { hash, lerp } from "./geom.ts";
import { drawDrownedMap } from "./land.ts";
import type { Frame, Siege } from "./landing.ts";
import type { SiteLanding } from "./sitemap.ts";
import { BRUISE, FRAME } from "./stage.ts";

type SimLanding = ReturnType<typeof landingFor>;

/** Tiles of black laid round the map on every side, so the black runs out past the frame. */
export const PAD = 24;

/** The black's tick for each tile of the map with PAD round it, row by row: Infinity where it never comes. */
export interface Shown {
  readonly width: number;
  readonly height: number;
  readonly at: Float64Array;
}

/** The black as it stands on one tick. */
export interface Held {
  /** The cycle's tick it stands for. */
  readonly tick: number;
  /** For each tile of the padded grid, whether the black holds it. */
  readonly black: Uint8Array;
  /** For each tile the black holds, its steps from the nearest tile it does not, 0 elsewhere. */
  readonly deep: Uint16Array;
  /** Distance in tiles to the ink on open ground, from the centres of the held tiles. */
  readonly clear: Float32Array;
  /** The edge, as closed runs of points in the map's tiles, the black on the right going round. */
  readonly edges: number[][];
  /** Tiles of the map's ground it holds. */
  readonly ground: number;
}

const shownBy = new WeakMap<SimLanding, Shown>();
let layers = 0;

/** The tick the black is drawn over each tile of the padded grid (see the head of this file). */
export function shownOf(sim: SimLanding, broke = 0): Shown {
  const steps = shownSteps(sim, broke);
  for (;;) {
    const next = steps.next();
    if (next.done) return next.value;
  }
}

/** `shownOf` a part at a time, for a page that makes it ahead: it yields between parts. */
export function* shownSteps(sim: SimLanding, broke = 0): Generator<void, Shown> {
  const known = broke === 0 ? shownBy.get(sim) : undefined;
  if (known) return known;
  const front = frontOf(sim, MARCH);
  yield;
  const W = sim.width + 2 * PAD;
  const H = sim.height + 2 * PAD;
  const at = new Float64Array(W * H).fill(Number.NaN);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const mx = x - PAD;
      const my = y - PAD;
      const i = y * W + x;
      if (mx < 0 || my < 0 || mx >= sim.width || my >= sim.height) {
        at[i] = SIGHTING;
        continue;
      }
      const j = my * sim.width + mx;
      const taken = takenAt(front, j, broke);
      if (Number.isFinite(taken)) at[i] = taken;
      else if (front.out[j] === 0) at[i] = Number.POSITIVE_INFINITY;
    }
  yield;
  // What is neither ground the black takes nor the city's own takes the
  // latest tick round it, ring by ring in from the ground.
  let ring: number[] = [];
  for (let i = 0; i < W * H; i++)
    if (Number.isNaN(at[i] as number) && touches(at, W, H, i)) ring.push(i);
  while (ring.length > 0) {
    const values = ring.map((i) => latestRound(at, W, H, i));
    ring.forEach((i, k) => {
      at[i] = values[k] as number;
    });
    const next = new Set<number>();
    for (const i of ring) {
      const x = i % W;
      const y = (i - x) / W;
      for (const [dx, dy] of SIDES) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx;
        if (Number.isNaN(at[j] as number)) next.add(j);
      }
    }
    ring = [...next];
  }
  const shown = { width: W, height: H, at };
  if (broke === 0) shownBy.set(sim, shown);
  return shown;
}

const SIDES = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

function touches(at: Float64Array, W: number, H: number, i: number): boolean {
  const x = i % W;
  const y = (i - x) / W;
  for (const [dx, dy] of SIDES) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < W && ny < H && !Number.isNaN(at[ny * W + nx] as number))
      return true;
  }
  return false;
}

function latestRound(at: Float64Array, W: number, H: number, i: number): number {
  const x = i % W;
  const y = (i - x) / W;
  let latest = Number.NEGATIVE_INFINITY;
  for (const [dx, dy] of SIDES) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
    const v = at[ny * W + nx] as number;
    if (!Number.isNaN(v)) latest = Math.max(latest, v);
  }
  return latest;
}

/**
 * Where the edge crosses the side between two tile centres of the padded
 * grid, in its tiles: halfway, moved along the side by a little the same on
 * every tick, so the edge is uneven and both cells beside the side agree.
 */
function crossing(W: number, H: number, id: number): [number, number] {
  const across = id >= W * H;
  const i = across ? id - W * H : id;
  const x = i % W;
  const y = (i - x) / W;
  const wobble = (hash(x, y, across ? 31 : 17) - 0.5) * 0.6;
  return across ? [x, y + 0.5 + wobble] : [x + 0.5 + wobble, y];
}

/** The black of `shown` on the cycle's tick `tick`. */
export function heldOf(shown: Shown, tick: number): Held {
  const { width: W, height: H, at } = shown;
  const N = W * H;
  const black = new Uint8Array(N);
  let ground = 0;
  for (let i = 0; i < N; i++)
    if ((at[i] as number) <= tick) {
      black[i] = 1;
      const x = i % W;
      const y = (i - x) / W;
      if (x >= PAD && y >= PAD && x < W - PAD && y < H - PAD) ground++;
    }
  // Steps in from the edge, over the black.
  const deep = new Uint16Array(N);
  const queue: number[] = [];
  for (let i = 0; i < N; i++) {
    if (!black[i]) continue;
    const x = i % W;
    const y = (i - x) / W;
    let edge = false;
    for (const [dx, dy] of SIDES) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < W && ny < H && !black[ny * W + nx]) edge = true;
    }
    if (edge) {
      deep[i] = 1;
      queue.push(i);
    }
  }
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head] as number;
    const x = i % W;
    const y = (i - x) / W;
    for (const [dx, dy] of SIDES) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (!black[j] || deep[j] !== 0) continue;
      deep[j] = (deep[i] as number) + 1;
      queue.push(j);
    }
  }
  // The edge, cell by cell between four tile centres: each piece goes from
  // one crossing to the next with the black on its right, and pieces join
  // where they meet.
  const next = new Map<number, number>();
  for (let y = 0; y + 1 < H; y++)
    for (let x = 0; x + 1 < W; x++) {
      const corners = [y * W + x, y * W + x + 1, (y + 1) * W + x + 1, (y + 1) * W + x];
      const sides = [y * W + x, N + y * W + x + 1, (y + 1) * W + x, N + y * W + x];
      const lit = corners.map((c) => black[c] === 1);
      if (lit.every(Boolean) || !lit.some(Boolean)) continue;
      const walk: number[] = [];
      for (let k = 0; k < 4; k++) {
        if (lit[k]) walk.push(-1);
        if (lit[k] !== lit[(k + 1) % 4]) walk.push(sides[k] as number);
      }
      for (let k = 0; k < walk.length; k++) {
        const a = walk[k] as number;
        const b = walk[(k + 1) % walk.length] as number;
        if (a >= 0 && b >= 0) next.set(a, b);
      }
    }
  const edges: number[][] = [];
  const seen = new Set<number>();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const pts: number[] = [];
    let at2 = start;
    while (!seen.has(at2)) {
      seen.add(at2);
      const [x, y] = crossing(W, H, at2);
      pts.push(x - PAD + 0.5, y - PAD + 0.5);
      const b = next.get(at2);
      if (b === undefined) break;
      at2 = b;
    }
    if (pts.length >= 6) edges.push(pts);
  }
  const clear = Float32Array.from(black, (value) => (value ? 0 : W + H));
  // A diagonal across a tile is shorter than two steps along its sides.
  for (const step of [1, -1]) {
    for (let y = step > 0 ? 0 : H - 1; y >= 0 && y < H; y += step)
      for (let x = step > 0 ? 0 : W - 1; x >= 0 && x < W; x += step) {
        const i = y * W + x;
        if (black[i]) continue;
        const side = x - step;
        const row = y - step;
        let dist = clear[i] as number;
        if (side >= 0 && side < W) dist = Math.min(dist, (clear[y * W + side] as number) + 1);
        if (row >= 0 && row < H) {
          dist = Math.min(dist, (clear[row * W + x] as number) + 1);
          for (const nextX of [x - 1, x + 1])
            if (nextX >= 0 && nextX < W)
              dist = Math.min(dist, (clear[row * W + nextX] as number) + Math.SQRT2);
        }
        clear[i] = dist;
      }
  }
  return { tick, black, deep, clear, edges, ground };
}

type WashPoint = readonly [number, number, number];

function washPath(poly: readonly WashPoint[]): number[] {
  const path: number[] = [];
  for (const [x, y] of poly) path.push(x, y);
  return path;
}

function cutWash(
  points: readonly WashPoint[],
  limit: number,
  inside: (z: number) => boolean,
): WashPoint[] {
  const piece: WashPoint[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i] as WashPoint;
    const b = points[(i + 1) % points.length] as WashPoint;
    if (inside(a[2])) piece.push(a);
    if (inside(a[2]) !== inside(b[2])) {
      const u = (limit - a[2]) / (b[2] - a[2]);
      piece.push([lerp(a[0], b[0], u), lerp(a[1], b[1], u), limit]);
    }
  }
  return piece;
}

/** Take the part of a convex black cell outside the south bank's cut. */
function cutBank(poly: number[], cut: BankCut): number[][] {
  const { x0, x1, y0, y1, inset0, inset1 } = cut;
  let left = Infinity;
  let right = -Infinity;
  for (let i = 0; i < poly.length; i += 2) {
    const x = poly[i] as number;
    left = Math.min(left, x);
    right = Math.max(right, x);
  }
  if (right <= x0 || left >= x1) return [poly];

  const points: [number, number][] = [];
  for (let i = 0; i < poly.length; i += 2) points.push([poly[i] as number, poly[i + 1] as number]);

  const run = x1 - x0;
  const planes = [
    (x: number) => x - x0,
    (x: number) => x1 - x,
    (x: number, y: number) => y - lerp(y0, y1, (x - x0) / run),
    (x: number, y: number) => lerp(y0 + inset0, y1 + inset1, (x - x0) / run) - y,
  ];
  const kept: number[][] = [];
  let inside = points;
  for (const plane of planes) {
    const rated = inside.map(([x, y]): WashPoint => [x, y, plane(x, y)]);
    if (rated.every((p) => p[2] <= 1e-9)) {
      kept.push(washPath(rated));
      break;
    }
    const outside = cutWash(rated, 0, (distance) => distance <= 0);
    if (outside.length >= 3) kept.push(washPath(outside));
    inside = cutWash(rated, 0, (distance) => distance > 0).map(([x, y]) => [x, y]);
  }
  return kept;
}

/** The two washes share a distance field, so nearby turns cannot darken each other. */
function drawThreat(
  d: Draw,
  f: Frame,
  h: Held,
  W: number,
  H: number,
  bank: ReadonlyMap<number, readonly BankCut[]>,
): void {
  const T = f.v.T;
  const unit = f.size / 40;
  const reach = 102 * unit;
  const split = 57 * unit;
  const hatch = 34 * unit;
  const point = (x: number, y: number): WashPoint => [
    f.sx(x + 0.5 - PAD),
    f.sy(y + 0.5 - PAD),
    ((h.clear[y * W + x] as number) - 0.5) * T,
  ];
  d.surface.anchor(f.v.ox, f.v.oy);
  for (let y = 0; y + 1 < H; y++) {
    const py = f.sy(y + 0.5 - PAD);
    if (py < FRAME.y0 - T || py > FRAME.y1) continue;
    for (let x = 0; x + 1 < W; x++) {
      const px = f.sx(x + 0.5 - PAD);
      if (px < FRAME.x0 - T || px > FRAME.x1) continue;
      const a = point(x, y);
      const b = point(x + 1, y);
      const c = point(x + 1, y + 1);
      const e = point(x, y + 1);
      if ([a, b, c, e].every((p) => p[2] > reach)) continue;
      // A cut can expose ground beyond the original edge's last hatched cell.
      if (
        [a, b, c, e].every((p) => p[2] < 0) &&
        !bank.get(y)?.some((cut) => cut.x0 < x + 1.5 - PAD && cut.x1 > x + 0.5 - PAD)
      )
        continue;
      for (const triangle of [
        [a, b, c],
        [a, c, e],
      ]) {
        const inner = cutWash(triangle, split, (z) => z <= split);
        const outer = cutWash(
          cutWash(triangle, split, (z) => z > split),
          reach,
          (z) => z <= reach,
        );
        const hatched = cutWash(triangle, hatch, (z) => z <= hatch);
        for (const [poly, alpha] of [
          [inner, 0.12],
          [outer, 0.09],
        ] as const)
          if (poly.length >= 3)
            d.surface.poly(washPath(poly), poly.length, BRUISE, alpha * d.strength);
        if (hatched.length >= 3)
          d.surface.hatch(
            washPath(hatched),
            hatched.length,
            BLOW,
            0.75 * d.strength,
            5,
            1.1,
            false,
          );
      }
    }
  }
  d.surface.anchor(d.e, d.f);
}

/**
 * The live landing's black as a `Siege` layer: `now(t)` is the cycle's tick
 * of the latest message at `t`, or null when there is no black to draw.
 */
export function frontLayer(
  sim: SimLanding,
  land: SiteLanding,
  now: (t: number) => number | null,
  drowning: (t: number) => readonly { id: number; kind: number; x: number; y: number }[],
  light: (f: Frame, t: number) => readonly [number, number],
  breakTick: () => number = () => 0,
): Siege {
  let shown = shownOf(sim);
  let wasBroken = 0;
  const layer = ++layers;
  const { width: W, height: H } = shown;
  let held: Held | null = null;
  const heldAt = (t: number): Held | null => {
    const tick = now(t);
    if (tick === null || tick < SIGHTING) return null;
    const broke = breakTick();
    if (broke !== wasBroken) {
      wasBroken = broke;
      shown = shownOf(sim, broke);
      held = null;
    }
    if (!held || held.tick !== tick) held = heldOf(shown, tick);
    return held;
  };
  /** Whether the black holds the map's tile under (x, y), in tiles; `deep` tiles in or more. */
  const holds = (h: Held, x: number, y: number, deep = 1): boolean => {
    const gx = Math.floor(x) + PAD;
    const gy = Math.floor(y) + PAD;
    if (gx < 0 || gy < 0 || gx >= W || gy >= H) return true;
    return (h.deep[gy * W + gx] as number) >= deep;
  };

  const paint = (d: Draw, f: Frame, h: Held, lanternX: number, lanternY: number): void => {
    const T = f.v.T;
    const sx = (gx: number): number => f.sx(gx - PAD);
    const sy = (gy: number): number => f.sy(gy - PAD);
    const ground = (cuts: readonly BankCut[], edges: readonly (readonly number[])[]): void => {
      const cutsByRow = new Map<number, BankCut[]>();
      for (const cut of cuts) {
        const from = Math.floor(Math.min(cut.y0, cut.y1) + PAD - 0.5);
        const to = Math.floor(Math.max(cut.y0 + cut.inset0, cut.y1 + cut.inset1) + PAD - 0.5);
        for (let row = from; row <= to; row++) {
          const here = cutsByRow.get(row);
          if (here) here.push(cut);
          else cutsByRow.set(row, [cut]);
        }
      }
      const fill = (poly: number[], row: number): void => {
        let pieces = [poly];
        for (const cut of cutsByRow.get(row) ?? []) pieces = pieces.flatMap((p) => cutBank(p, cut));
        for (const piece of pieces) {
          const screen = piece.map((p, i) => (i % 2 ? f.sy(p) : f.sx(p)));
          d.surface.poly(screen, screen.length / 2, INK, d.strength);
        }
      };
      drawThreat(d, f, h, W, H, cutsByRow);
      // ---- The black: whole cells between tile centres in runs along each row,
      // and the cells the edge crosses cut along it.
      const strip: number[] = [];
      for (let y = 0; y + 1 < H; y++) {
        const y0 = sy(y + 0.5);
        const y1 = sy(y + 1.5);
        if (y1 < FRAME.y0 - T || y0 > FRAME.y1 + T) continue;
        let x = 0;
        while (x + 1 < W) {
          const full = (cx: number): boolean =>
            h.black[y * W + cx] === 1 &&
            h.black[y * W + cx + 1] === 1 &&
            h.black[(y + 1) * W + cx] === 1 &&
            h.black[(y + 1) * W + cx + 1] === 1;
          if (!full(x)) {
            x++;
            continue;
          }
          const from = x;
          while (x + 1 < W && full(x)) x++;
          if (cutsByRow.has(y)) {
            const left = from + 0.5 - PAD;
            const right = x + 0.5 - PAD;
            const top = y + 0.5 - PAD;
            fill([left, top, right, top, right, top + 1, left, top + 1], y);
            continue;
          }
          const x0 = sx(from + 0.5);
          const x1 = sx(x + 0.5);
          strip.length = 0;
          strip.push(x0, y0, x0, y1, x1, y0, x1, y1);
          d.surface.strip(strip, 2, INK, d.strength);
        }
      }
      const N = W * H;
      const poly: number[] = [];
      for (let y = 0; y + 1 < H; y++) {
        if (sy(y + 1.5) < FRAME.y0 - T || sy(y + 0.5) > FRAME.y1 + T) continue;
        for (let x = 0; x + 1 < W; x++) {
          const corners = [y * W + x, y * W + x + 1, (y + 1) * W + x + 1, (y + 1) * W + x];
          const lit = corners.map((c) => h.black[c] === 1);
          if (lit.every(Boolean) || !lit.some(Boolean)) continue;
          const sides = [y * W + x, N + y * W + x + 1, (y + 1) * W + x, N + y * W + x];
          const at = [
            [x, y],
            [x + 1, y],
            [x + 1, y + 1],
            [x, y + 1],
          ] as const;
          poly.length = 0;
          for (let k = 0; k < 4; k++) {
            if (lit[k]) {
              const [cx, cy] = at[k] as readonly [number, number];
              poly.push(cx + 0.5 - PAD, cy + 0.5 - PAD);
            }
            if (lit[k] !== lit[(k + 1) % 4]) {
              const [cx, cy] = crossing(W, H, sides[k] as number);
              poly.push(cx + 0.5 - PAD, cy + 0.5 - PAD);
            }
          }
          fill(poly, y);
        }
      }
      // The hounds stand over the recessed edge.
      for (const [k, pts] of edges.entries()) {
        const line = pts.map((p, i) => (i % 2 ? f.sy(p) : f.sx(p)));
        d.curve(line, HEAVY, 400 + k, true);
      }
    };
    const depthAt = (tx: number, ty: number): number => {
      const x = Math.floor(tx) + PAD;
      const y = Math.floor(ty) + PAD;
      if (x < 0 || x >= W || y < 0 || y >= H) return Number.POSITIVE_INFINITY;
      const tiles = h.deep[y * W + x] as number;
      return tiles > 0 ? tiles - 0.45 : 0;
    };
    drawPress(d, f, h.edges, depthAt, lanternX, lanternY, land.T, land.city, ground);
    drawDrownedMap(d, land, f.v, (x, y) => holds(h, x, y));
  };

  return {
    ground(d, f, t) {
      const h = heldAt(t);
      if (!h) return;
      const [lanternX, lanternY] = light(f, t);
      const key = [layer, h.tick, f.v.T, f.v.ox, f.v.oy, f.size, lanternX, lanternY, d.strength];
      d.surface.keep("march ink", key, () => paint(d, f, h, lanternX, lanternY));
    },
    items(d, f, t) {
      const taken = drowning(t);
      if (taken.length === 0) return [];
      const [lanternX, lanternY] = light(f, t);
      return taken.map((animal) => ({
        x: animal.x,
        y: animal.y,
        draw: () => drawDrowning(d, f, animal, lanternX, lanternY),
      }));
    },
    over: () => {},
    covered: (x, y, t) => {
      const h = heldAt(t);
      return h !== null && holds(h, x, y);
    },
    under: (x, y, t) => {
      const h = heldAt(t);
      return h !== null && holds(h, x, y);
    },
    dark: (f, px, py, t) => {
      const h = heldAt(t);
      return h !== null && holds(h, (px - f.v.ox) / f.v.T, (py - f.v.oy) / f.v.T);
    },
    probe: (t) => {
      const h = heldAt(t);
      return { front: h ? { tick: h.tick, ground: h.ground, edges: h.edges.length } : null };
    },
  };
}
