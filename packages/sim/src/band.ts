// Where the black gathers along a landing's rim and ways in (docs/slice.md,
// section 1, "The front"): for each tile, its rows in from the rim or its walk
// from a gap. front.ts builds the front on it, and laying.ts keeps posts off
// the band the black takes at the sighting (`homeWay`). It is apart from
// front.ts so that laying.ts can read it without importing the world.

import { type Landing, RIM, STRIP } from "./landing.ts";
import { openGround } from "./laying.ts";
import { NEIGHBOURS } from "./map.ts";

/** For each tile, how many steps it is from the yard over every tile, as the generator counts the strip. */
export function fromYard(landing: Landing): Int32Array {
  const W = landing.width;
  const H = landing.height;
  const steps = new Int32Array(W * H).fill(-1);
  const queue: number[] = [];
  landing.districtAt.forEach((d, i) => {
    if (d !== 0) return;
    steps[i] = 0;
    queue.push(i);
  });
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head] as number;
    const x = i % W;
    const y = (i - x) / W;
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (steps[j] !== -1) continue;
      steps[j] = (steps[i] as number) + 1;
      queue.push(j);
    }
  }
  return steps;
}

/** A walk over `open` from `starts`, 4-connected: the steps to each tile (-1 where it does not reach), and the order it reached them. */
export function walk(
  W: number,
  H: number,
  open: (i: number) => boolean,
  starts: readonly number[],
): { dist: Int32Array; order: number[] } {
  const dist = new Int32Array(W * H).fill(-1);
  const order = [...starts];
  for (const s of starts) dist[s] = 0;
  for (let head = 0; head < order.length; head++) {
    const i = order[head] as number;
    const x = i % W;
    const y = (i - x) / W;
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (dist[j] !== -1 || !open(j)) continue;
      dist[j] = (dist[i] as number) + 1;
      order.push(j);
    }
  }
  return { dist, order };
}

/**
 * For each tile, the lesser of its rows in from the rim (0 on the first row
 * inside it, and in the rim) and its walk from a gap, by which the black
 * gathers; -1 for tiles the black never takes.
 */
const gathers = new WeakMap<Landing, Int32Array>();
export function gatherOf(landing: Landing): Int32Array {
  const known = gathers.get(landing);
  if (known) return known;
  const W = landing.width;
  const H = landing.height;
  // The plate's open ground and walk, without its posts, which are picked by this.
  const ground = openGround(landing);
  const yard = fromYard(landing);
  const onGround = (i: number): boolean =>
    ground.open[i] === true && (ground.walk[i] as number) >= 0 && (yard[i] as number) > STRIP;
  const gaps = landing.entries
    .map((e) => e.y * W + e.x)
    .filter((i) => (ground.walk[i] as number) >= 0);
  const fromGap = walk(W, H, (i) => ground.open[i] === true, gaps).dist;
  const out = new Int32Array(W * H).fill(-1);
  for (let i = 0; i < W * H; i++) {
    if (!onGround(i)) continue;
    const x = i % W;
    const y = (i - x) / W;
    // Ground in the rim itself, the way in at a gap, is held from the sighting.
    const row = Math.max(0, Math.min(x, y, W - 1 - x, H - 1 - y) - RIM);
    const g = fromGap[i] as number;
    out[i] = g === -1 ? row : Math.min(row, g);
  }
  gathers.set(landing, out);
  return out;
}
