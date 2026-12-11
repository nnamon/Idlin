// The walking city parked on the 3D landing (#950, part 5 of the #945 plan), built from the plan
// and heights in landing/city.ts, so it stands where the 2D city stands and everyone aboard is on
// its deck at the same place. The hull and its cutaway rooms are city-hull.ts and
// city-rooms.ts; the houses, engine house, stacks, tower and crane city-top.ts; the legs
// city-legs.ts; the smoke and flag city-sky.ts. Tile x east and y south from the hull's
// north-west corner.
//
// The legs are a rig (#953): each one's thigh, shin and foot are meshes of their own, posed from
// the 2D walk's leg (`walkingLeg` in landing/city.ts), so the same city walks in transit,
// settles after the plant and stands parked. The hull and everything on it ride as one.

import { CITIES } from "@idlin/sim";
import * as THREE from "three";
import { type Leg, legsOf } from "../landing/city.ts";
import { buildHull } from "./city-hull.ts";
import { cityMaterial, join, Kit, type V } from "./city-kit.ts";
import { buildLegs, type LegParts } from "./city-legs.ts";
import { buildRooms } from "./city-rooms.ts";
import { CitySky } from "./city-sky.ts";
import { buildTop } from "./city-top.ts";
import type { Citizen3, Stand3 } from "./frame.ts";
import { glowing } from "./look.ts";
import { mockCityC } from "./mock-c.ts";

export interface City3 {
  readonly group: THREE.Group;
  /** Where the lamps and furnaces inside light the rooms from, parked. */
  readonly lights: readonly THREE.Vector3[];
  /** The hull and all that rides on it, which `pose` lifts by the ride. */
  readonly body: THREE.Group;
  /** The ramp, down on the stand's ramp side; shown only while the sim has it down. */
  readonly ramp: THREE.Object3D;
  /** The broken earth round each leg's parked pad, by its index in `legsOf`. */
  readonly earth: readonly THREE.Object3D[];
  /** Moves what moves by itself, the smoke and the flag, to a tick. */
  update(tick: number): void;
  /**
   * Poses the legs, each as `walkingLeg` gives it in hull tiles (null for parked), and lifts the
   * hull `ride` tiles over its parked height.
   */
  pose(legs: readonly Leg[] | null, ride: number): void;
  /** For a mockup: where a citizen the sim stands aboard is drawn on it. */
  place?(c: Citizen3): [number, number, number] | null;
}

/** Which mockup of #976 stands in for the city: `?mock=c`, or VITE_MOCK at build time. */
export function mockOf(): string | null {
  const q = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("mock");
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return q ?? env?.VITE_MOCK ?? null;
}

/** One leg's moving parts as meshes about their joints, and the joints parked. */
interface LegRig {
  readonly thigh: THREE.Group;
  readonly shin: THREE.Group;
  readonly foot: THREE.Group;
  readonly hip: V;
  readonly knee: V;
  readonly ankle: V;
}

/** A kit's solids and glow as one group turning about `pivot` (three's axes). */
function part(k: Kit, pivot: V, solid: THREE.Material, glow: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.position.copy(pivot);
  const add = (geoms: readonly THREE.BufferGeometry[], mat: THREE.Material, lit: boolean): void => {
    if (!geoms.length) return;
    const geo = join(geoms);
    geo.translate(-pivot.x, -pivot.y, -pivot.z);
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = lit;
    m.receiveShadow = lit;
    g.add(m);
  };
  add(k.solid, solid, true);
  add(k.glow, glow, false);
  return g;
}

const DIR_A = new THREE.Vector3();
const DIR_B = new THREE.Vector3();

export function cityOf(stand: Stand3): City3 {
  const { x: ox, y: oy } = stand.landing.city;
  if (mockOf() === "c") return mockCityC(ox, oy, { ramp: stand.landing.rampSide, hull: CITIES[stand.size].hull });
  const k = new Kit(ox, oy);
  const rampKit = new Kit(ox, oy);
  buildHull(k, stand.size, stand.landing.rampSide, rampKit);
  buildRooms(k, stand.size);
  buildTop(k, stand.size);
  const legs = legsOf(stand.size);
  const parts: LegParts[] = legs.map(() => ({
    thigh: new Kit(ox, oy),
    shin: new Kit(ox, oy),
    foot: new Kit(ox, oy),
    earth: new Kit(ox, oy),
  }));
  buildLegs(k, stand.size, parts);
  const mat = cityMaterial();
  const glow = glowing();
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const solid = new THREE.Mesh(join(k.solid), mat);
  solid.castShadow = true;
  solid.receiveShadow = true;
  body.add(solid);
  body.add(new THREE.Mesh(join(k.glow), glow));
  const ramp = part(rampKit, new THREE.Vector3(), mat, glow);
  body.add(ramp);
  const sky = new CitySky(stand.size, k.ox, k.oy);
  body.add(sky.group);
  const rigs: LegRig[] = legs.map((l, i) => {
    const p = parts[i] as LegParts;
    const hip = k.P(...l.hip);
    const knee = k.P(...l.knee);
    const ankle = k.P(...l.ankle);
    const r: LegRig = {
      thigh: part(p.thigh, hip, mat, glow),
      shin: part(p.shin, knee, mat, glow),
      foot: part(p.foot, ankle, mat, glow),
      hip,
      knee,
      ankle,
    };
    group.add(r.thigh, r.shin, r.foot);
    return r;
  });
  const earth = parts.map((p) => {
    const e = part(p.earth, new THREE.Vector3(), mat, glow);
    group.add(e);
    return e;
  });
  const pose = (walking: readonly Leg[] | null, ride: number): void => {
    body.position.y = ride;
    for (const [i, r] of rigs.entries()) {
      const w = walking?.[i];
      if (!w) {
        r.thigh.position.copy(r.hip);
        r.shin.position.copy(r.knee);
        r.foot.position.copy(r.ankle);
        r.thigh.quaternion.identity();
        r.shin.quaternion.identity();
        continue;
      }
      const hip = k.P(...w.hip);
      const knee = k.P(...w.knee);
      const ankle = k.P(...w.ankle);
      r.thigh.position.copy(hip);
      r.thigh.quaternion.setFromUnitVectors(
        DIR_A.subVectors(r.knee, r.hip).normalize(),
        DIR_B.subVectors(knee, hip).normalize(),
      );
      r.shin.position.copy(knee);
      r.shin.quaternion.setFromUnitVectors(
        DIR_A.subVectors(r.ankle, r.knee).normalize(),
        DIR_B.subVectors(ankle, knee).normalize(),
      );
      r.foot.position.copy(ankle);
    }
  };
  return {
    group,
    lights: k.lights,
    body,
    ramp,
    earth,
    update: (tick) => sky.update(tick),
    pose,
  };
}
