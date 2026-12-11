// Whose are the brightest pixels in a frame (#949): by day only the blows should be brighter than
// everything else on the 3D landing. Given the frame and the boxes on screen the page says its
// blows and kill rings cover, this counts how many of the frame's brightest pixels fall inside
// them, and finds the brightest pixel outside every one.

import type { Image } from "./sheet.ts";

/** The share of the frame counted as its brightest pixels. */
export const TOP_SHARE = 0.0005;

export type Box = readonly [number, number, number, number];

export interface Bright {
  /** How many blow boxes the page reported. */
  readonly boxes: number;
  /** The brightest TOP_SHARE of the frame's pixels, and how many of them are inside a box. */
  readonly top: number;
  readonly topInside: number;
  /** The luma (0 to 255) the brightest pixels reach down to. */
  readonly topFloor: number;
  /** The brightest pixel inside any box, and outside every box, with where that one is. */
  readonly maxInside: number;
  readonly maxOutside: number;
  readonly maxOutsideAt: readonly [number, number];
}

const luma = (d: Image["data"], i: number): number =>
  ((d[i] as number) * 299 + (d[i + 1] as number) * 587 + (d[i + 2] as number) * 114) / 1000;

export function brightness(image: Image, boxes: readonly Box[]): Bright {
  const { width, height, data } = image;
  const inside = new Uint8Array(width * height);
  for (const [x0, y0, x1, y1] of boxes)
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(height, Math.ceil(y1)); y++)
      for (let x = Math.max(0, Math.floor(x0)); x < Math.min(width, Math.ceil(x1)); x++)
        inside[y * width + x] = 1;
  // Pixels counted by luma in tenths, from the top down.
  const counts = new Uint32Array(2551);
  const countsIn = new Uint32Array(2551);
  let maxInside = 0;
  let maxOutside = 0;
  let maxOutsideAt: [number, number] = [0, 0];
  for (let p = 0; p < width * height; p++) {
    const l = luma(data, p * 4);
    const k = Math.round(l * 10);
    counts[k] = (counts[k] as number) + 1;
    if (inside[p]) {
      countsIn[k] = (countsIn[k] as number) + 1;
      maxInside = Math.max(maxInside, l);
    } else if (l > maxOutside) {
      maxOutside = l;
      maxOutsideAt = [p % width, Math.floor(p / width)];
    }
  }
  const top = Math.max(1, Math.round(width * height * TOP_SHARE));
  let seen = 0;
  let seenIn = 0;
  let floor = 255;
  for (let k = 2550; k >= 0 && seen < top; k--) {
    const n = Math.min(counts[k] as number, top - seen);
    if (n === 0) continue;
    // Within the last level, inside ones counted in proportion.
    seenIn += Math.round(((countsIn[k] as number) * n) / (counts[k] as number));
    seen += n;
    floor = k / 10;
  }
  return {
    boxes: boxes.length,
    top: seen,
    topInside: seenIn,
    topFloor: floor,
    maxInside: Math.round(maxInside * 10) / 10,
    maxOutside: Math.round(maxOutside * 10) / 10,
    maxOutsideAt,
  };
}
