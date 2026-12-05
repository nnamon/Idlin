import { describe, expect, it } from "vitest";
import {
  ABOARD,
  CITIZEN,
  CITIZEN_POSES,
  CITIZEN_TALL,
  type CitizenPose,
  COLLAR_DEEP,
  citizenPalette,
  citizenShapes,
  drawSheetCitizen,
  EXPRESSIONS,
  HATS,
  MARKS,
  TOOLS,
  type ToolName,
} from "./citizen-sheet.ts";
import { Draw } from "./draw.ts";
import { assemble, checkKind, drawPose, SHADOW, type Shape, shape } from "./model.ts";
import { recorder } from "./recorder.ts";

/** Sheet units to px for a citizen at landing size, 40 px to the top of the head. */
const AT40 = 40 / CITIZEN_TALL;

describe("the citizen's sheet", () => {
  it("has every pose by name, with the same shapes and point counts", () => {
    expect(Object.keys(CITIZEN).sort()).toEqual([...CITIZEN_POSES].sort());
    expect(() => checkKind("citizen", CITIZEN)).not.toThrow();
    const first = CITIZEN.stand;
    for (const name of CITIZEN_POSES) {
      const p = CITIZEN[name];
      expect(p.shapes.map((s) => `${s.name}:${s.role}:${s.pts.length}`)).toEqual(
        first.shapes.map((s) => `${s.name}:${s.role}:${s.pts.length}`),
      );
      expect(Object.keys(p.anchors).sort()).toEqual(Object.keys(first.anchors).sort());
    }
    for (const drawings of Object.values(TOOLS))
      expect(() => checkKind("tool", drawings)).not.toThrow();
  });

  it("is two and a half heads, with a head at least 15 px across at 40 px", () => {
    for (const name of CITIZEN_POSES) {
      const head = CITIZEN[name].shapes.find((s) => s.name === "head") as Shape;
      const xs = head.pts.filter((_, i) => i % 2 === 0);
      const across = (Math.max(...xs) - Math.min(...xs)) * AT40;
      expect(across, name).toBeGreaterThanOrEqual(15);
      expect(CITIZEN_TALL / ((across / AT40) as number)).toBeCloseTo(2.5, 0);
    }
  });

  it("tucks the near arm's top under the head in every pose", () => {
    // Laid before the head, so the chin's line runs whole over the arm and no knot of three
    // lines closes under it; the hand is laid after, so it stays in front.
    for (const name of CITIZEN_POSES) {
      const order = CITIZEN[name].shapes.map((s) => s.name);
      expect(order.indexOf("nearArm"), name).toBeLessThan(order.indexOf("head"));
      expect(order.indexOf("nearHand"), name).toBeGreaterThan(order.indexOf("head"));
    }
  });

  it("puts a collar aboard 4 px deep under a 9 px head, in the cloak's colour, under the head", () => {
    const collar = ABOARD.shapes.find((s) => s.name === "collar") as Shape;
    const head = ABOARD.shapes.find((s) => s.name === "head") as Shape;
    expect(collar.slot).toBe("cloak");
    expect(ABOARD.shapes.indexOf(collar)).toBeLessThan(ABOARD.shapes.indexOf(head));
    // The head is 78 units across; drawn 9 px across, the collar's bottom is 4 px under the chin.
    const lowest = Math.max(...collar.pts.filter((_, i) => i % 2 === 1));
    expect(lowest * (9 / 78)).toBeCloseTo(4, 5);
    expect(lowest).toBe(COLLAR_DEEP);
    // Wider than the head, so it shows each side of the chin.
    const xs = collar.pts.filter((_, i) => i % 2 === 0);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(78);
  });

  it("keeps the shade inside the cloak and on its lower right in both facings", () => {
    const mid = (pts: readonly number[]): [number, number] => {
      let x = 0;
      let y = 0;
      for (let i = 0; i < pts.length; i += 2) {
        x += pts[i] as number;
        y += pts[i + 1] as number;
      }
      return [x / (pts.length / 2), y / (pts.length / 2)];
    };
    for (const name of CITIZEN_POSES) {
      const by = (n: string) => CITIZEN[name].shapes.find((s) => s.name === n) as Shape;
      const cloak = by("cloak");
      const [cx, cy] = mid(cloak.pts);
      for (const [n, face] of [
        ["shade", 1],
        ["shadeBack", -1],
      ] as const) {
        const s = by(n);
        expect(s.face).toBe(face);
        const [sx, sy] = mid(s.pts);
        // Pulled a twentieth toward its middle, every point lies inside the cloak.
        for (let i = 0; i < s.pts.length; i += 2) {
          const x = (s.pts[i] as number) + (sx - (s.pts[i] as number)) * 0.05;
          const y = (s.pts[i + 1] as number) + (sy - (s.pts[i + 1] as number)) * 0.05;
          expect(inside(cloak.pts, x, y), `${name}.${n} point ${i / 2}`).toBe(true);
        }
        // On screen, after the turn, right of and below the cloak's middle.
        expect(face * (sx - cx), `${name}.${n}`).toBeGreaterThan(0);
        expect(sy - cy, `${name}.${n}`).toBeGreaterThan(0);
      }
    }
  });
});

