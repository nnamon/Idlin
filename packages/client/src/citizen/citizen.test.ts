import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { extent } from "./atlas.ts";
import { type Frame, frameOf, partsOf } from "./figure.ts";
import {
  BLADE,
  CANVAS,
  CUTS,
  DYE_TONES,
  DYES,
  HELMS,
  IRON,
  IRON_EDGE,
  type Look,
  lookOf,
  SHADOW,
} from "./look.ts";
import { isNear, project } from "./mesh.ts";
import { coloursOf, inkOf, inkWidth, isSmall, nearest, rgbOf } from "./paint.ts";
import {
  ANKLE_UP,
  allFrames,
  FACINGS,
  type Facing,
  HEEL_BACK,
  HILT_LONG,
  POSES,
  type Pose,
  SHEATH_LONG,
  sheath,
  TALL,
  TOE_OUT,
  WORK_FACINGS,
  WORK_POSES,
} from "./pose.ts";
import { CROWD_15, GROUND } from "./sheet.ts";
import { add, at, dot, len, mul, norm, sub, type V } from "./vec.ts";

const crowd = readFileSync(
  new URL("../../../../content/chat/crowd-15.txt", import.meta.url),
  "utf8",
);
const crowdNames = crowd
  .split("\n")
  .filter((line) => line.startsWith("names "))
  .flatMap((line) => line.slice(6).trim().split(/\s+/));

const JEN: Look = { helm: "dome", cut: "cape", dye: "amber" };

/** The frame's polygons filled into a grid of colours, cell `size` screen units square. */
function raster(frame: Frame, size = 2): Map<string, string> {
  const cells = new Map<string, string>();
  for (const part of frame.parts) {
    for (const poly of part.polys) {
      const pts = poly.pts;
      let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
      for (let i = 0; i < pts.length; i += 2) {
        x0 = Math.min(x0, pts[i] as number);
        x1 = Math.max(x1, pts[i] as number);
        y0 = Math.min(y0, pts[i + 1] as number);
        y1 = Math.max(y1, pts[i + 1] as number);
      }
      const colour = part.dyed ? `dye:${poly.tone}` : (part.tones[poly.tone] as string);
      for (let cy = Math.floor(y0 / size); cy * size <= y1; cy++) {
        for (let cx = Math.floor(x0 / size); cx * size <= x1; cx++) {
          if (inside(pts, (cx + 0.5) * size, (cy + 0.5) * size)) cells.set(`${cx},${cy}`, colour);
        }
      }
    }
  }
  return cells;
}

