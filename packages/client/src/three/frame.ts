// What the live landing hands the 3D renderer each frame (#946). Types and plain numbers only, so
// live.ts can name them without loading three.js: the renderer itself is imported only behind
// `?3d`.

import type { CitySize, DamageType, Landing, Family as Weapon } from "@idlin/sim";
import type { Load } from "../citizen/figure.ts";
import type { Dress } from "../citizen/look.ts";
import type { Facing, Pose } from "../citizen/pose.ts";
import type { Leg } from "../landing/city.ts";
import type { Marked } from "../landing/drops.ts";
import type { Grid, Standing } from "../landing/ground.ts";
import type { PlaceKind } from "../landing/places.ts";
import type { View } from "../landing/project.ts";
import type { Family, Facing as MFacing, Pose as MPose } from "../lookdev/c-monster.ts";

/** What stays put for a whole landing. The same object every frame until the next landing. */
export interface Stand3 {
  readonly size: CitySize;
  readonly landing: Landing;
  /** The terrain by padded tile (PAD round the map). */
  readonly grid: Grid;
  readonly scenery: readonly Standing[];
  readonly places: readonly {
    kind: PlaceKind;
    build: number;
    x: number;
    y: number;
    chest: number;
  }[];
  /** The country's trees past the map's edge. */
  readonly countryTrees: readonly Standing[];
}

/** A citizen as the 2D frame draws it: the same tile point, pose and facing. */
export interface Citizen3 {
  readonly id: number;
  /** Tiles east, south and up. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly dress: Dress;
  readonly pose: Pose;
  readonly facing: Facing;
  readonly load: Load;
}

export interface Monster3 {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly family: Family;
  readonly pose: MPose;
  readonly facing: MFacing;
  readonly build: number;
}

/** A blow the sim resolved on this tick, from the striker to what it struck. */
export interface Blow3 {
  /** Where the striker and the target stand, in tiles east, south and up. */
  readonly from: readonly [number, number, number];
  readonly to: readonly [number, number, number];
  /** How high the striker's and the target's chests are over their feet, in citizen heights. */
  readonly fromUp: number;
  readonly toUp: number;
  /** Who struck and whom. An arc's blow is drawn from the shocked monster it jumps from. */
  readonly by: number;
  readonly target: number;
  /** A citizen's blow, and whether it is a shot. */
  readonly citizen: boolean;
  readonly shot: boolean;
  /** The citizen's weapon family, or null for a monster's blow. */
  readonly weapon: Weapon | null;
  /** A monster's blow that is a bite (the hounds and the spider) rather than a claw (the brute). */
  readonly bite: boolean;
  /** An arc: lightning from a shocked monster to the next one. */
  readonly arc: boolean;
  readonly crit: boolean;
  /** The blow that killed its target or put it down: the last one on a target that went this tick. */
  readonly kill: boolean;
  /** The damage type that did most of it. */
  readonly type: DamageType;
  /** A number that picks the swing's side and the sparks. */
  readonly seed: number;
}

/** When each tile turns to dusk (`Dusk` in landing/black.ts): `padX`, `padY` tiles past the map. */
export interface Dusk3 {
  readonly w: number;
  readonly h: number;
  readonly padX: number;
  readonly padY: number;
  /** The tick, from the cycle's 0:00, each tile turns, row by row. */
  readonly at: Float64Array;
}

/** A body of the horde, as the 2D frame draws it (`horde` in landing/black.ts). */
export interface Horde3 extends Monster3 {
  /** How far it has come in, 0 to 1. */
  readonly alpha: number;
  /** Set for a swarm of spiders drawn as one: which swarm drawing, so how many. */
  readonly swarm?: number;
}

/** From the sighting: the dusk, the horde and the shield. */
export interface Night3 {
  /** The tick from the cycle's 0:00, with the share of the tick being drawn. */
  readonly ct: number;
  readonly dusk: Dusk3;
  readonly horde: readonly Horde3[];
  /** 1 for each padded tile of the grid (`Stand3.grid`) the black holds. */
  readonly held: Uint8Array;
  /** Ticks from the cycle's 0:00: the march, the siege and the break. */
  readonly march: number;
  readonly siege: number;
  readonly broke: number;
  /** What the shield's pool holds, 0 to 1 of what it started the siege with. */
  readonly strength: number;
}

/** Ticks a kill's ring takes to widen and go, from the tick of the kill. */
export const KILL_TICKS = 4;

/** A monster killed or a citizen downed in the last KILL_TICKS ticks, where its body lies. */
export interface Kill3 {
  readonly x: number;
  readonly y: number;
  /** Ticks since it happened. */
  readonly age: number;
  readonly citizen: boolean;
}

/** A drop's marker on the ground (landing/drops.ts): a rare, a unique, an Add or an Acid. */
export interface Drop3 {
  readonly id: number;
  /** Tiles east, south and up, as a citizen's: up only on the deck. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly kind: Marked;
  /** Radians off upright, positive toward the east: set only on the tick it falls. */
  readonly lean: number;
  /** The unique's plate, across and up, in citizen heights; zero for the rest. */
  readonly plate: readonly [number, number];
}

/** Dust at a marker's foot on the two ticks from when it is planted or taken. */
export interface Dust3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Ticks since it was raised: 0 or 1. */
  readonly age: number;
}

