import { readFileSync } from "node:fs";
import { type Actor, BASES, type Family, type Item, SKILLS, XP_TABLE } from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { type CitizenTick, citizenPose } from "../landing/poses.ts";
import { type Frame, frameOf, partsOf } from "./figure.ts";
import {
  DYES,
  type Gear,
  gearAt,
  gearKey,
  gearOfActor,
  HAIRS,
  IRON,
  LOOK_SALT,
  type Look,
  lookKey,
  lookOf,
  NEWCOMER,
  STEEL,
} from "./look.ts";
import {
  BLOWS,
  CARRY,
  FACINGS,
  FAMILIES,
  type Facing,
  facingsOf,
  type Pose,
  posesOf,
  skeletonOf,
  TALL,
  turn,
  WALK,
} from "./pose.ts";
import { CROWD_15, GROUND, KITS, mixedGear, STEPS } from "./sheet.ts";
import { blackMask, soft } from "./soft.ts";

const crowd = readFileSync(
  new URL("../../../../content/chat/crowd-15.txt", import.meta.url),
  "utf8",
);
const crowdNames = crowd
  .split("\n")
  .filter((line) => line.startsWith("names "))
  .flatMap((line) => line.slice(6).trim().split(/\s+/));

const JEN: Look = lookOf("jen");
const GRADES = ["common", "magic", "rare", "unique"] as const;
const LONG = process.env.IDLIN_LONG === "1";
// The gate draws a sample of the slowest tests' frames; the long run draws them all, which
// takes about 90 s each on CI.
const SLOW = LONG ? 300_000 : undefined;

/** An adventurer as the gear reads it: Arms, the worn coat's item level and the weapon. */
function actor(
  arms: number,
  coat: number | null,
  family: Family | "",
  weapon: [number, Item["rarity"]] | null,
): Pick<Actor, "xp" | "weapon" | "equipped"> {
  const xp = SKILLS.map(() => 0);
  xp[SKILLS.indexOf("melee")] = XP_TABLE[arms] as number;
  const item = (base: string, level: number, rarity: Item["rarity"]): Item => ({
    base,
    level,
    rarity,
    unique: "",
    lines: [],
  });
  const fam = family === "" ? "blade" : family;
  const base = weapon ? BASES.find((b) => b.family === fam && b.index === weapon[0]) : undefined;
  return {
    xp,
    weapon: family,
    equipped: {
      weapon: base && weapon ? item(base.id, base.level, weapon[1]) : null,
      coat: coat === null ? null : item("padded_coat", coat, "magic"),
      charm: null,
    },
  } as unknown as Pick<Actor, "xp" | "weapon" | "equipped">;
}

