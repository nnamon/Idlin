// The land under the 3D city in transit (#953): the landings themselves. The one lifted off from
// lies behind the city with its city spot where the hull stood, and the one ahead lies under
// where the plant will set it down, each the same ground, water, country and places the 3D
// landing builds (ground.ts, country.ts), and both move west under the city as it walks.
//
// They meet on a line fixed on the land, the seam. Each is levelled to plain grass for a few
// tiles either side of it (`levelBand`) and cut there, so the join is grass meeting grass. The
// seam is laid once the walk after a lift-off is known: west of the frame the camera holds on
// the plant's tick if that is still east of the frame (`seamOf`), so the land in view on that
// tick is the landing ahead as the landing itself builds it. The land behind is levelled there
// at once, out of view. The landing ahead is laid east of the seam when the viewer has made it,
// from the cycle's 0:00 under `?3d` (landing/live.ts), which is long before the seam comes into
// the frame, so the land in view never changes in one frame. `Cut` decides what is laid when.
//
// Land coordinates are the hull's tiles at the plant: a land point (x, y) is drawn at
// (x - shift, y) against the hull, and a landing's tile (tx, ty) is the land point
// (tx + ox, ty + oy) for its own offset.

import * as THREE from "three";
import { DEPTH, SHEAR, type View } from "../landing/project.ts";
import { countryOf, placesOf } from "./country.ts";
import type { Stand3, Transit3 } from "./frame.ts";
import { type Field, fieldOf, groundMesh, groundZ, levelBand, waterMesh } from "./ground.ts";
import { at3, lamp } from "./look.ts";

const W = 1920;
const H = 1080;
/** The level band either side of the seam, and the ease back to the land beyond it, in tiles. */
export const HALF = 3;
export const EASE = 4;
/** Room past the band and its ease kept clear of the frame, for what stands on the land. */
export const CLEAR = 3;
/** The tallest thing on the land that can stand past the frame's bottom edge and show in it. */
const TALLEST = 5;

/**
 * The land's x on the ground at the frame's edge: east, or west, over the rows that show, in a
 * frame `w` by `h` pixels.
 */
export function edgeOf(v: View, east: boolean, w = W, h = H): number {
  const top = -v.oy / (DEPTH * v.tile);
  const bottom = (h - v.oy) / (DEPTH * v.tile) + TALLEST / DEPTH;
  const x = ((east ? w : 0) - v.ox) / v.tile;
  // SHEAR is positive: a row further south reaches further east at the same screen x.
  return east ? x + SHEAR * bottom : x + SHEAR * top;
}

/**
 * Where the seam goes, in land tiles: as far east as keeps the band, its ease and the room past
 * them west of the frame the camera holds on the plant's tick (`plant`), so the landing ahead
 * has the longest to arrive before the seam comes into view. If that would be in the frame now
 * (`now`, the ground view at a shift of `shift`), as far west as keeps them east of it instead:
 * the land in view never changes while the city walks, and a strip at the plant frame's west
 * edge changes on the plant's tick, which only a walk too short to cross the frame brings.
 */
export function seamOf(now: View, shift: number, plant: View, w = W, h = H): number {
  const lo = edgeOf(now, true, w, h) + shift + HALF + EASE + CLEAR;
  const hi = edgeOf(plant, false, w, h) - HALF - EASE - CLEAR;
  return Math.max(lo, hi);
}

/** What `Cut` is told on each frame: the landings by identity, and where the walk is. */
export interface CutInput<T> {
  readonly behind: T | null;
  readonly ahead: T | null;
  readonly settled: boolean;
  readonly shift: number;
}

/**
 * What lies where on the land in transit, and when each landing goes on it. A landing behind
 * waits for the walk to settle and is levelled at the seam then; the landing ahead waits for the
 * seam when there is a landing behind, and goes on east of it. Once laid, the landing ahead
 * stays until another is made: while `prepare` remakes it for a new crew there is none.
 */
export class Cut<T> {
  behind: T | null = null;
  ahead: T | null = null;
  /** In land tiles, once laid. */
  seam: number | null = null;
  /** Landings ahead laid with land east of the seam in view: each changed what was in view. */
  late = 0;
  /** The frame's size in pixels, which the views are measured in. */
  w = W;
  h = H;

