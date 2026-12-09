// The citizen drawn over a skeleton: the solids and the cloth for one look,
// turned to a facing, projected and shaded. A frame is a list of parts in
// drawing order, in screen units (250 to the standing figure, y down) with
// the ground anchor at (0, 0).

import {
  BELT,
  BLADE,
  BRASS,
  CANVAS,
  CANVAS_BACK,
  CUFF,
  DYE_TONES,
  GAUNTLET,
  GRIP,
  IRON,
  LEATHER,
  type Look,
  SLOT,
  SLOT_WARM,
  type Tones,
} from "./look.ts";
import {
  along,
  depthOf,
  ellipsoid,
  type Level,
  loft,
  type Mesh,
  meshes,
  order,
  type Part2,
  type Part3,
  project,
  render,
  segment,
  sheet,
  slab,
  tube,
  VIEW,
} from "./mesh.ts";
import {
  BAR_LONG,
  BLADE_LONG,
  bladeTip,
  type Facing,
  FILE_HANDLE,
  FILE_LONG,
  GATHER_POSES,
  HAFT_LONG,
  HAMMER_HAFT,
  HAMMER_HEAD,
  HAMMER_THICK,
  hammerHead,
  isDuty,
  LADLE_LONG,
  type Limb,
  LOAD_TALL,
  PICK_HALF,
  PIECE_LONG,
  type Pose,
  pickHead,
  ROD_HOOK,
  ROD_LONG,
  SCRAP_TALL,
  SCRAP_WIDE,
  SHEATH_LONG,
  type Skeleton,
  scabbardOf,
  skeletonOf,
  type Tool,
  toolEnd,
  turn,
} from "./pose.ts";
import { add, type Basis, dot, len, mul, norm, rad, sub, type V, at as within } from "./vec.ts";

export interface Frame {
  readonly look: Look;
  readonly pose: Pose;
  readonly facing: Facing;
  readonly parts: readonly Part2[];
  /** The blade's tip on screen, for the strike's contact frame. */
  readonly tip: readonly [number, number] | null;
  /**
   * Midway between the fists on screen, on the aid's kneel: where the hands meet the body. On the
   * pickup, the left hand reaching for the drop.
   */
  readonly hand: readonly [number, number] | null;
  /**
   * On a work drawing, the point on screen that goes on the site: the pick's point in `seam-b`,
   * midway between the fists in `pile-a` and the bar's tip in `chest-a`. Each pair shares its
   * point, so a worker stays put while the drawings alternate.
   */
  readonly work: readonly [number, number] | null;
  /** The ground shadow under the feet: middle and radii. */
  readonly shadow: readonly [number, number, number, number];
  /** The skeleton in world coordinates, for the construction drawing and the tests. */
  readonly skeleton: Skeleton;
}

const flat = (c: string): Tones => [c, c, c];

/** Linear lookup of a loft's radii at a height. */
function radiiAt(levels: readonly Level[], z: number): [number, number] {
  const first = levels[0] as Level;
  const last = levels[levels.length - 1] as Level;
  if (z <= first[0]) return [first[1], first[2]];
  if (z >= last[0]) return [last[1], last[2]];
  for (let i = 0; i + 1 < levels.length; i++) {
    const a = levels[i] as Level;
    const b = levels[i + 1] as Level;
    if (z <= b[0]) {
      const k = (z - a[0]) / (b[0] - a[0]);
      return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    }
  }
  return [last[1], last[2]];
}

// Body measures, in the rib cage's frame (origin at the waist) and the pelvis's (at the hips).
const RIB: readonly Level[] = [
  [-6, 23, 15],
  [6, 26, 16.5],
  [22, 30, 18.5],
  [38, 31, 19],
  [48, 28.5, 17.5],
  [55, 22, 14],
  [60, 15, 11],
];
const PELVIS: readonly Level[] = [
  [-6, 21, 14],
  [0, 25, 15.5],
  [8, 27, 16.5],
  [17, 26, 16],
  [23, 25, 15.5],
];
/**
 * How far out to the left of the middle the cape's free edge reaches, at the shoulder and at the
 * hip. It also runs 28 back from the side of the chest, so it shows from the side.
 */
const CAPE_EDGE_TOP = 46;
const CAPE_EDGE_HIP = 50;
/** How far out behind the right shoulder the cowl's end hangs. */
const COWL_TAIL = 22;
/** Under the waist, cloth hangs round the hips at this size. */
const HIPS: readonly Level[] = [
  [-60, 30, 21],
  [0, 28, 18],
  [24, 26.5, 17],
];

// Helms, in the head's frame (origin at the neck, 6 below the rim).
const DOME: readonly Level[] = [
  [6, 23, 24.5, 0, -1],
  [13, 25, 26.5, 0, -1],
  [23, 26, 27.5, 0, -1],
  [33, 25.5, 27, 0, -1],
  [42, 22.5, 24, 0, -1],
  [49, 17.5, 18.5, 0, -1],
  [54, 11, 11.5, 0, -1],
  [57, 4, 4.2, 0, -1],
];
const KETTLE_LOW: readonly Level[] = [
  [6, 23, 24.5, 0, -1],
  [13, 25, 26.5, 0, -1],
  [23, 25.5, 27, 0, -1],
];
const KETTLE_BOWL: readonly Level[] = [
  [22, 25.5, 27, 0, -1],
  [31, 25, 26.5, 0, -1],
  [40, 21.5, 23, 0, -1],
  [46, 15, 16, 0, -1],
  [50, 7, 7.5, 0, -1],
];
const BRIM: readonly Level[] = [
  [21, 38.5, 40, 0, -1],
  [23.5, 39, 40.5, 0, -1],
  [25, 36, 37.5, 0, -1],
];
/** The coif's hood: one slope from under the cap's edge out to the pauldrons, no notch at the neck. */
const HOOD: readonly Level[] = [
  [-14, 44, 31, 0, -4],
  [-6, 40.5, 30, 0, -3],
  [6, 35.5, 29, 0, -1],
  [18, 31.5, 28.5, 0, -1],
  [28, 28, 28, 0, -1],
  [36, 25, 25.5, 0, -1],
  [45, 19, 20, 0, -1],
  [50, 12, 12.5, 0, -1],
  [53, 5, 5, 0, -1],
];
/** The pale frame round the coif's opening runs round the front from this angle to its mirror. */
const FACE_FROM = 42;
const CAP: readonly Level[] = [
  [33, 28.5, 29.5, 0, -1],
  [41, 24.5, 25.5, 0, -1],
  [48, 18.5, 19.5, 0, -1],
  [53, 11, 11.5, 0, -1],
  [57, 4, 4, 0, -1],
];

