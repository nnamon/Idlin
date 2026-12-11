// The dusk on the 3D landing (#952): how far each tile has turned, laid into the texture the
// shared shader code reads (`NIGHT` in look.ts), and how far the evening has come for what
// lights the whole scene, all from the cycle's tick.

import { SIGHTING } from "@idlin/sim";
import * as THREE from "three";
import { SWEEP } from "../landing/black.ts";
import type { Dusk3 } from "./frame.ts";
import { NIGHT } from "./look.ts";

/** Ticks a tile takes to go from day to full dusk once its tick has come. */
export const TURN = 12;
/** What every lamp and lit window is multiplied by at full evening: over the bloom threshold. */
export const LAMP_EVENING = 2.6;

const ease = (s: number): number => {
  const t = Math.max(0, Math.min(1, s));
  return t * t * (3 - 2 * t);
};

/** How far a tile turned at tick `at` has gone to dusk at tick `ct`, 0 to 1, eased. */
export const turned = (at: number, ct: number): number => ease((ct - at) / TURN);

/** Each tile's share of dusk at `ct`, 0 to 255, into `out`, row by row as `dusk.at`. */
export function duskShares(dusk: Dusk3, ct: number, out: Uint8Array): void {
  for (let i = 0; i < dusk.at.length; i++)
    out[i] = Math.round(255 * turned(dusk.at[i] as number, ct));
}

/**
 * How far the evening has come, 0 to 1: 0 before the sighting, and 1 once the sweep has come in
 * over the country to the map, over the same ticks.
 */
export const evening = (ct: number): number => ease((ct - SIGHTING) / SWEEP);

/**
 * How far the haze has gone to dusk, 0 to 1. The haze lies over the farthest country, which is
 * dusk from the sighting (past `SWEEP_REACH`), so it turns with that country's tiles over TURN
 * ticks rather than over the whole sweep: otherwise a ring of day haze stays lighter than the
 * field while the sweep comes in.
 */
export const hazeDusk = (ct: number): number => turned(SIGHTING, ct);

/** The lamps' gain at `ct`: 1 by day, LAMP_EVENING once the evening has come. */
export const lampGain = (ct: number): number => 1 + (LAMP_EVENING - 1) * evening(ct);

const DAY = NIGHT.duskMap.value;

/** Day everywhere: the dusk texture back to none. */
export function dayLight(): void {
  NIGHT.duskMap.value = DAY;
  NIGHT.duskOrigin.value.set(0, 0);
  NIGHT.duskSize.value.set(1, 1);
}

/** The dusk texture for one landing's `Dusk3`, laid again each frame. */
export class DuskMap {
  private readonly dusk: Dusk3;
  private readonly data: Uint8Array<ArrayBuffer>;
  private readonly tex: THREE.DataTexture;

  constructor(dusk: Dusk3) {
    this.dusk = dusk;
    this.data = new Uint8Array(dusk.w * dusk.h);
    this.tex = new THREE.DataTexture(this.data, dusk.w, dusk.h, THREE.RedFormat);
    this.tex.magFilter = THREE.LinearFilter;
    this.tex.minFilter = THREE.LinearFilter;
    this.tex.wrapS = this.tex.wrapT = THREE.ClampToEdgeWrapping;
    this.tex.generateMipmaps = false;
    // One byte a texel, so rows of any width are packed with no padding.
    this.tex.unpackAlignment = 1;
  }

  /** Lays the dusk at `ct` and points the shader at it. */
  show(ct: number): void {
    duskShares(this.dusk, ct, this.data);
    this.tex.needsUpdate = true;
    NIGHT.duskMap.value = this.tex;
    NIGHT.duskOrigin.value.set(-this.dusk.padX, -this.dusk.padY);
    NIGHT.duskSize.value.set(this.dusk.w, this.dusk.h);
  }

  dispose(): void {
    this.tex.dispose();
  }
}

// ---------------------------------------------------------------------------
// The pool (docs/art.md, section 3, "From the march: the pool"): once the sun has set, the open
// ground is lit from the city in three flat steps, and each citizen out stands in a disc of lamp
// light. `NIGHT.pool*` in look.ts draws it; these work out where.

/** How far the sun's light goes at full evening: it has set, so it leaves no hard shadows. */
export const SUNSET = 0.96;
/** Where a disc is parked when no citizen takes it. */
const NOWHERE = -1e5;

/** The pool's shape: the hull's box in tiles, and how far past it the inner and middle steps reach. */
export interface Pool {
  readonly box: readonly [number, number, number, number];
  readonly steps: readonly [number, number];
}

/** How far (x, y) is outside a box, in tiles, 0 inside it. */
export const pastBox = (b: Pool["box"], x: number, y: number): number =>
  Math.hypot(Math.max(b[0] - x, x - b[2], 0), Math.max(b[1] - y, y - b[3], 0));

/**
 * The pool round a hull whose box is `box`, inside a shield whose foot is `foot`. The middle
 * step reaches to where the foot is nearest the hull on most sides (its lower quartile, less a
 * tile), so it lies inside the yard; the inner one about half as far; the outer step is the rest
 * of the open ground, out to the black's edge.
 */
export function poolOf(box: Pool["box"], foot: readonly (readonly [number, number])[]): Pool {
  const d = foot.map(([x, y]) => pastBox(box, x, y)).sort((a, b) => a - b);
  const quarter = d.length ? (d[Math.floor(d.length / 4)] as number) : 4;
  const mid = Math.max(1.5, quarter - 1);
  return { box, steps: [Math.max(0.75, mid * 0.45), mid] };
}

/**
 * The discs at the feet of the citizens out (on the ground, not aboard), nearest the city's
 * middle first, as x, y pairs into `out`; the rest are parked far off.
 */
export function poolFeet(
  citizens: readonly { x: number; y: number; z: number }[],
  cx: number,
  cy: number,
  out: Float32Array,
): void {
  const ashore = citizens
    .filter((c) => c.z <= 0.01)
    .map((c) => ({ x: c.x, y: c.y, d: (c.x - cx) ** 2 + (c.y - cy) ** 2 }))
    .sort((a, b) => a.d - b.d);
  for (let i = 0; i < out.length / 2; i++) {
    const c = ashore[i];
    out[i * 2] = c ? c.x : NOWHERE;
    out[i * 2 + 1] = c ? c.y : NOWHERE;
  }
}
