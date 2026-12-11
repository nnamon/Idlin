import { describe, expect, it } from "vitest";
import { frameSize, MOST_PIXELS } from "./fill.ts";
import { fit, viewOf } from "./landing/camera.ts";
import { toTile } from "./landing/project.ts";
import { CabinetCamera } from "./three/camera.ts";
import { at3 } from "./three/look.ts";

describe("the frame sized to the window", () => {
  it("lays out at the window's size and draws at the screen's pixel ratio below the cap", () => {
    expect(frameSize(1920, 1080, 1)).toEqual({
      w: 1920,
      h: 1080,
      ratio: 1,
      bufferW: 1920,
      bufferH: 1080,
    });
    expect(frameSize(1920, 950, 1)).toEqual({
      w: 1920,
      h: 950,
      ratio: 1,
      bufferW: 1920,
      bufferH: 950,
    });
    expect(frameSize(1080, 1350, 1)).toMatchObject({
      w: 1080,
      h: 1350,
      bufferW: 1080,
      bufferH: 1350,
    });
    // A small window on a screen of twice the pixels: twice the buffer, under the cap.
    expect(frameSize(1280, 720, 2)).toEqual({
      w: 1280,
      h: 720,
      ratio: 2,
      bufferW: 2560,
      bufferH: 1440,
    });
  });

  it("never draws past twice the pixels of a 1920 by 1080 frame, nor past a ratio of 2", () => {
    // The operator's window on a screen of twice the pixels.
    const a = frameSize(1920, 950, 2);
    expect(a.w).toBe(1920);
    expect(a.h).toBe(950);
    expect(a.ratio).toBeGreaterThan(1.4);
    expect(a.ratio).toBeLessThan(2);
    expect(a.bufferW * a.bufferH).toBeLessThanOrEqual(MOST_PIXELS);
    // The buffer keeps the window's shape.
    expect(Math.abs(a.bufferW / a.bufferH - 1920 / 950)).toBeLessThan(0.01);
    // A large window at one pixel a pixel is drawn at less than that.
    const b = frameSize(3840, 2160, 1);
    expect(b.ratio).toBeCloseTo(Math.SQRT1_2, 6);
    expect(b.bufferW * b.bufferH).toBeLessThanOrEqual(MOST_PIXELS);
    expect(frameSize(400, 300, 3).ratio).toBe(2);
  });

  it("stands a strange screen in for one pixel a pixel, and a window of nothing for one pixel", () => {
    expect(frameSize(1920, 1080, 0).ratio).toBe(1);
    expect(frameSize(1920, 1080, Number.NaN).ratio).toBe(1);
    expect(frameSize(0, 0, 1)).toMatchObject({ w: 1, h: 1, bufferW: 1, bufferH: 1 });
    expect(frameSize(1919.6, 949.4, 1)).toMatchObject({ w: 1920, h: 949 });
  });
});

describe("the 3D camera's extent follows the window", () => {
  // The city and a crowd round it, as the landing's camera keeps them.
  const keep: [number, number, number][] = [
    [30, 20, 0],
    [62, 44, 0],
    [24, 38, 0],
    [70, 22, 0],
    [46, 30, 14],
  ];

  for (const [w, h] of [
    [1920, 1080],
    [1920, 950],
    [1080, 1350],
    [2560, 1080],
  ] as const)
    it(`sees ${w} by ${h} pixels of the view, w / tile tiles across, at ${w} by ${h}`, () => {
      const size = frameSize(w, h, 1);
      const v = viewOf(fit(keep, size.w, size.h), size.w, size.h);
      const cam = new CabinetCamera(1920, 1080);
      cam.setSize(size.w, size.h);
      cam.setView(v, -400, 400);
      cam.updateMatrixWorld();
      // The ground under the frame's top left and bottom right corners is at its clip edges.
      const [x0, y0] = toTile(v, 0, 0);
      const [x1, y1] = toTile(v, size.w, size.h);
      const tl = at3(x0, y0, 0).project(cam);
      const br = at3(x1, y1, 0).project(cam);
      expect(tl.x).toBeCloseTo(-1, 6);
      expect(tl.y).toBeCloseTo(1, 6);
      expect(br.x).toBeCloseTo(1, 6);
      expect(br.y).toBeCloseTo(-1, 6);
      // So the frame is w / tile tiles across: a wider window sees more ground at the same scale.
      // (Along the top row: the shear moves a lower row's ground east.)
      const [xr] = toTile(v, size.w, 0);
      expect((xr - x0) * v.tile).toBeCloseTo(size.w, 6);
      // And everything the camera keeps is inside it.
      for (const [x, y, z] of keep) {
        const q = at3(x, y, z).project(cam);
        expect(Math.abs(q.x)).toBeLessThan(1);
        expect(Math.abs(q.y)).toBeLessThan(1);
      }
    });

  it("shows more country on a wider window, not the same country stretched", () => {
    const wide = viewOf(fit(keep, 2560, 1080), 2560, 1080);
    const plain = viewOf(fit(keep, 1920, 1080), 1920, 1080);
    // Both fit the keep's height, so the scale is the same and the wider frame sees further.
    expect(wide.tile).toBeCloseTo(plain.tile, 6);
    expect(2560 / wide.tile).toBeGreaterThan(1920 / plain.tile);
  });
});
