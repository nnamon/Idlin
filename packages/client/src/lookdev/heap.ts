// Where the bodies of a swarm at rest lie in its heap (docs/art.md, section 6,
// and the art brief on #491). The sim keeps a resting swarm's fodder on the
// tiles round its post, a tile apart; drawn there they are three ruled rows.
// The viewer draws them in a heap instead: each row an uneven tier drawn in
// close, the tiers close behind each other, every body overlapping a
// neighbour by a third or more. Each place comes from the bodies' ids, so a
// heap holds still and no two swarms are laid out alike. Pure, so it is
// tested without a canvas.

import { hash } from "./geom.ts";

/** A body's place in its heap, in body lengths from the heap's middle, feet at y. */
export interface HeapPlace {
  x: number;
  y: number;
  /** 0 for the back tier, counting forward. */
  tier: number;
}

/**
 * The heap's measures, in body lengths. These were picked from a sweep for the layouts whose
 * runs of three stand farthest off a line while every body still overlaps another by a third.
 */
const LAY = {
  /** Bodies in a tier are this far apart. */
  pitch: 0.46,
  /**
   * Tiers are this far apart: less than a body is tall (its shell stands on legs a quarter of
   * its length high, so it is about half its length deep), so no ground shows between them.
   */
  tier: 0.26,
  /** How far every other tier is set along from its row's middle. */
  offMid: 0.12,
  /** How far the back tier rises at its middle, and each tier in front of it. */
  arcBack: 0.08,
  arcFront: 0,
  /** How much farther back the back tier of three or more stands. */
  backLift: 0.1,
  /** How far bodies in a tier step up and down from their neighbours. */
  zig: 0.04,
  /** How far a body may be off its place, either way, by its id. */
  jx: 0.06,
  jy: 0.06,
  /** How far a tier may be off its place, either way, by the swarm's first id. */
  shift: 0.16,
};
/** Two bodies whose boxes overlap by this much or more are neighbours, for a run of three. */
const TOUCH = 0.15;
/** The box a body's shell is taken to fill for the overlap test, in body lengths. */
export const BODY_BOX = [1, 0.45] as const;
/** Three feet are on a line when one is nearer than this to the line through the others: 2 px here. */
export const OFF_LINE = 0.06;
/** Layouts tried before the last is kept. */
const TRIES = 64;

/** How much of `a`'s box `b`'s covers, 0 to 1. */
export function overlap(a: HeapPlace, b: HeapPlace): number {
  const [w, h] = BODY_BOX;
  const ox = Math.max(0, w - Math.abs(a.x - b.x));
  const oy = Math.max(0, h - Math.abs(a.y - b.y));
  return (ox * oy) / (w * h);
}

/** Whether each body overlaps another by a third or more. */
export function overlapped(places: readonly HeapPlace[]): boolean {
  const n = places.length;
  if (n < 2) return true;
  for (let i = 0; i < n; i++) {
    let best = 0;
    for (let j = 0; j < n; j++)
      if (j !== i) best = Math.max(best, overlap(places[i] as HeapPlace, places[j] as HeapPlace));
    if (best < 1 / 3) return false;
  }
  return true;
}

/**
 * How far off a line three places' feet are, in body lengths: the distance of the middle one
 * from the line through the two farthest apart.
 */
export function offLine(places: readonly HeapPlace[], i: number, j: number, k: number): number {
  const a = places[i] as HeapPlace;
  const b = places[j] as HeapPlace;
  const c = places[k] as HeapPlace;
  const area2 = Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y));
  const side = Math.max(
    Math.hypot(b.x - a.x, b.y - a.y),
    Math.hypot(c.x - a.x, c.y - a.y),
    Math.hypot(c.x - b.x, c.y - b.y),
  );
  return side > 0 ? area2 / side : 0;
}

/**
 * The least `offLine` of any run of three: three bodies in a chain, the middle one overlapping
 * each of the others, which is what reads as a ruled row. Infinity if there is none.
 */
export function nearestLine(places: readonly HeapPlace[]): number {
  const n = places.length;
  let least = Number.POSITIVE_INFINITY;
  for (let m = 0; m < n; m++) {
    const mid = places[m] as HeapPlace;
    for (let i = 0; i < n; i++) {
      if (i === m || overlap(mid, places[i] as HeapPlace) < TOUCH) continue;
      for (let k = i + 1; k < n; k++) {
        if (k === m || overlap(mid, places[k] as HeapPlace) < TOUCH) continue;
        if (!between(places, i, m, k)) continue;
        least = Math.min(least, offLine(places, i, m, k));
      }
    }
  }
  return least;
}

/** Whether `m` lies between `i` and `k`: they are the two of the three farthest apart. */
function between(places: readonly HeapPlace[], i: number, m: number, k: number): boolean {
  const d = (a: number, b: number): number => {
    const p = places[a] as HeapPlace;
    const q = places[b] as HeapPlace;
    return Math.hypot(p.x - q.x, p.y - q.y);
  };
  const ik = d(i, k);
  return ik >= d(i, m) && ik >= d(m, k);
}