describe("the walk", () => {
  const WALK = ["walkContact", "walkDown", "walkPassing", "walkUp"] as const;
  const by = (p: CitizenPose, n: string) => CITIZEN[p].shapes.find((s) => s.name === n) as Shape;

  it("keeps the feet at least 8 px apart on contact at 40 px", () => {
    // The foot is the leg below 12 units (2.4 px at 40 px) off the ground.
    const near = spanBelow(by("walkContact", "nearLeg").pts, -12);
    const far = spanBelow(by("walkContact", "farLeg").pts, -12);
    expect((near[0] - far[1]) * AT40).toBeGreaterThanOrEqual(8);
  });

  it("tips the body 10 degrees forward of the stand", () => {
    const lean = (p: CitizenPose): number => {
      const cloak = by(p, "cloak").pts;
      const head = CITIZEN[p].anchors.head;
      // The middle of the hem, between its two sharp corners.
      const hx = ((cloak[6] as number) + (cloak[10] as number)) / 2;
      const hy = ((cloak[7] as number) + (cloak[11] as number)) / 2;
      return (Math.atan2((head?.x ?? 0) - hx, hy - (head?.y ?? 0)) * 180) / Math.PI;
    };
    for (const p of WALK) expect(Math.abs(lean(p) - lean("stand") - 10), p).toBeLessThan(1.5);
  });

  it("carries the blade clear of the head and the hat", () => {
    for (const p of WALK)
      for (let hat = 0; hat < 4; hat++) {
        const shapes = citizenShapes(p, hat, "blade");
        const blade = shapes.find((s) => s.name === "blade") as Shape;
        const head = CITIZEN[p].anchors.head;
        // 10 units is 2 px at 40 px: paper between the blade's contour and the head's.
        for (const [x, y] of edgePoints(blade.pts))
          expect(Math.hypot(x - (head?.x ?? 0), y - (head?.y ?? 0)), p).toBeGreaterThan(39 + 10);
        const hatBox = box(HATS[hat]?.flatMap((s) => [...onHead(s, p)]) ?? []);
        const bladeBox = box(blade.pts);
        expect(overlaps(hatBox, bladeBox), `${p} hat ${hat}`).toBe(false);
      }
  });
});

