import { describe, expect, it } from "vitest";
import { frameOf } from "../citizen/figure.ts";
import { type Look, lookOf, NEWCOMER } from "../citizen/look.ts";
import { project } from "../citizen/mesh.ts";
import { type PlaceKind, placeDrawing } from "../landing/places.ts";
import {
  awakePoses,
  BUILDS_OF,
  EYE,
  FACINGS,
  FAMILIES,
  type Facing,
  type Family,
  type Frame,
  framesOf,
  HIDE,
  LEADER,
  LYING_FACINGS,
  LYING_POSES,
  lineFor,
  monsterFrame,
  OUTLINE,
  PALETTE,
  RED,
  REST_POSES,
  standingHeight,
} from "./c-monster.ts";
import { packAtlas } from "./c-monster-atlas.ts";

const SCALES = [40, 65, 270] as const;
const LANDING = 40;
/** The facings in which a monster turns at least partly toward the viewer. */
const TOWARD: readonly Facing[] = ["E", "SE", "S", "SW", "W"];

type Shape = readonly (readonly number[])[];

/** The pixels a set of polygons covers, sampled at each pixel's centre, keyed "x,y". */
function rasterise(polys: Shape, k = 1, dx = 0, dy = 0): Set<string> {
  const out = new Set<string>();
  for (const src of polys) {
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i < src.length; i += 2) {
      xs.push((src[i] as number) * k + dx);
      ys.push((src[i + 1] as number) * k + dy);
    }
    const n = xs.length;
    if (n < 3) continue;
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++)
      for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
        const cx = x + 0.5;
        const cy = y + 0.5;
        let inside = false;
        for (let i = 0, j = n - 1; i < n; j = i++) {
          const xi = xs[i] as number;
          const yi = ys[i] as number;
          const xj = xs[j] as number;
          const yj = ys[j] as number;
          if (yi > cy !== yj > cy && cx < ((xj - xi) * (cy - yi)) / (yj - yi) + xi)
            inside = !inside;
        }
        if (inside) out.add(`${x},${y}`);
      }
  }
  return out;
}

/** The bounds of a set of polygons: x0, y0, x1, y1. */
function boundsOf(polys: Shape): [number, number, number, number] {
  let x0 = Number.POSITIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (const p of polys)
    for (let i = 0; i < p.length; i += 2) {
      x0 = Math.min(x0, p[i] as number);
      x1 = Math.max(x1, p[i] as number);
      y0 = Math.min(y0, p[i + 1] as number);
      y1 = Math.max(y1, p[i + 1] as number);
    }
  return [x0, y0, x1, y1];
}

/**
 * A shape filled black and scaled to 12 px tall, as the sheet's silhouette row shows it, set with
 * the middle of its foot on (0, 0).
 */
function black12(polys: Shape): Set<string> {
  const [x0, y0, x1, y1] = boundsOf(polys);
  const k = 12 / (y1 - y0);
  return rasterise(polys, k, -((x0 + x1) / 2) * k, -y1 * k);
}

/** How far apart two masks are: the pixels in one and not the other, over the pixels in either. */
function apart(a: Set<string>, b: Set<string>): number {
  let both = 0;
  for (const key of a) if (b.has(key)) both++;
  const either = a.size + b.size - both;
  return (either - both) / either;
}

/** A monster's drawing without its ground shadow. */
const body = (f: Frame): Shape => f.paints.filter((p) => p.tag !== "shadow").map((p) => p.pts);

const SCALE_LOOK: Look = lookOf("jen");
/** A citizen at hour 1; `bare` leaves out what it holds (the weapon and the shield). */
const citizen = (facing: Facing, bare = false): Shape =>
  frameOf(SCALE_LOOK, NEWCOMER, "stand", facing)
    .parts.filter((p) => !bare || !(p.id.startsWith("w.") || p.id.startsWith("shield")))
    .flatMap((p) => p.polys.map((q) => q.pts));
const place = (kind: PlaceKind, build: number): Shape =>
  placeDrawing(kind, build, LANDING).ops.flatMap((op) => (op.k === "fill" ? [op.pts] : []));

