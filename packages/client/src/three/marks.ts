// Where the 3D city stands, as the lettering round it needs it (#978): the far rail the deck's
// column is level with, the foot pads it stands outside, the rim its leader runs to, the legs,
// and the hull's heights from the belly to the roofs. In tiles from the hull's north-west corner,
// x east, y south and z up. No three.js here, so the live landing can read it.
//
// The 3D city is built from the plan in landing/city.ts, so this reads that plan. A city mesh
// with another plan changes this function and nothing that reads it.

import { CITIES, type CitySize } from "@idlin/sim";
import { BELLY_Z, DECK_Z, HOUSES_TOP, type Leg, legsOf, PAD } from "../landing/city.ts";

type P3 = readonly [number, number, number];

export interface CityMarks {
  /** The hull's footprint: its east to west and north to south size. */
  readonly hull: readonly [w: number, h: number];
  /** The belly's underside, the deck, and the roofs of the houses on it. */
  readonly belly: number;
  readonly deck: number;
  readonly roofs: number;
  /** A point on the far rail: the deck's north edge at deck height. */
  readonly rail: P3;
  /** Where the hull's side meets the deck half way along, on the east and on the west. */
  readonly rim: { readonly east: P3; readonly west: P3 };
  /** Each foot pad's middle on the ground, and its radius across its corners. */
  readonly feet: readonly { readonly x: number; readonly y: number; readonly r: number }[];
  /** The legs, hip to foot, for the boxes no name rests on. */
  readonly legs: readonly Leg[];
}

/** The parked city's marks for a city of `size`. */
export function cityMarks(size: CitySize): CityMarks {
  const [W, H] = CITIES[size].hull;
  const legs = legsOf(size);
  return {
    hull: [W, H],
    belly: BELLY_Z,
    deck: DECK_Z,
    roofs: HOUSES_TOP,
    rail: [0, 0, DECK_Z],
    rim: { east: [W, H / 2, DECK_Z], west: [0, H / 2, DECK_Z] },
    feet: legs.map((l) => ({ x: l.foot[0], y: l.foot[1], r: PAD })),
    legs,
  };
}