/** A point on a loft's surface at an angle (0 right, 90 forward, 180 left, 270 back). */
function onSurface(b: Basis, levels: readonly Level[], deg: number, z: number, lift: number): V {
  const [rx, ry] = radiiAt(levels, z);
  const a = (deg * Math.PI) / 180;
  const cy = (levels[0] as Level)[4] ?? 0;
  return within(b, [(rx + lift) * Math.cos(a), (ry + lift) * Math.sin(a) + cy, z]);
}

/** A patch of a loft's surface between two angles and two heights, raised by `lift`. */
function patch(
  b: Basis,
  levels: readonly Level[],
  from: number,
  to: number,
  z0: number,
  z1: number,
  lift: number,
  nu = 5,
  nv = 3,
): Mesh {
  return sheet(
    (u, v) => onSurface(b, levels, from + (to - from) * u, z1 + (z0 - z1) * v, lift),
    nu,
    nv,
    (_u, v) => within(b, [0, 0, z1 + (z0 - z1) * v]),
  );
}

/** A band along a path of (angle, height) over a surface, `half` wide each side. */
function band(
  b: Basis,
  levels: readonly Level[],
  path: readonly (readonly [number, number])[],
  half: number,
  lift: number,
): Mesh {
  const steps = 10;
  const samples: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * (path.length - 1);
    const k = Math.min(path.length - 2, Math.floor(t));
    const f = t - k;
    const p = path[k] as readonly [number, number];
    const q = path[k + 1] as readonly [number, number];
    samples.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]);
  }
  return sheet(
    (u, v) => {
      const i = Math.round(u * steps);
      const [a, z] = samples[i] as [number, number];
      const prev = samples[Math.max(0, i - 1)] as [number, number];
      const next = samples[Math.min(steps, i + 1)] as [number, number];
      const r = radiiAt(levels, z)[0];
      // Across the band, perpendicular to its run over the surface.
      const ds = ((next[0] - prev[0]) * Math.PI * r) / 180;
      const dz = next[1] - prev[1];
      const l = Math.hypot(ds, dz) || 1;
      const off = (v - 0.5) * 2 * half;
      const da = ((-dz / l) * off * 180) / (Math.PI * r);
      return onSurface(b, levels, a + da, z + (ds / l) * off, lift);
    },
    steps,
    1,
    (u) => within(b, [0, 0, (samples[Math.round(u * steps)] as [number, number])[1]]),
  );
}

/** Where a point is in a frame's own coordinates. */
const local = (b: Basis, p: V): V => {
  const d = sub(p, b.o);
  return [dot(d, b.x), dot(d, b.y), dot(d, b.z)];
};

/**
 * Cloth hanging from the hips round to `deg`, `w` of the way down (0 at the belt, 1 at the
 * hem): pushed forward by the leading knee in front and back by the trailing knee behind.
 */
function hemPush(deg: number, w: number, knees: readonly V[]): [number, number] {
  const s = Math.sin((deg * Math.PI) / 180);
  const fore = Math.max(0, ...knees.map((k) => k[1] - 4));
  const aft = Math.min(0, ...knees.map((k) => k[1] + 4));
  return [0, w * w * (s > 0 ? fore * s : aft * -s)];
}

/** A panel of cloth hanging from the hips between two angles, from z0 down to the hem. */
function skirt(
  pelvis: Basis,
  knees: readonly V[],
  from: number,
  to: number,
  top: number,
  hem: (deg: number) => number,
  nu = 6,
): Mesh {
  return sheet(
    (u, v) => {
      const deg = from + (to - from) * u;
      const z = top + (hem(deg) - top) * v;
      const [rx, ry] = radiiAt(HIPS, z);
      const a = (deg * Math.PI) / 180;
      const [dx, dy] = hemPush(deg, v, knees);
      const flare = 3 + v * 5;
      return within(pelvis, [(rx + flare) * Math.cos(a) + dx, (ry + flare) * Math.sin(a) + dy, z]);
    },
    nu,
    4,
    (_u, v) => within(pelvis, [0, 0, top + (hem(90) - top) * v]),
  );
}

function limbParts(
  limb: Limb,
  name: [string, string],
  tones: [Tones, Tones],
  r: [number, number, number, number],
  bias = 0,
): Part3[] {
  const s = limb.side;
  return [
    {
      id: `${name[0]}.${s}`,
      tones: tones[0],
      mesh: segment(limb.root, limb.joint, r[0], r[1]),
      bias,
    },
    {
      id: `${name[1]}.${s}`,
      tones: tones[1],
      mesh: segment(limb.joint, limb.end, r[2], r[3]),
      bias,
      flecks: tones[1] === IRON,
    },
  ];
}

/** The hilt: guard, grip and pommel, guard at `guard` with the blade running along `toward`. */
function hilt(guard: V, toward: V, width: V, id: string): Part3[] {
  return [
    {
      id: `${id}.grip`,
      tones: GRIP,
      mesh: segment(sub(guard, mul(toward, 2)), sub(guard, mul(toward, 35)), 3.6, 3.6, 8),
    },
    {
      id: `${id}.guard`,
      tones: BRASS,
      mesh: segment(add(guard, mul(width, -13)), add(guard, mul(width, 13)), 3.4, 3.4, 8),
      over: [`${id}.grip`],
    },
    {
      id: `${id}.pommel`,
      tones: BRASS,
      mesh: ellipsoid(
        along(sub(guard, mul(toward, 40)), sub(guard, mul(toward, 41))),
        5.6,
        5.6,
        5.6,
        -1,
        1,
        4,
        10,
      ),
      over: [`${id}.grip`],
    },
  ];
}

/**
 * The blade's steel, guard to tip, `half` wide each side of its middle. It is painted in fixed
 * tones rather than by the light, so it is the same sword in every facing: the face toward the
 * viewer in the light tone, the bevel along its lower or right edge in the base, and a groove
 * down the first part of the face in the shade. The `small` blade, for the landing size, has
 * no groove and its tones one step down (see BLADE_SMALL). A blade lying flat on the ground is
 * seen at a low angle, so it gets the narrow bevel too, or the bevel would show as wide as the face.
 */