describe("what a citizen wears", () => {
  it("reads the head from Arms, the body from the coat and the weapon from the sim", () => {
    expect(gearOfActor(actor(1, null, "", null))).toEqual(NEWCOMER);
    expect(
      [14, 15, 44, 45, 99].map((a) => gearOfActor(actor(a, null, "blade", null)).head),
    ).toEqual([0, 1, 1, 2, 2]);
    expect(
      [null, 1, 19, 20, 44, 45, 100].map((c) => gearOfActor(actor(1, c, "blade", null)).coat),
    ).toEqual([0, 1, 1, 2, 2, 3, 3]);
    for (const family of FAMILIES)
      for (const index of [0, 1, 2] as const) {
        const g = gearOfActor(actor(30, 30, family, [index, "rare"]));
        expect([g.family, g.base, g.grade]).toEqual([family, index, "rare"]);
      }
    // With no weapon item the family's first base is drawn, in plain iron.
    expect(gearOfActor(actor(30, null, "spear", null))).toMatchObject({
      family: "spear",
      base: 0,
      grade: "common",
    });
  });

  it("takes nothing from the name but the colours, the cut and the crest", () => {
    const a = lookOf("joshyboy88");
    expect(Object.keys(a).sort()).toEqual(["crest", "first", "hair", "hairTone", "second"]);
    expect(lookOf("joshyboy88")).toEqual(a);
    for (let i = 0; i < 500; i++) {
      const l = lookOf(`name${i}`);
      expect(l.first).not.toBe(l.second);
    }
  });

  it("keeps crowd-15 apart by dye and cut with the salt the search found", () => {
    expect(crowdNames).toEqual([...CROWD_15]);
    const passes = (salt: number): boolean => {
      const ls = CROWD_15.map((n) => lookOf(n, salt));
      if (new Set(ls.map((l) => `${l.first}/${l.hair}`)).size < 15) return false;
      if (new Set(ls.map((l) => `${l.first}/${l.second}`)).size < 15) return false;
      return (
        DYES.every((d) => ls.filter((l) => l.first === d).length <= 3) &&
        HAIRS.every((c) => ls.filter((l) => l.hair === c).length <= 2)
      );
    };
    expect(passes(LOOK_SALT)).toBe(true);
    // The first salt that does so: none below it passes.
    if (LONG) for (let s = 0; s < LOOK_SALT; s++) expect(passes(s)).toBe(false);
  });

  it("keys a frame on the look and the gear", () => {
    const a = frameOf(JEN, NEWCOMER, "stand", "S");
    expect(frameOf(JEN, NEWCOMER, "stand", "S")).toBe(a);
    expect(frameOf(JEN, { ...NEWCOMER, base: 1 }, "stand", "S")).not.toBe(a);
    expect(frameOf(lookOf("goofguy"), NEWCOMER, "stand", "S")).not.toBe(a);
    expect(gearKey(gearAt(10, "bow", "rare"))).not.toBe(gearKey(gearAt(10, "bow", "magic")));
    const keys = FAMILIES.flatMap((f) =>
      ([1, 10, 100] as const).flatMap((h) => GRADES.map((g) => gearKey(gearAt(h, f, g)))),
    );
    expect(new Set(keys).size).toBe(keys.length);
    expect(lookKey(JEN)).not.toContain("/");
    expect(gearKey(NEWCOMER)).not.toContain("/");
  });
});

describe("every drawing", () => {
  it(
    "builds every pose of every family in the facings it is drawn in, with that family's weapon, from the tunic to plate",
    () => {
      const weapon = { blade: "w.blade", maul: "w.head", spear: "w.head", bow: "w.limbs" } as const;
      for (const family of FAMILIES) {
        for (const [h, gear] of [
          gearAt(1, family),
          { ...gearAt(10, family, "magic"), coat: 1 as const },
          gearAt(10, family, "magic"),
          gearAt(100, family, "unique"),
        ].entries())
          for (const [n, pose] of posesOf(family).entries()) {
            // In the gate each pose is built in one of the four coats, by turns, and in one facing.
            if (!LONG && (n + h) % 4 !== 0) continue;
            for (const facing of facingsOf(pose).filter(
              (_, i, all) => LONG || i === (n + h) % all.length,
            )) {
              const f = frameOf(JEN, gear, pose, facing);
              const ids = f.parts.map((p) => p.id);
              expect(ids.length).toBeGreaterThan(20);
              expect(ids, `${family} ${pose} ${facing}`).toContain(weapon[family]);
              for (const p of f.parts)
                for (const poly of p.polys)
                  for (const v of poly.pts)
                    expect(Number.isFinite(v), `${family} ${pose} ${facing} ${p.id}`).toBe(true);
            }
          }
      }
    },
    SLOW,
  );

  it("draws each family's own blow, and every facing as its own drawing", () => {
    for (const family of FAMILIES) {
      const gear = gearAt(10, family);
      for (const pose of BLOWS[family]) {
        const tips = FACINGS.map(
          (facing) => frameOf(JEN, gear, pose as Pose, facing).skeleton.weapon.toward,
        );
        expect(
          new Set(tips.map((t) => t.map((v) => v.toFixed(2)).join())).size,
          `${family} ${pose}`,
        ).toBe(8);
      }
      const coil = frameOf(JEN, gear, BLOWS[family][0] as Pose, "SE");
      const stand = frameOf(JEN, gear, "stand", "SE");
      expect(coil.skeleton.weapon.toward).not.toEqual(stand.skeleton.weapon.toward);
    }
    expect(frameOf(JEN, gearAt(10, "blade"), "contact", "E").tip).not.toBeNull();
    expect(frameOf(JEN, gearAt(10, "bow"), "draw", "E").skeleton.drawn).toBe(true);
  });
});

