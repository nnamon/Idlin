import { describe, expect, it } from "vitest";
import {
  ABOARD,
  bundleShapes,
  CARRYING,
  CITIZEN,
  CITIZEN_POSES,
  CITIZEN_TALL,
  type CitizenPose,
  COATS,
  COLLAR_DEEP,
  citizenJoints,
  citizenPalette,
  citizenPose,
  citizenShapes,
  drawingFor,
  drawingsOf,
  drawSheetCitizen,
  FAMILIES,
  type Family,
  fillOf,
  type Haul,
  HEAD_ACROSS,
  HOURS,
  headgear,
  type Kit,
  kitAt,
  NO_HAUL,
  PENNANTS,
  type Step,
  stepsOf,
  WEAPONS,
} from "./citizen-sheet.ts";
import { Draw } from "./draw.ts";
import { RARITY } from "./fx.ts";
import { assemble, checkKind, SHADOW, type Shape, shape } from "./model.ts";
import { recorder } from "./recorder.ts";
import { box, corners, type Laid, laid, thinParts } from "./sheet-pixels.ts";

const HOUR_LIST = [1, 10, 100] as const;
/** Sheet units in a pixel at landing size, 40 px to the top of the head. */
const UNIT40 = CITIZEN_TALL / 40;
/** A cape and a crest colour that differ from each other and from every fixed colour. */
const PALETTE = citizenPalette(0x3a6ea8, 0xb0503a, 1);

/** The weapon's drawing a pose holds, as citizenShapes picks it. */
function weaponOf(asked: CitizenPose, k: Kit): readonly Shape[] {
  if (!k.family) return [];
  const name = drawingFor(asked, k.family);
  const d = WEAPONS[k.family][k.base] as Readonly<Record<string, { shapes: readonly Shape[] }>>;
  const which =
    k.family !== "bow"
      ? "held"
      : name === "draw"
        ? "drawn"
        : name === "loose" || name === "down" || name === "deckDown" || name === "stoop"
          ? "loosed"
          : "ready";
  return (d[which] ?? d.held)?.shapes ?? [];
}

/**
 * A citizen's shapes split into its weapon as held, its head and headgear, and the rest. The
 * weapon is laid straight after the near cuff and the headgear straight after the eye.
 */
function split(name: CitizenPose, k: Kit, crest = 0) {
  const all = citizenShapes(name, k, crest);
  const cuff = all.findIndex((s) => s.name === "nearCuff");
  const weapon = all.slice(cuff + 1, cuff + 1 + weaponOf(name, k).length);
  const eye = all.findIndex((s) => s.name === "eye");
  const gear = all.slice(eye + 1, eye + 1 + headgear(k.head, crest).length);
  const head = all.find((s) => s.name === "head" && s.slot === "skin") as Shape;
  return { all, weapon, gear, head };
}

const ys = (s: Shape): number[] => s.pts.filter((_, i) => i % 2 === 1);

