// Tile to screen and back for everything on the landing: the ground, the
// city, places and figures. It is the sheets' cabinet projection
// (citizen/mesh.ts): east-west and vertical are true, and a tile north is
// 0.18 of a tile right and 0.47 up. The sim's y runs south, the meshes' y
// north. Plan ground is this affine, so it can be baked once.

import { DEPTH, SHEAR } from "../citizen/mesh.ts";

export { DEPTH, SHEAR };

/** A view: pixels a tile, and where the north-west corner of tile (0, 0) falls on screen. */
export interface View {
  readonly tile: number;
  readonly ox: number;
  readonly oy: number;
}

/** The screen point of a tile position (x east, y south, both in tiles) at height z tiles. */
export function toScreen(v: View, x: number, y: number, z = 0): [number, number] {
  return [v.ox + (x - SHEAR * y) * v.tile, v.oy + (DEPTH * y - z) * v.tile];
}

/** The tile position on the ground under a screen point. */
export function toTile(v: View, sx: number, sy: number): [number, number] {
  const y = (sy - v.oy) / (DEPTH * v.tile);
  return [(sx - v.ox) / v.tile + SHEAR * y, y];
}

/** The screen box a map `width` by `height` tiles covers at ground level: x0, y0, x1, y1. */
export function mapBox(v: View, width: number, height: number): [number, number, number, number] {
  const corners = [
    toScreen(v, 0, 0),
    toScreen(v, width, 0),
    toScreen(v, 0, height),
    toScreen(v, width, height),
  ];
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
