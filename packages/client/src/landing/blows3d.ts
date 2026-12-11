// What live.ts works out for the 3D landing's blows (#949) without loading three.js: how high a
// body's chest is, where a blow lands on it, and the boxes on screen the blows and kill rings
// cover, which the capture tool measures the frame's brightest pixels against.

import { type Family, standingHeight } from "../lookdev/c-monster.ts";
import type { Blow3, Kill3 } from "../three/frame.ts";
import type { Box } from "./plates.ts";
import { toScreen, type View } from "./project.ts";

/** A citizen's chest over its feet, in citizen heights. */
export const CITIZEN_CHEST = 0.55;

const chests = new Map<string, number>();

/** A monster's chest over its feet, in citizen heights: three fifths of its standing height. */
export function chestOf(family: Family, build: number): number {
  const key = `${family}|${build}`;
  let h = chests.get(key);
  if (h === undefined) {
    h = (0.6 * standingHeight(family, build)) / 250;
    chests.set(key, h);
  }
  return h;
}

/**
 * Which of a tick's blows killed: the last one on each target that `went` (died or went down this
 * tick). Hits land only on a target with hitpoints left and the message keeps them in landing
 * order, so that blow is the killing one, and the blows before it on the same target are hits.
 */
export function killingBlows(
  blows: readonly { readonly target: number }[],
  went: (target: number) => boolean,
): boolean[] {
  const last = new Map<number, number>();
  for (const [i, b] of blows.entries()) last.set(b.target, i);
  return blows.map((b, i) => last.get(b.target) === i && went(b.target));
}

/**
 * The boxes on screen round each blow, from the striker's chest to the target's with the burst
 * round it, and round each kill's ring at its widest. `px` is a citizen's height in pixels.
 */
export function blowBoxes(
  v: View,
  px: number,
  blows: readonly Blow3[],
  kills: readonly Kill3[],
): Box[] {
  const tall = px / v.tile;
  const out: Box[] = [];
  for (const b of blows) {
    const [ax, ay] = toScreen(v, b.from[0], b.from[1], b.from[2] + b.fromUp * tall);
    const [bx, by] = toScreen(v, b.to[0], b.to[1], b.to[2] + b.toUp * tall);
    // A kill's spikes fly out to about a citizen's height from the body.
    const pad = px * 1.2;
    out.push([
      Math.min(ax, bx) - pad,
      Math.min(ay, by) - pad,
      Math.max(ax, bx) + pad,
      Math.max(ay, by) + pad,
    ]);
  }
  for (const k of kills) {
    const [x, y] = toScreen(v, k.x, k.y);
    out.push([x - 1.4 * px, y - 0.8 * px, x + 1.4 * px, y + 0.8 * px]);
  }
  return out;
}
