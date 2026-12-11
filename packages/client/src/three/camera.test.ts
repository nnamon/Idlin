import { describe, expect, it } from "vitest";
import { DEPTH, SHEAR, toScreen, type View } from "../landing/project.ts";
import { along, CabinetCamera } from "./camera.ts";
import { at3 } from "./look.ts";

const W = 1920;
const H = 1080;

/** Where three puts a tile point (x east, y south, z up) on a 1920 by 1080 frame. */
function projected(cam: CabinetCamera, x: number, y: number, z: number): [number, number, number] {
  const q = at3(x, y, z).project(cam);
  return [((q.x + 1) / 2) * W, ((1 - q.y) / 2) * H, q.z];
}

describe("the cabinet camera", () => {
  // The large landing's tile, a wide view, and a close one, each with the map moved about.
  const views: View[] = [
    { tile: 33, ox: 120.5, oy: -40.25 },
    { tile: 14.2, ox: 760, oy: 310 },
    { tile: 54, ox: -1300, oy: -900 },
  ];
  // Ground across and past the map, the deck's height, the tower's top and a citizen's head.
  const points: [number, number, number][] = [];
  for (let x = -20; x <= 120; x += 7.3)
    for (let y = -15; y <= 90; y += 6.1)
      for (const z of [0, 0.37, 1.6, 4.2, 14.5]) points.push([x, y, z]);

  for (const v of views)
    it(`puts every tile point within 1 px of the 2D projection at tile ${v.tile}`, () => {
      const cam = new CabinetCamera(W, H);
      cam.setView(v, -400, 400);
      cam.updateMatrixWorld();
      let worst = 0;
      for (const [x, y, z] of points) {
        const [px, py] = projected(cam, x, y, z);
        const [sx, sy] = toScreen(v, x, y, z);
        worst = Math.max(worst, Math.abs(px - sx), Math.abs(py - sy));
      }
      expect(points.length).toBeGreaterThan(1000);
      expect(worst).toBeLessThan(1);
    });

  it("puts what is nearer the viewer in front, and keeps depth inside the clip range", () => {
    const cam = new CabinetCamera(W, H);
    cam.setView(views[0] as View, -400, 400);
    cam.updateMatrixWorld();
    // A figure south of a rock, and a deck above the ground under it: same pixel, nearer first.
    const back = projected(cam, 10, 10, 0);
    const front = projected(cam, 10 + SHEAR * 2, 12, DEPTH * 2);
    expect(Math.abs(back[0] - front[0])).toBeLessThan(1e-6);
    expect(Math.abs(back[1] - front[1])).toBeLessThan(1e-6);
    expect(front[2]).toBeLessThan(back[2]);
    for (const [x, y, z] of points) {
      const d = projected(cam, x, y, z)[2];
      expect(Math.abs(d)).toBeLessThan(1);
      expect(Math.abs(along(x, z, y))).toBeLessThan(400);
    }
  });
});
