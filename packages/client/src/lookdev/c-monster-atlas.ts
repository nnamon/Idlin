// The C monster atlas (#752): every frame of every family packed into cells
// at one scale, each cell with its ground anchor and, on contact frames, its
// bite anchor. #753 bakes these cells into a texture for the live viewer; the
// sheet only lays them out.

import {
  FAMILIES,
  type Facing,
  type Family,
  frameKey,
  framesOf,
  monsterFrame,
  type Pose,
} from "./c-monster.ts";

export interface Cell {
  readonly family: Family;
  readonly pose: Pose;
  readonly facing: Facing;
  /** The cell in atlas pixels. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** The ground anchor, in pixels from the cell's top left. */
  readonly ax: number;
  readonly ay: number;
  /** The bite anchor on a contact frame, in pixels from the cell's top left. */
  readonly bite: readonly [number, number] | null;
}

export interface Atlas {
  readonly citizenPx: number;
  readonly width: number;
  readonly height: number;
  readonly cells: ReadonlyMap<string, Cell>;
}

/** Packs every frame at a scale (a citizen `citizenPx` tall) into rows `width` pixels wide. */
export function packAtlas(citizenPx: number, width = 2048, pad = 2): Atlas {
  const cells = new Map<string, Cell>();
  let x = 0;
  let y = 0;
  let row = 0;
  for (const family of FAMILIES) {
    for (const { pose, facing } of framesOf(family)) {
      const f = monsterFrame(family, pose, facing, citizenPx);
      if (!f) throw new Error(`no frame ${frameKey(family, pose, facing)}`);
      const [x0, y0, x1, y1] = f.box;
      const w = Math.ceil(x1) - Math.floor(x0) + pad * 2;
      const h = Math.ceil(y1) - Math.floor(y0) + pad * 2;
      if (x + w > width) {
        x = 0;
        y += row;
        row = 0;
      }
      const ax = pad - Math.floor(x0);
      const ay = pad - Math.floor(y0);
      cells.set(frameKey(family, pose, facing), {
        family,
        pose,
        facing,
        x,
        y,
        w,
        h,
        ax,
        ay,
        bite: f.bite ? [f.bite[0] + ax, f.bite[1] + ay] : null,
      });
      x += w;
      row = Math.max(row, h);
    }
  }
  return { citizenPx, width, height: y + row, cells };
}