function inside(pts: number[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [
      pts[i] as number,
      pts[i + 1] as number,
      pts[j] as number,
      pts[j + 1] as number,
    ];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** The share of covered cells that differ between a raster and another one flipped left to right. */
function unlikeFlipped(a: Map<string, string>, b: Map<string, string>): number {
  const flipped = new Map<string, string>();
  for (const [key, colour] of b) {
    const [cx, cy] = key.split(",").map(Number) as [number, number];
    flipped.set(`${-cx - 1},${cy}`, colour);
  }
  const keys = new Set([...a.keys(), ...flipped.keys()]);
  let differ = 0;
  for (const key of keys) if (a.get(key) !== flipped.get(key)) differ++;
  return differ / keys.size;
}

const MIRROR: Partial<Record<Facing, Facing>> = { NE: "NW", E: "W", SE: "SW" };

/** A frame painted in software the way paintFrame paints it, as pixels at `px` tall. */
interface Soft {
  readonly w: number;
  /** The ground anchor, in pixels from the top left. */
  readonly ax: number;
  readonly ay: number;
  readonly h: number;
  /** Each pixel's colour, averaged over its samples: r, g, b. */
  readonly rgb: Float64Array;
  /** The part that painted most of each pixel's samples last, or "" for the ground. */
  readonly owner: string[];
  /** The colours a pixel can be counted as: the figure's, the ground and the shadowed ground. */
  readonly colours: string[];
}

const SAMPLES = 4;

const shade = (bg: string): string => {
  // The ground shadow is SHADOW at 0x66 over the ground.
  const a = 0x66 / 255;
  const [r, g, b] = rgbOf(bg);
  const [sr, sg, sb] = rgbOf(SHADOW);
  const hex = (v: number): string => Math.round(v).toString(16).padStart(2, "0");
  return `#${hex(r + (sr - r) * a)}${hex(g + (sg - g) * a)}${hex(b + (sb - b) * a)}`;
};

function soft(frame: Frame, px: number, bg = GROUND, solid?: string): Soft {
  const k = px / TALL;
  const small = isSmall(px);
  const ink = inkWidth(px);
  const pad = Math.ceil(ink) + 2;
  const [x0, x1, y0, y1] = extent(frame);
  const ax = Math.ceil(-x0 * k) + pad;
  const ay = Math.ceil(-y0 * k) + pad;
  const w = Math.ceil((x1 - x0) * k) + pad * 2 + 1;
  const h = Math.ceil((y1 - y0) * k) + pad * 2 + 1;
  const sw = w * SAMPLES;
  const sh = h * SAMPLES;
  const col = new Array<string>(sw * sh).fill(bg);
  const own = new Array<string>(sw * sh).fill("");
  const X = (u: number): number => (ax + u * k) * SAMPLES;
  const Y = (v: number): number => (ay + v * k) * SAMPLES;
  const box = (xs: number[], ys: number[], r: number): [number, number, number, number] => [
    Math.max(0, Math.floor(Math.min(...xs) - r)),
    Math.min(sw - 1, Math.ceil(Math.max(...xs) + r)),
    Math.max(0, Math.floor(Math.min(...ys) - r)),
    Math.min(sh - 1, Math.ceil(Math.max(...ys) + r)),
  ];
  const near = (x: number, y: number, s: number[], r: number): boolean => {
    const [ax0, ay0, ax1, ay1] = s as [number, number, number, number];
    const dx = ax1 - ax0;
    const dy = ay1 - ay0;
    const l = dx * dx + dy * dy;
    const t = l === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax0) * dx + (y - ay0) * dy) / l));
    return Math.hypot(x - ax0 - dx * t, y - ay0 - dy * t) <= r;
  };
  // The shadow, then each part's faces (filled, with a 0.6 px stroke round each) and its ink.
  const [cx, cy, rx, ry] = frame.shadow;
  const shadowed = shade(bg);
  for (let j = 0; j < sh; j++) {
    for (let i = 0; i < sw; i++) {
      const u = ((i + 0.5) / SAMPLES - ax) / k;
      const v = ((j + 0.5) / SAMPLES - ay) / k;
      if (((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2 <= 1) col[j * sw + i] = shadowed;
    }
  }
  for (const part of frame.parts) {
    if (small ? part.fine : part.coarse) continue;
    for (const poly of part.polys) {
      const colour = solid ?? part.tones[small && poly.tone === 2 ? 1 : poly.tone];
      const xs: number[] = [];
      const ys: number[] = [];
      for (let i = 0; i < poly.pts.length; i += 2) {
        xs.push(X(poly.pts[i] as number));
        ys.push(Y(poly.pts[i + 1] as number));
      }
      const pts = xs.flatMap((x, i) => [x, ys[i] as number]);
      const segs = xs.map((x, i) => {
        const n = (i + 1) % xs.length;
        return [x, ys[i] as number, xs[n] as number, ys[n] as number];
      });
      const r = 0.3 * SAMPLES;
      const [bx0, bx1, by0, by1] = box(xs, ys, r);
      for (let j = by0; j <= by1; j++) {
        for (let i = bx0; i <= bx1; i++) {
          const sx = i + 0.5;
          const sy = j + 0.5;
          if (inside(pts, sx, sy) || segs.some((s) => near(sx, sy, s, r))) {
            col[j * sw + i] = colour;
            own[j * sw + i] = part.id;
          }
        }
      }
    }
    const r = (ink / 2) * SAMPLES;
    for (const [ex0, ey0, ex1, ey1] of part.edges as [number, number, number, number][]) {
      const s = [X(ex0), Y(ey0), X(ex1), Y(ey1)];
      const [bx0, bx1, by0, by1] = box(
        [s[0] as number, s[2] as number],
        [s[1] as number, s[3] as number],
        r,
      );
      for (let j = by0; j <= by1; j++) {
        for (let i = bx0; i <= bx1; i++) {
          if (near(i + 0.5, j + 0.5, s, r)) {
            col[j * sw + i] = solid ?? inkOf(part, small);
            own[j * sw + i] = part.id;
          }
        }
      }
    }
  }
  const rgb = new Float64Array(w * h * 3);
  const owner = new Array<string>(w * h).fill("");
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const votes = new Map<string, number>();
      for (let j = 0; j < SAMPLES; j++) {
        for (let i = 0; i < SAMPLES; i++) {
          const si = (y * SAMPLES + j) * sw + x * SAMPLES + i;
          const c = rgbOf(col[si] as string);
          for (let n = 0; n < 3; n++) {
            const k = (y * w + x) * 3 + n;
            rgb[k] = (rgb[k] as number) + (c[n] as number) / SAMPLES ** 2;
          }
          const o = own[si] as string;
          votes.set(o, (votes.get(o) ?? 0) + 1);
        }
      }
      owner[y * w + x] = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
    }
  }
  const colours = solid ? [solid, bg, shadowed] : [...coloursOf(frame, px), bg, shadowed];
  return { w, h, ax, ay, rgb, owner, colours };
}