/** The pixels of the parts `which` picks, at 40 px, one sample a pixel, from the ground anchor. */
function maskOf(f: Frame, which: (id: string) => boolean): Set<string> {
  const k = 40 / TALL;
  const out = new Set<string>();
  for (const p of f.parts) {
    if (!which(p.id) || p.fine) continue;
    for (const poly of p.polys) {
      const xs = poly.pts.filter((_, i) => i % 2 === 0).map((v) => v * k);
      const ys = poly.pts.filter((_, i) => i % 2 === 1).map((v) => v * k);
      for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++)
        for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
          let hit = false;
          for (let i = 0, j = xs.length - 1; i < xs.length; j = i++) {
            const [xi, yi, xj, yj] = [xs[i], ys[i], xs[j], ys[j]] as [
              number,
              number,
              number,
              number,
            ];
            if (
              yi > y + 0.5 !== yj > y + 0.5 &&
              x + 0.5 < ((xj - xi) * (y + 0.5 - yi)) / (yj - yi) + xi
            )
              hit = !hit;
          }
          if (hit) out.add(`${x},${y}`);
        }
    }
  }
  return out;
}

/** The clear pixels between two masks, by the larger of the two axis gaps (0 if they touch). */
function gap(a: Set<string>, b: Set<string>): number {
  let least = Number.POSITIVE_INFINITY;
  const bs = [...b].map((s) => s.split(",").map(Number) as [number, number]);
  for (const s of a) {
    const [x, y] = s.split(",").map(Number) as [number, number];
    for (const [u, v] of bs)
      least = Math.min(least, Math.max(Math.abs(x - u), Math.abs(y - v)) - 1);
  }
  return least;
}

/** The screen extent of a frame's parts whose ids match: left, right, top, bottom. */
function spanOf(f: Frame, re: RegExp): [number, number, number, number] {
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const p of f.parts) {
    if (!re.test(p.id)) continue;
    for (const poly of p.polys)
      for (let i = 0; i < poly.pts.length; i += 2) {
        x0 = Math.min(x0, poly.pts[i] as number);
        x1 = Math.max(x1, poly.pts[i] as number);
        y0 = Math.min(y0, poly.pts[i + 1] as number);
        y1 = Math.max(y1, poly.pts[i + 1] as number);
      }
  }
  return [x0, x1, y0, y1];
}

const isHead = (id: string): boolean => /^(skull|nose|eye|hair|bandana|helm|crest)/.test(id);
const isWeapon = (id: string): boolean => id.startsWith("w.");