  /** Takes the frame's state, and says which of the two landings has changed on the land. */
  step(t: CutInput<T>, now: View, plant: View): { behind: boolean; ahead: boolean } {
    let behind = false;
    let ahead = false;
    if (t.behind !== this.behind) {
      this.behind = t.behind;
      this.seam = null;
      behind = true;
      // The landing ahead goes back on east of the new seam once there is one.
      if (this.ahead !== null && t.behind !== null) {
        this.ahead = null;
        ahead = true;
      }
    }
    if (this.behind !== null && this.seam === null && t.settled) {
      this.seam = seamOf(now, t.shift, plant, this.w, this.h);
      behind = true;
    }
    const waits = this.behind !== null && this.seam === null;
    const want = waits ? null : (t.ahead ?? (this.behind !== null ? this.ahead : null));
    if (want !== this.ahead) {
      if (want !== null && this.behind !== null && this.seam !== null) {
        if (edgeOf(now, true, this.w, this.h) + t.shift + CLEAR > this.seam) this.late++;
      }
      this.ahead = want;
      ahead = true;
    }
    return { behind, ahead };
  }

  /**
   * What is drawn at land x: the landing, and the seam it is levelled at when x is in its band
   * or ease, or null where there is no land.
   */
  shown(x: number): { of: T; level: number | null } | null {
    const band = (): number | null =>
      this.seam !== null && Math.abs(x - this.seam) < HALF + EASE ? this.seam : null;
    if (this.behind === null) return this.ahead === null ? null : { of: this.ahead, level: null };
    if (this.ahead !== null && this.seam !== null && x >= this.seam)
      return { of: this.ahead, level: band() };
    return { of: this.behind, level: band() };
  }
}

/** One landing laid on the land. */
interface World3 {
  readonly stand: Stand3;
  readonly field: Field;
  /** Its ground, water and country, in its own tiles. */
  readonly land: THREE.Group;
  /** Its places, and the broken earth round the pads where the city stood on it. */
  readonly places: THREE.Group;
  /** The seam it was levelled at, in its own tiles, or null. */
  readonly seam: number | null;
}

/** Marks what in a group gives light (its unlit materials, or with `all` every one) as a lamp. */
export function lampsIn(group: THREE.Object3D, all = false): void {
  group.traverse((n) => {
    if (!(n instanceof THREE.Mesh)) return;
    for (const m of [n.material].flat() as THREE.Material[])
      if (all || m instanceof THREE.MeshBasicMaterial) lamp(m);
  });
}

function disposeAll(o: THREE.Object3D): void {
  o.traverse((n) => {
    if (!(n instanceof THREE.Mesh)) return;
    n.geometry.dispose();
    if (n instanceof THREE.InstancedMesh) n.dispose();
    for (const m of [n.material].flat() as THREE.Material[]) {
      (m as THREE.MeshToonMaterial).map?.dispose();
      m.dispose();
    }
  });
}

/** Clips everything under `o` to one side of `plane`, shadows too, unless it already is. */
function clip(o: THREE.Object3D, plane: THREE.Plane | null): void {
  if (o.userData.clip === plane) return;
  o.userData.clip = plane;
  o.traverse((n) => {
    if (!(n instanceof THREE.Mesh)) return;
    for (const m of [n.material].flat() as THREE.Material[]) {
      m.clippingPlanes = plane ? [plane] : null;
      m.clipShadows = plane !== null;
    }
  });
}

/** A landing's ground, water and country, levelled at `seam` (its own tiles) when given. */
function landOf(stand: Stand3, seam: number | null): { field: Field; land: THREE.Group } {
  let f = fieldOf(stand);
  let s = stand;
  if (seam !== null) {
    f = levelBand(f, seam, HALF, EASE);
    const away = (p: { x: number }): boolean => Math.abs(p.x - seam) >= HALF + EASE;
    s = { ...stand, scenery: stand.scenery.filter(away), places: stand.places.filter(away) };
  }
  const country = countryOf(s, f);
  lampsIn(country);
  const land = new THREE.Group();
  land.add(groundMesh(f), waterMesh(f), country);
  return { field: f, land };
}

export class TransitLand3 {
  /** Everything on the land, moved west by the shift each frame. */
  readonly group = new THREE.Group();
  private behind: World3 | null = null;
  private ahead: World3 | null = null;
  private readonly cut = new Cut<Stand3>();
  /** The land behind the seam is kept west of it, the land ahead east of it. */
  private readonly west = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
  private readonly east = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
  /** The broken earth the city leaves round its pads on the landing ahead, by leg. */
  private earth: readonly THREE.Object3D[] = [];
  private shift = 0;
  private atBehind = 0;

  /**
   * Takes the landing just lifted off from as the land behind, as the landing scene built it:
   * its ground, water and country, and its places with the earth round the pads.
   */
  takeBehind(stand: Stand3, field: Field, land: THREE.Group, places: THREE.Group): void {
    this.dropWorld(this.behind);
    this.behind = { stand, field, land, places, seam: null };
    this.group.add(land, places);
  }

  /** Puts the earth the walking city leaves round its pads on the land, at the plant's marks. */
  setEarth(earth: readonly THREE.Object3D[]): void {
    for (const e of this.earth) this.group.remove(e);
    this.earth = earth;
    for (const e of earth) this.group.add(e);
  }