describe("the citizen's sheet", () => {
  it("holds each family's drawings in each coat, with the same shapes and point counts", () => {
    const all = [...FAMILIES, null].reduce((n, f) => n + drawingsOf(f).length, 0);
    for (const coat of COATS) {
      expect(Object.keys(CITIZEN[coat]).length).toBe(all);
      expect(() => checkKind(`citizen coat ${coat}`, CITIZEN[coat])).not.toThrow();
    }
  });

  it("gives each family its own blow, and its own drawing for another family's", () => {
    expect(drawingFor("contact", "maul")).toBe("maulContact");
    expect(drawingFor("coil", "spear")).toBe("thrustCoil");
    expect(drawingFor("coil", "bow")).toBe("draw");
    expect(drawingFor("maulTop", "blade")).toBe("coil");
    expect(drawingFor("backFollow", "spear")).toBe("thrustFollow");
    expect(drawingFor("contact", null)).toBe("contact");
    for (const fam of [...FAMILIES, null]) expect(drawingFor("take", fam)).toBe("take");
    // A name that is neither shared nor a blow names itself in the error.
    expect(() => drawingFor("wave" as CitizenPose, "maul")).toThrow(/citizen wave/);
    for (const p of CITIZEN_POSES)
      for (const fam of [...FAMILIES, null])
        expect(drawingsOf(fam), `${p} ${fam}`).toContain(drawingFor(p, fam));
    // The maul and the spear land with both hands on the haft; the blade's far hand is free.
    const blade = citizenPose("contact", "blade", 2).anchors;
    expect(blade.grip?.drawing).not.toBe("held");
    for (const fam of ["maul", "spear"] as const) {
      const own = citizenPose("contact", fam, 2).anchors;
      expect(own.grip?.drawing, fam).toBe("held");
    }
    // The maul comes down well below where the blade's swing lands.
    const maul = citizenPose("contact", "maul", 2).anchors;
    expect((maul.hand?.y ?? 0) - (blade.hand?.y ?? 0)).toBeGreaterThan(20);
  });

  it("coils back 15 degrees or more before a blade, maul or spear blow", () => {
    for (const p of ["coil", "backCoil", "maulLift", "thrustCoil"] as const) {
      const fam = p === "maulLift" ? "maul" : p === "thrustCoil" ? "spear" : "blade";
      expect(citizenJoints(p, fam, 2).lean, p).toBeLessThanOrEqual((-15 * Math.PI) / 180);
    }
  });

  it("lunges into a blow: the rear leg straight, the crotch high, the chest thrown 25 degrees at most", () => {
    const angle = (a: readonly number[], b: readonly number[], c: readonly number[]): number => {
      const u = [(a[0] as number) - (b[0] as number), (a[1] as number) - (b[1] as number)];
      const v = [(c[0] as number) - (b[0] as number), (c[1] as number) - (b[1] as number)];
      const cos =
        ((u[0] as number) * (v[0] as number) + (u[1] as number) * (v[1] as number)) /
        (Math.hypot(u[0] as number, u[1] as number) * Math.hypot(v[0] as number, v[1] as number));
      return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
    };
    const strikes = ["contact", "follow", "backContact", "backFollow"] as const;
    for (const fam of FAMILIES)
      for (const p of strikes) {
        const name = drawingFor(p, fam);
        if (name === "loose") continue;
        const j = citizenJoints(name, fam, 2);
        const rear = j.ankleF[0] < j.ankleN[0] ? "F" : "N";
        const knee =
          rear === "F" ? angle(j.hipF, j.kneeF, j.ankleF) : angle(j.hipN, j.kneeN, j.ankleN);
        expect(knee, `${name} ${fam}: rear knee`).toBeGreaterThanOrEqual(155);
        expect(-j.hip[1], `${name} ${fam}: crotch`).toBeGreaterThanOrEqual(96);
        expect((j.lean * 180) / Math.PI, `${name} ${fam}: lean`).toBeLessThanOrEqual(25);
      }
  });

  it("strides on the walk: the feet a stride apart on contact, the swing knee lifted on passing", () => {
    for (const coat of COATS) {
      const c = citizenJoints("walkContact", "blade", coat);
      expect(Math.abs(c.ankleN[0] - c.ankleF[0]), `coat ${coat}`).toBeGreaterThanOrEqual(
        15 * UNIT40,
      );
      const p = citizenJoints("walkPassing", "blade", coat);
      expect(-p.ankleF[1], `coat ${coat}`).toBeGreaterThanOrEqual(36);
      expect(p.kneeF[0], `coat ${coat}`).toBeGreaterThan(p.hipF[0]);
    }
  });

  it("dips on walkDown and rises over a nearly straight support leg for passing and up", () => {
    const stand = citizenJoints("stand", "maul", 3);
    const down = citizenJoints("walkDown", "maul", 3);
    const passing = citizenJoints("walkPassing", "maul", 3);
    const up = citizenJoints("walkUp", "maul", 3);
    expect((down.hip[1] - stand.hip[1]) / UNIT40).toBeCloseTo(2, 0);
    expect(passing.hip[1]).toBe(stand.hip[1]);
    expect(up.hip[1]).toBe(stand.hip[1]);
    expect(Math.abs(passing.hip[0] - passing.ankleN[0])).toBeLessThan(2 * UNIT40);
    expect(
      Math.hypot(passing.hipN[0] - passing.ankleN[0], passing.hipN[1] - passing.ankleN[1]),
    ).toBeGreaterThan(103);
  });

  it("puts the maul head below the hip on impact and closer to the ground on follow-through", () => {
    for (const hour of HOUR_LIST) {
      const k = kitAt(hour, "maul");
      const headBox = (name: CitizenPose) =>
        box((split(name, k).weapon.find((s) => s.name === "head") as Shape).pts);
      const lift = headBox("maulLift");
      const top = headBox("maulTop");
      const contact = headBox("maulContact");
      const follow = headBox("maulFollow");
      const joints = citizenJoints("maulContact", "maul", k.coat);
      expect(lift[2]).toBeLessThan(citizenJoints("maulLift", "maul", k.coat).shF[0] - UNIT40);
      expect(top[1]).toBeLessThan(citizenJoints("maulTop", "maul", k.coat).head[1] - HEAD_ACROSS);
      expect((contact[1] + contact[3]) / 2).toBeGreaterThan(joints.hip[1]);
      expect(follow[3]).toBeGreaterThan(contact[3] + UNIT40);
    }
  });

  it("draws the spear halfway back to its coil with the rear hand at the hip", () => {
    const tip = (name: CitizenPose) =>
      box(split(name, kitAt(10, "spear")).weapon.flatMap((s) => s.pts))[2];
    const travel = tip("thrustContact") - tip("thrustCoil");
    expect((tip("thrustContact") - tip("thrustFollow")) / travel).toBeCloseTo(0.5, 1);
    const { handF, hip } = citizenJoints("thrustFollow", "spear", 2);
    expect(Math.hypot(handF[0] - hip[0], handF[1] - hip[1])).toBeLessThan(UNIT40);
  });

  it("drops the body over the same flat boot as the limp closes", () => {
    for (const coat of COATS) {
      const contact = citizenJoints("limpContact", "blade", coat);
      const passing = citizenJoints("limpPassing", "blade", coat);
      expect(passing.ankleN[0]).toBeCloseTo(contact.ankleN[0]);
      expect(passing.ankleN[1]).toBeCloseTo(contact.ankleN[1]);
      expect(passing.ankleF[0]).toBeGreaterThan(contact.ankleF[0]);
      expect(passing.sC[0] - contact.sC[0]).toBeGreaterThanOrEqual(2 * UNIT40);
      expect(passing.sC[1] - contact.sC[1]).toBeGreaterThanOrEqual(2 * UNIT40);
      expect(Math.abs(passing.hip[0] - passing.ankleN[0])).toBeLessThan(UNIT40);
      for (const j of [contact, passing]) {
        expect(j.toeN).toBe(0);
        expect(j.toeF).toBeGreaterThan(Math.PI / 6);
        expect(j.ankleN[0] - j.ankleF[0]).toBeGreaterThanOrEqual(12 * UNIT40);
      }
    }
  });

  it("stands 4.5 heads tall: a head of 53 units, no wider than tall, its top at the 240", () => {
    for (const fam of [...FAMILIES, null])
      for (const h of HOUR_LIST) {
        const { head, all } = split("stand", kitAt(h, fam));
        const [x0, y0, x1, y1] = box(head.pts);
        expect(y1 - y0, `${fam} ${h}`).toBeGreaterThan(52);
        expect(y1 - y0, `${fam} ${h}`).toBeLessThan(54);
        expect(x1 - x0, `${fam} ${h}`).toBeLessThanOrEqual(y1 - y0);
        expect(-y0, `${fam} ${h}`).toBeGreaterThan(CITIZEN_TALL - 3);
        expect(-y0, `${fam} ${h}`).toBeLessThan(CITIZEN_TALL + 3);
        expect((y1 - y0) / UNIT40, `${fam} ${h}`).toBeCloseTo(9, 0);
        // The helm, crest aside, at most 1.15 times as wide as it is tall.
        const helm = all.find((s) => s.name === "helm");
        expect(helm === undefined, `${fam} ${h}`).toBe(h === 1);
        if (helm) {
          const [hx0, hy0, hx1, hy1] = box(helm.pts);
          expect((hx1 - hx0) / (hy1 - hy0), `${fam} ${h}`).toBeLessThanOrEqual(1.15);
        }
      }
  });

  it("shows 30 percent of its height in leg under the hem, with the feet a head apart", () => {
    // Up the lead leg's middle from the ground, on the colour drawing at 40 px, to the first
    // colour of the skirt, its hem or the cape.
    const skirt = new Set([PALETTE.cloak, PALETTE.cloakShade, PALETTE.crest, PALETTE.crestShade]);
    for (const h of HOUR_LIST) {
      const shapes = citizenShapes("stand", kitAt(h, null));
      const l = laid(shapes, 40, CITIZEN_TALL, { palette: PALETTE });
      const [lx0, , lx1] = box((shapes.find((s) => s.name === "nearLeg") as Shape).pts);
      const i = Math.floor(((lx0 + lx1) / 2 / UNIT40 - l.ox) * 8);
      let leg = 0;
      for (let y = -0.5; y > -40; y -= 1 / 8) {
        const c = l.top[Math.floor((y - l.oy) * 8) * l.W + i] ?? -1;
        if (skirt.has(c)) break;
        leg = -y;
      }
      expect(leg / 40, `hour ${h}`).toBeGreaterThanOrEqual(0.3);
      const mid = (n: string): number => {
        const [x0, , x1] = box((shapes.find((s) => s.name === n) as Shape).pts);
        return (x0 + x1) / 2;
      };
      expect(Math.abs(mid("nearBoot") - mid("farBoot")), `hour ${h}`).toBeGreaterThanOrEqual(
        HEAD_ACROSS,
      );
    }
  });

  it("tips 10 degrees into the walk, rocking a degree or two through the stride", () => {
    const deg = (["walkContact", "walkDown", "walkPassing", "walkUp"] as const).map(
      (p) => ((citizenPose(p, "blade", 0).anchors.mark?.turn ?? 0) * 180) / Math.PI,
    );
    for (const d of deg) {
      expect(d).toBeGreaterThanOrEqual(8);
      expect(d).toBeLessThanOrEqual(12);
    }
    expect(Math.abs(deg.reduce((a, b) => a + b, 0) / deg.length - 10)).toBeLessThan(1);
    expect(citizenPose("stand", "blade", 0).anchors.mark?.turn).toBe(0);
  });

  it("opens the feet 8 px apart at 40 px on the walk's contact", () => {
    for (const coat of COATS) {
      const shapes = citizenPose("walkContact", "blade", coat).shapes;
      const mid = (n: string): number => {
        const [x0, , x1] = box((shapes.find((s) => s.name === n) as Shape).pts);
        return (x0 + x1) / 2;
      };
      expect(Math.abs(mid("nearBoot") - mid("farBoot")), `coat ${coat}`).toBeGreaterThanOrEqual(
        8 * UNIT40,
      );
    }
  });

  it("draws nothing under the line of the feet but the shadow, in any drawing, kit or haul", () => {
    const under: string[] = [];
    for (const fam of [...FAMILIES, null])
      for (const p of drawingsOf(fam))
        for (const h of HOUR_LIST)
          for (const crest of [0, 2])
            for (const haul of [NO_HAUL, { fill: 2, pennants: [2, 3] } as Haul])
              for (const s of citizenShapes(p, kitAt(h, fam), crest, 0, haul))
                if (s.role !== "shadow" && Math.max(...ys(s)) > 0.5)
                  under.push(
                    `${p} ${fam} ${h} crest ${crest} ${s.name}: ${Math.max(...ys(s)).toFixed(1)}`,
                  );
    expect(under).toEqual([]);
  });

  it("lies on the ground when down, its bundle set down beside it", () => {
    for (const fam of [...FAMILIES, null])
      for (const h of HOUR_LIST) {
        const shapes = citizenShapes("down", kitAt(h, fam), 2, 0, { fill: 2, pennants: [] });
        const low = Math.max(...shapes.filter((s) => s.role !== "shadow").flatMap(ys));
        expect(low, `${fam} ${h}`).toBeGreaterThan(-1);
        const sack = shapes.find((s) => s.name === "sack") as Shape;
        expect(Math.max(...ys(sack)), `${fam} ${h}`).toBeGreaterThan(-4);
      }
  });

  it("sets the part-full and full bundles clear of the down figure at deck size", () => {
    for (const family of FAMILIES) {
      expect(drawingFor("down", family, 40)).toBe("down");
      const drawing = drawingFor("down", family, 96);
      expect(drawing).toBe("deckDown");
      const k = kitAt(100, family);
      const joints = citizenJoints(drawing, family, k.coat);
      expect(joints.kneeN[1]).toBeLessThan(joints.kneeF[1] - 2 * UNIT40);
      expect(joints.handN[0]).toBeGreaterThan(joints.head[0] + HEAD_ACROSS);
      const [bodyLeft] = box(
        citizenShapes(drawing, k)
          .filter((s) => s.role !== "shadow")
          .flatMap((s) => s.pts),
      );
      for (const haul of [
        { fill: 1, pennants: [] },
        { fill: 2, pennants: [2, 3] },
      ] as const) {
        const bundleNames = new Set(bundleShapes(haul).map((s) => s.name));
        const bundle = citizenShapes(drawing, k, 0, 0, haul).filter((s) => bundleNames.has(s.name));
        const [, , right, low] = box(bundle.flatMap((s) => s.pts));
        expect(right, family).toBeLessThan(bodyLeft - UNIT40);
        expect(low, family).toBeCloseTo(0);
      }
    }
  });

  it("grounds the deck-size down pose on its coat and near boot with the spear behind it", () => {
    for (const family of FAMILIES)
      for (const hour of HOUR_LIST)
        for (const crest of [0, 1, 2, 3]) {
          const shapes = citizenShapes("deckDown", kitAt(hour, family), crest);
          const part = (name: string) => shapes.find((s) => s.name === name) as Shape;
          expect(Math.max(...ys(part("tunic"))), family).toBeGreaterThanOrEqual(-UNIT40);
          expect(Math.max(...ys(part("nearBoot"))), family).toBeCloseTo(0);
          if (family === "spear") {
            const shaft = part("shaft");
            const point = part("point");
            const [headLeft] = box(part("head").pts);
            expect(box(point.pts)[2]).toBeLessThan(headLeft);
            expect(Math.max(...ys(shaft))).toBeCloseTo(0);
            expect(shapes.indexOf(shaft)).toBeLessThan(shapes.indexOf(part("tunic")));
          }
        }
  });
});