describe("the carried tools", () => {
  const CARRIED = ["stand", "rest", "walkContact", "walkDown", "walkPassing", "walkUp"] as const;
  const OTHER = ["bow", "pot", "sling"] as const;
  const hatNames = new Set(HATS.flatMap((h) => h.map((s) => s.name)));
  /** The face's and the mark's parts, which belong to the body. */
  const deckNames = new Set(
    [...Object.values(EXPRESSIONS).flatMap((e) => e.shapes), ...MARKS.flat()].map((s) => s.name),
  );
  /** The tool's shapes and the rest of the drawing (the body and the hat), apart. */
  const split = (p: CitizenPose, hat: number, tool: ToolName): [Shape[], Shape[]] => {
    const all = citizenShapes(p, hat, tool);
    const own = (s: Shape) =>
      CITIZEN[p].shapes.includes(s) || hatNames.has(s.name) || deckNames.has(s.name);
    return [all.filter((s) => !own(s)), all.filter(own)];
  };
  const by = (shapes: readonly Shape[], n: string) => shapes.find((s) => s.name === n) as Shape;

  it("keeps each tool 2 px clear of the head and of every hat, standing, walking and stooped", () => {
    // 10 units is 2 px at 40 px: paper or cloak between the tool's contour and the head's.
    const cases: [CitizenPose, ToolName][] = CARRIED.flatMap((p) => OTHER.map((t) => [p, t]));
    cases.push(["shift", "bow"], ["shift", "pot"], ["shift", "sling"]);
    cases.push(["stoop", "pot"], ["stoop", "sling"]);
    for (const [p, tool] of cases)
      for (let hat = 0; hat < 4; hat++) {
        const [tools, body] = split(p, hat, tool);
        const head = CITIZEN[p].anchors.head;
        const hats = body.filter((s) => hatNames.has(s.name));
        for (const t of tools)
          for (const [x, y] of edgePoints(t.pts)) {
            const name = `${p} ${tool}.${t.name} hat ${hat}`;
            expect(Math.hypot(x - (head?.x ?? 0), y - (head?.y ?? 0)), name).toBeGreaterThan(
              39 + 10,
            );
            for (const h of hats)
              expect(gapTo(h.pts, x, y), `${name} to ${h.name}`).toBeGreaterThan(10);
          }
      }
  });

  it("carries nothing at the feet: the bow's tips and the sling's pouch at the hem or higher", () => {
    for (const p of CARRIED)
      for (const tool of OTHER) {
        const [tools, body] = split(p, 0, tool);
        const hem = Math.max(...by(body, "cloak").pts.filter((_, i) => i % 2 === 1));
        const lowest = Math.max(...tools.flatMap((s) => s.pts.filter((_, i) => i % 2 === 1)));
        expect(lowest, `${p} ${tool}`).toBeLessThan(0);
        if (tool !== "pot") expect(lowest, `${p} ${tool}`).toBeLessThanOrEqual(hem);
      }
  });

  it("puts one limb of a carried bow 3 px outside the body, so it shows in black", () => {
    for (const p of CARRIED)
      for (let hat = 0; hat < 4; hat++) {
        const [tools, body] = split(p, hat, "bow");
        const solid = body.filter((s) => s.role === "fill" || s.role === "spot");
        let out = 0;
        for (const [x, y] of edgePoints(by(tools, "bow").pts))
          out = Math.max(
            out,
            Math.min(...solid.map((s) => (inside(s.pts, x, y) ? 0 : gapTo(s.pts, x, y)))),
          );
        // 15 units is 3 px at 40 px.
        expect(out, `${p} hat ${hat}`).toBeGreaterThanOrEqual(15);
      }
  });

  it("hangs rest's sling pouch 3 px outside the body, above the feet", () => {
    for (let hat = 0; hat < 4; hat++) {
      const [tools, body] = split("rest", hat, "sling");
      const solid = body.filter((s) => s.role === "fill" || s.role === "spot");
      const pouch = by(tools, "pouch");
      const outside = (x: number, y: number): number =>
        Math.min(...solid.map((s) => (inside(s.pts, x, y) ? 0 : gapTo(s.pts, x, y))));
      let out = 0;
      for (const [x, y] of edgePoints(pouch.pts)) out = Math.max(out, outside(x, y));
      // 15 units is 3 px at 40 px, so the pouch is a bump on the outline, in black too.
      expect(out, `hat ${hat}`).toBeGreaterThanOrEqual(15);
      // And its middle is off the cloak, so its line goes most of the way round.
      const [x0, y0, x1, y1] = box(pouch.pts);
      expect(outside((x0 + x1) / 2, (y0 + y1) / 2), `hat ${hat}`).toBeGreaterThan(0);
      expect(y1, `hat ${hat}`).toBeLessThan(0);
    }
  });

  it("stands the stooped pot 5 px out from the face and every hat", () => {
    // The paper between the face and the pot stays open to the page, so no pocket closes there.
    for (let hat = 0; hat < 4; hat++) {
      const [tools, body] = split("stoop", hat, "pot");
      const head = CITIZEN.stoop.anchors.head;
      const near = body.filter((s) => hatNames.has(s.name) || s.name === "head");
      let gap = Infinity;
      for (const t of tools)
        for (const [x, y] of edgePoints(t.pts)) {
          gap = Math.min(gap, Math.hypot(x - (head?.x ?? 0), y - (head?.y ?? 0)) - 39);
          for (const h of near) gap = Math.min(gap, inside(h.pts, x, y) ? 0 : gapTo(h.pts, x, y));
        }
      // 25 units is 5 px at 40 px.
      expect(gap, `hat ${hat}`).toBeGreaterThanOrEqual(25);
    }
  });

  it("lays each tool on the ground on stoop and down, the pot clear of the body", () => {
    for (const p of ["stoop", "down"] as const)
      for (const tool of OTHER)
        for (let hat = 0; hat < 4; hat++) {
          const [tools, body] = split(p, hat, tool);
          const ys = tools.flatMap((s) => s.pts.filter((_, i) => i % 2 === 1));
          expect(Math.max(...ys), `${p} ${tool}`).toBeLessThanOrEqual(0);
          // Lying along the ground: no higher than the pot stands.
          expect(Math.min(...ys), `${p} ${tool}`).toBeGreaterThan(-90);
          if (tool !== "pot") continue;
          const pot = box(tools.flatMap((s) => [...s.pts]));
          for (const s of body)
            if (s.role !== "shadow")
              expect(overlaps(pot, box(s.pts)), `${p} pot on ${s.name} hat ${hat}`).toBe(false);
        }
  });

  it("puts an arrow on the drawn bow and none on the loosed bow", () => {
    const names = (p: CitizenPose) => citizenShapes(p, 0, "bow").map((s) => s.name);
    expect(names("draw")).toEqual(expect.arrayContaining(["shaft", "head"]));
    expect(names("loose")).not.toContain("shaft");
    for (const p of CARRYING) expect(names(p), p).not.toContain("shaft");
  });
});

