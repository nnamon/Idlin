// What the live landing hands the 3D renderer each frame (#946). Types only, so live.ts can name
// them without loading three.js: the renderer itself is imported only behind `?3d`.

import type { CitySize, Landing } from "@idlin/sim";
import type { Load } from "../citizen/figure.ts";
import type { Dress } from "../citizen/look.ts";
import type { Facing, Pose } from "../citizen/pose.ts";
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
  readonly from: readonly [number, number, number];
  readonly to: readonly [number, number, number];
  /** A citizen's blow, and whether it is a shot. */
  readonly citizen: boolean;
  readonly shot: boolean;
  /** A number that picks the swing's side. */
  readonly seed: number;
}

export interface Frame3 {
  readonly stand: Stand3;
  readonly tick: number;
  readonly view: View;
  /** A citizen's height on screen in pixels, which monsters are drawn to as well. */
  readonly px: number;
  readonly citizens: readonly Citizen3[];
  /** Monsters standing, and the bodies of the killed, lying. */
  readonly monsters: readonly Monster3[];
  readonly blows: readonly Blow3[];
  /** The chests already opened, by the chest number their place carries. */
  readonly opened: ReadonlySet<number>;
}

/** The 3D renderer as the live landing sees it. */
export interface Renderer3 {
  /** The frame as last drawn, 1920 by 1080, which the landing puts down as its ground. */
  readonly canvas: HTMLCanvasElement;
  /** Drawing one citizen close up (`?3d=close`), so the landing's lettering is left off. */
  readonly close?: boolean;
  draw(frame: Frame3): void;
}
