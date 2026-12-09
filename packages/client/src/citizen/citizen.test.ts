import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type Frame, frameOf } from "./figure.ts";
import { CUTS, DYE_TONES, DYES, HELMS, IRON, type Look, lookOf } from "./look.ts";
import {
  ANKLE_UP,
  allFrames,
  FACINGS,
  type Facing,
  HEEL_BACK,
  HILT_LONG,
  POSES,
  type Pose,
  TOE_OUT,
  WORK_FACINGS,
  WORK_POSES,
} from "./pose.ts";
import { CROWD_15 } from "./sheet.ts";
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
        const least = pose.startsWith("carry") ? 0.06 : 0.08;
        expect(share, `${cut} ${pose} ${facing}`).toBeGreaterThanOrEqual(least);
        expect(share, `${cut} ${pose} ${facing}`).toBeLessThanOrEqual(0.3);
      }
    }
  });

  it("shows no cloth on the head lighter than the iron from behind", () => {
    const lightness = (hex: string): number => {
      const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
      return (
        Math.max(r as number, g as number, b as number) +
        Math.min(r as number, g as number, b as number)
      );
    };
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