describe("the shadow", () => {
  it("is laid under every pose at 24%, falling to the lower right in both facings", () => {
    for (const p of CITIZEN_POSES)
      for (const face of [1, -1] as const) {
        const s = recorder();
        drawSheetCitizen(
          new Draw(s),
          { id: 1, cloak: 0x3a6ea8, hood: 0xb0503a, hat: 0 },
          p,
          null,
          0,
          0,
          40,
          face,
        );
        const shadows = s.calls.filter((c) => c.split(" ")[2] === String(SHADOW));
        expect(shadows.length, `${p} ${face}`).toBe(1);
        const [kind, rgb, , xy = ""] = (shadows[0] as string).split(" ");
        expect([kind, rgb]).toEqual(["poly", (0x4a4038).toString(16)]);
        const pts = xy.split(",").map(Number);
        const xs = pts.filter((_, i) => i % 2 === 0);
        const ys = pts.filter((_, i) => i % 2 === 1);
        const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
        // Its lower half lies right of its upper half on screen, and it is mostly below the feet.
        const my = mean(ys);
        const low = mean(xs.filter((_, i) => (ys[i] as number) > my));
        const high = mean(xs.filter((_, i) => (ys[i] as number) <= my));
        expect(low - high, `${p} ${face}`).toBeGreaterThan(1);
        expect(my, `${p} ${face}`).toBeGreaterThan(0);
      }
  });

  it("is left out of the black drawing", () => {
    const s = recorder();
    drawSheetCitizen(
      new Draw(s),
      { id: 1, cloak: 0x3a6ea8, hood: 0xb0503a, hat: 0 },
      "stand",
      null,
      0,
      0,
      40,
      1,
      true,
    );
    expect(s.calls.some((c) => c.split(" ")[2] === String(SHADOW))).toBe(false);
  });
});

