import { CONTOUR, type Draw, FORM } from "./draw.ts";
import { lerp, rng, spline } from "./geom.ts";
import type { Reveal } from "./vale.ts";

export interface RidgeInk {
  crest: number[];
  runs: { distance: number; stroke: [number, number, number, number, number, number] }[][];
  seed: number;
}

/** Lay out the marks in tiles, using pixels per tile at the landing's wide view. */
export function ridgeInk(crest: number[], fall: number, tilePx: number, seed: number): RidgeInk {
  const points: number[] = [];
  const count = spline(crest, crest.length / 2, 0.15, false, points);
  const distances = [0];
  let length = 0;
  for (let i = 2; i < count * 2; i += 2) {
    length += Math.hypot(
      (points[i] as number) - (points[i - 2] as number),
      (points[i + 1] as number) - (points[i - 1] as number),
    );
    distances.push(length);
  }

  const random = rng(seed);
  const runs: RidgeInk["runs"] = [];
  let segment = 1;
  let distance = lerp(0.25, 1.4, random());
  while (distance + 12 / tilePx < length - 0.15) {
    const run: RidgeInk["runs"][number] = [];
    const wanted = 5 + Math.floor(random() * 8);
    const lean = lerp(-0.22, 0.22, random());
    for (let i = 0; i < wanted && distance < length - 0.15; i++) {
      while ((distances[segment] as number) < distance) segment++;
      const x0 = points[segment * 2 - 2] as number;
      const y0 = points[segment * 2 - 1] as number;
      const x1 = points[segment * 2] as number;
      const y1 = points[segment * 2 + 1] as number;
      const span = (distances[segment] as number) - (distances[segment - 1] as number);
      const u = (distance - (distances[segment - 1] as number)) / span;
      const x = lerp(x0, x1, u);
      const y = lerp(y0, y1, u);
      const tx = (x1 - x0) / span;
      const ty = (y1 - y0) / span;
      const angle = Math.atan2(ty, tx) + fall * Math.PI * 0.5 + lean;
      const reach = lerp(1, 1.5, random());
      const dx = Math.cos(angle) * reach;
      const dy = Math.sin(angle) * reach;
      run.push({
        distance,
        stroke: [x, y, x + dx * 0.48 + tx * lean, y + dy * 0.48 + ty * lean, x + dx, y + dy],
      });
      // A sharper turn pulls the next root in, while still leaving room between the strokes.
      const ahead = Math.min(segment + 2, count - 1) * 2;
      const bend = Math.abs(
        tx * ((points[ahead + 1] as number) - y0) - ty * ((points[ahead] as number) - x0),
      );
      distance += lerp(3, 7, random() / (1 + 8 * bend)) / tilePx;
    }
    if (run.length < 5) break;
    runs.push(run);
    distance = (run[run.length - 1] as (typeof run)[number]).distance + lerp(1, 3, random());
  }
  return { crest, runs, seed };
}

export function drawRidgeInk(d: Draw, ridge: RidgeInk, reveal: Reveal, strength: number): void {
  d.strength = strength * 0.45;
  d.revealedCurve(ridge.crest, CONTOUR, ridge.seed, reveal.ink);
  let seed = ridge.seed;
  for (const run of ridge.runs)
    for (const { stroke } of run) {
      seed++;
      d.revealedCurve(stroke, FORM, seed, reveal.ink);
    }
}
