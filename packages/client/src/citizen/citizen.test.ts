import { readFileSync } from "node:fs";
import { DUTIES } from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { extent } from "./atlas.ts";
import { type Frame, frameOf, partsOf, workPoint } from "./figure.ts";
import {
  BLADE,
  CANVAS,
  CUTS,
  DYE_TONES,
  DYES,
  GRIP,
  HELMS,
  IRON,
  IRON_EDGE,
  LEATHER,
  type Look,
  lookOf,
  SHADOW,
} from "./look.ts";
import { isNear, project } from "./mesh.ts";
import { coloursOf, inkOf, inkWidth, isSmall, nearest, rgbOf } from "./paint.ts";
import {
  ANKLE_UP,
  allFrames,
  apart,
  BAR_LONG,
  bladeTip,
  CHART_TOP,
  DIAGONALS,
  DUTY_DRAWINGS,
  DUTY_POSES,
  type DutyPose,
  FACINGS,
  type Facing,
  facingsOf,
  GATHER_POSES,
  GRID,
  gripsOf,
  HAFT_LONG,
  HEEL_BACK,
  HILT_LONG,
  HURT_POSES,
  type HurtPose,
  type Limb,
  PICK_HALF,
  PICKUP,
  POSES,
  type Pose,
  pickHead,
  SCRAP_TALL,
  SCRAP_WIDE,
  SHEATH_LONG,
  SITE_DRAWINGS,
  type Skeleton,
  STAND_INS,
  scabbardOf,
  skeletonOf,
  TALL,
  TOE_OUT,
  type Tool,
  toolEnd,
  turn,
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
    // The hurt poses: hit in eight facings, fall, down and rise in four, kneel in four, each
    // also with the bundle. Gathering: six work drawings in four facings and the pickup in
    // eight, each also with the bundle.
    // The other nine duty posts: fifteen drawings in E and W.
    expect(frames).toHaveLength(
      POSES.length * FACINGS.length +
        WORK_POSES.length * WORK_FACINGS.length +
        2 * (8 + 4 * 4) +
        2 * (6 * 4 + 8) +
        DUTY_POSES.length * WORK_FACINGS.length,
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
    for (const pose of [...POSES, ...WORK_POSES, ...HURT_POSES, ...DUTY_POSES] as Pose[]) {
      for (const [facing, opposite] of Object.entries(MIRROR) as [Facing, Facing][]) {
        if (!facingsOf(pose).includes(facing) || !facingsOf(pose).includes(opposite)) continue;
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
    // Lying, the chest's forward points at the ground, so the turn is taken in the chest's own
    // plane: the head's forward with the chest's up taken out of it.
    const inChest = (v: V, up: V): V => norm(sub(v, mul(up, dot(v, up))));
    for (const [pose, facing] of allFrames()) {
      const sk = frameOf(JEN, pose, facing).skeleton;
      const lying = sk.chest.z[2] < 0.5;
      const [a, b] = lying
        ? [inChest(sk.head.y, sk.chest.z), inChest(sk.chest.y, sk.chest.z)]
        : [flat(sk.head.y), flat(sk.chest.y)];
      const turn = (Math.acos(Math.min(1, dot(a, b))) * 180) / Math.PI;
      expect(turn, `${pose} ${facing}`).toBeLessThanOrEqual(45);
    }
  });

  it("covers 8 to 30 per cent of the figure with the dye in every frame, for every cut (6 with the bundle or in the windup, hurt poses 4.5 to 35, gathering up to 35)", () => {
    for (const cut of CUTS) {
      for (const [pose, facing] of allFrames()) {
        const cells = [
          ...raster(frameOf({ helm: "dome", cut, dye: "amber" }, pose, facing)).values(),
        ];
        const share = cells.filter((c) => c.startsWith("dye:")).length / cells.length;
        // The bundle covers the back and the right arm is up on its strap, so carry may go to 6%.
        // In the windup both arms and the raised blade cross the chest, which hides most of the
        // cowl's front from S, so it may go to 6% too.
        // The hit has the left arm across the chest and the shoulders turned, like the windup, and
        // the fall and the rise bend the chest toward the viewer, which hides the cape's band from
        // SE: those may go to 6%, or 4.5% with the bundle. Lying face down, every cut keeps 8%.
        const turned = /^(carry-)?(hit|fall|rise)$/.test(pose);
        const carry = pose.startsWith("carry");
        const least = turned ? (carry ? 0.045 : 0.06) : carry || pose === "windup" ? 0.06 : 0.08;
        // Kneeling or fallen forward, a tabard's back panel fills most of the drawing from behind.
        // With the pick raised, nothing crosses a tabard's front panel from the front.
        const most = ([...HURT_POSES, ...GATHER_POSES] as readonly string[]).includes(pose)
          ? 0.35
          : 0.3;
        expect(share, `${cut} ${pose} ${facing}`).toBeGreaterThanOrEqual(least);
        expect(share, `${cut} ${pose} ${facing}`).toBeLessThanOrEqual(most);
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

/** The top of the helm's dome: the crown the brief's heights are given to. */
const crown = (pose: Pose): number => {
  const sk = skeletonOf(pose);
  return at(sk.head, [0, 0, 57])[2];
};

describe("citizen hurt frames (#758)", () => {
  it("draws every hurt pose in each of its facings, with and without the bundle", () => {
    const wanted: Record<string, readonly Facing[]> = {
      hit: FACINGS,
      fall: DIAGONALS,
      down: DIAGONALS,
      rise: DIAGONALS,
      kneel: GRID,
    };
    const frames = allFrames();
    for (const [bare, facings] of Object.entries(wanted)) {
      for (const pose of [bare, `carry-${bare}`] as HurtPose[]) {
        expect([...facingsOf(pose)], pose).toEqual([...facings]);
        for (const facing of FACINGS) {
          const has = frames.some(([p, f]) => p === pose && f === facing);
          expect(has, `${pose} ${facing}`).toBe(facings.includes(facing));
        }
        for (const facing of facings) {
          const frame = frameOf(JEN, pose, facing);
          // Every part built, shown in this facing or not: a sheet turned edge on draws nothing.
          const ids = new Set(partsOf(frame.skeleton, JEN).map((p) => p.id));
          const carry = pose.startsWith("carry-");
          // With the bundle on the back, the blade is in its scabbard; without, no bundle.
          expect(ids.has("bundle"), `${pose} ${facing} bundle`).toBe(carry);
          expect(ids.has("strap"), `${pose} ${facing} strap`).toBe(carry);
          if (carry) {
            expect(frame.skeleton.blade.held, `${pose} ${facing}`).toBe(false);
            expect(frame.skeleton.blade.loose, `${pose} ${facing}`).toBe(false);
            expect(ids.has("sheath.grip"), `${pose} ${facing} hilt in the scabbard`).toBe(true);
          }
        }
      }
    }
  });

  it("keeps the blade out of the scabbard where the brief has it, and off the ground in the hand", () => {
    for (const pose of ["hit", "rise"] as const) {
      const sk = skeletonOf(pose);
      expect(sk.blade.held, pose).toBe(true);
      // Held low but taking no weight: the point stays clear of the ground.
      expect(bladeTip(sk)[2], pose).toBeGreaterThanOrEqual(3);
      expect(sk.blade.guard[2], pose).toBeGreaterThan(10);
    }
    for (const pose of ["fall", "down"] as const) {
      const sk = skeletonOf(pose);
      expect(sk.blade.loose, pose).toBe(true);
      // Flat on the ground, along the facing in `down`.
      expect(Math.max(sk.blade.guard[2], bladeTip(sk)[2]), pose).toBeLessThan(7);
    }
    const down = skeletonOf("down");
    const along =
      (Math.acos(norm([down.blade.toward[0], down.blade.toward[1], 0])[1]) * 180) / Math.PI;
    expect(along).toBeLessThanOrEqual(30);
    expect(skeletonOf("kneel").blade.held).toBe(false);
    expect(skeletonOf("kneel").blade.loose).toBe(false);
  });

  it("stands the struck citizen back and lower on a bent right leg, crown no higher than 238", () => {
    const stand = skeletonOf("stand");
    const hit = skeletonOf("hit");
    const back = stand.pelvis.o[1] - hit.pelvis.o[1];
    const lower = stand.pelvis.o[2] - hit.pelvis.o[2];
    expect(back).toBeGreaterThanOrEqual(10);
    expect(back).toBeLessThanOrEqual(14);
    expect(lower).toBeGreaterThanOrEqual(8);
    expect(lower).toBeLessThanOrEqual(12);
    expect(crown("hit")).toBeLessThanOrEqual(238);
    // Chest thrown back 15 to 20 degrees.
    const back3 = (Math.asin(-hit.chest.y[2]) * 180) / Math.PI;
    expect(-back3).toBeGreaterThanOrEqual(15);
    expect(-back3).toBeLessThanOrEqual(20);
    // The left leg nearly straight, the right knee well bent.
    const bend = (leg: (typeof hit.legs)[number]): number =>
      (Math.acos(dot(norm(sub(leg.joint, leg.root)), norm(sub(leg.end, leg.joint)))) * 180) /
      Math.PI;
    expect(bend(hit.legs[0])).toBeLessThan(25);
    expect(bend(hit.legs[1])).toBeGreaterThan(40);
  });

  it("puts the crown where the brief has it in the fall, rise and kneel", () => {
    expect(crown("fall")).toBeGreaterThanOrEqual(120);
    expect(crown("fall")).toBeLessThanOrEqual(140);
    expect(crown("rise")).toBeGreaterThanOrEqual(150);
    expect(crown("rise")).toBeLessThanOrEqual(170);
    expect(crown("kneel")).toBeGreaterThanOrEqual(150);
    expect(crown("kneel")).toBeLessThanOrEqual(165);
  });

  it("plants the soles the poses stand on and rests the knees on the ground", () => {
    const sole = (pose: Pose, i: 0 | 1): [number, number] => {
      const foot = skeletonOf(pose).feet[i];
      return [
        at(foot.frame, [0, -HEEL_BACK + 3, -ANKLE_UP])[2],
        at(foot.frame, [0, TOE_OUT - 4, -ANKLE_UP])[2],
      ];
    };
    for (const [pose, i] of [
      ["hit", 0],
      ["hit", 1],
      ["rise", 0],
      ["kneel", 0],
    ] as const) {
      for (const z of sole(pose, i)) expect(z, `${pose} ${i}`).toBeCloseTo(0, 0);
    }
    // Knees down: both in the fall, the right in the rise and the kneel.
    for (const [pose, i] of [
      ["fall", 0],
      ["fall", 1],
      ["rise", 1],
      ["kneel", 1],
    ] as const) {
      const knee = skeletonOf(pose).legs[i].joint[2];
      expect(knee, `${pose} ${i}`).toBeLessThan(16);
    }
    // In the fall and the rise a fist is on the ground beside the knees or the boot.
    expect(skeletonOf("fall").fists[0].at[2]).toBeLessThan(13);
    expect(skeletonOf("rise").fists[0].at[2]).toBeLessThan(13);
    expect(skeletonOf("carry-rise").fists[1].at[2]).toBeLessThan(13);
  });

  it("lays the downed body flat with the belt over the ground anchor", () => {
    for (const pose of ["down", "carry-down"] as const) {
      const sk = skeletonOf(pose);
      // Chest and hips on the ground, the crown along the facing.
      expect(sk.pelvis.o[2], pose).toBeLessThan(25);
      expect(sk.chest.o[2], pose).toBeLessThan(25);
      expect(sk.head.z[1], pose).toBeGreaterThan(0.9);
      const belt = at(sk.pelvis, [0, 0, 20]);
      expect(Math.hypot(belt[0], belt[1]), pose).toBeLessThan(6);
      // Nothing of the body more than 60 off the ground, in any cut; the helm and the bundle aside.
      for (const cut of CUTS) {
        for (const part of partsOf(sk, { ...JEN, cut })) {
          if (part.id.startsWith("helm") || part.id.startsWith("bundle")) continue;
          for (const v of part.mesh.verts)
            expect(v[2], `${pose} ${cut} ${part.id}`).toBeLessThanOrEqual(60);
        }
      }
    }
  });

  it("shows no part of the helm's opening on a body down, from any of its facings", () => {
    for (const helm of HELMS) {
      for (const facing of DIAGONALS) {
        const frame = frameOf({ ...JEN, helm }, "down", facing);
        const sk = frame.skeleton;
        for (const part of partsOf(sk, { ...JEN, helm })) {
          if (part.id !== "helm.slot" && part.id !== "helm.warm") continue;
          // Only the thinnest slivers at the rim may turn toward the viewer.
          let area = 0;
          part.mesh.faces.forEach((f, i) => {
            if (!isNear(part.mesh, i)) return;
            const pts = f.map((k) => project(part.mesh.verts[k] as V));
            let s = 0;
            for (let j = 0; j < pts.length; j++) {
              const p = pts[j] as [number, number];
              const q = pts[(j + 1) % pts.length] as [number, number];
              s += p[0] * q[1] - q[0] * p[1];
            }
            area += Math.abs(s) / 2;
          });
          const most = part.id === "helm.warm" ? 0 : 3;
          expect(area, `${helm} ${facing} ${part.id}`).toBeLessThanOrEqual(most);
        }
      }
    }
  });

  it("kneels with the fists forward and down, and lands the hands on a body down from every side", () => {
    for (const pose of ["kneel", "carry-kneel"] as const) {
      const sk = skeletonOf(pose);
      for (const fist of sk.fists) {
        const ahead = fist.at[1] - sk.pelvis.o[1];
        expect(ahead, `${pose} ${fist.side}`).toBeGreaterThanOrEqual(70);
        expect(ahead, `${pose} ${fist.side}`).toBeLessThanOrEqual(85);
        expect(fist.at[2], `${pose} ${fist.side}`).toBeGreaterThanOrEqual(30);
        expect(fist.at[2], `${pose} ${fist.side}`).toBeLessThanOrEqual(45);
      }
      const apart = Math.abs(sk.fists[0].at[0] - sk.fists[1].at[0]);
      expect(apart).toBeGreaterThanOrEqual(30);
      expect(apart).toBeLessThanOrEqual(50);
      for (const facing of GRID) {
        const frame = frameOf(JEN, pose, facing);
        const [l, r] = frame.skeleton.fists.map((f) => project(f.at)) as [
          [number, number],
          [number, number],
        ];
        expect(frame.hand).toEqual([(l[0] + r[0]) / 2, (l[1] + r[1]) / 2]);
      }
    }
    expect(frameOf(JEN, "stand", "S").hand).toBeNull();
    // A helper stands at the near edge of a tile beside the body, facing it. With the 90-unit
    // tile of the sheet's aid page, the hands meet the trunk within its half-width (26) of its
    // middle line, from each of the four sides and for each way the body lies.
    const off = (p: readonly [number, number], a: V, b: V): number => {
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const t = Math.max(
        0,
        Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)),
      );
      return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
    };
    const sides: [Facing, number, number][] = [
      ["S", 0, 45],
      ["W", 45, 0],
      ["N", 0, -45],
      ["E", -45, 0],
    ];
    for (const lying of DIAGONALS) {
      const body = turn(skeletonOf("down", lying), lying);
      const spine: [V, V] = [body.pelvis.o, at(body.chest, [0, 0, 50])];
      for (const [facing, x, y] of sides) {
        const helper = turn(skeletonOf("kneel", facing), facing);
        const [l, r] = helper.fists;
        const hand = [(l.at[0] + r.at[0]) / 2 + x, (l.at[1] + r.at[1]) / 2 + y] as const;
        expect(off(hand, ...spine), `${lying} ${facing}`).toBeLessThanOrEqual(26);
      }
    }
  });

  it("puts no part of a hurt frame below the ground", () => {
    for (const pose of HURT_POSES) {
      for (const facing of facingsOf(pose)) {
        const sk = skeletonOf(pose, facing);
        for (const helm of HELMS) {
          for (const cut of CUTS) {
            for (const part of partsOf(sk, { ...JEN, helm, cut })) {
              const lowest = Math.min(...part.mesh.verts.map((v) => v[2]));
              expect(lowest, `${pose} ${facing} ${helm} ${cut} ${part.id}`).toBeGreaterThanOrEqual(
                -0.5,
              );
            }
          }
        }
      }
    }
  });
});

/** The chest's lean from upright, forward positive, in degrees. */
const lean = (b: { y: V }): number => (Math.asin(-b.y[2]) * 180) / Math.PI;
/** How far a point is from a segment. */
const offSegment = (p: V, a: V, b: V): number => {
  const d = sub(b, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), d) / dot(d, d)));
  return len(sub(p, add(a, mul(d, t))));
};
const WORK_DRAWINGS = GATHER_POSES.filter((p) => !p.endsWith("take"));
const crownOf = (pose: Pose, facing?: Facing): number =>
  at(skeletonOf(pose, facing).head, [0, 0, 57])[2];

describe("citizen gathering and the pickup (#772)", () => {
  it("maps work at every kind of site and the pickup to drawings with a frame in each of their facings, with and without the bundle", () => {
    const frames = allFrames();
    const has = (pose: Pose, facing: Facing): boolean =>
      frames.some(([p, f]) => p === pose && f === facing);
    const wanted: [Pose, readonly Facing[]][] = [
      ...Object.values(SITE_DRAWINGS).flatMap((pair) =>
        pair.map((pose): [Pose, readonly Facing[]] => [pose, GRID]),
      ),
      [PICKUP, FACINGS],
    ];
    expect(Object.keys(SITE_DRAWINGS).sort()).toEqual(["chest", "pile", "seam"]);
    expect(wanted).toHaveLength(7);
    for (const [pose, facings] of wanted) {
      for (const drawn of [pose, `carry-${pose}` as Pose]) {
        expect([...facingsOf(drawn)], drawn).toEqual([...facings]);
        for (const facing of FACINGS)
          expect(has(drawn, facing), `${drawn} ${facing}`).toBe(facings.includes(facing));
        for (const facing of facings) {
          const sk = frameOf(JEN, drawn, facing).skeleton;
          const ids = new Set(partsOf(sk, JEN).map((p) => p.id));
          const carry = drawn.startsWith("carry-");
          expect(ids.has("bundle"), `${drawn} ${facing} bundle`).toBe(carry);
          expect(ids.has("strap"), `${drawn} ${facing} strap`).toBe(carry);
          // The blade is in the right hand only in the pickup without the bundle.
          expect(sk.blade.held, `${drawn} ${facing} blade`).toBe(drawn === "take");
          expect(sk.blade.loose).toBe(false);
        }
      }
    }
  });

  it("keeps both fists on the tool in the seam and chest drawings, the right one nearer the working end", () => {
    for (const pose of WORK_DRAWINGS.filter((p) => !p.includes("pile"))) {
      for (const facing of GRID) {
        const sk = frameOf(JEN, pose, facing).skeleton;
        const tool = sk.tool;
        if (!tool) throw new Error(`${pose} has no tool`);
        const long = tool.kind === "pick" ? HAFT_LONG : BAR_LONG;
        const end = add(tool.at, mul(tool.toward, long));
        const [left, right] = sk.fists;
        expect(offSegment(left.at, tool.at, end), `${pose} ${facing} left`).toBeLessThan(3);
        expect(offSegment(right.at, tool.at, end), `${pose} ${facing} right`).toBeLessThan(3);
        expect(dot(sub(right.at, left.at), tool.toward), `${pose} ${facing}`).toBeGreaterThan(5);
      }
    }
    // The plate is held at its two ends, in both hands.
    for (const pose of ["pile-b", "carry-pile-b"] as const) {
      for (const facing of GRID) {
        const sk = frameOf(JEN, pose, facing).skeleton;
        const tool = sk.tool;
        if (!tool) throw new Error(`${pose} has no plate`);
        for (const fist of sk.fists) {
          const across = dot(sub(fist.at, tool.at), tool.toward) * (fist.side === "L" ? -1 : 1);
          expect(across, `${pose} ${facing} ${fist.side}`).toBeGreaterThan(SCRAP_WIDE / 2 - 7);
          expect(len(sub(fist.at, gripsOf(tool)[fist.side])), `${pose} ${facing}`).toBeLessThan(3);
        }
      }
    }
  });

  it("puts the work anchor on the pick's point, between the fists at the heap and on the bar's tip, the same in both drawings of a pair", () => {
    for (const carry of ["", "carry-"]) {
      for (const facing of GRID) {
        const anchor = (pose: string): V => {
          const p = workPoint(`${carry}${pose}` as Pose, facing);
          if (!p) throw new Error(`no anchor on ${pose}`);
          return p;
        };
        const seam = turn(skeletonOf(`${carry}seam-b` as Pose, facing), facing);
        expect(apart(anchor("seam-b"), toolEnd(seam.tool as Tool) as V)).toBeLessThan(0.01);
        const pile = turn(skeletonOf(`${carry}pile-a` as Pose, facing), facing);
        const between = mul(add(pile.fists[0].at, pile.fists[1].at), 0.5);
        expect(apart(anchor("pile-a"), between)).toBeLessThan(0.01);
        // The chest's tip stays under the lid as the bar comes down: within 2 units in both.
        for (const pose of ["chest-a", "chest-b"]) {
          const sk = turn(skeletonOf(`${carry}${pose}` as Pose, facing), facing);
          expect(apart(anchor(pose), toolEnd(sk.tool as Tool) as V), pose).toBeLessThanOrEqual(2);
        }
        for (const site of ["seam", "pile", "chest"]) {
          const a = frameOf(JEN, `${carry}${site}-a` as Pose, facing).work;
          const b = frameOf(JEN, `${carry}${site}-b` as Pose, facing).work;
          expect(a, `${site} ${facing}`).not.toBeNull();
          expect(a).toEqual(b);
          expect(a).toEqual(project(anchor(`${site}-a`)));
        }
      }
    }
    expect(frameOf(JEN, "take", "E").work).toBeNull();
    expect(frameOf(JEN, "stand", "E").work).toBeNull();
  });

  it("raises the pick over the helm and strikes it low ahead, as the brief measures them", () => {
    const a = skeletonOf("seam-a");
    const b = skeletonOf("seam-b");
    const pickA = a.tool as Tool;
    const pickB = b.tool as Tool;
    // Raised: chest back 8 to 12 degrees, the right fist above the crown, the head over the helm.
    expect(-lean(a.chest)).toBeGreaterThanOrEqual(8);
    expect(-lean(a.chest)).toBeLessThanOrEqual(12);
    expect(a.fists[1].at[2]).toBeGreaterThan(crownOf("seam-a"));
    const helmTop = at(a.head, [0, 0, 57]);
    const head = pickHead(pickA);
    expect(head[1]).toBeLessThan(helmTop[1]);
    const clear = Math.min(
      ...[-1, -0.5, 0, 0.5, 1].map((s) => apart(add(head, mul(pickA.up, s * PICK_HALF)), a.head.o)),
    );
    // The helm's widest radius is 27.5, its crown 57 above the head's origin.
    expect(clear - 57).toBeGreaterThanOrEqual(10);
    // Struck: feet where they were, hips 10 to 15 lower, chest forward 30 to 38 degrees.
    for (const i of [0, 1] as const)
      expect(apart(a.feet[i].frame.o, b.feet[i].frame.o)).toBeLessThan(0.01);
    const lower = a.pelvis.o[2] - b.pelvis.o[2];
    expect(lower).toBeGreaterThanOrEqual(10);
    expect(lower).toBeLessThanOrEqual(15);
    expect(lean(b.chest)).toBeGreaterThanOrEqual(30);
    expect(lean(b.chest)).toBeLessThanOrEqual(38);
    expect(b.fists[0].at[2]).toBeGreaterThanOrEqual(100);
    expect(b.fists[0].at[2]).toBeLessThanOrEqual(120);
    expect((Math.asin(-pickB.toward[2]) * 180) / Math.PI).toBeGreaterThan(45);
    const point = toolEnd(pickB) as V;
    expect(point[1] - b.pelvis.o[1]).toBeGreaterThanOrEqual(95);
    expect(point[1] - b.pelvis.o[1]).toBeLessThanOrEqual(120);
    expect(point[2]).toBeGreaterThanOrEqual(35);
    expect(point[2]).toBeLessThanOrEqual(60);
    // The rear leg stays bent, so it isn't the strike's straight pushing leg.
    const bend = (leg: Limb): number =>
      (Math.acos(dot(norm(sub(leg.joint, leg.root)), norm(sub(leg.end, leg.joint)))) * 180) /
      Math.PI;
    expect(bend(b.legs[1])).toBeGreaterThan(40);
  });

  it("stoops to the heap and hauls the plate up to the chest", () => {
    const stand = skeletonOf("stand");
    const a = skeletonOf("pile-a");
    // A stoop (#796): hips 20 to 30 lower than standing, chest forward 70 to 80 degrees.
    const lower = stand.pelvis.o[2] - a.pelvis.o[2];
    expect(lower).toBeGreaterThanOrEqual(20);
    expect(lower).toBeLessThanOrEqual(30);
    expect(lean(a.chest)).toBeGreaterThanOrEqual(70);
    expect(lean(a.chest)).toBeLessThanOrEqual(80);
    expect(crownOf("pile-a")).toBeGreaterThanOrEqual(150);
    expect(crownOf("pile-a")).toBeLessThanOrEqual(175);
    for (const fist of a.fists) {
      expect(fist.at[1] - a.pelvis.o[1], fist.side).toBeGreaterThanOrEqual(60);
      expect(fist.at[1] - a.pelvis.o[1], fist.side).toBeLessThanOrEqual(80);
      expect(fist.at[2], fist.side).toBeGreaterThanOrEqual(30);
      expect(fist.at[2], fist.side).toBeLessThanOrEqual(50);
    }
    const width = Math.abs(a.fists[0].at[0] - a.fists[1].at[0]);
    expect(width).toBeGreaterThanOrEqual(30);
    expect(width).toBeLessThanOrEqual(50);
    const b = skeletonOf("pile-b");
    expect(stand.pelvis.o[2] - b.pelvis.o[2]).toBeLessThanOrEqual(10);
    expect(-lean(b.chest)).toBeGreaterThanOrEqual(5);
    expect(-lean(b.chest)).toBeLessThanOrEqual(10);
    const belt = at(b.pelvis, [0, 0, 20])[2];
    const collar = at(b.chest, [0, 0, 58])[2];
    for (const fist of b.fists) {
      expect(fist.at[1] - b.chest.o[1], fist.side).toBeGreaterThanOrEqual(35);
      expect(fist.at[1] - b.chest.o[1], fist.side).toBeLessThanOrEqual(50);
      expect(fist.at[2], fist.side).toBeGreaterThan(belt);
      expect(fist.at[2], fist.side).toBeLessThan(collar);
    }
    // From either side the plate is turned 45 degrees to face the viewer, which brings its far
    // end, and the fist on it, a little further out.
    for (const facing of ["E", "W"] as const) {
      const side = skeletonOf("pile-b", facing);
      for (const fist of side.fists) {
        const where = `${facing} ${fist.side}`;
        expect(fist.at[1] - side.chest.o[1], where).toBeGreaterThanOrEqual(35);
        expect(fist.at[1] - side.chest.o[1], where).toBeLessThanOrEqual(60);
        expect(fist.at[2], where).toBeGreaterThan(at(side.pelvis, [0, 0, 20])[2]);
        expect(fist.at[2], where).toBeLessThan(at(side.chest, [0, 0, 58])[2]);
      }
    }
  });

  it("shows 5 by 3 px or more of the plate clear of the body at 40 px, in E, S and W", () => {
    // The cut changes the outline beside the plate; the helm is well above it.
    for (const cut of CUTS) {
      for (const pose of ["pile-b", "carry-pile-b"] as const) {
        for (const facing of ["E", "S", "W"] as const) {
          const frame = frameOf({ ...JEN, cut }, pose, facing);
          const body = blackMask({
            ...frame,
            parts: frame.parts.filter((p) => p.id !== "tool.plate"),
          });
          // The plate is iron like the armour, so only what lies off the body's outline reads.
          const s = soft(frame, 40);
          const xs: number[] = [];
          const ys: number[] = [];
          for (let i = 0; i < s.w * s.h; i++) {
            if (s.owner[i] !== "tool.plate") continue;
            const [x, y] = [(i % s.w) - s.ax, Math.floor(i / s.w) - s.ay];
            if (body.has(`${x},${y}`)) continue;
            xs.push(x);
            ys.push(y);
          }
          const where = `${cut} ${pose} ${facing}`;
          const wide = Math.max(...xs) - Math.min(...xs) + 1;
          const tall = Math.max(...ys) - Math.min(...ys) + 1;
          expect(xs.length, where).toBeGreaterThanOrEqual(15);
          expect(Math.max(wide, tall), where).toBeGreaterThanOrEqual(5);
          expect(Math.min(wide, tall), where).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it("keeps the stoop's flat-black outline well apart from the kneel's at 40 px, facing E and W", () => {
    // Pixels in one outline and not the other, at the best of a few small shifts of one over
    // the other. The squat the stoop replaced scored 187 and 180 against the kneel.
    const shifted = (m: Set<string>, dx: number, dy: number): Set<string> =>
      new Set(
        [...m].map((key) => {
          const [x, y] = key.split(",").map(Number) as [number, number];
          return `${x + dx},${y + dy}`;
        }),
      );
    for (const facing of ["E", "W"] as const) {
      for (const carry of ["", "carry-"]) {
        const stoop = blackMask(frameOf(JEN, `${carry}pile-a` as Pose, facing));
        const kneel = blackMask(frameOf(JEN, `${carry}kneel` as Pose, facing));
        let least = Number.POSITIVE_INFINITY;
        for (let dx = -4; dx <= 4; dx++) {
          for (let dy = -4; dy <= 4; dy++) {
            const k = shifted(kneel, dx, dy);
            const apart =
              [...stoop].filter((key) => !k.has(key)).length +
              [...k].filter((key) => !stoop.has(key)).length;
            least = Math.min(least, apart);
          }
        }
        expect(least, `${carry}pile-a ${facing}`).toBeGreaterThanOrEqual(220);
      }
    }
  });

  it("sets the bar under the lid standing, then heaves it down about its tip", () => {
    const a = skeletonOf("chest-a");
    const b = skeletonOf("chest-b");
    const barA = a.tool as Tool;
    const barB = b.tool as Tool;
    for (const fist of a.fists) {
      expect(fist.at[2], fist.side).toBeGreaterThanOrEqual(150);
      expect(fist.at[2], fist.side).toBeLessThanOrEqual(165);
      expect(fist.at[1] - a.pelvis.o[1], fist.side).toBeGreaterThanOrEqual(35);
      expect(fist.at[1] - a.pelvis.o[1], fist.side).toBeLessThanOrEqual(45);
    }
    const tip = toolEnd(barA) as V;
    expect(tip[2]).toBeGreaterThanOrEqual(60);
    expect(tip[2]).toBeLessThanOrEqual(75);
    expect(tip[1] - a.pelvis.o[1]).toBeGreaterThanOrEqual(105);
    expect(tip[1] - a.pelvis.o[1]).toBeLessThanOrEqual(120);
    const rise = (t: Tool): number => (Math.asin(-t.toward[2]) * 180) / Math.PI;
    expect(Math.abs(rise(barA) - 50)).toBeLessThanOrEqual(5);
    expect(apart(toolEnd(barB) as V, tip)).toBeLessThanOrEqual(2);
    expect(rise(barB)).toBeLessThanOrEqual(20);
    for (const fist of b.fists) {
      expect(fist.at[2], fist.side).toBeGreaterThanOrEqual(85);
      expect(fist.at[2], fist.side).toBeLessThanOrEqual(100);
      // About over where the hips were.
      expect(Math.abs(fist.at[1] - a.pelvis.o[1]), fist.side).toBeLessThanOrEqual(12);
    }
    const back = a.pelvis.o[1] - b.pelvis.o[1];
    const lower = a.pelvis.o[2] - b.pelvis.o[2];
    expect(back).toBeGreaterThanOrEqual(20);
    expect(back).toBeLessThanOrEqual(30);
    expect(lower).toBeGreaterThanOrEqual(15);
    expect(lower).toBeLessThanOrEqual(20);
    expect(lean(b.chest)).toBeGreaterThanOrEqual(30);
    expect(lean(b.chest)).toBeLessThanOrEqual(35);
    expect(Math.abs(lean(a.chest))).toBeLessThanOrEqual(5);
  });

  it("dips to the pickup with the left arm straight to the drop, the crown well above the heap's", () => {
    const stand = skeletonOf("stand");
    for (const pose of ["take", "carry-take"] as const) {
      const sk = skeletonOf(pose);
      const lower = stand.pelvis.o[2] - sk.pelvis.o[2];
      expect(lower, pose).toBeGreaterThanOrEqual(30);
      expect(lower, pose).toBeLessThanOrEqual(40);
      expect(lean(sk.chest), pose).toBeGreaterThanOrEqual(35);
      expect(lean(sk.chest), pose).toBeLessThanOrEqual(45);
      expect(lean(sk.chest) - lean(sk.head), pose).toBeCloseTo(15, 0);
      expect(crownOf(pose), pose).toBeGreaterThanOrEqual(175);
      expect(crownOf(pose), pose).toBeLessThanOrEqual(195);
      expect(crownOf(pose) - crownOf("pile-a"), pose).toBeGreaterThanOrEqual(20);
      const [left] = sk.fists;
      expect(left.at[1] - sk.pelvis.o[1], pose).toBeGreaterThanOrEqual(60);
      expect(left.at[1] - sk.pelvis.o[1], pose).toBeLessThanOrEqual(80);
      expect(left.at[2], pose).toBeGreaterThanOrEqual(40);
      expect(left.at[2], pose).toBeLessThanOrEqual(60);
      const arm = sk.arms[0];
      const bend =
        (Math.acos(dot(norm(sub(arm.joint, arm.root)), norm(sub(arm.end, arm.joint)))) * 180) /
        Math.PI;
      expect(bend, pose).toBeLessThan(10);
    }
    // The blade stays shouldered, point up, and takes no weight.
    const take = skeletonOf("take");
    expect(take.blade.held).toBe(true);
    expect(bladeTip(take)[2]).toBeGreaterThan(take.blade.guard[2]);
    // With the bundle, the right hand is on the strap at the right shoulder.
    const carry = skeletonOf("carry-take");
    const shoulder = carry.arms[1].root;
    expect(apart(carry.fists[1].at, shoulder)).toBeLessThan(45);
    for (const facing of FACINGS) {
      const frame = frameOf(JEN, "take", facing);
      expect(frame.hand).toEqual(project(frame.skeleton.fists[0].at));
    }
  });

  it("plants the boots, keeps every knee off the ground and nothing below it, in every frame", () => {
    for (const pose of GATHER_POSES) {
      for (const facing of facingsOf(pose)) {
        const sk = skeletonOf(pose, facing);
        for (const foot of sk.feet) {
          const heel = at(foot.frame, [0, -HEEL_BACK + 3, -ANKLE_UP])[2];
          const toe = at(foot.frame, [0, TOE_OUT - 4, -ANKLE_UP])[2];
          expect(Math.min(heel, toe), `${pose} ${facing} ${foot.side}`).toBeCloseTo(0, 0);
        }
        for (const leg of sk.legs)
          expect(leg.joint[2], `${pose} ${facing} ${leg.side} knee`).toBeGreaterThan(18);
        for (const helm of HELMS) {
          for (const cut of CUTS) {
            for (const part of partsOf(sk, { ...JEN, helm, cut })) {
              const lowest = Math.min(...part.mesh.verts.map((v) => v[2]));
              expect(lowest, `${pose} ${facing} ${helm} ${cut} ${part.id}`).toBeGreaterThanOrEqual(
                -0.5,
              );
            }
          }
        }
      }
    }
    // Flat boots where the brief has them, both heels down in the heave.
    for (const pose of ["seam-a", "seam-b", "pile-a", "chest-a", "chest-b"] as const) {
      for (const foot of skeletonOf(pose).feet) {
        const heel = at(foot.frame, [0, -HEEL_BACK + 3, -ANKLE_UP])[2];
        const toe = at(foot.frame, [0, TOE_OUT - 4, -ANKLE_UP])[2];
        expect(Math.max(heel, toe), `${pose} ${foot.side}`).toBeLessThan(0.5);
      }
    }
  });

  it("draws the tools in the iron and the grip only, 2 px or more across at 40 px", () => {
    for (const pose of WORK_DRAWINGS) {
      for (const facing of GRID) {
        const frame = frameOf(JEN, pose, facing);
        const parts = frame.parts.filter((p) => p.id.startsWith("tool."));
        // Hands in the heap hold nothing.
        expect(parts.length > 0, `${pose} ${facing}`).toBe(!pose.endsWith("pile-a"));
        for (const part of parts)
          expect([IRON, GRIP], `${pose} ${facing} ${part.id}`).toContain(part.tones);
      }
    }
    // The haft and the bar drawn at landing size: their width with a 1 px outline.
    for (const [pose, id, long] of [
      ["seam-a", "tool.haft.small", HAFT_LONG],
      ["chest-a", "tool.bar.small", BAR_LONG],
    ] as const) {
      const sk = skeletonOf(pose);
      const tool = sk.tool as Tool;
      const part = partsOf(sk, JEN).find((p) => p.id === id);
      if (!part) throw new Error(`${pose} has no ${id}`);
      const end = add(tool.at, mul(tool.toward, long));
      const radius = Math.max(...part.mesh.verts.map((v) => offSegment(v, tool.at, end)));
      expect(radius * 2 * (40 / TALL) + inkWidth(40), id).toBeGreaterThanOrEqual(2);
    }
    // The pick's head is 6 px across or more at 40 px, the plate 5 by 3.
    expect(PICK_HALF * 2 * (40 / TALL)).toBeGreaterThanOrEqual(6);
    expect(SCRAP_WIDE * (40 / TALL)).toBeGreaterThanOrEqual(5);
    expect(SCRAP_TALL * (40 / TALL)).toBeGreaterThanOrEqual(3);
  });

  it("moves the working end or the hands 6 px or more at 40 px between the two drawings of a pair", () => {
    const k = 40 / TALL;
    const ends = (pose: Pose, facing: Facing): [number, number][] => {
      const sk = frameOf(JEN, pose, facing).skeleton;
      const end = sk.tool ? toolEnd(sk.tool) : null;
      return [...(end ? [end] : []), ...sk.fists.map((f) => f.at)].map((p) => project(p));
    };
    for (const carry of ["", "carry-"]) {
      for (const site of ["seam", "pile", "chest"]) {
        for (const facing of GRID) {
          const a = ends(`${carry}${site}-a` as Pose, facing);
          const b = ends(`${carry}${site}-b` as Pose, facing);
          // Fist by fist (the last two points of each), and the working end where both have one.
          const shifts = [1, 2, ...(a.length === 3 && b.length === 3 ? [3] : [])].map((i) => {
            const p = a[a.length - i] as [number, number];
            const q = b[b.length - i] as [number, number];
            return Math.hypot(p[0] - q[0], p[1] - q[1]) * k;
          });
          const moved = Math.max(...shifts);
          expect(moved, `${carry}${site} ${facing}`).toBeGreaterThanOrEqual(6);
        }
      }
    }
  });

  it("shows the working end beside the body in every work frame, from behind too", () => {
    // A point just inside the working end (the pick's point, the bar's tip, the plate's middle,
    // or the left fist at the heap) is painted by the tool or a fist.
    for (const pose of WORK_DRAWINGS) {
      for (const facing of GRID) {
        const frame = frameOf(JEN, pose, facing);
        const sk = frame.skeleton;
        const tool = sk.tool;
        const target = !tool
          ? sk.fists[0].at
          : tool.kind === "pick"
            ? // On the head's middle line, which bows back toward the haft (toolParts).
              add(add(pickHead(tool), mul(tool.up, 0.7 * PICK_HALF)), mul(tool.toward, -6 * 0.49))
            : tool.kind === "bar"
              ? add(tool.at, mul(tool.toward, BAR_LONG - 5))
              : tool.at;
        const [x, y] = project(target);
        let owner = "";
        for (const part of frame.parts)
          for (const poly of part.polys) if (inside(poly.pts, x, y)) owner = part.id;
        expect(owner, `${pose} ${facing}`).toMatch(/^(tool\.|fist\.)/);
      }
    }
  });
});

/** A duty drawing's two drawings, or its one. */
const PAIRS: readonly (readonly [DutyPose, DutyPose])[] = (
  ["engine", "forge", "bellows", "bench", "crane", "galley"] as const
).map((post) => [`${post}-a`, `${post}-b`] as [DutyPose, DutyPose]);
/** The hips' height of a skeleton above the ground. */
const hips = (sk: Skeleton): number => sk.pelvis.o[2];
const armBend = (arm: Limb): number =>
  (Math.acos(dot(norm(sub(arm.joint, arm.root)), norm(sub(arm.end, arm.joint)))) * 180) / Math.PI;

describe("citizen duty posts (#771)", () => {
  it("maps every duty in the sim to drawings with a frame in E and W, a gun's two seats to traverse and lever", () => {
    const frames = allFrames();
    const has = (pose: Pose, facing: Facing): boolean =>
      frames.some(([p, f]) => p === pose && f === facing);
    expect(Object.keys(DUTY_DRAWINGS).sort()).toEqual([...DUTIES].sort());
    const used = new Set<Pose>();
    for (const duty of DUTIES) {
      const seats = DUTY_DRAWINGS[duty];
      expect(seats.length, duty).toBeGreaterThan(0);
      for (const seat of seats) {
        expect(seat.length, duty).toBeGreaterThan(0);
        for (const pose of seat) {
          used.add(pose);
          // Side-on only: nobody works facing the viewer or with their back to them.
          expect([...facingsOf(pose)], `${duty} ${pose}`).toEqual([...WORK_FACINGS]);
          for (const facing of FACINGS)
            expect(has(pose, facing), `${duty} ${pose} ${facing}`).toBe(
              (WORK_FACINGS as readonly string[]).includes(facing),
            );
        }
      }
    }
    expect(DUTY_DRAWINGS.aft_gun).toEqual([["traverse"], ["lever"]]);
    expect(DUTY_DRAWINGS.fore_gun).toEqual([["traverse"], ["lever"]]);
    expect(DUTY_DRAWINGS.wheel).toEqual([["wheel"]]);
    // Every new drawing belongs to a duty, and a post with a stroke has its two drawings in order.
    for (const pose of DUTY_POSES) expect(used.has(pose), pose).toBe(true);
    for (const [a, b] of PAIRS) expect(DUTY_DRAWINGS[a.slice(0, -2) as "engine"]).toEqual([[a, b]]);
  });

  it("keeps both hands on the work: fists within 3 units of the tool, handle or bundle they hold", () => {
    for (const pose of DUTY_POSES) {
      for (const facing of WORK_FACINGS) {
        const sk = skeletonOf(pose, facing);
        const [left, right] = sk.fists;
        const where = `${pose} ${facing}`;
        expect(sk.blade.held, where).toBe(false);
        expect(sk.blade.loose, where).toBe(false);
        if (sk.tool) {
          const grips = gripsOf(sk.tool);
          expect(apart(right.at, grips.R), `${where} right`).toBeLessThan(3);
          // Two-handed: the rod and the bundle. Otherwise the left is on the piece, the bench,
          // or the belt (the galley's free hand).
          if (sk.tool.kind === "rod" || sk.tool.kind === "load")
            expect(apart(left.at, grips.L), `${where} left`).toBeLessThan(3);
        }
        if (sk.piece) expect(apart(left.at, gripsOf(sk.piece).L), where).toBeLessThan(3);
        // Hands on a handle or a rim: on one of the stand-in's bars.
        const bars = STAND_INS[pose].flatMap((s) =>
          s.kind === "bar" ? [[s.from, s.to] as const] : [],
        );
        const onBar = (p: V): number => Math.min(...bars.map(([a, b]) => offSegment(p, a, b)));
        if (pose.startsWith("bellows") || pose.startsWith("crane")) {
          expect(onBar(left.at), `${where} left`).toBeLessThan(3);
          expect(onBar(right.at), `${where} right`).toBeLessThan(3);
        }
        if (pose === "lookout") expect(onBar(left.at), where).toBeLessThan(3);
      }
    }
    // Flat hands on the bench top and the chart table, the right fist on the chart.
    expect(skeletonOf("bench-a").fists[0].at[2] - 105).toBeCloseTo(5, 0);
    expect(skeletonOf("bench-a").open).toEqual(["L"]);
    const chart = skeletonOf("chart");
    expect(chart.fists[0].at[2] - CHART_TOP).toBeCloseTo(5, 0);
    expect(chart.fists[1].at[2] - CHART_TOP).toBeCloseTo(10, 0);
    expect(chart.open).toEqual(["L"]);
    expect(skeletonOf("lookout").open).toEqual(["R"]);
  });

  it("records one work anchor for both drawings of a pair, over feet that stay put", () => {
    for (const facing of WORK_FACINGS) {
      for (const pose of DUTY_POSES) {
        const frame = frameOf(JEN, pose, facing);
        const p = workPoint(pose, facing);
        if (!p) throw new Error(`${pose} has no anchor`);
        expect(frame.work, `${pose} ${facing}`).toEqual(project(p));
      }
      for (const [a, b] of PAIRS) {
        expect(frameOf(JEN, a, facing).work, `${a} ${facing}`).toEqual(
          frameOf(JEN, b, facing).work,
        );
        const [sa, sb] = [skeletonOf(a, facing), skeletonOf(b, facing)];
        for (const i of [0, 1] as const)
          expect(apart(sa.feet[i].frame.o, sb.feet[i].frame.o), `${a} ${i}`).toBeLessThan(0.01);
      }
    }
    // The points the brief names: the rod's tip and the hammer's face in -b, the pot's middle, the
    // right fist on the chart, the bundle's base on the deck.
    expect(
      apart(
        workPoint("engine-a", "E") as V,
        toolEnd(frameOf(JEN, "engine-b", "E").skeleton.tool as Tool) as V,
      ),
    ).toBeLessThan(0.01);
    expect(
      apart(
        workPoint("forge-a", "W") as V,
        toolEnd(frameOf(JEN, "forge-b", "W").skeleton.tool as Tool) as V,
      ),
    ).toBeLessThan(0.01);
    expect(
      apart(workPoint("chart", "E") as V, frameOf(JEN, "chart", "E").skeleton.fists[1].at),
    ).toBeLessThan(0.5);
    expect(skeletonOf("hold").anchor?.[2]).toBe(0);
    expect(skeletonOf("galley-a").anchor?.[2]).toBe(110);
    expect(frameOf(JEN, "wheel", "E").work).toBeNull();
  });

  it("moves the hands or the tool's end 6 px or more at 65 px between the two drawings of a pair", () => {
    const k = 65 / TALL;
    for (const [a, b] of PAIRS) {
      for (const facing of WORK_FACINGS) {
        const points = (pose: Pose): V[] => {
          const sk = frameOf(JEN, pose, facing).skeleton;
          const end = sk.tool ? toolEnd(sk.tool) : null;
          return [...sk.fists.map((f) => f.at), ...(end ? [end] : [])];
        };
        const [pa, pb] = [points(a), points(b)];
        const moved = Math.max(
          ...pa.map((p, i) => {
            const [x0, y0] = project(p);
            const [x1, y1] = project(pb[i] as V);
            return Math.hypot(x1 - x0, y1 - y0) * k;
          }),
        );
        expect(moved, `${a} ${facing}`).toBeGreaterThanOrEqual(6);
      }
    }
  });

  it("draws the tools in the palette's iron, grip, canvas and leather, 2 px or more across at 40 px", () => {
    for (const pose of DUTY_POSES) {
      for (const facing of WORK_FACINGS) {
        const sk = skeletonOf(pose, facing);
        const parts = partsOf(sk, JEN).filter((p) => p.id.startsWith("tool."));
        expect(parts.length > 0, pose).toBe(sk.tool !== null);
        for (const part of parts)
          expect([IRON, GRIP, CANVAS, LEATHER], `${pose} ${part.id}`).toContain(part.tones);
        // Every rod-like part has a copy at landing size at least 2 px across with its outline.
        for (const part of parts.filter((p) => p.id.endsWith(".small"))) {
          const full = parts.find((p) => p.id === part.id.slice(0, -6));
          if (!full) throw new Error(`${pose} ${part.id} has no full-size part`);
          // A segment's rings of eight: the third is its full radius at one end, the fourth at the
          // other, and their middles are the ends of its axis.
          const ring = (i: number): V[] => part.mesh.verts.slice(i * 8, i * 8 + 8) as V[];
          const middle = (r: V[]): V =>
            mul(
              r.reduce((s, v) => add(s, v)),
              1 / r.length,
            );
          const [a, b] = [middle(ring(2)), middle(ring(3))];
          const radius = Math.min(...[...ring(2), ...ring(3)].map((v) => offSegment(v, a, b)));
          expect(
            radius * 2 * (40 / TALL) + inkWidth(40),
            `${pose} ${part.id}`,
          ).toBeGreaterThanOrEqual(2);
        }
      }
    }
  });

  it("plants the boots and puts nothing below the ground, in every frame", () => {
    for (const pose of DUTY_POSES) {
      for (const facing of WORK_FACINGS) {
        const sk = skeletonOf(pose, facing);
        for (const foot of sk.feet) {
          const heel = at(foot.frame, [0, -HEEL_BACK + 3, -ANKLE_UP])[2];
          const toe = at(foot.frame, [0, TOE_OUT - 4, -ANKLE_UP])[2];
          expect(Math.min(heel, toe), `${pose} ${facing} ${foot.side}`).toBeCloseTo(0, 0);
          expect(Math.max(heel, toe), `${pose} ${facing} ${foot.side}`).toBeLessThan(0.5);
        }
        for (const helm of HELMS) {
          for (const cut of CUTS) {
            for (const part of partsOf(sk, { ...JEN, helm, cut })) {
              const lowest = Math.min(...part.mesh.verts.map((v) => v[2]));
              expect(lowest, `${pose} ${facing} ${helm} ${cut} ${part.id}`).toBeGreaterThanOrEqual(
                -0.5,
              );
            }
          }
        }
      }
    }
  });

  it("stokes, hammers, pumps, files, winds, lifts, stirs, leans and looks out as the brief measures them", () => {
    const stand = skeletonOf("stand");
    const pairOf = (post: string): [Skeleton, Skeleton] => [
      skeletonOf(`${post}-a` as Pose),
      skeletonOf(`${post}-b` as Pose),
    ];
    // Engine: the rod level at hip height, driven 60 further in, a lunge with the chest forward 20.
    const [ea, eb] = pairOf("engine");
    for (const sk of [ea, eb]) {
      const rod = sk.tool as Tool;
      expect(Math.abs(rod.toward[2])).toBeLessThan(0.01);
      expect(Math.abs(rod.at[2] - hips(sk))).toBeLessThan(15);
    }
    expect(dot(sub((eb.tool as Tool).at, (ea.tool as Tool).at), [0, 1, 0])).toBeCloseTo(60, 0);
    expect(lean(eb.chest)).toBeCloseTo(20, 0);
    expect(eb.legs[0].joint[1]).toBeGreaterThan(ea.legs[0].joint[1]);
    // Forge: the right fist over the crown, then the face down on the piece, chest 15, hips 8 lower.
    const [fa, fb] = pairOf("forge");
    expect(fa.fists[1].at[2]).toBeGreaterThan(crownOf("forge-a"));
    expect(armBend(fa.arms[1])).toBeGreaterThan(30);
    expect(lean(fb.chest)).toBeCloseTo(15, 0);
    expect(hips(fa) - hips(fb)).toBeCloseTo(8, 0);
    const face = toolEnd(fb.tool as Tool) as V;
    expect(offSegment(face, ...pieceEnds(fb.piece as Tool))).toBeLessThanOrEqual(3.5);
    // Bellows: the handle at 190, then at 85 with the hips 30 lower, the chest 25, the arms straight.
    const [ba, bb] = pairOf("bellows");
    for (const fist of ba.fists) expect(fist.at[2]).toBeCloseTo(190, 0);
    for (const fist of bb.fists) expect(fist.at[2]).toBeCloseTo(86, 0);
    expect(hips(ba) - hips(bb)).toBeGreaterThanOrEqual(28);
    expect(hips(ba) - hips(bb)).toBeLessThanOrEqual(32);
    expect(lean(bb.chest)).toBeCloseTo(25, 0);
    expect(Math.min(...bb.arms.map(armBend))).toBeLessThan(10);
    expect(Math.min(...ba.arms.map(armBend))).toBeGreaterThan(30);
    // Bench: chest 20, the file pushed 45 across the piece.
    const [na, nb] = pairOf("bench");
    expect(lean(na.chest)).toBeCloseTo(20, 0);
    expect(apart(na.fists[1].at, nb.fists[1].at)).toBeCloseTo(45, 0);
    // Crane: the handle at the top of its throw, then the bottom, chest 20 and hips 10 lower.
    const [ca, cb] = pairOf("crane");
    expect(ca.fists[1].at[2] - cb.fists[1].at[2]).toBeCloseTo(56, 0);
    expect(lean(cb.chest)).toBeCloseTo(20, 0);
    expect(hips(ca) - hips(cb)).toBeGreaterThanOrEqual(9);
    expect(hips(ca) - hips(cb)).toBeLessThanOrEqual(11);
    // Hold: the hips 45 lower than standing, the back pitched 25, the bundle 45 ahead on the deck.
    const hold = skeletonOf("hold");
    expect(hips(stand) - hips(hold)).toBeGreaterThanOrEqual(42);
    expect(hips(stand) - hips(hold)).toBeLessThanOrEqual(48);
    expect(lean(hold.chest)).toBeCloseTo(25, 0);
    expect((hold.tool as Tool).at).toEqual([0, 45, 0]);
    // Galley: upright at the near rim, then forward 10 at the far rim, the bowl below the rim.
    const [ga, gb] = pairOf("galley");
    expect(Math.abs(lean(ga.chest))).toBeLessThanOrEqual(5);
    expect(lean(gb.chest)).toBeCloseTo(10, 0);
    expect(gb.fists[1].at[1] - ga.fists[1].at[1]).toBeGreaterThanOrEqual(30);
    for (const sk of [ga, gb]) expect((toolEnd(sk.tool as Tool) as V)[2]).toBeLessThan(110);
    // Chart: chest 30, the left arm near straight, the right fist further out.
    const chart = skeletonOf("chart");
    expect(lean(chart.chest)).toBeCloseTo(30, 0);
    expect(armBend(chart.arms[0])).toBeLessThan(30);
    expect(chart.fists[1].at[1] - chart.fists[0].at[1]).toBeGreaterThanOrEqual(15);
    // Lookout: the left hand on the rim 115 high and 35 ahead, the right at the brow, helm level.
    const look = skeletonOf("lookout");
    expect(look.fists[0].at[2]).toBeCloseTo(115, 0);
    expect(look.fists[0].at[1]).toBeCloseTo(35, 0);
    expect(look.fists[1].at[2]).toBeGreaterThan(at(look.head, [0, 0, 20])[2]);
    expect(Math.abs(look.head.y[2])).toBeLessThan(0.1);
  });
});

/** The forge's piece, end to end. */
const pieceEnds = (t: Tool): [V, V] => [sub(t.at, mul(t.toward, 20)), add(t.at, mul(t.toward, 20))];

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
      const { guard, toward } = scabbardOf(sk);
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
      const { guard, toward } = scabbardOf(sk);
      expect(guard[2] + toward[2] * SHEATH_LONG).toBeLessThan(4);
    }
  });

  it("shows at least 14 pixels of the bundle's canvas on a body down, in every facing and cut", () => {
    // Before #787 the cape's panel or the ties' ends covered it: 11 pixels at most, none from NW.
    for (const cut of CUTS) {
      for (const facing of DIAGONALS) {
        const s = soft(frameOf({ helm: "dome", cut, dye: "amber" }, "carry-down", facing), 40);
        const n = countNearest(s, CANVAS, (id) => id === "bundle" || id === "bundle.small");
        expect(n, `${cut} ${facing}`).toBeGreaterThanOrEqual(14);
      }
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