describe("thickness at landing size", () => {
  // What is drawn at 40 px, every pose with every hat and each tool it is drawn with, and the
  // aboard head with every hat: each colour as it shows once the shapes laid later have covered
  // the earlier ones.
  const cases: [string, Shape[]][] = [];
  for (const name of CITIZEN_POSES)
    for (let hat = 0; hat < 4; hat++)
      for (const tool of toolsOf(name))
        cases.push([`${name}, hat ${hat}, ${tool}`, citizenShapes(name, hat, tool)]);
  HATS.forEach((h, i) => {
    cases.push([`aboard, hat ${i}`, assemble(ABOARD, { head: h })]);
  });

  it("covers the whole sheet", () => {
    // Ten drawings with all four tools, the four blows with the blade, draw and loose with the
    // bow, wind and throw with the pot and the sling.
    expect(cases.length).toBe((10 * 4 + 4 + 2 + 4) * 4 + 4);
  });

  it.each(cases)("%s shows no colour under 2 px across", (_name, shapes) => {
    const thin = thinParts(laid(shapes, LANDING_PX), corners(shapes, LANDING_PX), 2);
    expect(thin).toEqual([]);
  });

  it("finds a limb 1.5 px wide, and a part covered down to 1.5 px", () => {
    const k = LANDING_UNIT;
    const thin = (shapes: Shape[]): string[] =>
      thinParts(laid(shapes, LANDING_PX), corners(shapes, LANDING_PX), 2);
    const box = (name: string, slot: string, w: number): Shape =>
      shape(name, "fill", slot, `0 0!, ${w * k} 0!, ${w * k} ${8 * k}!, 0 ${8 * k}!`);
    // A leg 1.5 px wide and 8 px long, sharp only at its ends.
    expect(thin([box("leg", "cloak", 1.5)])).not.toEqual([]);
    expect(thin([box("leg", "cloak", 3)])).toEqual([]);
    // The 3 px leg with a 1.5 px band of another colour laid over its left side.
    expect(thin([box("leg", "cloak", 3), box("band", "skin", 1.5)])).not.toEqual([]);
  });
});

/** The hat's shapes where a pose puts them, as citizenShapes does. */
function onHead(s: Shape, p: CitizenPose): number[] {
  const a = CITIZEN[p].anchors.head;
  if (!a) return [];
  const c = Math.cos(a.turn);
  const sn = Math.sin(a.turn);
  const out: number[] = [];
  for (let i = 0; i < s.pts.length; i += 2) {
    const x = s.pts[i] as number;
    const y = s.pts[i + 1] as number;
    out.push(a.x + x * c - y * sn, a.y + x * sn + y * c);
  }
  return out;
}

function box(pts: readonly number[]): [number, number, number, number] {
  const b: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pts.length; i += 2) {
    b[0] = Math.min(b[0], pts[i] as number);
    b[1] = Math.min(b[1], pts[i + 1] as number);
    b[2] = Math.max(b[2], pts[i] as number);
    b[3] = Math.max(b[3], pts[i + 1] as number);
  }
  return b;
}

const overlaps = (a: readonly number[], b: readonly number[]): boolean =>
  (a[0] as number) < (b[2] as number) &&
  (b[0] as number) < (a[2] as number) &&
  (a[1] as number) < (b[3] as number) &&
  (b[1] as number) < (a[3] as number);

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

/** The polygon's extent in x below the line y = `cut` (nearer the ground). */
function spanBelow(pts: readonly number[], cut: number): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  const n = pts.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const x0 = pts[i * 2] as number;
    const y0 = pts[i * 2 + 1] as number;
    const x1 = pts[j * 2] as number;
    const y1 = pts[j * 2 + 1] as number;
    if (y0 >= cut) {
      lo = Math.min(lo, x0);
      hi = Math.max(hi, x0);
    }
    if ((y0 - cut) * (y1 - cut) < 0) {
      const x = x0 + ((cut - y0) / (y1 - y0)) * (x1 - x0);
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
  }
  return [lo, hi];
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

/** The drawings that aren't shots or blows, which a citizen may make holding any tool. */
const CARRYING: readonly CitizenPose[] = [
  "stand",
  "shift",
  "rest",
  "walkContact",
  "walkDown",
  "walkPassing",
  "walkUp",
  "hit",
  "stoop",
  "down",
];

/** The tools a pose is drawn with. */
function toolsOf(p: CitizenPose): readonly ToolName[] {
  if (CARRYING.includes(p)) return ["blade", "bow", "pot", "sling"];
  if (p === "draw" || p === "loose") return ["bow"];
  if (p === "wind" || p === "throw") return ["pot", "sling"];
  return ["blade"];
}

const LANDING_PX = 40;
/** Sheet units in a pixel at landing size. */
const LANDING_UNIT = CITIZEN_TALL / LANDING_PX;
/** Samples a pixel each way. */
const S = 8;
/** A cloak and a hat that differ from each other and from every fixed colour. */
const PALETTE = citizenPalette(0x3a6ea8, 0xb0503a);

/** The colour on top at each sample of what a drawing lays, -1 where nothing is laid. */
interface Laid {
  readonly top: Int32Array;
  readonly W: number;
  readonly H: number;
  /** The pixel the first sample is in. */
  readonly ox: number;
  readonly oy: number;
}

