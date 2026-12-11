import { describe, expect, it } from "vitest";
import { type Gear, gearAt, lookOf } from "../citizen/look.ts";
import { allFrames, BLOWS, FAMILIES, type Pose, WEAPON_LONG } from "../citizen/pose.ts";
import { add, dot, len, mul, sub, type V } from "../citizen/vec.ts";
import { feetZ } from "./citizen.ts";
import { buildFigure } from "./figure.ts";
import { BODY, rigOf } from "./rig.ts";

const gears: Gear[] = FAMILIES.flatMap((f) => [gearAt(1, f), gearAt(100, f, "rare")]);
const dist = (a: V, b: V): number => len(sub(a, b));
/** How far a point lies off the weapon's line. */
const offLine = (p: V, at: V, toward: V): number => {
  const d = sub(p, at);
  const t = dot(d, toward);
  return Math.sqrt(Math.max(0, dot(d, d) - t * t));
};

describe("the five-head rig", () => {
  for (const gear of gears)
    it(`keeps the adult bone lengths in every ${gear.family} frame, coat ${gear.coat}`, () => {
      for (const [pose, facing] of allFrames(gear.family)) {
        const r = rigOf(pose, facing, gear);
        for (const s of r.sides) {
          expect(dist(s.hip, s.knee)).toBeCloseTo(BODY.thigh, 0);
          expect(dist(s.knee, s.ankle)).toBeCloseTo(BODY.shin, 0);
          expect(dist(s.shoulder, s.elbow)).toBeCloseTo(BODY.upper, 0);
          expect(dist(s.elbow, s.wrist)).toBeCloseTo(BODY.fore, 0);
        }
      }
    });

  it("stands five heads tall with the hips at half the height", () => {
    for (const gear of gears) {
      const r = rigOf("stand", "S", gear);
      const crown = r.head.o[2] + BODY.head;
      expect(crown).toBeGreaterThan(235);
      expect(crown).toBeLessThan(255);
      expect(BODY.head / crown).toBeCloseTo(0.2, 1);
      expect(r.pelvis.o[2] / crown).toBeGreaterThan(0.45);
      expect(r.pelvis.o[2] / crown).toBeLessThan(0.55);
    }
  });

  it("keeps a foot on the ground standing and walking", () => {
    for (const gear of gears)
      for (const [pose, facing] of allFrames(gear.family)) {
        if (!/^(stand|walk-)/.test(pose)) continue;
        const r = rigOf(pose, facing, gear);
        // The lowest heel or toe of either sole, which may tip on a heel strike or push-off.
        const low = Math.min(
          ...r.sides.flatMap((s) => {
            const sole = sub(s.ankle, mul(s.foot.z, BODY.ankle));
            return [sub(sole, mul(s.foot.y, 12))[2], add(sole, mul(s.foot.y, 27))[2]];
          }),
        );
        expect(Math.abs(low), `${pose} ${facing}`).toBeLessThan(3);
      }
  });

  it("holds the weapon in the hand at rest, and the maul in both hands when it strikes", () => {
    for (const gear of gears) {
      const r = rigOf("stand", "SE", gear);
      const w = r.weapon;
      const hand = r.sides[gear.family === "bow" ? 0 : 1].fist;
      expect(offLine(hand, w.at, w.toward), gear.family).toBeLessThan(1);
    }
    const maul = gears.find((g) => g.family === "maul") as Gear;
    for (const pose of BLOWS.maul) {
      const r = rigOf(pose as Pose, "E", maul);
      for (const s of r.sides)
        expect(offLine(s.fist, r.weapon.at, r.weapon.toward)).toBeLessThan(6);
    }
  });

  it("rests the maul's head on the ground at rest", () => {
    for (const gear of gears.filter((g) => g.family === "maul")) {
      const w = rigOf("stand", "SE", gear).weapon;
      const head = w.at[2] + w.toward[2] * WEAPON_LONG.maul[gear.base];
      expect(head).toBeGreaterThan(18);
      expect(head).toBeLessThan(24);
    }
  });

  it("lays a downed body on the ground", () => {
    const r = rigOf("down", "SE", gears[0] as Gear);
    expect(r.lying).toBe(true);
    expect(r.head.o[2]).toBeLessThan(60);
  });
});

describe("the built figure", () => {
  const dress = { look: lookOf("goofguy"), gear: gears[1] as Gear };
  const box = (pose: Pose) => {
    const g = buildFigure(dress, pose, "SE", 1).geometry;
    g.computeBoundingBox();
    const pos = g.getAttribute("position");
    for (let i = 0; i < pos.count * 3; i++) expect(Number.isFinite(pos.array[i])).toBe(true);
    expect(g.getAttribute("glow").count).toBe(pos.count);
    return g.boundingBox as NonNullable<typeof g.boundingBox>;
  };

  it("stands on the ground one unit tall", () => {
    const b = box("stand");
    expect(b.min.y).toBeCloseTo(0, 5);
    expect(b.max.y).toBeGreaterThan(0.95);
    expect(b.max.y).toBeLessThan(1.3);
  });

  it("lies low when down", () => {
    const b = box("down");
    expect(b.min.y).toBeCloseTo(0, 5);
    expect(b.max.y).toBeLessThan(0.4);
  });
});

describe("feetZ", () => {
  const water = -0.16;
  it("keeps a raised citizen's height", () => expect(feetZ(1.6, -0.5, water, 1.2)).toBe(1.6));
  it("stands on dry ground", () => expect(feetZ(0, 0.21, water, 1.2)).toBe(0.21));
  it("wades to the shin in shallows", () =>
    expect(feetZ(0, -0.5, water, 1.2)).toBeCloseTo(water - 0.12 * 1.2, 6));
  it("never goes under the bed", () => expect(feetZ(0, -0.25, water, 1.2)).toBeCloseTo(-0.23, 6));
});