/**
 * A row of a swarm as the sim rests it: its bodies' ids from left to right, and the middle of
 * the row, in body lengths across from the swarm's middle.
 */
export interface HeapRow {
  ids: readonly number[];
  x: number;
}

/**
 * The places of a heap laid from these rows, back row first: each row becomes a tier, drawn in
 * close round its own middle, and the tiers drawn in close to each other. Places come in the
 * rows' order, each row left to right. Of the layouts the ids give, the first whose runs of three
 * are all OFF_LINE or more off a line is taken, or else the one nearest that.
 */
export function heapPlaces(rows: readonly HeapRow[]): HeapPlace[] {
  let best: HeapPlace[] = [];
  let score = Number.NEGATIVE_INFINITY;
  for (let attempt = 0; attempt < TRIES && score < OFF_LINE; attempt++) {
    const places = layOut(rows, attempt);
    const s = overlapped(places) ? nearestLine(places) : -1;
    if (s > score) {
      best = places;
      score = s;
    }
  }
  return best;
}

function layOut(rows: readonly HeapRow[], attempt: number): HeapPlace[] {
  const places: HeapPlace[] = [];
  const L = LAY;
  const top = ((rows.length - 1) * L.tier) / 2;
  const first = rows[0]?.ids[0] ?? 0;
  for (const [t, row] of rows.entries()) {
    const m = row.ids.length;
    const above = places.filter((p) => p.tier === t - 1);
    // Each tier is set off its row's middle, by an amount the swarm's first id sets, so no two
    // swarms are laid out alike and the tiers don't stack straight.
    const shift = row.x + (t % 2 ? L.offMid : 0) + (hash(first, t, 31 + attempt) - 0.5) * L.shift;
    for (let i = 0; i < m; i++) {
      const id = row.ids[i] as number;
      const jx = (hash(id, 1, attempt) - 0.5) * L.jx;
      const jy = (hash(id, 2, attempt) - 0.5) * L.jy;
      const c = m > 1 ? (2 * i) / (m - 1) - 1 : 0;
      // Every tier rises to its middle, the back one most, so the backs make a mound and not a
      // rule; on a curve no three feet are on a line.
      const arc = m > 2 ? -(t === 0 ? L.arcBack : L.arcFront) * (1 - c * c) : 0;
      // A lone body in a tier lies under the middle of the one behind it.
      const under = m === 1 && above.length > 0 ? (above[above.length >> 1] as HeapPlace).x : null;
      const x = under ?? (i - (m - 1) / 2) * L.pitch + shift;
      // Up and down along the tier, so three neighbours in it never stand on a line.
      const zig = m > 1 ? ((i + t) % 2 ? L.zig : -L.zig) : 0;
      // The back tier stands a little farther back, so its backs show over a sentinel's.
      const lift = t === 0 && rows.length > 2 ? L.backLift : 0;
      places.push({ x: x + jx, y: t * L.tier - top - lift + arc + zig + jy, tier: t });
    }
  }
  return places;
}

/**
 * Which way the body in each place faces, 1 or -1, given each place's body's build and id: by its
 * id first, turned where that would make it the double of an overlapping neighbour, so no two
 * that overlap are the same build facing the same way where that can be helped.
 */
export function faceHeap(
  places: readonly HeapPlace[],
  builds: readonly number[],
  ids: readonly number[],
): number[] {
  const n = places.length;
  const faces = places.map((_, i): number => (hash(ids[i] ?? i, 3) < 0.5 ? -1 : 1));
  // How much a body facing `f` overlaps the doubles round it; each pass turns any body that
  // would overlap them less the other way, until none would.
  const cost = (i: number, f: number): number => {
    let c = 0;
    for (let j = 0; j < n; j++)
      if (j !== i && faces[j] === f && (builds[j] ?? 0) % 3 === (builds[i] ?? 0) % 3)
        c += overlap(places[i] as HeapPlace, places[j] as HeapPlace);
    return c;
  };
  for (let pass = 0; pass < 8; pass++) {
    let turned = false;
    for (let i = 0; i < n; i++) {
      const f = faces[i] as number;
      if (cost(i, -f) < cost(i, f)) {
        faces[i] = -f;
        turned = true;
      }
    }
    if (!turned) break;
  }
  return faces;
}

/**
 * The convex hull of circles of radius `r` round each point (x0, y0, x1, y1, …), as a closed
 * outline running clockwise on screen. A heap's core: laid under its bodies so no ground shows
 * between them, and small enough that the backs still stand above it.
 */
export function coreOf(points: readonly number[], r: number): number[] {
  const ring: [number, number][] = [];
  for (let i = 0; i + 1 < points.length; i += 2)
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      ring.push([
        (points[i] as number) + Math.cos(a) * r,
        (points[i + 1] as number) + Math.sin(a) * r,
      ]);
    }
  ring.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  // Andrew's monotone chain: the lower hull left to right, then the upper right to left.
  const half = (from: readonly [number, number][]): [number, number][] => {
    const out: [number, number][] = [];
    for (const p of from) {
      for (;;) {
        const a = out[out.length - 2];
        const b = out[out.length - 1];
        if (!a || !b || (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(ring), ...half([...ring].reverse())].flat();
}
