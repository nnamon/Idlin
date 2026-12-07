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

import { frontOf, type landingFor, MARCH, NEVER, SIGHTING } from "@idlin/sim";
import { type Draw, FORM, HAIR, HEAVY, INK, PAPER } from "./draw.ts";
import { clamp, hash } from "./geom.ts";
import { drawDrowned, type Frame, type Siege } from "./landing.ts";
import type { SiteLanding } from "./sitemap.ts";
import { drawBlack, FRAME, type Station } from "./stage.ts";

type SimLanding = ReturnType<typeof landingFor>;

/** Tiles of black laid round the map on every side, so the black runs out past the frame. */
export const PAD = 24;
/** How far apart the edge's stations are, in pixels. */
const STATION = 10;
/** The mass of heads and backs runs this far in from the edge, in pixels; beyond it, eyes. */
const MASS = 160;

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
  /** The edge, as closed runs of points in the map's tiles, the black on the right going round. */
  readonly edges: number[][];
  /** Tiles of the map's ground it holds. */
  readonly ground: number;
}

const shownBy = new WeakMap<SimLanding, Shown>();

/** The tick the black is drawn over each tile of the padded grid (see the head of this file). */
export function shownOf(sim: SimLanding): Shown {
  const known = shownBy.get(sim);
  if (known) return known;
  const front = frontOf(sim, MARCH);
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
      const taken = front.taken[j] as number;
      if (taken !== NEVER) at[i] = taken;
      else if (front.out[j] === 0) at[i] = Number.POSITIVE_INFINITY;
    }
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
  shownBy.set(sim, shown);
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
  return { tick, black, deep, edges, ground };
}

/**
 * The live landing's black as a `Siege` layer: `now(t)` is the cycle's tick
 * of the latest message at `t`, or null when there is no black to draw.
 */
