import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CITIZEN_POSES,
  CITIZEN_TALL,
  type CitizenLook,
  type CitizenPose,
  citizenPalette,
  citizenPose,
  citizenShapes,
  DECK_PX,
  drawAboard,
  drawSheetCitizen,
  EXPRESSIONS,
  FAMILIES,
  kitAt,
} from "./citizen-sheet.ts";
import { Draw, INK, PAPER, shade } from "./draw.ts";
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
  WASH_OFFSET,
  washFor,
} from "./model.ts";
import { recorder } from "./recorder.ts";
import { laid, S } from "./sheet-pixels.ts";

const who = (id: number): CitizenLook => ({ id, cloak: 0x3a6ea5, hood: 0xc8a046, hat: 1 });
/** The hour-10 citizen with a blade, and with a bow. */
const BLADE = kitAt(10, "blade");
const BOW = kitAt(10, "bow");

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
    const one = record((d) => drawSheetCitizen(d, who(1), "walkDown", BLADE, 300, 400, 40, 1));
    const again = record((d) => {
      drawSheetCitizen(d, who(1), "walkDown", BLADE, 300, 400, 40, 1);
    });
    const other = record((d) => drawSheetCitizen(d, who(9), "walkDown", BLADE, 300, 400, 40, 1));
    expect(one.length).toBeGreaterThan(10);
    expect(again).toEqual(one);
    expect(other).toEqual(one);
  });

  it("seeds the pen from who it is and the pose's name from 100 px", () => {
    const at = (id: number, pose: "stand" | "coil") =>
      record((d) => drawSheetCitizen(d, who(id), pose, BLADE, 300, 400, 120, 1));
    expect(at(4, "stand")).toEqual(at(4, "stand"));
    expect(at(4, "stand")).not.toEqual(at(5, "stand"));
    expect(seedOf(4, "stand")).not.toBe(seedOf(4, "coil"));
    expect(seedOf(4, "stand")).toBe(seedOf(4, "stand"));
  });

  it("draws each frame of a held pose the same between other drawing", () => {
    const s = recorder();
    const d = new Draw(s);
    drawSheetCitizen(d, who(2), "guard", BLADE, 200, 300, 120, -1);
    const first = s.calls.splice(0);
    drawSheetCitizen(d, who(3), "coil", BOW, 600, 300, 40, 1);
    s.calls.length = 0;
    drawSheetCitizen(d, who(2), "guard", BLADE, 200, 300, 120, -1);
    expect(s.calls).toEqual(first);
  });
});