describe("the monster sheet", () => {
  it("has a frame for every family, pose, facing and build, at all three scales", () => {
    for (const family of FAMILIES) {
      expect(framesOf(family)).toHaveLength(awakePoses(family).length * 8 + LYING_POSES.length * 4);
      for (let build = 0; build < BUILDS_OF[family]; build++)
        for (const { pose, facing } of framesOf(family))
          for (const px of build === 0 ? SCALES : [LANDING]) {
            const f = monsterFrame(family, pose, facing, px, build);
            expect(f, `${family} ${pose} ${facing} build ${build} @${px}`).not.toBeNull();
            expect(f?.paints.length).toBeGreaterThan(10);
            expect(f?.anchor).toEqual([0, 0]);
          }
      for (const pose of LYING_POSES)
        for (const facing of FACINGS)
          if (!(LYING_FACINGS as readonly Facing[]).includes(facing))
            expect(monsterFrame(family, pose, facing, LANDING)).toBeNull();
    }
  });

  it("uses only the brief's colours, with red only in the eyes and each red inside a pale eye", () => {
    const strays: string[] = [];
    for (const family of FAMILIES)
      for (let build = 0; build < BUILDS_OF[family]; build++)
        for (const { pose, facing } of framesOf(family)) {
          const f = monsterFrame(family, pose, facing, LANDING, build) as Frame;
          const eyes = f.paints.filter((p) => p.tag === "eye").map((p) => boundsOf([p.pts]));
          for (const p of f.paints) {
            if (!PALETTE.includes(p.rgb))
              strays.push(`${frameName(f)}: colour ${p.rgb.toString(16)}`);
            if ((p.rgb === RED) !== (p.tag === "red"))
              strays.push(`${frameName(f)}: red on ${p.tag}`);
            if (p.tag !== "red") continue;
            const [x0, y0, x1, y1] = boundsOf([p.pts]);
            const inEye = eyes.some((e) => e[0] <= x0 && e[1] <= y0 && e[2] >= x1 && e[3] >= y1);
            if (!inEye) strays.push(`${frameName(f)}: red outside an eye`);
          }
        }
    expect(strays).toEqual([]);
  });

  it("shows red eyes on every awake drawing turned toward the viewer, and none at rest or dead", () => {
    const wrong: string[] = [];
    for (const family of FAMILIES) {
      for (const pose of awakePoses(family))
        for (const facing of TOWARD) {
          const f = monsterFrame(family, pose, facing, LANDING) as Frame;
          if (!f.paints.some((p) => p.tag === "red")) wrong.push(`${frameName(f)}: no red`);
        }
      for (const pose of LYING_POSES)
        for (const facing of LYING_FACINGS) {
          const f = monsterFrame(family, pose, facing, LANDING) as Frame;
          const red = f.paints.some((p) => p.tag === "red");
          // A waking monster or a pack's sentinel lies head up with its eyes open, and shows them
          // when it lies turned toward the viewer. Every other lying drawing shows no red.
          if (pose !== "rest-up" ? red : (facing === "SE" || facing === "SW") && !red)
            wrong.push(`${frameName(f)}: red ${red}`);
        }
    }
    expect(wrong).toEqual([]);
  });

  it("sets each eye on whole pixels at landing scale, red with 1 px of pale rim all round", () => {
    const wrong: string[] = [];
    for (const family of FAMILIES)
      for (const facing of TOWARD) {
        const f = monsterFrame(family, "stand", facing, LANDING) as Frame;
        const eyes = f.paints.filter((p) => p.tag === "eye");
        const reds = f.paints.filter((p) => p.tag === "red");
        expect(eyes.every((e) => e.rgb === EYE)).toBe(true);
        const want = family === "fodder" ? [5, 3] : [4, 2];
        for (const e of eyes) {
          const [x0, y0, x1, y1] = boundsOf([e.pts]);
          if (
            x1 - x0 !== want[0] ||
            y1 - y0 !== want[0] ||
            x0 !== Math.round(x0) ||
            y0 !== Math.round(y0)
          )
            wrong.push(`${frameName(f)}: eye ${x1 - x0} x ${y1 - y0} at ${x0}, ${y0}`);
          const red = reds.find((r) => {
            const b = boundsOf([r.pts]);
            return b[0] >= x0 && b[2] <= x1 && b[1] >= y0 && b[3] <= y1;
          });
          if (!red) continue;
          const [rx0, ry0, rx1, ry1] = boundsOf([red.pts]);
          if (rx1 - rx0 !== want[1] || rx0 - x0 < 1 || x1 - rx1 < 1 || ry0 - y0 < 1 || y1 - ry1 < 1)
            wrong.push(`${frameName(f)}: red ${rx1 - rx0} px, rim ${rx0 - x0}/${x1 - rx1}`);
        }
      }
    expect(wrong).toEqual([]);
  });

  it("stands each family at the brief's height against a 40 px citizen", () => {
    // Overall, contour and ears and horns included.
    const tall = (family: Family, build = 0): number =>
      (standingHeight(family, build) * LANDING) / 250;
    // To the top of the skull: the fill without its contour or horns.
    const skull = (family: Family, build = 0): number => {
      const f = monsterFrame(family, "stand", "E", LANDING, build) as Frame;
      const fill = f.paints.filter((p) => !["outline", "line", "shadow", "horn"].includes(p.tag));
      return -boundsOf(fill.map((p) => p.pts))[1];
    };
    // The spider 20 px at most.
    expect(tall("fodder")).toBeLessThanOrEqual(20);
    // The hound about a citizen tall at the head, its ears a little over.
    for (const build of [0, 1, 2]) {
      expect(skull("hunter", build), `build ${build}`).toBeGreaterThanOrEqual(34);
      expect(tall("hunter", build), `build ${build}`).toBeLessThanOrEqual(50);
    }
    // The leader a head taller than the lean hound: a citizen's head is about 6 px at 40.
    expect(tall("hunter", LEADER) - tall("hunter", 0)).toBeGreaterThanOrEqual(5);
    // The brute 60 px to its skull, its horns curving up from there.
    expect(skull("brute")).toBeGreaterThanOrEqual(56);
    expect(skull("brute")).toBeLessThanOrEqual(64);
    expect(tall("elite")).toBeGreaterThanOrEqual(60);
    expect(tall("elite")).toBeLessThanOrEqual(80);
  });

  it("gives the three hound builds outlines of their own", () => {
    // Each build against each other in black at landing scale, side on and three-quarter.
    for (const facing of ["E", "SE"] as const)
      for (let a = 0; a < BUILDS_OF.hunter; a++)
        for (let b = a + 1; b < BUILDS_OF.hunter; b++) {
          const fa = rasterise(body(monsterFrame("hunter", "stand", facing, LANDING, a) as Frame));
          const fb = rasterise(body(monsterFrame("hunter", "stand", facing, LANDING, b) as Frame));
          expect(apart(fa, fb), `${facing} build ${a}/${b}`).toBeGreaterThan(0.12);
        }
  });

  it("draws one dark contour round each body, 2 px at landing scale", () => {
    expect(lineFor(LANDING)).toBe(2);
    for (const family of FAMILIES) {
      const f = monsterFrame(family, "stand", "SE", LANDING) as Frame;
      const outline = rasterise(f.paints.filter((p) => p.tag === "outline").map((p) => p.pts));
      // The spider's legs are bare 2 px strokes, left out of the contour so a swarm doesn't read
      // as one dark mass; everything else is inside it.
      const fill = rasterise(
        f.paints.filter((p) => p.tag !== "shadow" && p.tag !== "leg").map((p) => p.pts),
      );
      // The contour covers every pixel the body does, so nothing pokes out past it.
      for (const key of fill) expect(outline.has(key), `${family} ${key}`).toBe(true);
      expect(f.paints.filter((p) => p.tag === "outline").every((p) => p.rgb === OUTLINE)).toBe(
        true,
      );
    }
  });

  it("puts a bite on every contact frame, at the front along the facing", () => {
    for (const family of FAMILIES)
      for (const facing of ["E", "W"] as const) {
        const f = monsterFrame(family, "contact", facing, LANDING) as Frame;
        expect(f.bite, `${family} ${facing}`).not.toBeNull();
        const [bx] = f.bite as readonly [number, number];
        expect(facing === "E" ? bx > 0 : bx < 0, `${family} ${facing} bite at ${bx}`).toBe(true);
      }
  });

  it("curls each rest drawing lower than the standing body", () => {
    for (const family of FAMILIES)
      for (const pose of REST_POSES.filter((p) => p !== "rest-up"))
        for (const facing of LYING_FACINGS) {
          const rest = monsterFrame(family, pose, facing, LANDING) as Frame;
          const stand = monsterFrame(family, "stand", facing, LANDING) as Frame;
          expect(-rest.box[1], `${family} ${pose} ${facing}`).toBeLessThan(-stand.box[1]);
        }
  });

  it("tells the four families and a citizen apart in black at 12 px tall, facing E and SE", () => {
    const close: string[] = [];
    for (const facing of ["E", "SE"] as const) {
      const shapes: [string, Set<string>][] = [
        ...FAMILIES.map(
          (f) =>
            [f, black12(body(monsterFrame(f, "stand", facing, 250) as Frame))] as [
              string,
              Set<string>,
            ],
        ),
        ["citizen", black12(citizen(facing))],
      ];
      for (let i = 0; i < shapes.length; i++)
        for (let j = i + 1; j < shapes.length; j++) {
          const [na, a] = shapes[i] as [string, Set<string>];
          const [nb, b] = shapes[j] as [string, Set<string>];
          const d = apart(a, b);
          if (d < 0.3) close.push(`${facing} ${na}/${nb}: ${d.toFixed(3)}`);
        }
    }
    expect(close).toEqual([]);
  });

  it("keeps every family apart from a den, a crag, a scrap heap and a standing stone at 12 px", () => {
    const places: [string, Set<string>][] = [
      ["den", black12(place("den", 0))],
      ["crag", black12(place("rock", 2))],
      ["heap", black12(place("heap", 0))],
      ["stone", black12(place("stone", 0))],
    ];
    const close: string[] = [];
    for (const facing of ["E", "SE"] as const)
      for (const family of FAMILIES) {
        const m = black12(body(monsterFrame(family, "stand", facing, 250) as Frame));
        for (const [name, p] of places) {
          const d = apart(m, p);
          if (d < 0.3) close.push(`${facing} ${family}/${name}: ${d.toFixed(3)}`);
        }
      }
    expect(close).toEqual([]);
  });

  it("lights a spider's body and keeps the shade on its legs; at rest body and legs go pale", () => {
    const AWAKE_BODY = [HIDE.base, HIDE.light, HIDE.top];
    const PALE = [HIDE.light, HIDE.top];
    for (const facing of FACINGS)
      for (const pose of awakePoses("fodder")) {
        const f = monsterFrame("fodder", pose, facing, LANDING) as Frame;
        for (const p of f.paints) {
          if (p.tag === "leg")
            expect([HIDE.base, HIDE.shade], `${pose} ${facing}`).toContain(p.rgb);
          if (p.tag === "hide") expect(AWAKE_BODY, `${pose} ${facing} body`).toContain(p.rgb);
        }
      }
    for (const facing of LYING_FACINGS)
      for (const pose of ["rest", "rest-low"] as const) {
        const f = monsterFrame("fodder", pose, facing, LANDING) as Frame;
        for (const p of f.paints)
          if (p.tag === "leg" || p.tag === "hide")
            expect(PALE, `${pose} ${facing} ${p.tag}`).toContain(p.rgb);
      }
  });

  it("builds the brute widest at the shoulder, twice a citizen across, with its teeth readable", () => {
    // Row widths of a mask, top to bottom.
    const rows = (mask: Set<string>): number[] => {
      const by = new Map<number, number[]>();
      for (const key of mask) {
        const [x, y] = key.split(",").map(Number) as [number, number];
        by.set(y, [...(by.get(y) ?? []), x]);
      }
      return [...by.keys()]
        .sort((a, b) => a - b)
        .map((y) => {
          const xs = by.get(y) as number[];
          return Math.max(...xs) - Math.min(...xs) + 1;
        });
    };
    for (const facing of ["SE", "S", "SW"] as const) {
      // Twice a citizen's width at the shoulder (art.md, section 6): its body, not what it holds,
      // across the rows within a pixel of its shoulder joints.
      const cit = citizen(facing, true);
      const [, cy0, , cy1] = boundsOf(cit);
      const k = LANDING / (cy1 - cy0);
      const arms = frameOf(SCALE_LOOK, NEWCOMER, "stand", facing).skeleton.arms;
      const line = Math.floor(((project(arms[0].root)[1] + project(arms[1].root)[1]) / 2) * k);
      const across = [...rasterise(cit, k)]
        .map((key) => key.split(",").map(Number) as [number, number])
        .filter(([, y]) => Math.abs(y - line) <= 1)
        .map(([x]) => x);
      const citizenW = Math.max(...across) - Math.min(...across) + 1;
      const f = monsterFrame("brute", "stand", facing, LANDING) as Frame;
      // The body alone: no club, no horns, no contour.
      const torso = rasterise(
        f.paints
          .filter((p) => !["shadow", "outline", "line", "club", "horn"].includes(p.tag))
          .map((p) => p.pts),
      );
      const w = rows(torso);
      const cut = Math.round(w.length * 0.45);
      const shoulder = Math.max(...w.slice(0, cut));
      expect(shoulder, `${facing} shoulder`).toBeGreaterThanOrEqual(2 * citizenW);
      // Wider at the shoulder than at the legs, so it never reads as a mound or a slab. The middle
      // band is left out: seen from the front the head hangs there, forward of the shoulders.
      expect(shoulder, `${facing} widest at the shoulder`).toBeGreaterThan(
        Math.max(...w.slice(Math.round(w.length * 0.8))),
      );
      // Four to six teeth, each at least 1 by 2 px of paper.
      const teeth = f.paints.filter((p) => p.tag === "tooth");
      expect(teeth.length, `${facing} teeth`).toBeGreaterThanOrEqual(4);
      expect(teeth.length, `${facing} teeth`).toBeLessThanOrEqual(6);
      for (const t of teeth) {
        const [x0, y0, x1, y1] = boundsOf([t.pts]);
        expect(x1 - x0).toBeGreaterThanOrEqual(1);
        expect(y1 - y0).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("shows the brute's face past its shoulders from behind, standing and at rest", () => {
    const face = (f: Frame): boolean => f.paints.some((p) => p.tag === "eye" || p.tag === "tooth");
    for (const facing of ["N", "NE", "NW"] as const)
      expect(face(monsterFrame("brute", "stand", facing, LANDING) as Frame), facing).toBe(true);
    for (const pose of REST_POSES)
      for (const facing of ["NE", "NW"] as const)
        expect(
          face(monsterFrame("brute", pose, facing, LANDING) as Frame),
          `${pose} ${facing}`,
        ).toBe(true);
  });

  it("draws the hound and the elite facing N or S lying across the screen, not upright", () => {
    // Facing N or S the body keeps most of its side-on length across the screen. Drawn only a
    // little off the line of sight it kept under 60% of it and read as an upright post.
    const wide = (f: Frame): number => {
      const [x0, , x1] = boundsOf(body(f));
      return x1 - x0;
    };
    for (const family of ["hunter", "elite"] as const)
      for (const facing of ["N", "S"] as const)
        for (const pose of ["stand", "walk0", "walk1", "contact"] as const) {
          const side = wide(monsterFrame(family, pose, "E", LANDING) as Frame);
          const f = monsterFrame(family, pose, facing, LANDING) as Frame;
          expect(wide(f) / side, `${family} ${pose} ${facing}`).toBeGreaterThan(0.75);
        }
  });

  it("packs every frame into the atlas at each scale, with no two cells overlapping", () => {
    for (const px of SCALES) {
      const atlas = packAtlas(px);
      const total = FAMILIES.reduce((n, f) => n + framesOf(f).length, 0);
      expect(atlas.cells.size).toBe(total);
      const cells = [...atlas.cells.values()];
      for (const c of cells) {
        expect(c.x + c.w).toBeLessThanOrEqual(atlas.width);
        if (c.pose === "contact") expect(c.bite).not.toBeNull();
      }
      for (let i = 0; i < cells.length; i++)
        for (let j = i + 1; j < cells.length; j++) {
          const a = cells[i] as (typeof cells)[number];
          const b = cells[j] as (typeof cells)[number];
          expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(
            true,
          );
        }
    }
  });
});

function frameName(f: Frame): string {
  return `${f.family} ${f.pose} ${f.facing}${f.build ? ` build ${f.build}` : ""}`;
}