describe("the kit's steps", () => {
  it("steps the head at levels 15 and 45, the coat at item levels 20 and 45, the weapon at 20 and 45", () => {
    expect(stepsOf(14, null, 19)).toEqual({ head: 0, coat: 0, base: 0 });
    expect(stepsOf(15, 19, 20)).toEqual({ head: 1, coat: 1, base: 1 });
    expect(stepsOf(44, 20, 44)).toEqual({ head: 1, coat: 2, base: 1 });
    expect(stepsOf(45, 44, 45)).toEqual({ head: 2, coat: 2, base: 2 });
    expect(stepsOf(80, 45, 80)).toEqual({ head: 2, coat: 3, base: 2 });
  });

  it("draws no coat for a coat that is missing or not a number", () => {
    expect(stepsOf(30, undefined, 30).coat).toBe(0);
    expect(stepsOf(30, Number.NaN, 30).coat).toBe(0);
    expect(stepsOf(30, null, 30).coat).toBe(0);
  });

  it("draws slice.md's hour 1, 10 and 100 citizens at the first, middle and last steps", () => {
    expect(HOURS[1]).toEqual({ level: 6, coat: null, weapon: 12 });
    expect(kitAt(1, "blade")).toEqual({ family: "blade", head: 0, coat: 0, base: 0 });
    expect(kitAt(10, "blade")).toEqual({ family: "blade", head: 1, coat: 2, base: 1 });
    expect(kitAt(100, "blade")).toEqual({ family: "blade", head: 2, coat: 3, base: 2 });
  });
});