function bladeMesh(
  guard: V,
  toward: V,
  width: V,
  half: number,
  small: boolean,
  lying = false,
): Mesh {
  let thick = norm(cross3(toward, width));
  if (dot(thick, VIEW) < 0) thick = mul(thick, -1);
  // The edge on the lower or right side of the screen gets the base-tone bevel.
  const [sx, sy] = project(width);
  const low = sx + sy > 0 ? 1 : -1;
  // At landing size the bevel is a narrow strip, so the face keeps most of the width.
  const bevel = small || lying ? 0.86 : 0.62;
  const ring = (s: number, k: number): V[] => {
    const c = add(guard, mul(toward, s));
    const w = half * k;
    const t = 1.8 * k;
    const at = (a: number, b: number): V => add(c, add(mul(width, a * w * low), mul(thick, b * t)));
    // Round the section: low edge, low bevel's top, fuller, high bevel's top, high edge, back.
    return [
      at(1, 0),
      at(bevel, 1),
      at(0.16, 0.7),
      at(-0.16, 0.7),
      at(-bevel, 1),
      at(-1, 0),
      at(-bevel, -1),
      at(bevel, -1),
    ];
  };
  const groove = BLADE_LONG * 0.62;
  const verts = [
    ...ring(2, 1),
    ...ring(groove, 0.97),
    ...ring(BLADE_LONG - 18, 0.9),
    add(guard, mul(toward, BLADE_LONG)),
  ];
  const tip = 24;
  // Tones round the section, from the low edge: bevel, face, fuller, face, face, then the back.
  // Lying flat, it is one piece of steel under one light: which bevel and edge face the viewer
  // changes with the facing, so all of it takes the face's tone and only the groove shows.
  const light = small ? 1 : 2;
  const round = (grooved: boolean): (0 | 1 | 2)[] =>
    lying
      ? [light, light, grooved && !small ? 0 : light, light, light, light, light, light]
      : small
        ? [0, 1, 1, 1, 1, 0, 0, 0]
        : [1, 2, grooved ? 0 : 2, 2, 2, 0, 0, 0];
  const faces: number[][] = [];
  const refs: V[] = [];
  const tones: (0 | 1 | 2)[] = [];
  const mid = add(guard, mul(toward, BLADE_LONG / 2));
  for (let r = 0; r < 2; r++) {
    const shown = round(r === 0);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      faces.push([r * 8 + i, r * 8 + j, (r + 1) * 8 + j, (r + 1) * 8 + i]);
      refs.push(mid);
      tones.push(shown[i] as 0 | 1 | 2);
    }
  }
  const point = round(false);
  for (let i = 0; i < 8; i++) {
    faces.push([16 + i, 16 + ((i + 1) % 8), tip]);
    refs.push(add(guard, mul(toward, BLADE_LONG - 10)));
    tones.push(point[i] as 0 | 1 | 2);
  }
  faces.push([0, 1, 2, 3, 4, 5, 6, 7]);
  refs.push(mid);
  tones.push(lying ? light : small ? 0 : 1);
  return { verts, faces, refs, tones };
}

/**
 * At landing size each material keeps two values, shade and base, which would turn the blade's
 * face grey, so the blade drawn there carries the steel's base and light in those two places.
 */
const BLADE_SMALL: Tones = [BLADE[1], BLADE[2], BLADE[2]];
/** The bundle on a body down at landing size: the canvas's base and light (partsOf). */
const CANVAS_SMALL: Tones = [CANVAS[1], CANVAS[2], CANVAS[2]];
/** Half the small blade's width: 3.2 px across at 40 px, so 2 px inside its 1 px outline. */
const BLADE_SMALL_HALF = 12;

const cross3 = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/**
 * Whether the body lies on the ground. Cloth that hangs free (the cape's edge, the cowl's tail,
 * the coif's peak) is drawn hanging from a standing body, so on a lying one it is laid on the
 * ground or along the back instead of standing up off it.
 */
const isLying = (sk: Skeleton): boolean => sk.chest.z[2] < 0.5;