/**
 * A drawing as drawSheetCitizen lays it, feet at (0, 0), facing right, `px` tall. What is laid
 * translucent (the shadow on the ground) is left out: it is not part of the body.
 */
function laid(shapes: readonly Shape[], px: number): Laid {
  const polys: { xy: number[]; rgb: number }[] = [];
  const take = (xy: number[], rgb: number, alpha: number): void => {
    if (alpha >= 1) polys.push({ xy, rgb });
  };
  const surface = {
    ...recorder(),
    poly(xy: ArrayLike<number>, n: number, rgb: number, alpha: number): void {
      take(Array.from(xy).slice(0, n * 2), rgb, alpha);
    },
    strip(xy: ArrayLike<number>, n: number, rgb: number, alpha: number): void {
      // Each step of the ribbon is a quad.
      for (let i = 0; i + 1 < n; i++) {
        const a = i * 4;
        const b = a + 4;
        const q = [xy[a], xy[a + 1], xy[b], xy[b + 1], xy[b + 2], xy[b + 3], xy[a + 2], xy[a + 3]];
        take(q as number[], rgb, alpha);
      }
    },
  };
  drawPose(new Draw(surface), shapes, 0, 0, px, CITIZEN_TALL, 1, 0, { palette: PALETTE });
  const all = polys.flatMap((p) => p.xy);
  const [x0, y0, x1, y1] = box(all);
  const ox = Math.floor(x0) - 2;
  const oy = Math.floor(y0) - 2;
  const W = (Math.ceil(x1) + 2 - ox) * S;
  const H = (Math.ceil(y1) + 2 - oy) * S;
  const top = new Int32Array(W * H).fill(-1);
  for (const { xy, rgb } of polys) {
    const [bx0, by0, bx1, by1] = box(xy);
    const n = xy.length / 2;
    for (let j = Math.max(0, Math.floor((by0 - oy) * S)); j < Math.min(H, (by1 - oy) * S); j++) {
      const y = oy + (j + 0.5) / S;
      for (let i = Math.max(0, Math.floor((bx0 - ox) * S)); i < Math.min(W, (bx1 - ox) * S); i++)
        if (winding(xy, n, ox + (i + 0.5) / S, y) !== 0) top[j * W + i] = rgb;
    }
  }
  return { top, W, H, ox, oy };
}

/** The winding number of a closed polygon round (x, y): canvas's nonzero rule. */
function winding(xy: readonly number[], n: number, x: number, y: number): number {
  let w = 0;
  for (let a = 0, c = n - 1; a < n; c = a++) {
    const xa = xy[a * 2] as number;
    const ya = xy[a * 2 + 1] as number;
    const xc = xy[c * 2] as number;
    const yc = xy[c * 2 + 1] as number;
    const side = (xa - xc) * (y - yc) - (x - xc) * (ya - yc);
    if (yc <= y) {
      if (ya > y && side > 0) w++;
    } else if (ya <= y && side < 0) w--;
  }
  return w;
}

/** The sharp corners of a drawing's filled and spot shapes on screen, as `laid` places them. */
function corners(shapes: readonly Shape[], px: number): number[] {
  const k = px / CITIZEN_TALL;
  const out: number[] = [];
  for (const s of shapes)
    if (s.role === "fill" || s.role === "spot")
      s.corners.forEach((c, i) => {
        if (c) out.push((s.pts[i * 2] as number) * k, (s.pts[i * 2 + 1] as number) * k);
      });
  return out;
}

/**
 * Thin parts larger than this, in square px, count. Smaller ones are where two edges meet at a
 * slant, as an eye under a brim or an arm across a cloak; the largest of those on the sheet is
 * 2.2 px². The cowl's and the pointed hat's band's slivers that this was written for were 2.8 to
 * 5.8 px².
 */
const THIN_PART = 2.5;

/**
 * Each colour's parts thinner than `w` px: what a disc `w` across, inside the colour, cannot
 * reach. Within 2.5 px of a sharp corner (a blade's point, a hat's tip) nothing counts. Returns
 * the connected thin parts over THIN_PART, as "colour, area, where".
 */
