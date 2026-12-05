// A surface that writes down every fill and ribbon it is given, points and all,
// for tests that check two drawings are the same to the last vertex.

import type { Surface } from "./surface.ts";

export function recorder(): Surface & { calls: string[] } {
  const calls: string[] = [];
  const take =
    (kind: "poly" | "strip") =>
    (xy: ArrayLike<number>, n: number, rgb: number, alpha: number): void => {
      calls.push(
        `${kind} ${rgb.toString(16)} ${alpha} ${Array.from(xy)
          .slice(0, kind === "strip" ? n * 4 : n * 2)
          .join(",")}`,
      );
    };
  return {
    kind: "canvas",
    calls,
    vertices: 0,
    begin() {},
    anchor() {},
    poly: take("poly"),
    strip: take("strip"),
    brush() {},
    hatch() {},
    text() {},
    layer(_name, _key, paint) {
      paint();
    },
    keep(_name, _key, draw) {
      draw();
    },
    paper() {},
    end() {},
    finish() {},
  };
}