function helmParts(head: Basis, look: Look, lying: boolean): Part3[] {
  const parts: Part3[] = [];
  /** The opening, `half` degrees each side of the front, with its warm plane left of middle. */
  const slot = (
    levels: readonly Level[],
    z0: number,
    z1: number,
    base: string,
    half = 28,
  ): void => {
    parts.push(
      {
        id: "helm.slot",
        tones: flat(SLOT),
        mesh: patch(head, levels, 90 - half, 90 + half, z0, z1, 0.7),
        over: [base],
      },
      {
        id: "helm.warm",
        tones: flat(SLOT_WARM),
        mesh: patch(head, levels, 90 - half / 2, 90 + half * 0.29, z0 + 3, z1 - 4, 1.1, 3, 2),
        over: ["helm.slot"],
        fine: true,
      },
    );
  };
  const crownLine = (levels: readonly Level[], from: number, r: number): Part3 => {
    const top = (levels[levels.length - 1] as Level)[0];
    const path: V[] = [];
    for (let z = from; z < top - 1; z += 4) path.push(onSurface(head, levels, 90, z, r * 0.6));
    path.push(within(head, [0, -1, top + r * 0.6]));
    for (let z = top - 2; z >= from - 4; z -= 4)
      path.push(onSurface(head, levels, 270, z, r * 0.6));
    return {
      id: "helm.ridge",
      tones: IRON,
      mesh: tube(path, [r * 0.6, ...path.slice(1).map(() => r)], false, 6),
    };
  };
  const helm = (levels: readonly Level[], id = "helm"): Part3 => ({
    id,
    tones: IRON,
    mesh: loft(head, levels, 16),
    over: ["collar", "dye.roll"],
    flecks: true,
  });
  if (look.helm === "dome") {
    parts.push(helm(DOME), crownLine(DOME, 30, 3));
    slot(DOME, 10, 26, "helm");
    const nape: V[] = [];
    for (let a = 214; a <= 326; a += 14) nape.push(onSurface(head, DOME, a, 9, 2.5));
    parts.push({
      id: "helm.nape",
      tones: IRON,
      mesh: tube(nape, [3, 4.6, 4.6, 4.6, 4.6, 4.6, 4.6, 4.6, 3], false, 7),
    });
  } else if (look.helm === "comb") {
    parts.push(helm(DOME));
    slot(DOME, 10, 26, "helm");
    // A fore-and-aft comb over the crown, 14 proud of the dome at the front and 6 at the nape,
    // thick enough to stay a peak when seen end on.
    const base: V[] = [];
    const tip: V[] = [];
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const ang = Math.PI * (0.12 + 0.8 * t);
      const z = 30 + 27 * Math.sin(ang);
      const y = 27 * Math.cos(ang) - 1;
      const h = t < 0.5 ? 14 : 14 - 16 * (t - 0.5);
      const out = norm([0, Math.cos(ang), Math.sin(ang)]);
      base.push(within(head, [0, y - out[1] * 2, z - out[2] * 2]));
      tip.push(within(head, [0, y + out[1] * h, z + out[2] * h]));
    }
    parts.push({
      id: "helm.fin",
      tones: IRON,
      mesh: slab([...base, ...tip.reverse()], head.x, 8),
      over: ["helm"],
      flecks: true,
    });
  } else if (look.helm === "kettle") {
    parts.push(helm(KETTLE_LOW, "helm.low"));
    slot(KETTLE_LOW, 9, 20, "helm.low");
    parts.push(
      {
        id: "helm.cloth",
        tones: CANVAS_BACK,
        mesh: sheet(
          (u, v) => onSurface(head, KETTLE_LOW, 210 + 120 * u, 20 - 30 * v, 1.5 + v * 5),
          6,
          3,
          (_u, v) => within(head, [0, 0, 20 - 30 * v]),
        ),
        sheet: true,
        over: ["collar", "helm.low"],
      },
      {
        id: "helm.brim",
        tones: IRON,
        mesh: loft(head, BRIM, 18),
        over: ["helm.low", "helm.slot", "helm.warm", "helm.cloth"],
        flecks: true,
      },
      { ...helm(KETTLE_BOWL), over: ["helm.brim"] },
      { ...crownLine(KETTLE_BOWL, 30, 2.4), over: ["helm"] },
    );
  } else {
    // A hood of dark canvas that slopes from the cap's edge to the shoulders, under a shallow
    // iron cap over the top two fifths of the head. The pale tone is only on the front, as a
    // wide frame round the opening.
    parts.push(
      {
        id: "helm.hood",
        tones: CANVAS_BACK,
        mesh: loft(head, HOOD, 16),
        over: ["collar", "dye.roll", "dye.drop", "dye.drapeB"],
      },
      {
        id: "helm.face",
        tones: CANVAS,
        mesh: sheet(
          (u, v) => {
            // Flatter than the hood, so its sides turn toward the front and none of it shows
            // from behind.
            const z = 33 - 43 * v;
            const [rx, ry] = radiiAt(HOOD, z);
            const a = ((FACE_FROM + (180 - 2 * FACE_FROM) * u) * Math.PI) / 180;
            const y = (ry + 0.35) * Math.sin(a);
            const chord = (ry + 0.35) * Math.sin((FACE_FROM * Math.PI) / 180);
            const cy = (HOOD[0] as Level)[4] ?? 0;
            return within(head, [(rx + 0.35) * Math.cos(a), chord + (y - chord) * 0.5 + cy, z]);
          },
          8,
          4,
          (_u, v) => within(head, [0, 0, 33 - 43 * v]),
        ),
        over: ["helm.hood"],
      },
    );
    slot(HOOD, 8, 22, "helm.face", 16);
    parts.push(
      { ...helm(CAP), over: ["helm.hood", "helm.face", "helm.slot"] },
      {
        // The peak rises off the back of the crown to a point above it, then falls back and to
        // the left as a tail. The point clears the head from SE and NW, where a tail alone lies
        // across it, and from no side does the tail hang straight down the middle of the hood.
        id: "helm.peak",
        tones: CANVAS_BACK,
        mesh: (() => {
          // One curve from the crown up over a point and down to the tip, 7.5 thick at the
          // crown and 3 at the tip.
          // Face down the tail lies back over the nape instead, toward the shoulders.
          const [b, q, t]: [V, V, V] = lying
            ? [
                [3, -20, 46],
                [3.5, -34, 18],
                [-14, -40, -20],
              ]
            : [
                [3, -20, 46],
                [3.5, -24, 92],
                [-14, -52, 36],
              ];
          const path = Array.from({ length: 9 }, (_, i) => {
            const s = i / 8;
            const p = add(add(mul(b, (1 - s) ** 2), mul(q, 2 * s * (1 - s))), mul(t, s * s));
            return within(head, p);
          });
          return tube(
            path,
            path.map((_, i) => 7.5 - (4.5 * i) / 8),
            false,
            10,
          );
        })(),
        over: ["helm.hood", "helm"],
      },
    );
  }
  return parts;
}