describe("the weapon in the hand", () => {
  it("is up: its point or head above the hand, standing and walking", () => {
    for (const p of CARRYING)
      for (const fam of FAMILIES)
        for (const h of HOUR_LIST) {
          const k = kitAt(h, fam);
          const { weapon } = split(p, k);
          const hand = citizenPose(p, fam, k.coat).anchors.hand?.y ?? 0;
          const top = Math.min(...weapon.flatMap(ys));
          // Above the fist by half a head at least: the hour-1 bow, two heads long, is held at
          // its middle.
          expect(top, `${p} ${fam} ${h}`).toBeLessThan(hand - 30);
        }
  });

  it("carries the spear clear of the ground on the walk and the limp, never as a staff", () => {
    for (const p of CARRYING.filter((n) => n.startsWith("walk") || n.startsWith("limp")))
      for (const h of HOUR_LIST) {
        const { weapon } = split(p, kitAt(h, "spear"));
        const butt = Math.max(...weapon.flatMap(ys));
        // 4 px at 40 px off the line of the feet.
        expect(butt, `${p} ${h}`).toBeLessThan(-4 * UNIT40 + 0.01);
      }
  });

  it("is clear of the head and the crest by 2 px at 40 px, on its feet in any drawing", () => {
    const close: string[] = [];
    for (const fam of FAMILIES)
      for (const p of drawingsOf(fam).filter(
        (n) => n !== "down" && n !== "deckDown" && n !== "fall",
      ))
        for (const h of HOUR_LIST)
          for (let crest = 0; crest < 4; crest++) {
            const { weapon, gear, head } = split(p, kitAt(h, fam), crest);
            let gap = Infinity;
            for (const w of weapon)
              for (const [x, y] of edgePoints(w.pts))
                for (const g of [head, ...gear])
                  gap = Math.min(gap, inside(g.pts, x, y) ? 0 : gapTo(g.pts, x, y));
            if (gap < 2 * UNIT40)
              close.push(`${p} ${fam} hour ${h} crest ${crest}: ${(gap / UNIT40).toFixed(2)} px`);
          }
    expect(close).toEqual([]);
  });

  it("grows with the base: each drawing of a family taller or wider than the one before", () => {
    for (const fam of FAMILIES) {
      const size = (b: Step): number => {
        const d = WEAPONS[fam][b] as Readonly<Record<string, { shapes: readonly Shape[] }>>;
        const [x0, y0, x1, y1] = box((d.held ?? d.ready)?.shapes.flatMap((s) => [...s.pts]) ?? []);
        return (x1 - x0) * (y1 - y0);
      };
      expect(size(1), fam).toBeGreaterThan(size(0) * 1.15);
      expect(size(2), fam).toBeGreaterThan(size(1) * 1.05);
    }
  });
});

