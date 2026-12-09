// Where a blow's number goes (art.md section 10, #827): over what it struck,
// never over another number or a head, and when that spot is taken, stepped
// aside along the blow, out to three citizens' widths; a number with nowhere
// to go is left out. Pure, so the tests can check it.

import type { Box } from "./plates.ts";

/** A step aside, in pixels, and how many steps make three citizens' widths. */
export const NUMBER_STEP = 14;
const STEPS = 3;
/** Room kept clear round a number, in pixels. */
const GAP = 2;

const overlaps = (a: Box, b: Box): boolean =>
  a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/**
 * The top-left corner of a number `w` by `h` pixels as an offset from the feet at (sx, sy) of
 * what it struck, with its foot `lift` pixels up; `dir` is the blow's way across the screen
 * (striker to struck). Keeps clear of `taken` (numbers already laid) and `heads`, and inside a
 * frame `fw` by `fh`. Null when every spot is taken.
 */
export function placeNumber(
  sx: number,
  sy: number,
  lift: number,
  dir: readonly [number, number],
  w: number,
  h: number,
  taken: readonly Box[],
  heads: readonly Box[],
  fw: number,
  fh: number,
): [number, number] | null {
  const len = Math.hypot(dir[0], dir[1]);
  // Along the blow, mostly across: a number steps sideways more than up or down.
  let [ux, uy] = len > 1e-6 ? [dir[0] / len, dir[1] / len] : [1, 0];
  if (Math.abs(ux) < 0.5) {
    ux = ux >= 0 ? 0.5 : -0.5;
    uy = Math.sign(uy || 1) * Math.sqrt(1 - 0.25);
  }
  const bx = -w / 2;
  const by = -lift - h;
  const tries: [number, number][] = [[bx, by]];
  for (let k = 1; k <= STEPS; k++)
    tries.push([bx + ux * NUMBER_STEP * k, by + uy * NUMBER_STEP * k]);
  for (let k = 1; k <= STEPS; k++)
    tries.push([bx - ux * NUMBER_STEP * k, by - uy * NUMBER_STEP * k]);
  for (let k = 0; k <= STEPS; k++) tries.push([bx + ux * NUMBER_STEP * k, by - h - GAP]);
  for (const [dx, dy] of tries) {
    const box: Box = [sx + dx - GAP, sy + dy - GAP, sx + dx + w + GAP, sy + dy + h + GAP];
    if (box[0] < 0 || box[1] < 0 || box[2] > fw || box[3] > fh) continue;
    if (taken.some((t) => overlaps(box, t))) continue;
    if (heads.some((t) => overlaps(box, t))) continue;
    return [Math.round(dx), Math.round(dy)];
  }
  return null;
}