describe("turning", () => {
  it("mirrors the whole drawing about the feet", () => {
    const box = (face: 1 | -1) => {
      const s = recorder();
      const d = new Draw(s);
      drawSheetCitizen(d, who(1), "contact", BLADE, 500, 400, 40, face);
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
    drawSheetCitizen(new Draw(s), who(1), "stand", BLADE, 100, 300, 40, 1, true);
    expect(new Set(s.calls.map((c) => c.split(" ")[1]))).toEqual(new Set([INK.toString(16)]));
  });
});

/** Everything a drawing asks of the surface, washes, hatching and anchors included. */
function fullRecorder() {
  const calls: string[] = [];
  const r = (v: number): string => (Math.round(v * 1000) / 1000).toString();
  const pts = (xy: ArrayLike<number>, k: number): string =>
    Array.from(xy).slice(0, k).map(r).join(",");
  const s = recorder();
  return {
    ...s,
    calls,
    anchor(x: number, y: number): void {
      calls.push(`anchor ${r(x)},${r(y)}`);
    },
    poly(xy: ArrayLike<number>, n: number, rgb: number, alpha: number, wash = false): void {
      calls.push(`poly ${rgb.toString(16)} ${r(alpha)} ${wash} ${pts(xy, n * 2)}`);
    },
    strip(xy: ArrayLike<number>, n: number, rgb: number, alpha: number, wash = false): void {
      calls.push(`strip ${rgb.toString(16)} ${r(alpha)} ${wash} ${pts(xy, n * 4)}`);
    },
    hatch(
      xy: ArrayLike<number>,
      n: number,
      rgb: number,
      alpha: number,
      spacing: number,
      weight: number,
      cross: boolean,
    ): void {
      calls.push(
        `hatch ${rgb.toString(16)} ${r(alpha)} ${spacing} ${r(weight)} ${cross} ${pts(xy, n * 2)}`,
      );
    },
  };
}

/** FNV-1a over every call, as eight hex digits. */
function digest(calls: readonly string[]): string {
  let h = 0x811c9dc5;
  for (const c of calls) {
    for (let i = 0; i < c.length; i++) h = Math.imul(h ^ c.charCodeAt(i), 0x01000193);
    h = Math.imul(h ^ 10, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

describe("under 60 px", () => {
  it("lays every pose, family, hour, crest, facing and the black drawing as it did on #612", () => {
    const s = fullRecorder();
    const d = new Draw(s);
    // `take` came after #612 and is left out, so the digest still says the rest have not moved.
    CITIZEN_POSES.filter((p) => p !== "take").forEach((p, i) => {
      for (const fam of [...FAMILIES, null])
        for (const h of [1, 10, 100] as const)
          for (const px of [40, 59])
            for (const face of [1, -1] as const)
              for (const black of [false, true]) {
                const c: CitizenLook = {
                  id: 1 + (i % 4),
                  cloak: 0x3a6ea5,
                  hood: 0xc8a046,
                  hat: i % 4,
                };
                drawSheetCitizen(d, c, p, kitAt(h, fam), 300, 400, px, face, black);
              }
    });
    for (let h = 0; h < 4; h++)
      for (const step of [0, 1, 2] as const)
        for (const px of [40, 23]) drawAboard(d, { ...who(h), hat: h }, step, 100, 200, px, 1);
    expect(s.calls.length).toBeGreaterThan(10000);
    // Retaken on #612 for the redraw at 4.5 heads. A change here is a change under 60 px: find it.
    expect(digest(s.calls)).toBe("94a33de4");
  });
});

/** The fills of a recording: each `poly` call as its colour, whether a wash, and its points. */
function polys(calls: readonly string[]): { rgb: string; wash: boolean; xy: number[] }[] {
  return calls
    .filter((c) => c.startsWith("poly "))
    .map((c) => {
      const [, rgb = "", , wash, xy = ""] = c.split(" ");
      return { rgb, wash: wash === "true", xy: xy.split(",").map(Number) };
    });
}

const citizenAt = (px: number, id = 4, pose: CitizenPose = "stand", face: 1 | -1 = 1) => {
  const s = fullRecorder();
  drawSheetCitizen(new Draw(s), { ...who(id), hat: 2 }, pose, BLADE, 300, 400, px, face);
  return s.calls;
};

describe("from 60 px", () => {
  it("moves each wash off its points by none at 60 px, half at 80 and 2.4 px from 100", () => {
    expect(washFor(59)).toBe(0);
    expect(washFor(60)).toBe(0);
    expect(washFor(80)).toBeCloseTo(WASH_OFFSET / 2);
    expect(washFor(100)).toBe(WASH_OFFSET);
    expect(washFor(240)).toBe(WASH_OFFSET);
    expect(WASH_OFFSET).toBeGreaterThanOrEqual(2);
    expect(WASH_OFFSET).toBeLessThanOrEqual(3);
    // Measured on the drawing: each wash against the fill laid on its points just before it.
    for (const [px, want] of [
      [80, 1.2],
      [100, 2.4],
      [120, 2.4],
    ] as const) {
      const list = polys(citizenAt(px));
      let seen = 0;
      list.forEach((p, i) => {
        if (!p.wash) return;
        const before = list[i - 1] as (typeof list)[number];
        // A glaze from 100 px has nothing laid on its points before its wash.
        if (before.xy.length !== p.xy.length) return;
        for (let k = 0; k < p.xy.length; k++)
          // The recording keeps a thousandth of a px.
          expect((p.xy[k] as number) - (before.xy[k] as number)).toBeCloseTo(want, 2);
        seen++;
      });
      // The cloak, two arms, two hands, the head, the hat's brim and crown and the blade at
      // least; the glazes too, while their flat fill fades out under 100 px.
      expect(seen, `${px} px`).toBeGreaterThanOrEqual(9);
    }
    expect(polys(citizenAt(60)).some((p) => p.wash)).toBe(false);
  });

  it("lays the same drawing at 60 px as it would with flat fills", () => {
    for (const p of ["stand", "contact", "down"] as const) {
      const flat = fullRecorder();
      const washed = fullRecorder();
      const shapes = citizenShapes(p, BLADE, 1, 2);
      const palette = citizenPalette(0x3a6ea5, 0xc8a046);
      drawPose(new Draw(flat), shapes, 300, 400, 60, CITIZEN_TALL, 1, 7, { palette });
      drawPose(new Draw(washed), shapes, 300, 400, 60, CITIZEN_TALL, 1, 7, {
        palette,
        washes: true,
      });
      expect(washed.calls).toEqual(flat.calls);
    }
  });

  it("leaves paper on the lit side and keeps the whole line past the wash on the shade side", () => {
    // A box 100 px tall at 100 px: one unit is one pixel.
    const box = [shape("box", "fill", "c", "-50 -100!, 50 -100!, 50 0!, -50 0!")];
    const look = { palette: { c: 0x3366aa }, washes: true };
    const L = laid(box, 100, 100, look);
    const at = (x: number, y: number): number =>
      L.top[Math.floor((y - L.oy) * S) * L.W + Math.floor((x - L.ox) * S)] ?? -1;
    /** How many px of `rgb` in a row from (x, y), stepping (dx, dy) a sample at a time. */
    const run = (x: number, y: number, dx: number, dy: number, rgb: number): number => {
      let n = 0;
      while (at(x + (dx * n) / S, y + (dy * n) / S) === rgb) n++;
      return n / S;
    };
    const mean = (f: (t: number) => number): number => {
      let sum = 0;
      for (let t = -30; t <= 30; t += 2) sum += f(t);
      return sum / 31;
    };
    // Down from the top edge, in from the left: the line, then the paper, then the wash.
    const topPaper = mean((x) => run(x, -100 + 0.01, 0, 1, PAPER));
    const leftPaper = mean((y) => run(-50 + 0.01, y - 50, 1, 0, PAPER));
    expect(topPaper).toBeGreaterThan(2);
    expect(topPaper).toBeLessThan(3);
    expect(leftPaper).toBeGreaterThan(2);
    expect(leftPaper).toBeLessThan(3);
    // Up from the bottom edge and in from the right the wash meets the line: no paper.
    expect(at(0, -0.2)).toBe(0x3366aa);
    expect(at(49.8, -50)).toBe(0x3366aa);
    // The line below the wash is as wide as the line above the paper, give or take its pressure.
    const topInk = mean((x) => run(x, -100 - 0.01, 0, -1, INK));
    const bottomInk = mean((x) => run(x, WASH_OFFSET + 0.01, 0, 1, INK));
    expect(bottomInk).toBeGreaterThan(topInk * 0.75);
    expect(bottomInk).toBeGreaterThan(2);
  });
});

describe("hatching", () => {
  const hatches = (calls: readonly string[]) => calls.filter((c) => c.startsWith("hatch "));

  it("lays close hatching on cloth's shade and open hatching on steel's from 100 px, none under it", () => {
    for (const px of [40, 60, 80, 96, 99.9]) expect(hatches(citizenAt(px)), `${px} px`).toEqual([]);
    for (const px of [100, 120, 200])
      for (const face of [1, -1] as const) {
        const h = hatches(citizenAt(px, 4, "walkUp", face)).map((c) => c.split(" "));
        for (const [, rgb, , , , cross] of h) {
          expect(rgb).toBe(INK.toString(16));
          expect(cross).toBe("false");
        }
        // The cape's and the surcoat's shade for the facing are close hatched; the steel is open.
        expect(
          h.filter((c) => c[3] === "3"),
          `${px} px`,
        ).toHaveLength(2);
        expect(h.filter((c) => c[3] === "6").length, `${px} px`).toBeGreaterThan(0);
        expect(h.length).toBe(h.filter((c) => c[3] === "3" || c[3] === "6").length);
      }
  });

  it("is left out of the black drawing", () => {
    const s = fullRecorder();
    drawSheetCitizen(new Draw(s), who(4), "stand", BLADE, 300, 400, 120, 1, true);
    expect(hatches(s.calls)).toEqual([]);
    expect(polys(s.calls).some((p) => p.wash)).toBe(false);
  });
});

describe("the deck size's parts", () => {
  it("draws the face, the mark and the kit's lines from 96 px only", () => {
    const shapes = citizenShapes("contact", BLADE, 3, 1);
    const parts = shapes.filter((s) => s.from === DECK_PX).map((s) => s.name);
    expect(parts.sort()).toEqual(["brow", "fuller", "jaw", "mark", "mouth"]);
    const mark = shade(0xc8a046, 0.35).toString(16);
    const drawn = (px: number) => {
      const s = fullRecorder();
      drawSheetCitizen(new Draw(s), { ...who(5), hat: 3 }, "contact", BLADE, 300, 400, px, 1);
      return s.calls;
    };
    const without = (px: number) => {
      const s = fullRecorder();
      drawPose(
        new Draw(s),
        shapes.filter((x) => x.from !== DECK_PX),
        300,
        400,
        px,
        CITIZEN_TALL,
        1,
        seedOf(5, "contact"),
        { palette: citizenPalette(0x3a6ea5, 0xc8a046), washes: true },
      );
      return s.calls;
    };
    expect(drawn(40)).toEqual(without(40));
    for (const px of [80, 95.9]) {
      expect(drawn(px).some((c) => c.split(" ")[1] === mark)).toBe(false);
      // The same calls in number; the pen's wobble is seeded by place in the list, so not in value.
      expect(drawn(px).length).toBe(without(px).length);
    }
    for (const px of [96, 120]) {
      expect(drawn(px).some((c) => c.split(" ")[1] === mark)).toBe(true);
      expect(drawn(px).length).toBeGreaterThan(without(px).length);
    }
  });

  it("gives each pose its face: set on a blow or a shot, hurt when struck or down, else calm", () => {
    const mood = (p: CitizenPose) => citizenPose(p, "blade", 0).anchors.face?.drawing;
    expect(mood("stand")).toBe("calm");
    expect(mood("walkContact")).toBe("calm");
    expect(mood("contact")).toBe("set");
    expect(mood("draw")).toBe("set");
    expect(mood("hit")).toBe("hurt");
    expect(mood("down")).toBe("hurt");
    expect(Object.keys(EXPRESSIONS).sort()).toEqual(["calm", "hurt", "set"]);
  });
});

describe("the pen from 60 px", () => {
  it("lays the same calls for the same citizen and pose, and different ones for another", () => {
    for (const px of [80, 120]) {
      expect(citizenAt(px, 4, "guard")).toEqual(citizenAt(px, 4, "guard"));
      expect(citizenAt(px, 4, "guard")).not.toEqual(citizenAt(px, 5, "guard"));
      expect(citizenAt(px, 4, "guard")).not.toEqual(citizenAt(px, 4, "coil"));
    }
  });

  it("puts the anchor back after laying a body, so what is drawn next is pinned as before", () => {
    const calls = citizenAt(120);
    const anchors = calls.filter((c) => c.startsWith("anchor "));
    expect(anchors).toEqual(["anchor 300,400", "anchor 0,0"]);
  });
});

describe("in-betweens", () => {
  it("blends two poses of a kind point by point", () => {
    const stand = citizenPose("stand", "blade", 0);
    const coil = citizenPose("coil", "blade", 0);
    const mid = blend(stand, coil, 0.5);
    const headX = (p: Pose): number => p.shapes.find((s) => s.name === "head")?.pts[0] as number;
    expect(headX(stand)).not.toBeCloseTo(headX(coil));
    expect(headX(mid)).toBeCloseTo((headX(stand) + headX(coil)) / 2);
    const turn = (p: Pose): number => p.anchors.head?.turn as number;
    expect(turn(mid)).toBeCloseTo((turn(stand) + turn(coil)) / 2);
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