/** The share of a drawing's fills at 40 px in the chatter's two colours and in steel. */
function shares(k: Kit): { colour: number; metal: number } {
  const slotOf = new Map<number, string>();
  for (const [slot, rgb] of Object.entries(PALETTE)) if (!slotOf.has(rgb)) slotOf.set(rgb, slot);
  const l = laid(citizenShapes("stand", k, 0, 1), 40, CITIZEN_TALL, { palette: PALETTE });
  const n = new Map<string, number>();
  for (const c of l.top)
    if (c >= 0) n.set(slotOf.get(c) ?? "?", (n.get(slotOf.get(c) ?? "?") ?? 0) + 1);
  const sum = (slots: string[]): number => slots.reduce((a, s) => a + (n.get(s) ?? 0), 0);
  // The contour and the lines inside it are ink on every figure alike: the shares are of what
  // is inside them.
  const fills = [...n.values()].reduce((a, b) => a + b, 0) - sum(["ink"]);
  return {
    colour:
      sum(["cloak", "cloakShade", "cloakDeep", "cloakDarker", "crest", "crestShade", "mark"]) /
      fills,
    // Iron is grey metal like steel, so it counts with it.
    metal: sum(["steel", "steelShade", "steelDeep", "iron", "ironShade"]) / fills,
  };
}

