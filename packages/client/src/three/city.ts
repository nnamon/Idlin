// The walking city parked on the 3D landing (#950, part 5 of the #945 plan), built from the plan
// and heights in landing/city.ts, so it stands where the 2D city stands and everyone aboard is on
// its deck at the same place. The hull and its cutaway rooms are city-hull.ts and
// city-rooms.ts; the houses, engine house, stacks, tower and crane city-top.ts; the legs
// city-legs.ts; the smoke and flag city-sky.ts. Tile x east and y south from the hull's
// north-west corner.

import * as THREE from "three";
import { buildHull } from "./city-hull.ts";
import { cityMaterial, join, Kit } from "./city-kit.ts";
import { buildLegs } from "./city-legs.ts";
import { buildRooms } from "./city-rooms.ts";
import { CitySky } from "./city-sky.ts";
import { buildTop } from "./city-top.ts";
import type { Citizen3, Stand3 } from "./frame.ts";
import { glowing } from "./look.ts";
import { mockCityA } from "./mock-a.ts";
import { CITIES } from "@idlin/sim";

export interface City3 {
  readonly group: THREE.Group;
  /** Where the lamps and furnaces inside light the rooms from. */
  readonly lights: readonly THREE.Vector3[];
  /** Moves what moves by itself, the smoke and the flag, to a tick. */
  update(tick: number): void;
  /** For a mockup: where a citizen the sim stands aboard is drawn on it. */
  place?(c: Citizen3): [number, number, number] | null;
}

/** Which mockup of #976 stands in for the city: `?mock=a`, or VITE_MOCK at build time. */
export function mockOf(): string | null {
  const q = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("mock");
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return q ?? env?.VITE_MOCK ?? null;
}

export function cityOf(stand: Stand3): City3 {
  if (mockOf() === "a") {
    const m = mockCityA(stand.landing.city.x, stand.landing.city.y, {
      ramp: stand.landing.rampSide,
      hull: CITIES[stand.size].hull,
    });
    return m;
  }
  const k = new Kit(stand.landing.city.x, stand.landing.city.y);
  buildHull(k, stand.size, stand.landing.rampSide);
  buildRooms(k, stand.size);
  buildTop(k, stand.size);
  buildLegs(k, stand.size);
  const group = new THREE.Group();
  const solid = new THREE.Mesh(join(k.solid), cityMaterial());
  solid.castShadow = true;
  solid.receiveShadow = true;
  group.add(solid);
  group.add(new THREE.Mesh(join(k.glow), glowing()));
  const sky = new CitySky(stand.size, k.ox, k.oy);
  group.add(sky.group);
  return { group, lights: k.lights, update: (tick) => sky.update(tick) };
}