export interface Frame3 {
  readonly stand: Stand3;
  readonly tick: number;
  /** How far into the tick the frame is drawn, from 0 to under 1. */
  readonly f: number;
  readonly view: View;
  /** A citizen's height on screen in pixels, which monsters are drawn to as well. */
  readonly px: number;
  readonly citizens: readonly Citizen3[];
  /** Monsters standing, and the bodies of the killed, lying. */
  readonly monsters: readonly Monster3[];
  readonly blows: readonly Blow3[];
  readonly kills: readonly Kill3[];
  /** The chests already opened, by the chest number their place carries. */
  readonly opened: ReadonlySet<number>;
  /** Null before the sighting, and in transit. */
  readonly night?: Night3 | null;
  /** In transit, the walking city and the land under it; `stand` is then `transit.city`. */
  readonly transit?: Transit3 | null;
  /**
   * On a landing: whether the ramp is down (or still boarding after lift-off), and the legs and
   * ride while the hull settles after the plant (null once parked). Left out, the ramp is drawn
   * down and the legs parked.
   */
  readonly ramp?: boolean;
  readonly settle?: { readonly legs: readonly Leg[]; readonly ride: number } | null;
  /** The drops' markers, and the dust where one was planted or taken. Left out, none. */
  readonly drops?: readonly Drop3[];
  readonly dust?: readonly Dust3[];
}

/** The 3D renderer as the live landing sees it. */
export interface Renderer3 {
  /** The frame as last drawn, at the drawing buffer's size, which the landing puts down as its ground. */
  readonly canvas: HTMLCanvasElement;
  /** Drawing one citizen close up (`?3d=close`), so the landing's lettering is left off. */
  readonly close?: boolean;
  /** Sizes the frame: `w` by `h` layout pixels, which views are measured in, `ratio` buffer pixels to each. */
  resize(w: number, h: number, ratio: number): void;
  /**
   * Draws the frame. Returns where each citizen and monster on the ground was stood, in tiles
   * east, south and up: on the ground's height, which the 2D frame doesn't know.
   */
  draw(frame: Frame3): ReadonlyMap<number, readonly [number, number, number]>;
  /** What building figures has cost, for the bench. */
  stats?(): Record<string, number>;
  /** Where the last frame drew each unique's plate, its middle, by drop id, in tiles east, south and up. */
  plates?(): ReadonlyMap<number, readonly [number, number, number]>;
  /**
   * Where the last frame drew a citizen inside each of `boxes` (layout pixels, whole), for the
   * den lettering, which leaves those pixels out so a figure standing on it shows whole (#978):
   * per box, one byte per layout pixel, row by row from the top, 1 where a citizen is drawn.
   */
  covers?(boxes: readonly (readonly [number, number, number, number])[]): Uint8Array[];
  /**
   * Each citizen drawn in the last frame as a closed ring round its figure on screen, in the
   * view's pixels, so the numbers under it can be cut back to it (#979).
   */
  outlines?(): ReadonlyMap<number, Float32Array>;
  /** The citizens shown through a monster in the last frame, for the capture's flicker count. */
  throughShowing?(): number[];
}

/**
 * A box's mask for `Renderer3.covers` from pixels read back from the citizens' pass, `kx` by `ky`
 * buffer pixels to a layout pixel: `px` holds RGBA rows `rw` wide, `rh` of them from the bottom
 * up, whose top left is buffer pixel (`bx`, `by`) counted from the top. A layout pixel is covered
 * when the middle of any buffer pixel in it has red over half.
 */
export function coverMask(
  box: readonly [number, number, number, number],
  px: Uint8Array,
  rw: number,
  rh: number,
  bx: number,
  by: number,
  kx: number,
  ky: number,
): Uint8Array {
  const w = Math.max(0, box[2] - box[0]);
  const h = Math.max(0, box[3] - box[1]);
  const out = new Uint8Array(w * h);
  for (let j = 0; j < rh; j++)
    for (let i = 0; i < rw; i++) {
      if ((px[(j * rw + i) * 4] as number) <= 127) continue;
      // Row j counts up from the bottom of the rows read.
      const lx = Math.floor((bx + i + 0.5) / kx) - box[0];
      const ly = Math.floor((by + rh - 1 - j + 0.5) / ky) - box[1];
      if (lx >= 0 && lx < w && ly >= 0 && ly < h) out[ly * w + lx] = 1;
    }
  return out;
}

/**
 * The city walking between landings (#953). Positions in the frame are in the hull's tiles, the
 * hull's north-west corner at (0, 0), and the land moves under it: a land point (x, y) is drawn
 * at (x - shift, y). The landing ahead lies on the land with its city spot under the hull at a
 * shift of 0, the plant's; the landing behind with its city spot under the hull at `behind.at`.
 */
export interface Transit3 {
  /** The landing stand for the hull's size, with its city at (0, 0). */
  readonly city: Stand3;
  /** Tiles the land has moved (`landAt` in landing/walk.ts), at the frame's tick. */
  readonly shift: number;
  /**
   * Whether the walk's first step is known. After a lift-off the city stands on its marks until
   * then, at a shift that settling moves, so nothing is laid on the land by the shift before it.
   */
  readonly settled: boolean;
  /** How much of the night lifted off in is left over the land, 1 to 0 (0 with none). */
  readonly night: number;
  /** Each leg's pad as the walk has it (`footAt`), by its index in `legsOf`, over level ground. */
  readonly feet: readonly { readonly dx: number; readonly z: number }[];
  /** How far the hull rides over its parked height, in tiles. */
  readonly ride: number;
  /** Each leg's last step before the plant, in ticks from now: its broken earth shows from 0. */
  readonly lastStep: readonly number[];
  readonly behind: { readonly stand: Stand3; readonly at: number } | null;
  readonly ahead: Stand3 | null;
  /** The ground view the camera will hold on the plant's tick, in the hull's tiles. */
  readonly plant: View;
}