describe("the carry", () => {
  const CARRIED: Pose[] = LONG
    ? ["stand", ...WALK, ...CARRY]
    : ["stand", "walk-l-passing", "walk-r-contact", "carry-stand"];
  const bases = LONG ? ([0, 1, 2] as const) : ([0, 2] as const);

  it("keeps every weapon 2 px clear of the head and the crest at 40 px", () => {
    for (const family of FAMILIES)
      for (const base of bases)
        for (const pose of CARRIED)
          for (const facing of FACINGS) {
            const gear: Gear = { ...gearAt(100, family, "unique"), base };
            const f = frameOf(JEN, gear, pose, facing);
            expect(
              gap(maskOf(f, isWeapon), maskOf(f, isHead)),
              `${family} ${base} ${pose} ${facing}`,
            ).toBeGreaterThanOrEqual(2);
          }
  });

  it("holds the maul's head and the bow's limbs 2 px clear of the body, and the kit's spearhead over the crest", () => {
    const isLeftArm = (id: string): boolean => /^(upper|fore|elbow|fist|pauldron)\.L/.test(id);
    const top = (m: Set<string>): number => Math.min(...[...m].map((s) => Number(s.split(",")[1])));
    for (const hour of [10, 100] as const)
      for (const pose of CARRIED)
        for (const facing of FACINGS) {
          const at = `${hour} ${pose} ${facing}`;
          const maul = frameOf(JEN, { ...gearAt(hour, "maul", "rare"), base: 2 }, pose, facing);
          const body = (f: Frame, keep: (id: string) => boolean): Set<string> =>
            maskOf(f, (id) => !isWeapon(id) && keep(id));
          expect(
            gap(
              maskOf(maul, (id) => /^w\.(head|face|band)/.test(id)),
              body(maul, () => true),
            ),
            `maul ${at}`,
          ).toBeGreaterThanOrEqual(2);
          const bow = frameOf(JEN, { ...gearAt(hour, "bow", "rare"), base: 2 }, pose, facing);
          const limbs = maskOf(bow, (id) => /^w\.(limbs|nock)/.test(id));
          expect(
            gap(
              limbs,
              body(bow, (id) => !isLeftArm(id) && !id.startsWith("quiver")),
            ),
            `bow ${at}`,
          ).toBeGreaterThanOrEqual(2);
          // The spear of the kit that goes with each helm: the second base at hour 10, the third at 100.
          const base = hour === 10 ? 1 : 2;
          const spear = frameOf(JEN, { ...gearAt(hour, "spear", "rare"), base }, pose, facing);
          const head = maskOf(spear, (id) => id === "w.head");
          expect(top(head), `spear ${at}`).toBeLessThan(
            top(maskOf(spear, (id) => id.startsWith("crest"))),
          );
        }
  });

  it("keeps every weapon above the line of the feet", () => {
    for (const family of FAMILIES)
      for (const base of [0, 1, 2] as const)
        for (const pose of CARRIED)
          for (const facing of FACINGS) {
            const gear: Gear = { ...gearAt(10, family), base };
            const sk = turn(skeletonOf(pose, family, facing, gear.coat, base), facing);
            for (const p of partsOf(sk, JEN, gear))
              if (isWeapon(p.id))
                for (const v of p.mesh.verts)
                  expect(v[2], `${family} ${base} ${pose} ${facing}`).toBeGreaterThan(-1);
          }
  });
});