  /** Landings ahead laid where they changed what was in view (`Cut.late`). */
  get late(): number {
    return this.cut.late;
  }

  /** The broken earth's offsets are the hull's at the plant, which land tiles are. */
  private dropWorld(w: World3 | null): void {
    if (!w) return;
    this.group.remove(w.land, w.places);
    disposeAll(w.land);
    disposeAll(w.places);
  }

  /** The seam in a landing's own tiles, or null with none. */
  private seamIn(stand: Stand3, behind: boolean): number | null {
    const seam = this.cut.seam;
    return seam === null ? null : seam - this.offsetOf(stand, behind)[0];
  }

  /** The frame's size in pixels (#977), which the views handed to `update` are measured in. */
  resize(w: number, h: number): void {
    this.cut.w = w;
    this.cut.h = h;
  }

  /** Lays the land for a frame: builds what has changed, then moves it for the shift. */

  update(t: Transit3, view: View): void {
    this.atBehind = t.behind?.at ?? 0;
    const changed = this.cut.step(
      { behind: t.behind?.stand ?? null, ahead: t.ahead, settled: t.settled, shift: t.shift },
      view,
      t.plant,
    );
    if (changed.behind) {
      const want = this.cut.behind;
      const seam = want ? this.seamIn(want, true) : null;
      const b = this.behind;
      if (!want) {
        this.dropWorld(b);
        this.behind = null;
      } else if (b?.stand === want) {
        if (b.seam !== seam) {
          // Levelled at the seam, out of view; its places, taken from the landing, stay.
          const rebuilt = landOf(want, seam);
          this.group.remove(b.land);
          disposeAll(b.land);
          this.behind = { ...b, ...rebuilt, seam };
          this.group.add(rebuilt.land);
        }
      } else {
        this.dropWorld(b);
        const built = landOf(want, seam);
        this.behind = {
          stand: want,
          ...built,
          places: placesOf(want, built.field, new Set()),
          seam,
        };
        this.group.add(this.behind.land, this.behind.places);
      }
    }
    if (changed.ahead) {
      this.dropWorld(this.ahead);
      this.ahead = null;
      const want = this.cut.ahead;
      if (want) {
        const seam = this.seamIn(want, false);
        const built = landOf(want, seam);
        this.ahead = {
          stand: want,
          ...built,
          places: placesOf(want, built.field, new Set()),
          seam,
        };
        this.group.add(this.ahead.land, this.ahead.places);
      }
    }
    // Where each lies, the cut between them, and the land moved for the shift.
    this.shift = t.shift;
    this.group.position.set(-t.shift, 0, 0);
    const seam = this.cut.seam;
    const cut = seam !== null && this.ahead !== null;
    for (const [w, behind] of [
      [this.behind, true],
      [this.ahead, false],
    ] as const) {
      if (!w) continue;
      const [ox, oy] = this.offsetOf(w.stand, behind);
      w.land.position.copy(at3(ox, oy));
      w.places.position.copy(at3(ox, oy));
      const plane = cut ? (behind ? this.west : this.east) : null;
      clip(w.land, plane);
      clip(w.places, plane);
    }
    if (seam !== null) {
      // In the world's x: the land's x less the shift.
      this.west.constant = seam - t.shift;
      this.east.constant = -(seam - t.shift);
    }
    for (const [i, e] of this.earth.entries()) e.visible = (t.lastStep[i] ?? 1) <= 0;
  }

  /** A landing's offset on the land: its tile plus this is the land point. */
  private offsetOf(stand: Stand3, behind: boolean): [number, number] {
    const c = stand.landing.city;
    return behind ? [-c.x + this.atBehind, -c.y] : [-c.x, -c.y];
  }

  /** The ground's height under hull point (x, y) on the frame's land. */
  heightAt(x: number, y: number): number {
    const shown = this.cut.shown(x + this.shift);
    const w = shown?.of === this.behind?.stand ? this.behind : this.ahead;
    if (!w) return 0;
    const [ox, oy] = this.offsetOf(w.stand, w === this.behind);
    return groundZ(w.field, x + this.shift - ox, y - oy);
  }

  /** The dens on the land, which the frame scales to a citizen's height. */
  dens(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    for (const w of [this.behind, this.ahead])
      if (w) for (const d of w.places.children) if (d.userData.den) out.push(d);
    return out;
  }

  /** Lets go of everything on the land but the earth, which belongs to the walking city. */
  dispose(): void {
    this.dropWorld(this.behind);
    this.dropWorld(this.ahead);
    this.behind = null;
    this.ahead = null;
    this.setEarth([]);
  }
}