/**
 * How many of a painted frame's pixels are nearest one of `tones`, of those painted mostly by a
 * part that `by` accepts.
 */
function countNearest(
  s: Soft,
  tones: readonly string[],
  by: (id: string) => boolean = () => true,
): number {
  let n = 0;
  for (let i = 0; i < s.w * s.h; i++) {
    if (!by(s.owner[i] as string)) continue;
    const [r, g, b] = [s.rgb[i * 3], s.rgb[i * 3 + 1], s.rgb[i * 3 + 2]] as [
      number,
      number,
      number,
    ];
    if (tones.includes(nearest(r, g, b, s.colours))) n++;
  }
  return n;
}

/** The pixels a flat-black figure covers, keyed by their place from the ground anchor. */
function blackMask(frame: Frame): Set<string> {
  const s = soft(frame, 40, GROUND, BLACK);
  const out = new Set<string>();
  for (let i = 0; i < s.w * s.h; i++) {
    const [r, g, b] = [s.rgb[i * 3], s.rgb[i * 3 + 1], s.rgb[i * 3 + 2]] as [
      number,
      number,
      number,
    ];
    if (nearest(r, g, b, s.colours) === BLACK)
      out.add(`${(i % s.w) - s.ax},${Math.floor(i / s.w) - s.ay}`);
  }
  return out;
}

const BLACK = "#1c1c1c";
const FRONT = ["E", "SE", "S", "SW"] as const;
const lightness = (hex: string): number => {
  const [r, g, b] = rgbOf(hex);
  return Math.max(r, g, b) + Math.min(r, g, b);
};

