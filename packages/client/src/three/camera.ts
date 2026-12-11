// The landing's cabinet projection (landing/project.ts) as a three.js camera. The camera sits at
// the origin unturned, so view space is world space, and the whole projection is in its matrix:
// screen x = ox + (x - SHEAR·y)·tile and screen y = oy + (DEPTH·y - z)·tile, with x east, y south
// and z up in tiles. In three's axes that is X east, Y up and Z south.
//
// Depth runs along the direction the shear projects along, (SHEAR, DEPTH, 1) in (X, Y, Z): a
// point further along it is nearer the viewer and takes a smaller depth.

import { OrthographicCamera } from "three";
import { DEPTH, SHEAR, type View } from "../landing/project.ts";

/** How far along the projection's direction a point (three's X, Y, Z) lies. */
export const along = (x: number, y: number, z: number): number => SHEAR * x + DEPTH * y + z;

export class CabinetCamera extends OrthographicCamera {
  private width: number;
  private height: number;

  constructor(width: number, height: number) {
    super(-1, 1, 1, -1, -1, 1);
    this.width = width;
    this.height = height;
  }

  /**
   * The frame's size in pixels, which a view's tile and origin are measured in: the camera sees
   * `width / tile` tiles across and `height / tile` down. Takes effect at the next `setView`.
   */
  setSize(width: number, height: number): void {
    this.width = width;
    this.height = height;
  }

  /**
   * Sets the projection for a view, with depth spread over `[far, near]` measured by `along`:
   * anything outside that range is clipped.
   */
  setView(v: View, far: number, near: number): void {
    const sx = (2 * v.tile) / this.width;
    const sy = (2 * v.tile) / this.height;
    const k = 2 / (near - far);
    const c = 1 + k * far;
    // biome-ignore format: a matrix reads best as rows
    this.projectionMatrix.set(
      sx, 0, -SHEAR * sx, (2 * v.ox) / this.width - 1,
      0, sy, -DEPTH * sy, 1 - (2 * v.oy) / this.height,
      -k * SHEAR, -k * DEPTH, -k, c,
      0, 0, 0, 1,
    );
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  }

  /** The projection is set only by `setView`; three's own would undo it. */
  override updateProjectionMatrix(): void {}
}