describe("colour and black", () => {
  /** Shares of a figure's pixels at 40 px: the dyed cloth and the grey metal. */
  function shares(f: Frame): { dye: number; metal: number } {
    const s = soft(f, 40, GROUND);
    const byId = new Map(f.parts.map((p) => [p.id, p]));
    let all = 0;
    let dye = 0;
    let metal = 0;
    for (const id of s.owner) {
      const p = byId.get(id);
      if (!p) continue;
      all++;
      if (p.dyed) dye++;
      else if (p.tones === IRON || p.tones === STEEL) metal++;
    }
    return { dye: dye / all, metal: metal / all };
  }

  it(
    "fills at least 40% of the figure with the dyes and at most 30% with grey metal, all round",
    () => {
      for (const name of CROWD_15.slice(0, LONG ? 15 : 1))
        for (const family of FAMILIES)
          for (const [step, make] of STEPS) {
            let dye = 0;
            let metal = 0;
            for (const facing of FACINGS) {
              const s = shares(frameOf(lookOf(name), make(family), "stand", facing));
              dye += s.dye / FACINGS.length;
              metal += s.metal / FACINGS.length;
            }
            expect(dye, `${name} ${family} ${step}`).toBeGreaterThanOrEqual(0.4);
            expect(metal, `${name} ${family} ${step}`).toBeLessThanOrEqual(0.3);
          }
    },
    SLOW,
  );

  it("fills a fifth more in black at each kit, and tells the families apart", () => {
    for (const family of FAMILIES)
      for (const facing of ["SE", "S", "N"] as Facing[]) {
        const sizes = KITS.map(
          ([, make]) => blackMask(frameOf(JEN, make(family), "stand", facing), GROUND).size,
        );
        expect(sizes[1] as number, `${family} ${facing} ${sizes}`).toBeGreaterThanOrEqual(
          (sizes[0] as number) * 1.2,
        );
        expect(sizes[2] as number, `${family} ${facing} ${sizes}`).toBeGreaterThanOrEqual(
          (sizes[1] as number) * 1.2,
        );
      }
    for (const h of [1, 10, 100] as const)
      for (const a of FAMILIES)
        for (const b of FAMILIES) {
          if (a >= b) continue;
          const ma = blackMask(frameOf(JEN, gearAt(h, a), "stand", "SE"), GROUND);
          const mb = blackMask(frameOf(JEN, gearAt(h, b), "stand", "SE"), GROUND);
          let differ = 0;
          for (const p of ma) if (!mb.has(p)) differ++;
          for (const p of mb) if (!ma.has(p)) differ++;
          expect(differ, `${a} ${b} at hour ${h}`).toBeGreaterThanOrEqual(30);
        }
  });

  it("tells the eight cuts apart on a bare head in black at 40 px", () => {
    const heads = HAIRS.map((hair) =>
      blackMask(frameOf({ ...JEN, hair }, NEWCOMER, "stand", "SE"), GROUND),
    );
    for (let i = 0; i < heads.length; i++)
      for (let j = i + 1; j < heads.length; j++) {
        const a = heads[i] as Set<string>;
        const b = heads[j] as Set<string>;
        let differ = 0;
        for (const p of a) if (!b.has(p)) differ++;
        for (const p of b) if (!a.has(p)) differ++;
        expect(differ, `${HAIRS[i]} ${HAIRS[j]}`).toBeGreaterThanOrEqual(4);
      }
  });

  it("stands each crest no more than 0.4 of a head over the helm in mail and 0.6 in plate", () => {
    for (const [hour, cap] of [
      [10, 0.4],
      [100, 0.6],
    ] as const)
      for (const crest of [0, 1, 2, 3] as const) {
        const look: Look = { ...JEN, crest };
        const gear = gearAt(hour, "blade", "rare");
        // In the world, up from the helm's crown.
        const sk = turn(skeletonOf("stand", "blade", "S", gear.coat, gear.base), "S");
        const parts = partsOf(sk, look, gear);
        const top = (re: RegExp): number =>
          Math.max(
            ...parts.filter((p) => re.test(p.id)).flatMap((p) => p.mesh.verts.map((v) => v[2])),
          );
        expect(top(/^crest/) - top(/^helm$/), `crest ${crest} at hour ${hour}`).toBeLessThanOrEqual(
          cap * 72 + 0.5,
        );
        // On screen in S, where a crest swept back stands taller than it is.
        const f = frameOf(look, gear, "stand", "S");
        const helm = spanOf(f, /^helm$/);
        const crown = spanOf(f, /^crest/);
        expect(helm[2] - crown[2], `crest ${crest} at hour ${hour}, S`).toBeLessThanOrEqual(
          cap * 72 + 0.5,
        );
      }
  });

  it("shows steel round the crest from the side, so it is not a hood", () => {
    for (const hour of [10, 100] as const)
      for (const crest of [0, 1, 2, 3] as const)
        for (const facing of ["E", "W"] as const) {
          const s = soft(
            frameOf({ ...JEN, crest }, gearAt(hour, "blade", "rare"), "stand", facing),
            120,
            GROUND,
          );
          const crestPx = s.owner.filter((o) => o.startsWith("crest")).length;
          const helmPx = s.owner.filter((o) => o.startsWith("helm")).length;
          expect(crestPx, `crest ${crest} at hour ${hour} ${facing}`).toBeLessThanOrEqual(
            helmPx * 0.6,
          );
        }
  });

  it("brings the breastplate forward of the near pauldron in E and W", () => {
    let checked = 0;
    CROWD_15.forEach((name, i) => {
      const gear = mixedGear(i);
      if (gear.coat < 2) return;
      for (const [facing, near] of [
        ["E", "R"],
        ["W", "L"],
      ] as const) {
        const s = soft(frameOf(lookOf(name), gear, "stand", facing), 120, GROUND);
        const breast = s.owner.filter((o) => o === "rib" || o.startsWith("stripe")).length;
        const pad = s.owner.filter((o) => o.startsWith(`pauldron.${near}`)).length;
        expect(
          breast,
          `${name} ${facing}: breast ${breast}, pauldron ${pad}`,
        ).toBeGreaterThanOrEqual(pad * 0.55);
        expect(pad, `${name} ${facing}: near pauldron drawn`).toBeGreaterThan(0);
        checked++;
      }
    });
    expect(checked).toBeGreaterThan(0);
  });

  it("rings the figure with ink", () => {
    const s = soft(frameOf(JEN, NEWCOMER, "stand", "SE"), 40, GROUND);
    expect(s.owner.filter((o) => o === "ink").length).toBeGreaterThan(60);
  });
});

