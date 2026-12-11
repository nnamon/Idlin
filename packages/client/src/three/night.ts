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

/** One texel, for a dusk the same over all the land. */
const even = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat);
even.magFilter = even.minFilter = THREE.NearestFilter;
even.generateMipmaps = false;
even.unpackAlignment = 1;

/**
 * The dusk at `k`, 0 to 1, over all the land alike: in transit, the night lifted off in, with
 * the landings moving under it.
 */
export function duskEverywhere(k: number): void {
  const v = Math.round(255 * Math.max(0, Math.min(1, k)));
  if (even.image.data?.[0] !== v) {
    (even.image.data as Uint8Array)[0] = v;
    even.needsUpdate = true;
  }
  NIGHT.duskMap.value = even;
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
