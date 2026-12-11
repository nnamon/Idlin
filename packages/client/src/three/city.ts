// The walking city on the 3D landing and in transit: the Sitter (#983, the pick on #976). Its plan
// is sitter.ts; the drum, its rooms, terrace and dome city-drum.ts; the town on the dome and off
// its sides city-town.ts; the lamp city-lamp.ts; the legs city-legs.ts; the smoke and flag
// city-sky.ts. Tile x east and y south from the hull's north-west corner; the second city, until
// it has a drawing of its own, is the first moved to its own hull's middle.
//
// The legs are a rig: each one's thigh, knee, sleeve, ram and pad are meshes of their own, posed
// from the walk's feet (`legsAt`), so the same city walks in transit, settles after the plant and
// sits parked. The drum and everything on it ride as one.

import type { CitySize } from "@idlin/sim";
import * as THREE from "three";
import { legsOf } from "../landing/city.ts";
import { buildDrum, ramp as buildRamp } from "./city-drum.ts";
import { cityMaterial, join, Kit, type V } from "./city-kit.ts";
import { buildLamp, MAST_TOP, VENTS } from "./city-lamp.ts";
import { buildLeg, hipOn, type LegKits } from "./city-legs.ts";
import { CitySky } from "./city-sky.ts";
import { buildTown } from "./city-town.ts";
import type { Stand3 } from "./frame.ts";
import { glowing } from "./look.ts";
import {
  bodyLift,
  type Foot,
  legsAt,
  parkedLegs,
  type SitterLeg,
  shiftOf,
  walkIndex,
} from "./sitter.ts";

export interface City3 {
  readonly group: THREE.Group;
  /** Where the lamps and furnaces inside light the rooms from, parked. */
  readonly lights: readonly THREE.Vector3[];
  /** The drum and all that rides on it, which `pose` lifts by the ride. */
  readonly body: THREE.Group;
  /** The ramp, down on the stand's ramp side; shown only while the sim has it down. */
  readonly ramp: THREE.Object3D;
  /** The broken earth round each leg's parked pad, by the walk's leg (`legsOf`). */
  readonly earth: readonly THREE.Object3D[];
  /** Moves what moves by itself, the smoke and the flag, to a tick. */
  update(tick: number): void;
  /**
   * Poses the legs and lifts the body for the walk's ride (`rideAt`). `feet` are the walk's feet
   * by its legs (`legsOf`), or null for parked; `ground` is the land's height under a hull tile.
   */
  pose(
    feet: readonly (Foot | undefined)[] | null,
    ride: number,
    ground?: (x: number, y: number) => number,
  ): void;
}

/** One leg's moving parts as groups about their joints, and its joints parked. */
interface LegRig {
  readonly thigh: THREE.Group;
  readonly knee: THREE.Group;
  readonly sleeve: THREE.Group;
  readonly ram: THREE.Group;
  readonly foot: THREE.Group;
  readonly rest: SitterLeg;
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
const turn = (g: THREE.Group, a0: V, b0: V, a: V, b: V): void => {
  g.quaternion.setFromUnitVectors(
    DIR_A.subVectors(b0, a0).normalize(),
    DIR_B.subVectors(b, a).normalize(),
  );
};

export function cityOf(stand: Stand3): City3 {
  const size: CitySize = stand.size;
  const ox = stand.landing.city.x + shiftOf(size);
  const oy = stand.landing.city.y;
  const kit = (): Kit => new Kit(ox, oy);
  const k = kit();
  const rampKit = kit();
  buildDrum(k, stand.landing.rampSide);
  buildRamp(rampKit, stand.landing.rampSide, size);
  buildTown(k);
  buildLamp(k);
  const rest = parkedLegs();
  const kits: LegKits[] = rest.map(() => ({
    thigh: kit(),
    knee: kit(),
    sleeve: kit(),
    ram: kit(),
    foot: kit(),
    earth: kit(),
  }));
  for (const [i, l] of rest.entries()) {
    hipOn(k, l);
    buildLeg(l, i, kits[i] as LegKits);
  }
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
  const sky = new CitySky(VENTS, MAST_TOP, k.ox, k.oy);
  body.add(sky.group);
  const P = (p: readonly [number, number, number]): V => k.P(p[0], p[1], p[2]);
  const rigs: LegRig[] = rest.map((l, i) => {
    const p = kits[i] as LegKits;
    const r: LegRig = {
      thigh: part(p.thigh, P(l.hip), mat, glow),
      knee: part(p.knee, P(l.knee), mat, glow),
      sleeve: part(p.sleeve, P(l.knee), mat, glow),
      ram: part(p.ram, P(l.ankle), mat, glow),
      foot: part(p.foot, P(l.ankle), mat, glow),
      rest: l,
    };
    group.add(r.thigh, r.knee, r.sleeve, r.ram, r.foot);
    return r;
  });
  // The earth by the walk's legs; the second city's two it has no leg for stay empty.
  const walk = walkIndex(size);
  const earth: THREE.Object3D[] = legsOf(size).map(() => new THREE.Group());
  for (const [i, p] of kits.entries()) {
    const e = part(p.earth, new THREE.Vector3(), mat, glow);
    earth[walk[i] as number] = e;
  }
  for (const e of earth) group.add(e);
  const sx = shiftOf(size);
  const pose = (
    feet: readonly (Foot | undefined)[] | null,
    ride: number,
    ground?: (x: number, y: number) => number,
  ): void => {
    const lift = bodyLift(ride);
    body.position.y = lift;
    let mine: (Foot | null)[] | null = feet ? walk.map((w) => feet[w] ?? { dx: 0, z: 0 }) : null;
    if (feet && ground) {
      const at = legsAt(mine, lift);
      mine = at.map((l, i) => {
        const f = (mine as Foot[])[i] as Foot;
        return { dx: f.dx, z: f.z + ground(l.foot[0] + sx, l.foot[1]) };
      });
    }
    const legs = mine || lift !== 0 ? legsAt(mine, lift) : rest;
    for (const [i, r] of rigs.entries()) {
      const l = legs[i] as SitterLeg;
      const r0 = r.rest;
      const hip = P(l.hip);
      const knee = P(l.knee);
      const ankle = P(l.ankle);
      r.thigh.position.copy(hip);
      turn(r.thigh, P(r0.hip), P(r0.knee), hip, knee);
      r.knee.position.copy(knee);
      r.sleeve.position.copy(knee);
      turn(r.sleeve, P(r0.knee), P(r0.ankle), knee, ankle);
      r.ram.position.copy(ankle);
      turn(r.ram, P(r0.ankle), P(r0.knee), ankle, knee);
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
