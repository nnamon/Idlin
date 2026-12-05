import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CITIZEN, type CitizenLook, drawSheetCitizen } from "./citizen-sheet.ts";
import { Draw, INK } from "./draw.ts";
import { blend } from "./inbetween.ts";
import {
  checkKind,
  contourFor,
  drawPose,
  FORM_LINE,
  type Pose,
  path,
  roughFor,
  seedOf,
  shape,
} from "./model.ts";
import { recorder } from "./recorder.ts";

const who = (id: number): CitizenLook => ({ id, cloak: 0x3a6ea5, hood: 0xc8a046, hat: 1 });

function record(fn: (d: Draw) => void): string[] {
  const s = recorder();
  fn(new Draw(s));
  return s.calls;
}

describe("sheet path data", () => {
  it("reads points, sharp corners and ellipses", () => {
    expect(path("1 2, 3 4!, 5 6")).toEqual({
      pts: [1, 2, 3, 4, 5, 6],
      corners: [false, true, false],
    });
    const c = path("c 10 20 5 4 8");
    expect(c.pts).toHaveLength(8);
    expect(c.pts[0]).toBeCloseTo(10);
    expect(c.pts[1]).toBeCloseTo(12);
    expect(c.pts[5]).toBeCloseTo(28);
  });

  it("refuses a kind whose poses differ in shapes or point counts", () => {
    const a: Pose = { shapes: [shape("body", "fill", "cloak", "0 0, 10 0, 10 10")], anchors: {} };
    const b: Pose = {
      shapes: [shape("body", "fill", "cloak", "0 0, 10 0, 10 10, 0 10")],
      anchors: {},
    };
    const c: Pose = { shapes: [shape("arm", "fill", "cloak", "0 0, 10 0, 10 10")], anchors: {} };
    expect(() => checkKind("box", { a, b })).toThrow(/body/);
    expect(() => checkKind("box", { a, c })).toThrow(/arm/);
    expect(() => checkKind("box", { a, a2: a })).not.toThrow();
  });
});

describe("sizes", () => {
  it("draws a 2 px contour and no roughness under 60 px, a 3 px pressed one from 100 px", () => {
    for (const px of [40, 50, 59.9]) {
      expect(contourFor(px)).toBe(2);
      expect(roughFor(px)).toBe(0);
    }
    for (const px of [100, 120, 240]) {
      expect(contourFor(px)).toBe(3);
      expect(roughFor(px)).toBe(1);
    }
    expect(contourFor(80)).toBeCloseTo(2.5);
    expect(FORM_LINE).toBeGreaterThanOrEqual(2);
  });
});

describe("held drawings", () => {
  it("draws an unchanged pose the same under 60 px, whoever it is and however often", () => {
    const one = record((d) => drawSheetCitizen(d, who(1), "walkDown", "blade", 300, 400, 40, 1));
    const again = record((d) => {
      drawSheetCitizen(d, who(1), "walkDown", "blade", 300, 400, 40, 1);
    });
    const other = record((d) => drawSheetCitizen(d, who(9), "walkDown", "blade", 300, 400, 40, 1));
    expect(one.length).toBeGreaterThan(10);
    expect(again).toEqual(one);
    expect(other).toEqual(one);
  });

  it("seeds the pen from who it is and the pose's name from 100 px", () => {
    const at = (id: number, pose: "stand" | "coil") =>
      record((d) => drawSheetCitizen(d, who(id), pose, "blade", 300, 400, 120, 1));
    expect(at(4, "stand")).toEqual(at(4, "stand"));
    expect(at(4, "stand")).not.toEqual(at(5, "stand"));
    expect(seedOf(4, "stand")).not.toBe(seedOf(4, "coil"));
    expect(seedOf(4, "stand")).toBe(seedOf(4, "stand"));
  });

  it("draws each frame of a held pose the same between other drawing", () => {
    const s = recorder();
    const d = new Draw(s);
    drawSheetCitizen(d, who(2), "guard", "blade", 200, 300, 120, -1);
    const first = s.calls.splice(0);
    drawSheetCitizen(d, who(3), "coil", "bow", 600, 300, 40, 1);
    s.calls.length = 0;
    drawSheetCitizen(d, who(2), "guard", "blade", 200, 300, 120, -1);
    expect(s.calls).toEqual(first);
  });
});

