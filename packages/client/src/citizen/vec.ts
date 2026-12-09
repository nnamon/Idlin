// Three-vectors and rotations for placing the citizen's joints.

export type V = readonly [number, number, number];

export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a: V): number => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V): V => {
  const n = len(a) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};
export const lerp = (a: V, b: V, k: number): V => add(a, mul(sub(b, a), k));
export const rad = (deg: number): number => (deg * Math.PI) / 180;

/** An orthonormal frame: an origin and its right, forward and up axes. */
export interface Basis {
  readonly o: V;
  readonly x: V;
  readonly y: V;
  readonly z: V;
}

/** The point at (x, y, z) in the frame. */
export const at = (b: Basis, p: V): V =>
  add(b.o, add(mul(b.x, p[0]), add(mul(b.y, p[1]), mul(b.z, p[2]))));

/** A direction given in the frame, in the frame's parent. */
export const dir = (b: Basis, d: V): V => add(mul(b.x, d[0]), add(mul(b.y, d[1]), mul(b.z, d[2])));

/**
 * A frame turned from `parent` by yaw (about up, positive brings the right side forward), then
 * pitch (about right, positive tips forward) and roll (about forward, positive drops the right
 * side), placed at `o`, all in degrees.
 */
export function turned(parent: Basis, o: V, yaw = 0, pitch = 0, roll = 0): Basis {
  const cy = Math.cos(rad(yaw));
  const sy = Math.sin(rad(yaw));
  // Yaw: the right axis swings toward forward.
  let x = add(mul(parent.x, cy), mul(parent.y, sy));
  let y = add(mul(parent.y, cy), mul(parent.x, -sy));
  let z = parent.z;
  const cp = Math.cos(rad(pitch));
  const sp = Math.sin(rad(pitch));
  // Pitch: up swings toward forward.
  const z1 = add(mul(z, cp), mul(y, sp));
  const y1 = add(mul(y, cp), mul(z, -sp));
  z = z1;
  y = y1;
  const cr = Math.cos(rad(roll));
  const sr = Math.sin(rad(roll));
  // Roll: right swings down.
  const x2 = add(mul(x, cr), mul(z, -sr));
  const z2 = add(mul(z, cr), mul(x, sr));
  x = x2;
  z = z2;
  return { o, x, y, z };
}

export const WORLD: Basis = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

/**
 * The middle joint of a two-bone reach from `root` toward `target`, bending toward `pole`, and
 * where the end lands (short of the target if it is out of reach).
 */
export function reach(
  root: V,
  target: V,
  upper: number,
  lower: number,
  pole: V,
): { joint: V; end: V } {
  const span = sub(target, root);
  const d = Math.min(Math.max(len(span), Math.abs(upper - lower) + 0.01), upper + lower - 0.01);
  const toward = norm(span);
  const along = (upper * upper - lower * lower + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, upper * upper - along * along));
  const side = norm(sub(pole, mul(toward, dot(pole, toward))));
  const joint = add(root, add(mul(toward, along), mul(side, h)));
  return { joint, end: add(root, mul(toward, d)) };
}