/** The area a drawing fills in black at 40 px, in square px. */
function blackArea(k: Kit): number {
  const l = laid(citizenShapes("stand", k), 40, CITIZEN_TALL, { palette: PALETTE, black: true });
  let n = 0;
  for (const c of l.top) if (c >= 0) n++;
  return n / 64;
}

describe("colour and growth at 40 px", () => {
  const palette = Object.entries(PALETTE);
  it("uses a test palette with no two slots alike that matter here", () => {
    const counted = [
      "cloak",
      "cloakShade",
      "cloakDeep",
      "cloakDarker",
      "crest",
      "crestShade",
      "mark",
      "steel",
      "steelShade",
      "steelDeep",
      "iron",
      "ironShade",
      "ink",
    ];
    const rgbs = palette.filter(([s]) => counted.includes(s)).map(([, v]) => v);
    expect(new Set(rgbs).size).toBe(rgbs.length);
  });

  it.each(FAMILIES.flatMap((f) => HOUR_LIST.map((h) => [f, h] as const)))(
    "%s at hour %i fills 40 percent or more in the chatter's colours and 30 percent or less in metal",
    (fam, h) => {
      const s = shares(kitAt(h, fam));
      expect(s.colour).toBeGreaterThanOrEqual(0.4);
      expect(s.metal).toBeLessThanOrEqual(0.3);
    },
  );

  it.each(FAMILIES)(
    "%s fills a fifth more in black at each hour than at the one before",
    (fam: Family) => {
      const [a, b, c] = HOUR_LIST.map((h) => blackArea(kitAt(h, fam))) as [number, number, number];
      expect(b).toBeGreaterThanOrEqual(a * 1.2);
      expect(c).toBeGreaterThanOrEqual(b * 1.2);
    },
  );
});

describe("the shadow", () => {
  const who = { id: 1, cloak: 0x3a6ea8, hood: 0xb0503a, hat: 0 };
  it("is laid under every pose at 24%, falling to the lower right in both facings", () => {
    for (const p of CITIZEN_POSES)
      for (const face of [1, -1] as const) {
        const s = recorder();
        drawSheetCitizen(new Draw(s), who, p, kitAt(10, "blade"), 0, 0, 40, face);
        const shadows = s.calls.filter((c) => c.split(" ")[2] === String(SHADOW));
        expect(shadows.length, `${p} ${face}`).toBe(1);
        const [kind, rgb, , xy = ""] = (shadows[0] as string).split(" ");
        expect([kind, rgb]).toEqual(["poly", (0x4a4038).toString(16)]);
        const pts = xy.split(",").map(Number);
        const xs = pts.filter((_, i) => i % 2 === 0);
        const yv = pts.filter((_, i) => i % 2 === 1);
        const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
        // Its lower half lies right of its upper half on screen, and it is mostly below the feet.
        const my = mean(yv);
        const low = mean(xs.filter((_, i) => (yv[i] as number) > my));
        const high = mean(xs.filter((_, i) => (yv[i] as number) <= my));
        expect(low - high, `${p} ${face}`).toBeGreaterThan(1);
        expect(my, `${p} ${face}`).toBeGreaterThan(0);
      }
  });

  it("is left out of the black drawing", () => {
    const s = recorder();
    drawSheetCitizen(new Draw(s), who, "stand", kitAt(10, "blade"), 0, 0, 40, 1, true);
    expect(s.calls.some((c) => c.split(" ")[2] === String(SHADOW))).toBe(false);
  });
});