describe("carrying", () => {
  /** The bare pose a carrying one is drawn on: the walk's beats are `walk-` bare. */
  const bare = (pose: string): Pose =>
    (pose === "carry-stand"
      ? "stand"
      : /^carry-[lr]-/.test(pose)
        ? `walk-${pose.slice(6)}`
        : pose.slice(6)) as Pose;

  // The pose bug fixed in #964's review: carrying, the hurt and gather poses stood nearly upright.
  for (const gear of gears)
    it(`lays every ${gear.family} carry pose on its bare twin, coat ${gear.coat}`, () => {
      let n = 0;
      for (const [pose, facing] of allFrames(gear.family)) {
        if (!pose.startsWith("carry-")) continue;
        const twin = bare(pose);
        const r = rigOf(pose, facing, gear);
        const b = rigOf(twin, facing, gear);
        const what = `${pose} ${facing}`;
        expect(r.carry, what).toBe(true);
        expect(b.carry, what).toBe(false);
        expect(dist(r.pelvis.o, b.pelvis.o), what).toBeLessThan(1);
        for (const i of [0, 1] as const)
          expect(dist(r.sides[i].fist, b.sides[i].fist), what).toBeLessThan(1);
        expect(dist(r.weapon.at, b.weapon.at), what).toBeLessThan(1);
        expect(dist(r.weapon.toward, b.weapon.toward), what).toBeLessThan(0.01);
        n++;
      }
      expect(n).toBeGreaterThan(20);
    });

  it("builds a figure for every carry pose, with the bundle", () => {
    // One gear of each family.
    for (const gear of gears.filter((_, i) => i % 2 === 0)) {
      const dress = { look: lookOf("tinytoaster"), gear };
      for (const [pose, facing] of allFrames(gear.family)) {
        if (!pose.startsWith("carry-")) continue;
        const laden = buildFigure(dress, pose, facing, 3).geometry;
        const twin = buildFigure(dress, bare(pose), facing, 3).geometry;
        expect(laden.getAttribute("position").count, `${pose} ${facing}`).toBeGreaterThan(
          twin.getAttribute("position").count,
        );
      }
    }
  });
});

describe("the spear's blows", () => {
  const spear = gears.filter((g) => g.family === "spear");
  it("hold the shaft in both hands, within the arm's reach", () => {
    for (const gear of spear)
      for (const [pose, facing] of allFrames("spear")) {
        if (!BLOWS.spear.includes(pose)) continue;
        const r = rigOf(pose, facing, gear);
        for (const s of r.sides) {
          // Within 3 of 250: under 3 px in the 250 px close view.
          expect(offLine(s.fist, r.weapon.at, r.weapon.toward), `${pose} ${facing}`).toBeLessThan(
            3,
          );
          expect(dist(s.shoulder, s.fist)).toBeLessThanOrEqual(BODY.upper + BODY.fore + BODY.fist);
        }
        const along = r.sides.map((s) => dot(sub(s.fist, r.weapon.at), r.weapon.toward));
        expect(Math.abs((along[0] as number) - (along[1] as number))).toBeGreaterThan(15);
      }
  });
});

describe("the figure's cost", () => {
  // At crowd-150 the landing builds figures every frame; at 17k vertices each (#969) it couldn't.
  it("shares vertices, under 4500 a figure", () => {
    for (const gear of gears) {
      const dress = { look: lookOf("goofguy"), gear };
      for (const [pose, facing] of allFrames(gear.family).filter((_, i) => i % 7 === 0)) {
        const g = buildFigure(dress, pose, facing, 3).geometry;
        const n = g.getAttribute("position").count;
        expect(n, `${gear.family} ${pose} ${facing}`).toBeLessThan(4500);
        expect(g.index?.count ?? 0).toBeGreaterThan(n);
      }
    }
  });
});

describe("the parts seen through a monster", () => {
  // Through a monster the helm and what is held take the second dye (#979).
  it("marks the helm and leaves the body", () => {
    for (const gear of gears.filter((g) => g.head > 0)) {
      const g = buildFigure({ look: lookOf("goofguy"), gear }, "stand", "S", 3).geometry;
      const pos = g.getAttribute("position");
      const part = g.getAttribute("part");
      let top = 0;
      let mid = 0;
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) > pos.getY(top)) top = i;
        const d = Math.hypot(pos.getX(i), pos.getY(i) - 0.45, pos.getZ(i));
        const e = Math.hypot(pos.getX(mid), pos.getY(mid) - 0.45, pos.getZ(mid));
        if (d < e) mid = i;
      }
      expect(part.getX(top), `${gear.family} crown`).toBe(1);
      expect(part.getX(mid), `${gear.family} waist`).toBe(0);
    }
  });

  it("marks the weapon", () => {
    for (const gear of gears) {
      const dress = { look: lookOf("goofguy"), gear: { ...gear, head: 0 as const } };
      const g = buildFigure(dress, "stand", "S", 3).geometry;
      const part = g.getAttribute("part");
      let marked = 0;
      for (let i = 0; i < part.count; i++) if (part.getX(i) === 1) marked++;
      // The bandana and the weapon: some of the figure, never most of it.
      expect(marked, gear.family).toBeGreaterThan(50);
      expect(marked / part.count, gear.family).toBeLessThan(0.5);
    }
  });
});