function clothParts(sk: Skeleton, look: Look): Part3[] {
  const tones = DYE_TONES[look.dye];
  const { chest, pelvis } = sk;
  const lying = isLying(sk);
  const knees = sk.legs.map((l) => local(pelvis, l.joint));
  const dyed = (id: string, mesh: Mesh, over: string[] = [], bias = 0): Part3 => ({
    id,
    tones,
    // Cloth that reaches the ground, on a body down or kneeling, lies on it.
    mesh: { ...mesh, verts: mesh.verts.map((p): V => [p[0], p[1], Math.max(0.5, p[2])]) },
    sheet: true,
    dyed: true,
    over,
    bias,
  });
  switch (look.cut) {
    case "cape": {
      // A half-cape over the left shoulder and across the back to the right hip, forked at the
      // end, held on by a band from the left of the collar across the chest to under the right
      // arm. Its free edge hangs down the left side behind the arm and stands out past it.
      const over = patch(chest, RIB, 104, 236, 18, 58, 3.5, 6, 3);
      const sash = band(
        chest,
        RIB,
        [
          [142, 56],
          [112, 50],
          [82, 43],
          [52, 36],
          [24, 30],
          [4, 28],
        ],
        12,
        3,
      );
      const edge = sheet(
        (u, v) => {
          // u runs out from the side of the chest, v down from under the pauldron to the hip.
          // It widens as it falls and wraps back round the side, and its hem drops to the outside.
          const inner = -40 - 2 * v;
          const outer = -(CAPE_EDGE_TOP + (CAPE_EDGE_HIP - CAPE_EDGE_TOP) * v);
          const x = inner + (outer - inner) * u;
          const z = 56 - (76 + 10 * u) * v;
          // Face down, the edge falls off the side to the ground rather than standing up.
          return within(chest, [x, lying ? -4 + 16 * u - 4 * v : -4 - 28 * u - 4 * v, z]);
        },
        3,
        5,
        (_u, v) => within(chest, [-20, 10, 56 - 76 * v]),
      );
      const fork = (u: number): number => Math.max(0, 1 - Math.abs(u - 0.84) / 0.09) * 14;
      const back = sheet(
        (u, v) => {
          // Face down, it falls flat over the whole back from the shoulders and further round
          // both sides, which face the viewer where the back itself is seen at a low angle.
          const deg = lying ? 120 + 260 * u : 150 + 200 * u;
          const top = lying ? 60 - 30 * u : 60 - 66 * u;
          const bottom = 20 - 72 * u + 20 * Math.sin(Math.PI * u) + fork(u);
          const z = top + (bottom - top) * v;
          const levels = z < -4 ? HIPS : RIB;
          const zl = z < -4 ? z + 22 : z;
          const p = onSurface(z < -4 ? pelvis : chest, levels, deg, zl, 4 + v * (10 + 6 * u));
          return p;
        },
        10,
        4,
        (_u, v) => within(chest, [0, 0, 30 - 60 * v]),
      );
      return [
        // Behind the arm in every view: it shows beside the arm and never over the elbow.
        dyed("dye.edge", edge, [], -12),
        dyed("dye.sash", sash, ["rib", "belt"]),
        dyed("dye.over", over, ["rib", "collar"]),
        dyed("dye.back", back, ["rib", "belt", "pelvis"]),
      ];
    }
    case "cowl": {
      // Face down the roll settles 4 toward the ground, so it is no higher off it than the rest of
      // the body.
      const settle = lying ? 4 : 0;
      const ring = (z: number, rx: number, ry: number): V[] =>
        Array.from({ length: 16 }, (_, i) => {
          const a = (i / 16) * Math.PI * 2;
          return within(chest, [rx * Math.cos(a), ry * Math.sin(a) - 1 + settle, z]);
        });
      // The cloth is wound into a roll on the shoulders under the helm's rim. One end drops down
      // the left of the chest, a drape covers the back, and the other end hangs behind the right
      // shoulder.
      return [
        dyed("dye.drapeB", patch(chest, RIB, 180, 360, -14, 54, 3.5, 10, 4), ["rib", "collar"]),
        {
          ...dyed("dye.roll", tube(ring(56, 29, 22.5), [10], true, 8), [
            "collar",
            "rib",
            "dye.drape*",
            "dye.drop",
          ]),
          sheet: false,
        },
        dyed(
          "dye.drop",
          band(
            chest,
            RIB,
            [
              [112, 54],
              [110, 30],
              [108, -4],
            ],
            13,
            3.5,
          ),
          ["rib", "collar"],
        ),
        dyed(
          "dye.tail",
          // The roll's end hangs down behind the right shoulder, edge on to the back.
          sheet(
            // Face down it lies flat on the back, across toward the spine.
            (u, v) =>
              within(
                chest,
                lying
                  ? [27 - 3 * v - 16 * u, -24 - 2 * u, 52 - 70 * v]
                  : [27 - 3 * v, -11 - COWL_TAIL * u - 4 * v, 52 - 70 * v],
              ),
            2,
            5,
            (_u, v) => within(chest, [0, -18, 52 - 70 * v]),
          ),
        ),
      ];
    }
    case "tabard": {
      const panel = (from: number, to: number, id: string): Part3[] => [
        dyed(id, patch(chest, RIB, from, to, -4, 56, 3, 6, 5), ["rib"]),
        dyed(
          `${id}.skirt`,
          skirt(pelvis, knees, from, to, 20, () => -26, 6),
          ["pelvis"],
        ),
      ];
      return [...panel(37, 143, "dye.front"), ...panel(217, 323, "dye.rear")];
    }
    case "wrap": {
      // From the hip to the knee on the left, short on the right where it is tied.
      const hem = (deg: number): number => {
        const t = Math.max(0, 1 - Math.abs(deg - 180) / 150);
        // Face down, the cloth lies out along the backs of the thighs.
        return -22 - 11 * t - (lying ? 26 : 0);
      };
      const knot = within(pelvis, [30, 2, 12]);
      return [
        dyed("dye.wrapF", skirt(pelvis, knees, 28, 128, 20, hem, 5), ["pelvis"]),
        dyed("dye.wrapL", skirt(pelvis, knees, 120, 240, 20, hem, 6), ["pelvis"]),
        dyed("dye.wrapB", skirt(pelvis, knees, 232, 332, 20, hem, 5), ["pelvis"]),
        {
          ...dyed(
            "dye.knot",
            ellipsoid(along(knot, add(knot, pelvis.x)), 7.5, 8, 6.5, -1, 1, 4, 10),
            ["dye.wrap*", "belt"],
          ),
          sheet: false,
        },
        dyed(
          "dye.ends",
          sheet(
            (u, v) => {
              const top = within(pelvis, [31, 2 + (u - 0.5) * 14, 8]);
              const end = within(pelvis, [33 + u * 2, 4 + (u - 0.5) * 22, -22 + u * 6]);
              return add(top, mul(sub(end, top), v));
            },
            2,
            3,
            () => within(pelvis, [0, 0, -6]),
          ),
          ["dye.knot", "dye.wrap*"],
        ),
      ];
    }
  }
}

/**
 * The bundle's three sizes (#753): the one loft scaled for a bag of 1, 2, and 3 or more slots.
 * Height and girth scale together, from the bottom of the sack.
 */
export const LOADS = [1, 2, 3] as const;
export type Load = (typeof LOADS)[number];
export const LOAD_SCALE: Readonly<Record<Load, number>> = { 1: 0.7, 2: 0.85, 3: 1 };

/** The bundle size for a bag holding `slots` slots: 0 for an empty bag. */
export const loadOf = (slots: number): Load | 0 =>
  slots <= 0 ? 0 : slots === 1 ? 1 : slots === 2 ? 2 : 3;