describe("citizen sheet frames", () => {
  it("has a frame for every pose in every facing and every work pose in E and W", () => {
    const frames = allFrames();
    expect(frames).toHaveLength(
      POSES.length * FACINGS.length + WORK_POSES.length * WORK_FACINGS.length,
    );
    for (const [pose, facing] of frames) {
      const frame = frameOf(JEN, pose, facing);
      const ids = frame.parts.map((p) => p.id);
      expect(
        ids.some((id) => id.startsWith("boot")),
        `${pose} ${facing} boots`,
      ).toBe(true);
      expect(
        ids.some((id) => id.startsWith("helm")),
        `${pose} ${facing} helm`,
      ).toBe(true);
      for (const part of frame.parts) {
        for (const poly of part.polys) expect(poly.pts.every(Number.isFinite)).toBe(true);
      }
    }
  });

  it("never draws a frame as the flip of the same pose's opposite facing", () => {
    let least = 1;
    for (const pose of [...POSES, ...WORK_POSES] as Pose[]) {
      for (const [facing, opposite] of Object.entries(MIRROR) as [Facing, Facing][]) {
        if ((WORK_POSES as readonly string[]).includes(pose) && facing !== "E") continue;
        const share = unlikeFlipped(
          raster(frameOf(JEN, pose, facing)),
          raster(frameOf(JEN, pose, opposite)),
        );
        least = Math.min(least, share);
        expect(share, `${pose} ${facing}/${opposite}`).toBeGreaterThan(0.25);
      }
    }
    expect(least).toBeLessThan(1);
  });

  it("puts both soles on the ground in stand and on walk contact", () => {
    const grounded = POSES.filter(
      (p) => p === "stand" || p === "carry-stand" || p.endsWith("-contact"),
    );
    expect(grounded).toHaveLength(6);
    for (const pose of grounded) {
      for (const facing of FACINGS) {
        for (const foot of frameOf(JEN, pose, facing).skeleton.feet) {
          // The points a foot rocks on: the back of the heel and the ball of the foot.
          const heel = at(foot.frame, [0, -HEEL_BACK + 3, -ANKLE_UP])[2];
          const toe = at(foot.frame, [0, TOE_OUT - 4, -ANKLE_UP])[2];
          expect(Math.min(heel, toe), `${pose} ${facing} ${foot.side}`).toBeCloseTo(0, 0);
          expect(Math.max(heel, toe), `${pose} ${facing} ${foot.side}`).toBeLessThan(12);
        }
      }
    }
  });

  it("keeps both fists on the hilt in the strike, the right one at the guard", () => {
    for (const pose of ["windup", "contact", "recovery"] as const) {
      for (const facing of FACINGS) {
        const sk = frameOf(JEN, pose, facing).skeleton;
        const { guard, toward } = sk.blade;
        const pommel = sub(guard, mul(toward, HILT_LONG));
        const offHilt = (p: V): number => {
          const t = Math.max(0, Math.min(HILT_LONG, dot(sub(guard, p), toward)));
          return len(sub(p, sub(guard, mul(toward, t))));
        };
        const [left, right] = sk.fists[0].side === "L" ? sk.fists : [sk.fists[1], sk.fists[0]];
        expect(offHilt(right.at), `${pose} ${facing} right`).toBeLessThan(3);
        expect(offHilt(left.at), `${pose} ${facing} left`).toBeLessThan(3);
        expect(len(sub(right.at, guard)), `${pose} ${facing}`).toBeLessThan(
          len(sub(left.at, guard)),
        );
        expect(len(sub(left.at, pommel))).toBeLessThan(len(sub(right.at, pommel)));
      }
    }
  });

  it("turns no head more than one facing from its chest", () => {
    const flat = (v: V): V => norm([v[0], v[1], 0]);
    for (const [pose, facing] of allFrames()) {
      const sk = frameOf(JEN, pose, facing).skeleton;
      const turn = (Math.acos(Math.min(1, dot(flat(sk.head.y), flat(sk.chest.y)))) * 180) / Math.PI;
      expect(turn, `${pose} ${facing}`).toBeLessThanOrEqual(45);
    }
  });

  it("covers 8 to 30 per cent of the figure with the dye in every frame, for every cut", () => {
    for (const cut of CUTS) {
      for (const [pose, facing] of allFrames()) {
        const cells = [
          ...raster(frameOf({ helm: "dome", cut, dye: "amber" }, pose, facing)).values(),
        ];
        const share = cells.filter((c) => c.startsWith("dye:")).length / cells.length;
        // The bundle covers the back and the right arm is up on its strap, so carry may go to 6%.
        // In the windup both arms and the raised blade cross the chest, which hides most of the
        // cowl's front from S, so it may go to 6% too.
        const least = pose.startsWith("carry") || pose === "windup" ? 0.06 : 0.08;
        expect(share, `${cut} ${pose} ${facing}`).toBeGreaterThanOrEqual(least);
        expect(share, `${cut} ${pose} ${facing}`).toBeLessThanOrEqual(0.3);
      }
    }
  });

  it("shows no cloth on the head lighter than the iron from behind", () => {
    const iron = lightness(IRON[1]);
    const cloth = ["helm.cloth", "helm.hood", "helm.face", "helm.peak"];
    for (const helm of ["kettle", "coif"] as const) {
      for (const pose of POSES) {
        for (const facing of ["N", "NE", "NW"] as const) {
          const frame = frameOf({ helm, cut: "cape", dye: "amber" }, pose, facing);
          for (const part of frame.parts.filter((p) => cloth.includes(p.id))) {
            for (const poly of part.polys) {
              const hex = part.tones[poly.tone];
              expect(
                lightness(hex),
                `${helm} ${pose} ${facing} ${part.id} ${hex}`,
              ).toBeLessThanOrEqual(iron);
            }
          }
        }
      }
    }
  });

  it("anchors the blade's tip on the contact frame only", () => {
    for (const facing of FACINGS) {
      expect(frameOf(JEN, "contact", facing).tip).not.toBeNull();
      expect(frameOf(JEN, "stand", facing).tip).toBeNull();
    }
    const sk = frameOf(JEN, "contact", "E").skeleton;
    expect(len(sub(add(sk.blade.guard, mul(sk.blade.toward, 135)), sk.blade.guard))).toBeCloseTo(
      135,
    );
  });
});