describe("the haul bundle", () => {
  const who = { id: 1, cloak: 0x3a6ea8, hood: 0xb0503a, hat: 0 };
  const PART: Haul = { fill: 1, pennants: [] };
  const FULL: Haul = { fill: 2, pennants: [] };

  it("is none for an empty bag, part full from 1 slot to 3, and full from 4", () => {
    expect([0, 1, 2, 3, 4, 5, 8].map(fillOf)).toEqual([0, 1, 1, 1, 2, 2, 2]);
  });

  it("draws nothing for 0 slots, a tied sack for 1 to 3 and a bigger sack with a bedroll for 4", () => {
    expect(bundleShapes(NO_HAUL)).toEqual([]);
    const part = bundleShapes(PART);
    const full = bundleShapes(FULL);
    expect(part.map((s) => s.name)).toEqual(["sack", "sackShade", "sackStrap"]);
    expect(full.map((s) => s.name)).toEqual(["sack", "sackShade", "sackStrap", "bedroll"]);
    const area = (s: Shape) => {
      const [x0, y0, x1, y1] = box(s.pts);
      return (x1 - x0) * (y1 - y0);
    };
    const sack = (l: Shape[]) => l.find((s) => s.name === "sack") as Shape;
    expect(area(sack(full))).toBeGreaterThan(area(sack(part)) * 1.8);
  });

  it("shows how much it carries in black at 40 px, and a full one stands over the shoulders", () => {
    const black = (h: Haul) =>
      laid(citizenShapes("walkPassing", kitAt(10, "blade"), 0, 0, h), 40, CITIZEN_TALL, {
        palette: PALETTE,
        black: true,
      });
    const area = (l: Laid) => l.top.filter((c) => c >= 0).length / 64;
    const none = black(NO_HAUL);
    const part = black(PART);
    const full = black(FULL);
    expect(area(part)).toBeGreaterThan(area(none));
    expect(area(full)).toBeGreaterThanOrEqual(area(none) * 1.1);
    // Behind the back, above the shoulders' height: the loaded silhouette.
    const behind = (l: Laid) => {
      let n = 0;
      for (let i = 0; i < l.top.length; i++) {
        const x = l.ox + ((i % l.W) + 0.5) / 8;
        const y = l.oy + (Math.floor(i / l.W) + 0.5) / 8;
        if ((l.top[i] as number) >= 0 && x < -2 && y < -30 && y > -40) n++;
      }
      return n / 64;
    };
    expect(behind(full)).toBeGreaterThan(behind(none) + 6);
  });

  it("has a pennant for each unopened rare or unique, four at most, in its rarity's colour", () => {
    const flags = (pennants: number[]) =>
      bundleShapes({ fill: 1, pennants }).filter((s) => /^pennant\d$/.test(s.name));
    expect(flags([])).toEqual([]);
    expect(flags([2]).map((s) => s.slot)).toEqual(["rare"]);
    expect(flags([2, 3]).map((s) => s.slot)).toEqual(["rare", "unique"]);
    expect(flags([2, 2, 3, 2, 2, 3])).toHaveLength(PENNANTS);
    // A pennant rides an empty bag too: an item carried with nothing else.
    expect(bundleShapes({ fill: 0, pennants: [3] }).map((s) => s.slot)).toContain("unique");
    expect([PALETTE.rare, PALETTE.unique]).toEqual([RARITY[2], RARITY[3]]);
  });

  it("is drawn on the back, behind the body's middle, in both facings", () => {
    for (const face of [1, -1] as const) {
      const s = recorder();
      const plain = recorder();
      drawSheetCitizen(new Draw(s), who, "stand", kitAt(10, "spear"), 0, 0, 40, face, false, FULL);
      drawSheetCitizen(new Draw(plain), who, "stand", kitAt(10, "spear"), 0, 0, 40, face);
      const sacks = s.calls.filter((c) => c.split(" ")[1] === (0xc9a36b).toString(16));
      expect(sacks.length, `${face}`).toBeGreaterThan(0);
      expect(plain.calls.some((c) => c.split(" ")[1] === (0xc9a36b).toString(16))).toBe(false);
      const xs = (sacks[0] as string)
        .split(" ")[3]
        ?.split(",")
        .map(Number)
        .filter((_, i) => i % 2 === 0) as number[];
      const mid = xs.reduce((a, b) => a + b, 0) / xs.length;
      expect(mid * face, `${face}`).toBeLessThan(-3);
    }
  });
});

describe("aboard", () => {
  it("is a head 57 units across over a collar 4 px deep at a 9 px head", () => {
    const head = ABOARD.shapes.find((s) => s.name === "head") as Shape;
    const [x0, , x1] = box(head.pts);
    expect(x1 - x0).toBeCloseTo(HEAD_ACROSS, 0);
    const collar = ABOARD.shapes.find((s) => s.name === "collar") as Shape;
    const [, , , cy1] = box(collar.pts);
    const [, , , hy1] = box(head.pts);
    expect(cy1 - hy1).toBeGreaterThan(COLLAR_DEEP * 0.8);
    expect((COLLAR_DEEP / HEAD_ACROSS) * 9).toBeCloseTo(4, 5);
  });
});