/** The parts of a citizen, in world coordinates; `load` sizes the bundle on a carrying frame. */
export function partsOf(sk: Skeleton, look: Look, load: Load = 3): Part3[] {
  const parts: Part3[] = [];
  const { chest, pelvis, head } = sk;
  // The dye is carried on the coat, the sleeves and the legs (art.md, section 3).
  const dye = DYE_TONES[look.dye];

  // Legs: dyed thighs, greaves, knee cops and boots.
  for (const leg of sk.legs) {
    const s = leg.side;
    const foot = sk.feet[s === "L" ? 0 : 1].frame;
    parts.push(...limbParts(leg, ["thigh", "shin"], [dye, IRON], [14, 11.5, 11, 9.5]));
    const kneeOut = norm(add(foot.y, mul(sub(leg.joint, leg.root), 0.004)));
    const knee = add(leg.joint, mul(kneeOut, 4));
    parts.push({
      id: `knee.${s}`,
      tones: IRON,
      mesh: ellipsoid(along(knee, add(knee, kneeOut)), 10, 9, 5, -1, 1, 4, 12),
      over: [`thigh.${s}`, `shin.${s}`],
      flecks: true,
    });
    parts.push({
      id: `boot.${s}`,
      tones: LEATHER,
      mesh: loft(
        foot,
        [
          [-13, 8.5, 17.5, 0, 7],
          [-7, 9, 17.5, 0, 6.5],
          [-2, 8.5, 12.5, 0, 2.5],
          [5, 8.5, 9.5, 0, 0],
          [12, 9.5, 10.5, 0, -1],
        ],
        12,
        2.4,
      ),
      over: [`shin.${s}`],
    });
    parts.push({
      id: `cuff.${s}`,
      tones: CUFF,
      mesh: loft(
        foot,
        [
          [10, 10, 11, 0, -1],
          [17, 10.5, 11.5, 0, -1],
        ],
        12,
      ),
      over: [`boot.${s}`, `shin.${s}`],
    });
  }

  parts.push(
    {
      id: "pelvis",
      tones: dye,
      mesh: loft(pelvis, PELVIS, 14, 2.4),
      over: ["thigh.L", "thigh.R"],
    },
    { id: "rib", tones: IRON, mesh: loft(chest, RIB, 16, 2.3), over: ["pelvis"], flecks: true },
    {
      id: "belt",
      tones: BELT,
      mesh: loft(
        pelvis,
        [
          [17, 27.5, 17.5],
          [24, 26.5, 17],
        ],
        14,
        2.4,
      ),
      over: ["rib", "pelvis", "dye.front*", "dye.rear*", "dye.wrap*", "dye.tail"],
    },
    {
      id: "collar",
      tones: IRON,
      mesh: loft(
        chest,
        [
          [52, 19, 15.5],
          [58, 18.5, 15],
          [64, 16, 13],
        ],
        14,
      ),
      over: ["rib"],
    },
  );

  // Arms: sleeves, vambraces, elbow cops, gauntlets and pauldrons.
  for (const arm of sk.arms) {
    const s = arm.side;
    const fist = sk.fists[s === "L" ? 0 : 1];
    parts.push(...limbParts(arm, ["upper", "fore"], [dye, IRON], [11, 9.5, 10, 9], 8));
    const mid = mul(add(arm.root, arm.end), 0.5);
    const out = norm(sub(arm.joint, mid));
    const elbow = add(arm.joint, mul(out, 3));
    // An open hand is a flat mitten, longer than the fist and half as thick, palm down.
    const open = sk.open.includes(s);
    const hand = open
      ? ellipsoid(
          along(add(fist.at, mul(fist.toward, 2)), add(fist.at, mul(fist.toward, 3))),
          10,
          4.5,
          13,
          -1,
          1,
          4,
          10,
        )
      : ellipsoid(
          along(sub(fist.at, mul(fist.toward, 1)), add(fist.at, fist.toward)),
          9,
          9.5,
          10.5,
          -1,
          1,
          4,
          10,
        );
    parts.push(
      {
        id: `elbow.${s}`,
        tones: IRON,
        mesh: ellipsoid(along(elbow, add(elbow, out)), 7, 7, 4.5, -1, 1, 4, 10),
        bias: 8,
        over: [`upper.${s}`, `fore.${s}`],
      },
      {
        id: `fist.${s}`,
        tones: GAUNTLET,
        mesh: hand,
        bias: 8,
        // The hands close round a tool's haft or bar from every side.
        over: [
          `fore.${s}`,
          "blade.grip",
          "sheath.grip",
          ...(sk.tool ? ["tool.haft*", "tool.bar*", "tool.plate"] : []),
          // The duty posts' rods, handles and the forge's piece; a fist on the far side of the
          // standing bundle stays behind it.
          ...(sk.tool && DUTY_HELD.includes(sk.tool.kind)
            ? ["tool.rod*", "tool.handle*", "tool.file*", "tool.ladle*"]
            : []),
          ...(sk.piece ? ["tool.piece*"] : []),
        ],
      },
    );
    const up = norm(add(mul(chest.x, s === "L" ? -0.56 : 0.56), mul(chest.z, 0.83)));
    const o = add(add(arm.root, mul(chest.z, 1)), mul(chest.x, s === "L" ? 2 : -2));
    parts.push({
      id: `pauldron.${s}`,
      tones: IRON,
      mesh: loft(
        along(o, add(o, up), chest.y),
        [
          [-5, 18, 16.5],
          [1, 18.5, 17],
          [5.5, 16, 15],
          [9, 11.5, 10.5],
          [11, 5, 4.5],
        ],
        14,
      ),
      bias: 12,
      over: [
        `upper.${s}`,
        "dye.drape*",
        "dye.roll",
        ...(s === "L" ? ["dye.over", "dye.sash", "dye.edge"] : ["dye.sash", "strap"]),
      ],
      flecks: true,
    });
  }

  parts.push(...helmParts(head, look, isLying(sk)));
  parts.push(...clothParts(sk, look));

  // The scabbard at the left hip, always; the blade in it or in the hands. It tapers from 9 at
  // the throat to 5 at the tip, in the leather's shade and base, with a brass band at the throat
  // and a brass chape. It hangs straight back along the outside of the left thigh, and its tip
  // never goes below the soles (pose.ts, sheath).
  const sh = scabbardOf(sk);
  const end = add(sh.guard, mul(sh.toward, SHEATH_LONG));
  const chape = sub(end, mul(sh.toward, 8));
  parts.push(
    {
      id: "sheath",
      tones: [LEATHER[0], LEATHER[1], LEATHER[1]],
      mesh: segment(add(sh.guard, mul(sh.toward, 2)), chape, 4.5, 2.6, 10),
    },
    {
      id: "sheath.band",
      tones: BRASS,
      mesh: segment(add(sh.guard, mul(sh.toward, 1)), add(sh.guard, mul(sh.toward, 7)), 5.2, 5, 10),
      over: ["sheath"],
    },
    {
      id: "sheath.chape",
      tones: BRASS,
      mesh: segment(chape, sub(end, mul(sh.toward, 1.5)), 2.7, 2, 8),
      over: ["sheath"],
    },
  );
  if (sk.blade.held || sk.blade.loose) {
    // In the hand the blade turns on its own length to face the viewer: seen edge on it is a
    // line of ink. Dropped, it lies flat.
    const { guard, toward, loose } = sk.blade;
    const across = cross3(toward, VIEW);
    const width = loose || len(across) <= 0.2 ? sk.blade.flat : norm(across);
    parts.push(
      {
        id: "blade",
        tones: BLADE,
        mesh: bladeMesh(guard, toward, width, 5.5, false, loose),
        fine: true,
      },
      {
        // Wider at landing size, so the face shows 2 px inside its outline at 40 px.
        id: "blade.small",
        tones: BLADE_SMALL,
        mesh: bladeMesh(guard, toward, width, BLADE_SMALL_HALF, true, loose),
        coarse: true,
      },
      ...hilt(guard, toward, width, "blade"),
    );
  } else {
    // Sheathed: the hilt stands out of the throat.
    parts.push(
      ...hilt(sh.guard, sh.toward, sh.flat, "sheath").map((p) => ({
        ...p,
        over: [...(p.over ?? []), "sheath"],
      })),
    );
  }

  if (sk.carry) {
    // Face down the bundle has slid a little down the back, clear of the pauldrons and the helm.
    // It is on top of the trunk and the cloth over the back, and higher than the helm and the
    // pauldrons, so it is drawn over them, and over the helm, the pauldrons and the strap where
    // the crown points away and the shoulders lie beyond it. Sorted by depth alone,
    // the cape's panel, which reaches down to the hips, and the trunk, which the legs' order drags
    // late, would cover it.
    const lying = isLying(sk);
    const slide = lying ? -8 : 0;
    const beyond = depthOf(head.o) > depthOf(within(chest, [0, -33, 30 + slide]));
    const bundle: readonly Level[] = (
      [
        [6, 19, 11, 0, -33],
        [13, 22, 14, 0, -34],
        [58, 22, 14, 0, -34],
        [67, 19, 11, 0, -33],
        [71, 12, 7, 0, -32],
      ] as const
    ).map(([z, rx, ry, cx, cy]): Level => {
      const k = LOAD_SCALE[load];
      // The face against the back stays where it is; the sack shrinks away from it.
      return [6 + (z - 6) * k + slide, rx * k, ry * k, cx, cy + ry * (1 - k)];
    });
    const onTop: { over?: string[] } = lying
      ? {
          over: [
            "dye.*",
            "rib",
            "pelvis",
            "belt",
            "collar",
            ...(beyond ? ["helm*", "pauldron.*", "strap"] : []),
          ],
        }
      : {};
    const sack = loft(chest, bundle, 14, 3.2);
    parts.push(
      ...(lying
        ? [
            { id: "bundle", tones: CANVAS, mesh: sack, ...onTop, fine: true },
            // At landing size a lying bundle keeps the canvas's base and light, as the small
            // blade keeps the steel's: in shade and base it reads as more iron among the plates.
            { id: "bundle.small", tones: CANVAS_SMALL, mesh: sack, ...onTop, coarse: true },
          ]
        : [{ id: "bundle", tones: CANVAS, mesh: sack }]),
      {
        id: "bundle.tie",
        tones: LEATHER,
        mesh: meshes(
          ...[22, 46].map((z0) => {
            const k = LOAD_SCALE[load];
            const z = 6 + (z0 - 6) * k + slide;
            const tie = loft(
              chest,
              [
                [z, 22.8 * k, 14.8 * k, 0, -34 + 14 * (1 - k)],
                [z + 5 * k, 22.8 * k, 14.8 * k, 0, -34 + 14 * (1 - k)],
              ],
              14,
              3.2,
            );
            // Face down the bundle lies end on to the viewer from SE and SW, where a tie's closed
            // end would cover the canvas with a leather disc, so there each tie is an open band.
            return onTop.over
              ? { verts: tie.verts, faces: tie.faces.slice(0, -2), refs: tie.refs.slice(0, -2) }
              : tie;
          }),
        ),
        over: lying ? ["bundle", "bundle.small"] : ["bundle"],
      },
      {
        id: "strap",
        tones: LEATHER,
        mesh: band(
          chest,
          RIB,
          [
            [-26, 58],
            [10, 60],
            [40, 50],
            [80, 30],
            [120, 10],
            [150, -4],
          ],
          4.5,
          3.2,
        ),
        sheet: true,
        over: ["rib", "belt", "dye.sash", "dye.front", "dye.drop"],
      },
    );
  }

  if (sk.bar) {
    parts.push({
      id: "bar",
      tones: ["#5c4a3a", "#7a6450", "#9a8268"],
      mesh: segment(sk.bar[0], sk.bar[1], 4.5, 4.5, 8),
    });
  }
  if (sk.tool) parts.push(...toolParts(sk.tool));
  if (sk.piece) parts.push(...toolParts(sk.piece));
  return parts;
}