describe("citizen looks", () => {
  it("uses the crowd-15 file's names", () => {
    expect([...CROWD_15]).toEqual(crowdNames);
  });

  it("gives the crowd-15 names fifteen different sets, no helm on more than six", () => {
    const looks = crowdNames.map((name) => lookOf(name));
    expect(new Set(looks.map((l) => `${l.helm}/${l.cut}/${l.dye}`)).size).toBe(15);
    for (const helm of HELMS)
      expect(looks.filter((l) => l.helm === helm).length).toBeLessThanOrEqual(6);
  });

  it("depends on the lower-cased name alone", () => {
    expect(lookOf("ZZZ_Jen")).toEqual(lookOf("zzz_jen"));
    expect(lookOf("zzz_jen")).toEqual(lookOf("zzz_jen"));
  });

  it("reaches every helm, cut and dye over many names", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 2000; i++) {
      const look = lookOf(`viewer${i}`);
      seen.add(look.helm).add(look.cut).add(look.dye);
    }
    expect(seen.size).toBe(HELMS.length + CUTS.length + DYES.length);
  });

  it("keeps every dye at or under 50% saturation and out of the monsters' reds", () => {
    for (const dye of DYES) {
      DYE_TONES[dye].forEach((hex, tone) => {
        const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as [
          number,
          number,
          number,
        ];
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const l = (max + min) / 2;
        const s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
        let h = 0;
        if (max !== min) {
          if (max === r) h = (((g - b) / (max - min)) % 6) * 60;
          else if (max === g) h = ((b - r) / (max - min) + 2) * 60;
          else h = ((r - g) / (max - min) + 4) * 60;
        }
        h = (h + 360) % 360;
        // The limit is on the dye's base. The brief's light tones for amber and mustard are 57%
        // and 61%, and are kept as given.
        if (tone === 1) expect(s, `${dye} ${hex}`).toBeLessThanOrEqual(0.5);
        expect(h > 20 && h < 340, `${dye} ${hex} hue ${h.toFixed(0)}`).toBe(true);
      });
    }
  });
});