describe("turning", () => {
  it("mirrors the whole drawing about the feet", () => {
    const box = (face: 1 | -1) => {
      const s = recorder();
      const d = new Draw(s);
      drawSheetCitizen(d, who(1), "contact", "blade", 500, 400, 40, face);
      let x0 = Infinity;
      let x1 = -Infinity;
      for (const c of s.calls) {
        // The shadow falls to the lower right either way, so it is not mirrored.
        if (c.split(" ")[2] !== "1") continue;
        const xy = (c.split(" ")[3] ?? "").split(",").map(Number);
        for (let i = 0; i < xy.length; i += 2) {
          x0 = Math.min(x0, xy[i] as number);
          x1 = Math.max(x1, xy[i] as number);
        }
      }
      return [x0, x1];
    };
    const [r0, r1] = box(1);
    const [l0, l1] = box(-1);
    expect(l0).toBeCloseTo(1000 - (r1 as number), 0);
    expect(l1).toBeCloseTo(1000 - (r0 as number), 0);
    // A blow reaches forward: more of the drawing is ahead of the feet than behind.
    expect((r1 as number) - 500).toBeGreaterThan(500 - (r0 as number));
  });

  it("lays only the shade for the way it faces", () => {
    const slots: Pose = {
      shapes: [
        shape("body", "fill", "body", "-20 -60, 20 -60, 20 0, -20 0"),
        shape("right", "fill", "r", "0 -30, 20 -30, 20 0, 0 0", { face: 1 }),
        shape("left", "fill", "l", "-20 -30, 0 -30, 0 0, -20 0", { face: -1 }),
      ],
      anchors: {},
    };
    const colours = (face: 1 | -1) => {
      const s = recorder();
      drawPose(new Draw(s), slots.shapes, 100, 100, 40, 60, face, 1, {
        palette: { body: 0x111111, r: 0x222222, l: 0x333333 },
      });
      return new Set(s.calls.map((c) => c.split(" ")[1]));
    };
    expect(colours(1).has("222222")).toBe(true);
    expect(colours(1).has("333333")).toBe(false);
    expect(colours(-1).has("333333")).toBe(true);
    expect(colours(-1).has("222222")).toBe(false);
  });

  it("draws everything in ink for the silhouette test", () => {
    const s = recorder();
    drawSheetCitizen(new Draw(s), who(1), "stand", "blade", 100, 300, 40, 1, true);
    expect(new Set(s.calls.map((c) => c.split(" ")[1]))).toEqual(new Set([INK.toString(16)]));
  });
});

describe("in-betweens", () => {
  it("blends two poses of a kind point by point", () => {
    const mid = blend(CITIZEN.stand, CITIZEN.coil, 0.5);
    const head = mid.shapes.find((s) => s.name === "head");
    expect(head?.pts[0]).toBeCloseTo((6 + -4) / 2);
    expect(mid.anchors.head?.turn).toBeCloseTo(-0.11);
  });

  it("is never imported by anything that draws a frame", () => {
    const root = join(import.meta.dirname, "..");
    const files: string[] = [];
    const walk = (dir: string): void => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name.endsWith(".ts") && !e.name.endsWith(".test.ts")) files.push(p);
      }
    };
    walk(root);
    expect(files.length).toBeGreaterThan(20);
    const users = files.filter((f) => {
      if (f.endsWith("inbetween.ts")) return false;
      const src = readFileSync(f, "utf8");
      return /(?:from|import)\s*\(?\s*["'][^"']*inbetween/.test(src) || /\bblend\s*\(/.test(src);
    });
    expect(users).toEqual([]);
  });
});