/** The duty tools a fist closes round. */
const DUTY_HELD: readonly Tool["kind"][] = ["rod", "hammer", "file", "ladle"];

/**
 * Half the haft's and the bar's thickness at landing size: 8 units is 1.3 px at 40 px, so 2 px
 * or more with its outline. At full size they are drawn as the brief gives them, 7 and 6 thick.
 */
const TOOL_SMALL_HALF = 4;

/**
 * The gather poses' tools, in the iron and the grip's colours. The pick's head runs from a
 * blunt poll to the point, bowed a little back toward the haft at both ends; the plate is bent
 * along its middle.
 */
function toolParts(t: Tool): Part3[] {
  const duty = dutyToolParts(t);
  if (duty) return duty;
  if (t.kind === "scrap") {
    const up = norm(t.up);
    // Bent 24° each side of the fold, the ends away from the body.
    const back = norm(cross3(up, t.toward));
    const half = (side: 1 | -1): Mesh => {
      const out = norm(add(mul(t.toward, side * Math.cos(rad(24))), mul(back, Math.sin(rad(24)))));
      const far = add(t.at, mul(out, SCRAP_WIDE / 2));
      const h = mul(up, SCRAP_TALL / 2);
      return slab([sub(t.at, h), sub(far, h), add(far, h), add(t.at, h)], cross3(out, up), 3);
    };
    return [{ id: "tool.plate", tones: IRON, mesh: meshes(half(-1), half(1)), flecks: true }];
  }
  if (t.kind === "bar") {
    const tip = add(t.at, mul(t.toward, BAR_LONG));
    return [
      { id: "tool.bar", tones: IRON, mesh: segment(t.at, tip, 3, 2.6, 8), fine: true },
      {
        id: "tool.bar.small",
        tones: IRON,
        mesh: segment(t.at, tip, TOOL_SMALL_HALF, TOOL_SMALL_HALF, 8),
        coarse: true,
      },
    ];
  }
  const head = pickHead(t);
  const top = add(t.at, mul(t.toward, HAFT_LONG));
  // From the poll (-1) to the point (+1): its middle, its bow back toward the haft, its radius.
  const path: V[] = [];
  const radii: number[] = [];
  for (const s of [-1, -0.7, -0.3, 0, 0.35, 0.7, 1]) {
    const bow = -6 * s * s;
    path.push(add(add(head, mul(t.up, s * PICK_HALF)), mul(t.toward, bow)));
    radii.push(s < 0 ? 5.5 : 5.5 - 4.3 * s);
  }
  return [
    { id: "tool.haft", tones: GRIP, mesh: segment(t.at, top, 3.5, 3.5, 8), fine: true },
    {
      id: "tool.haft.small",
      tones: GRIP,
      mesh: segment(t.at, top, TOOL_SMALL_HALF, TOOL_SMALL_HALF, 8),
      coarse: true,
    },
    {
      id: "tool.head",
      tones: IRON,
      mesh: tube(path, radii, false, 8),
      over: ["tool.haft", "tool.haft.small"],
      flecks: true,
    },
  ];
}

/** A rod-like part at full size, and the thicker copy drawn at landing size. */
function rodParts(id: string, tones: Tones, a: V, b: V, ra: number, rb: number): Part3[] {
  return [
    { id, tones, mesh: segment(a, b, ra, rb, 8), fine: true },
    {
      id: `${id}.small`,
      tones,
      mesh: segment(a, b, TOOL_SMALL_HALF, TOOL_SMALL_HALF, 8),
      coarse: true,
    },
  ];
}