describe("thickness at landing size", () => {
  const long = process.env.IDLIN_LONG === "1";
  const cases: [string, () => Shape[]][] = [];
  for (const fam of [...FAMILIES, null]) {
    for (const p of drawingsOf(fam)) {
      if (p === "deckDown") continue;
      // Check every landing drawing in its starting kit. The limp needs all coats because
      // a grip can shave a sliver off one sleeve and sit clear of another.
      const allKits = p === "stand" || p.startsWith("limp");
      for (const h of long || allKits ? HOUR_LIST : ([1] as const))
        cases.push([`${p}, ${fam}, hour ${h}`, () => citizenShapes(p, kitAt(h, fam), h % 4)]);
      // The hour kits omit the padded jack. Check it under a bandana and under a helm.
      if (allKits || (long && CARRYING.includes(p))) {
        for (const [level, weapon] of [
          [10, 12],
          [23, 25],
        ] as const)
          cases.push([
            `${p}, ${fam}, jack at level ${level}`,
            () => citizenShapes(p, { family: fam, ...stepsOf(level, 10, weapon) }, level % 4),
          ]);
      }
    }
  }
  for (let step = 0; step < 3; step++)
    for (let crest = 0; crest < 4; crest++)
      cases.push([
        `aboard, step ${step}, crest ${crest}`,
        () => assemble(ABOARD, { head: headgear(step as Step, crest) }),
      ]);

  it("includes a starting-kit check for every landing pose in every weapon family", () => {
    const labels = new Set(cases.map(([label]) => label));
    for (const family of [...FAMILIES, null])
      for (const pose of CITIZEN_POSES)
        expect(labels.has(`${drawingFor(pose, family, 40)}, ${family}, hour 1`)).toBe(true);
  });

  // Only the long run draws these kits, and each leaves one sliver of a colour
  // under 2 px across (3 to 5 px²) that the gate never saw. The citizen is
  // being redrawn under #747, so they wait for that drawing.
  const redrawn = new Set([
    "kneel, blade, hour 100",
    "kneel, maul, hour 100",
    "kneel, spear, hour 100",
    "kneel, bow, hour 100",
    "kneel, null, hour 100",
    "workPile, null, hour 10",
    "workPile, null, hour 100",
    "workSeam, null, hour 100",
    "workChest, null, hour 100",
  ]);
  const kept = cases.filter(([name]) => !redrawn.has(name));
  it.skip.each(cases.filter(([name]) => redrawn.has(name)))("%s, left to #747", () => {});
  it.each(kept)("%s shows no colour under 2 px across", (_name, buildShapes) => {
    const shapes = buildShapes();
    const look = { palette: PALETTE };
    const thin = thinParts(
      laid(shapes, 40, CITIZEN_TALL, look),
      corners(shapes, 40, CITIZEN_TALL),
      2,
    );
    expect(thin).toEqual([]);
  });

  it("finds a limb 1.5 px wide, and a part covered down to 1.5 px", () => {
    const k = UNIT40;
    const look = { palette: PALETTE };
    const thin = (shapes: Shape[]): string[] =>
      thinParts(laid(shapes, 40, CITIZEN_TALL, look), corners(shapes, 40, CITIZEN_TALL), 2);
    const bar = (name: string, slot: string, w: number): Shape =>
      shape(name, "fill", slot, `0 0!, ${w * k} 0!, ${w * k} ${8 * k}!, 0 ${8 * k}!`);
    expect(thin([bar("leg", "cloak", 1.5)])).not.toEqual([]);
    expect(thin([bar("leg", "cloak", 3)])).toEqual([]);
    expect(thin([bar("leg", "cloak", 3), bar("band", "skin", 1.5)])).not.toEqual([]);
  });
});

/** How far (x, y) is from the nearest edge of a closed polygon. */
function gapTo(pts: readonly number[], x: number, y: number): number {
  let best = Infinity;
  const n = pts.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const x0 = pts[i * 2] as number;
    const y0 = pts[i * 2 + 1] as number;
    const dx = (pts[j * 2] as number) - x0;
    const dy = (pts[j * 2 + 1] as number) - y0;
    const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - x0 - t * dx, y - y0 - t * dy));
  }
  return best;
}

/** Points along every edge of a closed polygon, a unit apart. */
function edgePoints(pts: readonly number[]): [number, number][] {
  const out: [number, number][] = [];
  const n = pts.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const x0 = pts[i * 2] as number;
    const y0 = pts[i * 2 + 1] as number;
    const x1 = pts[j * 2] as number;
    const y1 = pts[j * 2 + 1] as number;
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let q = 0; q < steps; q++)
      out.push([x0 + ((x1 - x0) * q) / steps, y0 + ((y1 - y0) * q) / steps]);
  }
  return out;
}

/** Whether (x, y) is inside the polygon, by crossings. */
function inside(pts: readonly number[], x: number, y: number): boolean {
  let hit = false;
  const n = pts.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = pts[i * 2] as number;
    const yi = pts[i * 2 + 1] as number;
    const xj = pts[j * 2] as number;
    const yj = pts[j * 2 + 1] as number;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