// Counted on the frame as painted at 40 px, a pixel taken as the tone it is nearest (#768).
describe("citizen sheet at landing size", () => {
  it("shows at least 20 dye pixels of a cape or a cowl from the front", () => {
    for (const cut of ["cape", "cowl"] as const) {
      for (const dye of DYES) {
        const [shade, base] = DYE_TONES[dye];
        for (const pose of ["stand", "walk-l-contact", "walk-r-contact"] as const) {
          for (const facing of FRONT) {
            const s = soft(frameOf({ helm: "dome", cut, dye }, pose, facing), 40);
            // Only pixels the cloth painted, so a dye near the trousers' olive isn't helped by them.
            const n = countNearest(s, [shade, base], (id) => id.startsWith("dye."));
            expect(n, `${cut} ${dye} ${pose} ${facing}`).toBeGreaterThanOrEqual(20);
          }
        }
      }
    }
  });

  it("keeps the inside of the cape's and cowl's back panel off the chest from the front", () => {
    // Cells 2 units square: those the rib, belt, collar or the cowl's front drop fill, which the
    // back panel paints last although none of its faces toward the viewer covers them.
    const fill = (pts: number[], add: (key: string) => void): void => {
      const xs = pts.filter((_, i) => i % 2 === 0);
      const ys = pts.filter((_, i) => i % 2 === 1);
      for (let cy = Math.floor(Math.min(...ys) / 2); cy * 2 <= Math.max(...ys); cy++)
        for (let cx = Math.floor(Math.min(...xs) / 2); cx * 2 <= Math.max(...xs); cx++)
          if (inside(pts, cx * 2 + 1, cy * 2 + 1)) add(`${cx},${cy}`);
    };
    const chest = new Set(["rib", "belt", "collar", "dye.drop"]);
    for (const cut of ["cape", "cowl"] as const) {
      const look: Look = { helm: "dome", cut, dye: "moss" };
      const panel = cut === "cape" ? "dye.back" : "dye.drapeB";
      for (const [pose, facing] of allFrames()) {
        if (!(FRONT as readonly string[]).includes(facing)) continue;
        const frame = frameOf(look, pose, facing);
        const owner = new Map<string, string>();
        const under = new Set<string>();
        for (const part of frame.parts)
          for (const poly of part.polys)
            fill(poly.pts, (key) => {
              owner.set(key, part.id);
              if (chest.has(part.id)) under.add(key);
            });
        const sheet = partsOf(frame.skeleton, look).find((p) => p.id === panel)?.mesh;
        if (!sheet) throw new Error(`no ${panel}`);
        const near = new Set<string>();
        sheet.faces.forEach((f, i) => {
          if (isNear(sheet, i))
            fill(
              f.flatMap((k) => project(sheet.verts[k] as V)),
              (key) => near.add(key),
            );
        });
        const leak = [...under].filter(
          (key) => owner.get(key)?.startsWith(panel) && !near.has(key),
        ).length;
        expect(leak, `${cut} ${pose} ${facing}`).toBe(0);
      }
    }
  });

  it("keeps every pair of helms at least 5 pixels apart in flat black, in every facing", () => {
    for (const facing of FACINGS) {
      const masks = HELMS.map((helm) => blackMask(frameOf({ ...JEN, helm }, "stand", facing)));
      for (let a = 0; a < HELMS.length; a++) {
        for (let b = a + 1; b < HELMS.length; b++) {
          const [A, B] = [masks[a] as Set<string>, masks[b] as Set<string>];
          const apart =
            [...A].filter((k) => !B.has(k)).length + [...B].filter((k) => !A.has(k)).length;
          expect(apart, `${HELMS[a]}/${HELMS[b]} ${facing}`).toBeGreaterThanOrEqual(5);
        }
      }
    }
  });

  it("stands the coif's peak 2 pixels off the head in flat black, from the sides and corners", () => {
    for (const facing of ["NE", "E", "SE", "SW", "W", "NW"] as const) {
      for (const pose of ["stand", "walk-l-contact", "walk-r-contact"] as const) {
        const frame = frameOf({ helm: "coif", cut: "cape", dye: "amber" }, pose, facing);
        const rest = blackMask({
          ...frame,
          parts: frame.parts.filter((p) => p.id !== "helm.peak"),
        });
        // How far the farthest pixel the peak adds stands from the rest of the figure.
        let off = 0;
        for (const key of blackMask(frame)) {
          if (rest.has(key)) continue;
          const [x, y] = key.split(",").map(Number) as [number, number];
          let d = 1;
          while (d < 6) {
            let hit = false;
            for (let dy = -d; dy <= d && !hit; dy++)
              for (let dx = -d; dx <= d && !hit; dx++) hit = rest.has(`${x + dx},${y + dy}`);
            if (hit) break;
            d++;
          }
          off = Math.max(off, d);
        }
        expect(off, `${pose} ${facing}`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("shows the coif's pale frame round its opening from the front", () => {
    for (const facing of ["SE", "S", "SW"] as const) {
      for (const pose of ["stand", "walk-l-contact", "walk-r-contact"] as const) {
        const s = soft(frameOf({ helm: "coif", cut: "cape", dye: "amber" }, pose, facing), 40);
        const pale = countNearest(s, [CANVAS[1], CANVAS[2]], (id) => id === "helm.face");
        expect(pale, `${pose} ${facing}`).toBeGreaterThanOrEqual(6);
      }
    }
  });

  it("paints the blade's face toward the viewer in the light tone in every frame", () => {
    const area = (pts: number[]): number => {
      let sum = 0;
      for (let i = 0; i < pts.length; i += 2) {
        const j = (i + 2) % pts.length;
        sum +=
          (pts[i] as number) * (pts[j + 1] as number) - (pts[j] as number) * (pts[i + 1] as number);
      }
      return Math.abs(sum) / 2;
    };
    for (const [pose, facing] of allFrames()) {
      const frame = frameOf(JEN, pose, facing);
      for (const id of ["blade", "blade.small"]) {
        const part = frame.parts.find((p) => p.id === id);
        if (!part) continue;
        const by = new Map<string, number>();
        for (const poly of part.polys) {
          const hex = part.tones[poly.tone] as string;
          by.set(hex, (by.get(hex) ?? 0) + area(poly.pts));
        }
        const most = [...by].sort((x, y) => y[1] - x[1])[0]?.[0];
        expect(most, `${id} ${pose} ${facing}`).toBe(BLADE[2]);
      }
    }
  });

  it("shows at least 10 pixels of the blade's light tone standing, in every facing", () => {
    for (const facing of FACINGS) {
      const s = soft(frameOf(JEN, "stand", facing), 40);
      const blade = (id: string): boolean => id === "blade" || id === "blade.small";
      expect(countNearest(s, [BLADE[2]], blade), facing).toBeGreaterThanOrEqual(10);
    }
  });

  it("paints nothing on a figure lighter than the blade's light tone", () => {
    const most = lightness(BLADE[2]);
    for (const helm of HELMS) {
      for (const cut of CUTS) {
        const frame = frameOf({ helm, cut, dye: "bone" }, "carry-stand", "SE");
        for (const part of [
          ...frame.parts,
          ...frameOf({ helm, cut, dye: "bone" }, "stand", "S").parts,
        ]) {
          for (const hex of part.tones)
            expect(lightness(hex), `${part.id} ${hex}`).toBeLessThanOrEqual(most);
        }
      }
    }
    expect(lightness(IRON_EDGE)).toBeLessThanOrEqual(most);
  });

  it("hangs the scabbard back along the left thigh, never below the soles", () => {
    for (const [pose, facing] of allFrames()) {
      const sk = frameOf(JEN, pose, facing).skeleton;
      const parts = partsOf(sk, JEN).filter((p) => p.id.startsWith("sheath"));
      const lowest = Math.min(...parts.flatMap((p) => p.mesh.verts.map((v) => v[2])));
      expect(lowest, `${pose} ${facing}`).toBeGreaterThanOrEqual(0);
      const { guard, toward } = sheath(sk.pelvis);
      // Never splayed out to the left, and 40 to 50 degrees below level unless the tip is held
      // up off the ground, when it hangs flatter.
      expect(dot(toward, sk.pelvis.x), `${pose} ${facing}`).toBeGreaterThanOrEqual(0);
      const drop = (Math.asin(-toward[2]) * 180) / Math.PI;
      const grounded = guard[2] + toward[2] * SHEATH_LONG < 3.01;
      if (!grounded) expect(drop, `${pose} ${facing}`).toBeGreaterThanOrEqual(40);
      expect(drop, `${pose} ${facing}`).toBeLessThanOrEqual(52);
    }
    // In the crouch the tip rests on the ground.
    for (const facing of WORK_FACINGS) {
      const sk = frameOf(JEN, "lever", facing).skeleton;
      const { guard, toward } = sheath(sk.pelvis);
      expect(guard[2] + toward[2] * SHEATH_LONG).toBeLessThan(4);
    }
  });

  it("shows fewer pixels of the scabbard than of the blade standing, in every facing", () => {
    for (const facing of FACINGS) {
      const s = soft(frameOf(JEN, "stand", facing), 40);
      const blade = s.owner.filter((o) => o === "blade" || o === "blade.small").length;
      const scabbard = s.owner.filter((o) => o.startsWith("sheath")).length;
      expect(scabbard, facing).toBeLessThan(blade);
    }
  });
});