describe("the blow table", () => {
  const tick = (o: Partial<CitizenTick>): CitizenTick => ({
    id: 1,
    downFor: null,
    upFor: null,
    struck: false,
    landedFor: null,
    landedHeld: false,
    took: false,
    windup: 0,
    recover: 0,
    aiding: false,
    work: null,
    step: null,
    carrying: false,
    tick: 100,
    family: "blade",
    blowAt: null,
    ...o,
  });

  it("winds up, lands and follows through in each family's own drawings", () => {
    expect(citizenPose(tick({ family: "maul", windup: 5, blowAt: 105 })).pose).toBe("lift");
    expect(citizenPose(tick({ family: "maul", windup: 2, blowAt: 102 })).pose).toBe("top");
    expect(citizenPose(tick({ family: "maul", landedFor: 0, blowAt: 100 })).pose).toBe("contact");
    expect(citizenPose(tick({ family: "spear", windup: 2, blowAt: 102 })).pose).toBe("coil");
    expect(citizenPose(tick({ family: "bow", windup: 2, blowAt: 102 })).pose).toBe("draw");
    expect(citizenPose(tick({ family: "bow", landedFor: 0, blowAt: 100 })).pose).toBe("loose");
    // The follow-through on the recovery's first tick, then guard.
    expect(citizenPose(tick({ family: "spear", recover: 3, landedFor: 1, blowAt: 99 })).pose).toBe(
      "follow",
    );
    expect(citizenPose(tick({ family: "spear", recover: 2, landedFor: 2, blowAt: 98 })).pose).toBe(
      "guard",
    );
    expect(
      citizenPose(tick({ family: "maul", recover: 3, landedFor: 2, landedHeld: true, blowAt: 98 }))
        .pose,
    ).toBe("follow");
  });

  it("cuts the blade forehand and backhand by turns, steady through each blow", () => {
    const even = [
      tick({ windup: 2, blowAt: 102 }),
      tick({ landedFor: 0, blowAt: 100 }),
      tick({ recover: 2, landedFor: 1, blowAt: 100 }),
    ];
    const odd = [
      tick({ windup: 2, blowAt: 103 }),
      tick({ landedFor: 0, blowAt: 101 }),
      tick({ recover: 2, landedFor: 1, blowAt: 101 }),
    ];
    expect(even.map((c) => citizenPose(c).pose)).toEqual(["coil", "contact", "follow"]);
    expect(odd.map((c) => citizenPose(c).pose)).toEqual([
      "back-coil",
      "back-contact",
      "back-follow",
    ]);
  });
});