function thinParts(l: Laid, sharp: readonly number[], w: number): string[] {
  const r2 = ((w / 2) * S - 0.5) ** 2;
  const pad = Math.ceil(w * S);
  const found: string[] = [];
  for (const rgb of new Set(l.top)) {
    if (rgb < 0) continue;
    let i0 = l.W;
    let j0 = l.H;
    let i1 = -1;
    let j1 = -1;
    for (let j = 0; j < l.H; j++)
      for (let i = 0; i < l.W; i++)
        if (l.top[j * l.W + i] === rgb) {
          i0 = Math.min(i0, i);
          j0 = Math.min(j0, j);
          i1 = Math.max(i1, i);
          j1 = Math.max(j1, j);
        }
    // The colour's box, with a margin of nothing round it.
    const W = i1 - i0 + 1 + pad * 2;
    const H = j1 - j0 + 1 + pad * 2;
    const mask = new Uint8Array(W * H);
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++)
        if (l.top[j * l.W + i] === rgb) mask[(j - j0 + pad) * W + (i - i0 + pad)] = 1;
    const out = dist2(mask, W, H, 0);
    const core = new Uint8Array(W * H);
    for (let q = 0; q < W * H; q++) if (mask[q] && (out[q] as number) > r2) core[q] = 1;
    const toCore = dist2(core, W, H, 1);
    const thin = new Uint8Array(W * H);
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const q = j * W + i;
        if (!mask[q] || (toCore[q] as number) <= r2) continue;
        const x = l.ox + (i - pad + i0 + 0.5) / S;
        const y = l.oy + (j - pad + j0 + 0.5) / S;
        let near = false;
        for (let c = 0; c < sharp.length && !near; c += 2)
          near = Math.hypot(x - (sharp[c] as number), y - (sharp[c + 1] as number)) <= 2.5;
        if (!near) thin[q] = 1;
      }
    // Connected thin parts, eight ways.
    const stack: number[] = [];
    for (let q0 = 0; q0 < W * H; q0++) {
      if (!thin[q0]) continue;
      thin[q0] = 0;
      stack.push(q0);
      let count = 0;
      let sx = 0;
      let sy = 0;
      while (stack.length) {
        const q = stack.pop() as number;
        count++;
        sx += q % W;
        sy += Math.floor(q / W);
        for (let v = -1; v <= 1; v++)
          for (let u = -1; u <= 1; u++) {
            const p = q + v * W + u;
            if (p >= 0 && p < W * H && thin[p]) {
              thin[p] = 0;
              stack.push(p);
            }
          }
      }
      const area = count / (S * S);
      if (area > THIN_PART) {
        const x = l.ox + (sx / count - pad + i0) / S;
        const y = l.oy + (sy / count - pad + j0) / S;
        found.push(
          `${rgb.toString(16)} ${area.toFixed(1)} px² at ${x.toFixed(1)}, ${y.toFixed(1)}`,
        );
      }
    }
  }
  return found;
}

/**
 * The squared distance in samples from each sample to the nearest sample where `grid` is `to`,
 * by the exact transform of Felzenszwalb and Huttenlocher, down the columns and then the rows.
 */
function dist2(grid: Uint8Array, W: number, H: number, to: 0 | 1): Float64Array {
  const FAR = 1e12;
  const d = new Float64Array(W * H);
  for (let q = 0; q < W * H; q++) d[q] = grid[q] === to ? 0 : FAR;
  const n = Math.max(W, H);
  const f = new Float64Array(n);
  const g = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  const line = (len: number): void => {
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    const meet = (q: number, p: number): number =>
      ((f[q] as number) + q * q - ((f[p] as number) + p * p)) / (2 * q - 2 * p);
    for (let q = 1; q < len; q++) {
      let s = meet(q, v[k] as number);
      // z[0] is minus infinity, so this stops at k = 0.
      while (s <= (z[k] as number)) {
        k--;
        s = meet(q, v[k] as number);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < len; q++) {
      while ((z[k + 1] as number) < q) k++;
      const p = v[k] as number;
      g[q] = (q - p) * (q - p) + (f[p] as number);
    }
  };
  for (let i = 0; i < W; i++) {
    for (let j = 0; j < H; j++) f[j] = d[j * W + i] as number;
    line(H);
    for (let j = 0; j < H; j++) d[j * W + i] = g[j] as number;
  }
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) f[i] = d[j * W + i] as number;
    line(W);
    for (let i = 0; i < W; i++) d[j * W + i] = g[i] as number;
  }
  return d;
}