export function frontLayer(
  sim: SimLanding,
  land: SiteLanding,
  now: (t: number) => number | null,
): Siege {
  const shown = shownOf(sim);
  const { width: W, height: H } = shown;
  let held: Held | null = null;
  const heldAt = (t: number): Held | null => {
    const tick = now(t);
    if (tick === null || tick < SIGHTING) return null;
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

  const ground = (d: Draw, f: Frame, t: number): void => {
    const h = heldAt(t);
    if (!h) return;
    const T = f.v.T;
    const sx = (gx: number): number => f.sx(gx - PAD);
    const sy = (gy: number): number => f.sy(gy - PAD);
    const onFrame = (x: number, y: number, m: number): boolean =>
      x >= FRAME.x0 - m && x <= FRAME.x1 + m && y >= FRAME.y0 - m && y <= FRAME.y1 + m;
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
            poly.push(sx(cx + 0.5), sy(cy + 0.5));
          }
          if (lit[k] !== lit[(k + 1) % 4]) {
            const [cx, cy] = crossing(W, H, sides[k] as number);
            poly.push(sx(cx + 0.5), sy(cy + 0.5));
          }
        }
        d.surface.poly(poly, poly.length / 2, INK, d.strength);
      }
    }
    // ---- The edge: the bruise and the red-brown hatch ahead of it, the ink
    // pushed out unevenly, the bodies crowded on it (stage.ts, drawBlack),
    // and one curved line at heavy weight.
    for (const [k, pts] of h.edges.entries()) {
      const stations = stationsOf(pts, f);
      if (stations.length < 2) continue;
      if (!stations.some((s) => onFrame(s.ix, s.iy, 160))) continue;
      drawBlack(d, stations, t, 7 + (k % 5) * 10);
      const line: number[] = [];
      for (const s of stations) line.push(s.ix, s.iy);
      d.curve(line, HEAVY, 400 + k, true);
    }
    // The drowned map, in paper line, where the black is two tiles deep.
    drawDrowned(d, land, f, 1, (x, y) => holds(h, x, y, 3));
    // ---- The mass: heads and backs in paper line out to MASS px from the
    // edge, eyes beyond, at places fixed to the ground so they do not swim.
    const ink = d.ink;
    const massTiles = Math.max(1, MASS / T);
    const head = clamp((T * T) / (30 * 30), 0.02, 1);
    const eyes = clamp((T * T) / (70 * 70), 0.01, 1);
    for (let y = 0; y < H; y++) {
      const py = sy(y + 0.5);
      if (py < FRAME.y0 - T || py > FRAME.y1 + T) continue;
      for (let x = 0; x < W; x++) {
        const deep = h.deep[y * W + x] as number;
        if (deep < 2) continue;
        const px = sx(x + 0.5);
        if (px < FRAME.x0 - T || px > FRAME.x1 + T) continue;
        const r = hash(x, y, 91);
        const jx = (hash(x, y, 92) - 0.5) * T;
        const jy = (hash(x, y, 93) - 0.5) * T;
        const face = hash(x, y, 94) < 0.5 ? 1 : -1;
        const s = (0.7 + hash(x, y, 95) * 0.5) * Math.max(14, T * 0.8);
        const blink = Math.sin(t * 0.8 + x * 2.3 + y * 1.7) > 0.95;
        if (deep <= massTiles) {
          if (r >= head) continue;
          const fade = clamp(1 - (deep * T - 60) / (MASS - 60), 0.35, 1);
          const cx = px + jx;
          const cy = py + jy;
          d.ink = PAPER;
          d.curve(
            [
              cx - 0.5 * s * face,
              cy + 1,
              cx - 0.2 * s * face,
              cy - 0.32 * s,
              cx + 0.25 * s * face,
              cy - 0.3 * s,
              cx + 0.5 * s * face,
              cy - 0.04 * s,
            ],
            deep * T < 60 ? FORM : HAIR,
            x * 131 + y,
            false,
            0.7 * fade,
          );
          d.ink = ink;
          if (!blink && hash(x, y, 96) < 0.6) {
            d.dot(cx + 0.4 * s * face, cy - 0.14 * s, 1.8, PAPER, 0.9 * fade);
            d.dot(cx + 0.55 * s * face, cy - 0.12 * s, 1.6, PAPER, 0.9 * fade);
          }
        } else if (r < eyes && !blink) {
          // Eyes in a cluster of two to five pairs, with black between the clusters.
          const pairs = 2 + Math.floor(hash(x, y, 97) * 4);
          for (let p = 0; p < pairs; p++) {
            const ex = px + jx + (hash(x, y, 100 + p) - 0.5) * 34;
            const ey = py + jy + (hash(x, y, 110 + p) - 0.5) * 22;
            const e = 1.6 + hash(x, y, 120 + p) * 1.2;
            d.dot(ex, ey, e, PAPER, 0.85);
            d.dot(ex + e * 2.6, ey + 0.4, e * 0.9, PAPER, 0.85);
          }
        }
      }
    }
  };

  return {
    ground,
    items: () => [],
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

/**
 * Stations along a closed run of edge points every STATION px on screen,
 * each facing away from the black, which lies on the run's right.
 */
export function stationsOf(pts: readonly number[], f: Frame): Station[] {
  const n = pts.length / 2;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < n; i++) {
    xs.push(f.sx(pts[i * 2] as number));
    ys.push(f.sy(pts[i * 2 + 1] as number));
  }
  const out: Station[] = [];
  let carry = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ax = xs[i] as number;
    const ay = ys[i] as number;
    const dx = (xs[j] as number) - ax;
    const dy = (ys[j] as number) - ay;
    const len = Math.hypot(dx, dy);
    if (len === 0) continue;
    // Facing out of the black: to the left going round, half from the
    // pieces either side so the stations turn smoothly at a corner.
    const h = (i + n - 1) % n;
    const px = ax - (xs[h] as number);
    const py = ay - (ys[h] as number);
    const pl = Math.hypot(px, py) || 1;
    let u = carry;
    for (; u < len; u += STATION) {
      const w = u / len;
      let nx = dy / len;
      let ny = -dx / len;
      if (w < 0.5) {
        const k = 0.5 - w;
        nx = nx * (1 - k) + (py / pl) * k;
        ny = ny * (1 - k) + (-px / pl) * k;
      }
      const nl = Math.hypot(nx, ny) || 1;
      nx /= nl;
      ny /= nl;
      const ix = ax + dx * w;
      const iy = ay + dy * w;
      out.push({ ix, iy, ox: ix - nx * 8, oy: iy - ny * 8, nx, ny, env: 1 });
    }
    carry = u - len;
  }
  if (out.length > 1) out.push({ ...(out[0] as Station) });
  return out;
}
