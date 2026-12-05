// Making in-betweens for a model sheet, offline. Two poses of a kind have the
// same shapes and point counts, so a drawing between them can be started as a
// blend at a fixed share, then corrected by hand, named and stored on the
// sheet like any other drawing. Nothing that draws a frame imports this
// module: a body on screen is always one stored drawing (model.test.ts checks).

import { lerp } from "./geom.ts";
import type { Anchor, Pose, Shape } from "./model.ts";

/** Two poses of a kind blended: the same shapes, each point on the straight line between them. */
export function blend(a: Pose, b: Pose, t: number): Pose {
  return {
    shapes: a.shapes.map((s, i) => {
      const o = b.shapes[i] as Shape;
      return { ...s, pts: s.pts.map((v, k) => lerp(v, o.pts[k] as number, t)) };
    }),
    anchors: Object.fromEntries(
      Object.entries(a.anchors).map(([k, v]): [string, Anchor] => {
        const w = b.anchors[k] ?? v;
        return [
          k,
          { ...v, x: lerp(v.x, w.x, t), y: lerp(v.y, w.y, t), turn: lerp(v.turn, w.turn, t) },
        ];
      }),
    ),
  };
}

/** A blend written out as path data, ready to paste onto a sheet and correct. */
export function pathOf(s: Shape): string {
  const out: string[] = [];
  for (let i = 0; i < s.pts.length; i += 2)
    out.push(
      `${(s.pts[i] as number).toFixed(0)} ${(s.pts[i + 1] as number).toFixed(0)}${s.corners[i / 2] ? "!" : ""}`,
    );
  return out.join(", ");
}