/** The standing bundle `hold` lifts: #751's bundle on its end, tied twice. */
const LOAD_LEVELS: readonly Level[] = [
  [0, 19, 11],
  [7, 22, 14],
  [LOAD_TALL - 13, 22, 14],
  [LOAD_TALL - 4, 19, 11],
  [LOAD_TALL, 12, 7],
];

/** The duty posts' tools (#771), in the iron and the grip; null for a gather tool. */
function dutyToolParts(t: Tool): Part3[] | null {
  switch (t.kind) {
    case "rod": {
      // Iron, hooked down at the far end.
      const tip = add(t.at, mul(t.toward, ROD_LONG));
      const hook = add(add(tip, mul(t.up, ROD_HOOK)), mul(t.toward, 4));
      return [
        ...rodParts("tool.rod", IRON, t.at, tip, 3, 2.6),
        ...rodParts("tool.hook", IRON, sub(tip, t.toward), hook, 2.6, 2.2),
      ];
    }
    case "hammer": {
      const head = hammerHead(t);
      const half = mul(t.up, HAMMER_HEAD / 2 - HAMMER_THICK / 2);
      return [
        ...rodParts("tool.haft", GRIP, t.at, add(t.at, mul(t.toward, HAMMER_HAFT)), 3.5, 3.5),
        {
          id: "tool.head",
          tones: IRON,
          mesh: segment(sub(head, half), add(head, half), HAMMER_THICK / 2, HAMMER_THICK / 2, 8),
          over: ["tool.haft", "tool.haft.small"],
          flecks: true,
        },
      ];
    }
    case "file": {
      const grip = add(t.at, mul(t.toward, FILE_HANDLE));
      return [
        ...rodParts("tool.handle", GRIP, t.at, grip, 3.4, 3),
        ...rodParts("tool.file", IRON, grip, add(t.at, mul(t.toward, FILE_LONG)), 2.6, 1.6),
      ];
    }
    case "ladle": {
      const bowl = add(t.at, mul(t.toward, LADLE_LONG));
      return [
        ...rodParts("tool.ladle", IRON, t.at, bowl, 3.2, 3.2),
        {
          id: "tool.bowl",
          tones: IRON,
          mesh: ellipsoid(along(bowl, add(bowl, [0, 0, 1])), 10, 10, 8, -1, 0.3, 4, 10),
          flecks: true,
        },
      ];
    }
    case "piece": {
      const half = mul(t.toward, PIECE_LONG / 2);
      return rodParts("tool.piece", IRON, sub(t.at, half), add(t.at, half), 3, 3);
    }
    case "load": {
      const z = norm(t.up);
      const x = norm(t.toward);
      const b: Basis = { o: t.at, x, y: cross3(z, x), z };
      return [
        { id: "tool.load", tones: CANVAS, mesh: loft(b, LOAD_LEVELS, 14, 3.2) },
        {
          id: "tool.load.tie",
          tones: LEATHER,
          mesh: meshes(
            ...[16, 40].map((h) =>
              loft(
                b,
                [
                  [h, 22.8, 14.8],
                  [h + 5, 22.8, 14.8],
                ],
                14,
                3.2,
              ),
            ),
          ),
          over: ["tool.load"],
        },
      ];
    }
    default:
      return null;
  }
}

/**
 * The shadow under a body lying on the ground: an ellipse round its trunk, from the knees to the
 * helm, on the ground below it.
 */
function lyingShadow(sk: Skeleton): [number, number, number, number] {
  const pts = [
    sk.pelvis.o,
    sk.chest.o,
    within(sk.head, [0, 0, 30]),
    sk.legs[0].joint,
    sk.legs[1].joint,
  ].map((p) => project([p[0], p[1], 0]));
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return [(x0 + x1) / 2, (y0 + y1) / 2 + 2, (x1 - x0) / 2 + 30, (y1 - y0) / 2 + 14];
}

/** The work anchor of a pose in a facing, in the world: see Frame.work. */
export function workPoint(pose: Pose, facing: Facing): V | null {
  if (isDuty(pose)) return turn(skeletonOf(pose, facing), facing).anchor;
  if (!(GATHER_POSES as readonly string[]).includes(pose)) return null;
  const m = /^(carry-)?(seam|pile|chest)-[ab]$/.exec(pose);
  if (!m) return null;
  const site = m[2] as "seam" | "pile" | "chest";
  const by = `${m[1] ?? ""}${site}-${site === "seam" ? "b" : "a"}` as Pose;
  const sk = turn(skeletonOf(by, facing), facing);
  if (site === "pile") return mul(add(sk.fists[0].at, sk.fists[1].at), 0.5);
  return sk.tool ? toolEnd(sk.tool) : null;
}

const workAnchor = (pose: Pose, facing: Facing): [number, number] | null => {
  const p = workPoint(pose, facing);
  return p ? project(p) : null;
};

const cache = new Map<string, Frame>();
/** Frames kept, the least recently asked for dropped first, so a live landing can't grow it without end. */
const CACHE_MOST = 3000;

/** The frame of a pose in a facing for a look, with the bundle at size `load` if it carries one. */
export function frameOf(look: Look, pose: Pose, facing: Facing, load: Load = 3): Frame {
  const key = `${look.helm}/${look.cut}/${look.dye}/${pose}/${facing}/${load}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  if (cache.size >= CACHE_MOST) cache.delete(cache.keys().next().value as string);
  const sk = turn(skeletonOf(pose, facing), facing);
  const parts = order(partsOf(sk, look, load).flatMap(render));
  const ankles = sk.feet.map((f) => project([f.ankle[0], f.ankle[1], 0]));
  const [a, b] = ankles as [[number, number], [number, number]];
  const mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const spread = Math.abs(a[0] - b[0]);
  const [l, r] = sk.fists.map((f) => project(f.at)) as [[number, number], [number, number]];
  const frame: Frame = {
    look,
    pose,
    facing,
    parts,
    tip: pose === "contact" ? project(bladeTip(sk)) : null,
    hand:
      pose === "kneel" || pose === "carry-kneel"
        ? [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2]
        : pose === "take" || pose === "carry-take"
          ? l
          : null,
    work: workAnchor(pose, facing),
    shadow:
      pose === "down" || pose === "carry-down"
        ? lyingShadow(sk)
        : [mid[0], mid[1] + 2, 34 + spread / 2, 9 + Math.abs(a[1] - b[1]) / 2],
    skeleton: sk,
  };
  cache.set(key, frame);
  return frame;
}
