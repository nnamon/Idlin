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
  CLOTH,
  CUFF,
  DYE_TONES,
  GAUNTLET,
  GRIP,
  IRON,
  LEATHER,
  type Look,
  SLEEVE,
  SLOT,
  SLOT_WARM,
  type Tones,
} from "./look.ts";
import {
  along,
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
  BLADE_LONG,
  bladeTip,
  type Facing,
  type Limb,
  type Pose,
  type Skeleton,
  sheath,
  skeletonOf,
  turn,
} from "./pose.ts";
import { add, type Basis, dot, len, mul, norm, sub, type V, at as within } from "./vec.ts";

export interface Frame {
  readonly look: Look;
  readonly pose: Pose;
  readonly facing: Facing;
  readonly parts: readonly Part2[];
  /** The blade's tip on screen, for the strike's contact frame. */
  readonly tip: readonly [number, number] | null;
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
const HOOD: readonly Level[] = [
  [-14, 33, 29, 0, -4],
  [-6, 30, 27.5, 0, -3],
  [4, 27, 27.5, 0, -1],
  [16, 27.5, 28.5, 0, -1],
  [28, 27, 28, 0, -1],
  [38, 24, 25, 0, -1],
  [45, 19, 20, 0, -1],
  [50, 12, 12.5, 0, -1],
  [53, 5, 5, 0, -1],
];
const CAP: readonly Level[] = [
  [33, 27.5, 28.5, 0, -1],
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

/** The blade's flat steel, guard to tip, with a diamond section. */
function bladeMesh(guard: V, toward: V, width: V): Mesh {
  const thick = norm(cross3(toward, width));
  const ring = (s: number, w: number, t: number): V[] => {
    const c = add(guard, mul(toward, s));
    return [
      add(c, mul(width, w)),
      add(c, mul(thick, t)),
      add(c, mul(width, -w)),
      add(c, mul(thick, -t)),
    ];
  };
  const verts = [
    ...ring(2, 5.5, 1.8),
    ...ring(BLADE_LONG - 18, 5, 1.6),
    add(guard, mul(toward, BLADE_LONG)),
  ];
  const faces: number[][] = [];
  const refs: V[] = [];
  const mid = add(guard, mul(toward, BLADE_LONG / 2));
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    faces.push([i, j, 4 + j, 4 + i]);
    refs.push(mid);
    faces.push([4 + i, 4 + j, 8]);
    refs.push(add(guard, mul(toward, BLADE_LONG - 10)));
  }
  faces.push([0, 1, 2, 3]);
  refs.push(mid);
  return { verts, faces, refs };
}

const cross3 = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

function helmParts(head: Basis, look: Look): Part3[] {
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
    over: ["collar", "dye.ring*"],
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
    // A fore-and-aft comb, higher at the front.
    const base: V[] = [];
    const tip: V[] = [];
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const ang = Math.PI * (0.12 + 0.8 * t);
      const z = 30 + 27 * Math.sin(ang);
      const y = 27 * Math.cos(ang) - 1;
      const h = 15 - 9 * t;
      const out = norm([0, Math.cos(ang), Math.sin(ang) * 1.1]);
      base.push(within(head, [0, y * 0.92, z - 2]));
      tip.push(within(head, [0, y * 0.92 + out[1] * h, z - 2 + out[2] * h]));
    }
    parts.push({
      id: "helm.fin",
      tones: IRON,
      mesh: slab([...base, ...tip.reverse()], head.x, 4.5),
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
    // The hood is dark canvas, with the pale tone only on the front round the opening.
    parts.push(
      {
        id: "helm.hood",
        tones: CANVAS_BACK,
        mesh: loft(head, HOOD, 16),
        over: ["collar", "dye.ring*"],
      },
      {
        id: "helm.face",
        tones: CANVAS,
        mesh: patch(head, HOOD, 61, 119, 0, 35, 0.35, 6, 3),
        over: ["helm.hood"],
      },
    );
    // A narrower opening leaves a pale frame round it inside the panel.
    slot(HOOD, 6, 24, "helm.face", 19);
    parts.push(
      { ...helm(CAP), over: ["helm.hood", "helm.face", "helm.slot"] },
      {
        // The peak falls from the back of the crown across to the left shoulder as a tail, so
        // from no side does it hang straight down the middle of the hood.
        id: "helm.peak",
        tones: CANVAS_BACK,
        mesh: segment(within(head, [5, -22, 44]), within(head, [-27, -28, 6]), 8, 3.5, 10),
      },
    );
  }
  return parts;
}

function clothParts(sk: Skeleton, look: Look): Part3[] {
  const tones = DYE_TONES[look.dye];
  const { chest, pelvis } = sk;
  const knees = sk.legs.map((l) => local(pelvis, l.joint));
  const dyed = (id: string, mesh: Mesh, over: string[] = [], bias = 0): Part3 => ({
    id,
    tones,
    mesh,
    sheet: true,
    dyed: true,
    over,
    bias,
  });
  switch (look.cut) {
    case "cape": {
      // A sash from the left shoulder across the chest to the right hip, over the left shoulder,
      // and a half-cape from there across the back to the right hip, forked at the end.
      const over = patch(chest, RIB, 104, 236, 18, 58, 3.5, 6, 3);
      const sash = band(
        chest,
        RIB,
        [
          [150, 56],
          [118, 42],
          [92, 26],
          [58, 4],
          [24, -14],
          [8, -26],
        ],
        15,
        3,
      );
      const fork = (u: number): number => Math.max(0, 1 - Math.abs(u - 0.84) / 0.09) * 22;
      const back = sheet(
        (u, v) => {
          const deg = 150 + 158 * u;
          const top = 60 - 66 * u;
          const bottom = 8 - 64 * u + 5 * Math.sin(Math.PI * u) + fork(u);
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
        dyed("dye.sash", sash, ["rib", "belt"]),
        dyed("dye.over", over, ["rib", "collar"]),
        dyed("dye.back", back, ["rib", "belt", "pelvis"]),
      ];
    }
    case "cowl": {
      const ring = (z: number, rx: number, ry: number): V[] =>
        Array.from({ length: 16 }, (_, i) => {
          const a = (i / 16) * Math.PI * 2;
          return within(chest, [rx * Math.cos(a), ry * Math.sin(a) - 1, z]);
        });
      // The cloth wound round the collar falls over the top of the chest and back as a drape.
      return [
        dyed("dye.drapeF", patch(chest, RIB, 0, 180, 24, 54, 3.5, 10, 3), ["rib", "collar"]),
        dyed("dye.drapeB", patch(chest, RIB, 180, 360, 12, 54, 3.5, 10, 3), ["rib", "collar"]),
        {
          ...dyed("dye.ring1", tube(ring(52, 30, 24), [11], true, 8), [
            "collar",
            "rib",
            "dye.drape*",
          ]),
          sheet: false,
        },
        {
          ...dyed("dye.ring2", tube(ring(62, 24, 19), [10], true, 8), ["collar", "dye.ring1"]),
          sheet: false,
        },
        dyed(
          "dye.tail",
          sheet(
            (u, v) =>
              onSurface(
                chest,
                RIB,
                240 + 60 * u + (v * 16 - 8) * (u - 0.5),
                50 - 76 * v,
                3 + v * 4,
              ),
            3,
            5,
            (_u, v) => within(chest, [0, 0, 50 - 76 * v]),
          ),
          ["rib", "belt"],
        ),
        dyed(
          "dye.chest",
          sheet(
            (u, v) => onSurface(chest, RIB, 60 + 32 * u, 50 - 34 * v, 3),
            2,
            3,
            (_u, v) => within(chest, [0, 0, 50 - 34 * v]),
          ),
          ["rib"],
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
        return -22 - 14 * t;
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

/** The parts of a citizen, in world coordinates. */
export function partsOf(sk: Skeleton, look: Look): Part3[] {
  const parts: Part3[] = [];
  const { chest, pelvis, head } = sk;

  // Legs: cloth thighs, greaves, knee cops and boots.
  for (const leg of sk.legs) {
    const s = leg.side;
    const foot = sk.feet[s === "L" ? 0 : 1].frame;
    parts.push(...limbParts(leg, ["thigh", "shin"], [CLOTH, IRON], [14, 11.5, 11, 9.5]));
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
      tones: CLOTH,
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
    parts.push(...limbParts(arm, ["upper", "fore"], [SLEEVE, IRON], [11, 9.5, 10, 9], 8));
    const mid = mul(add(arm.root, arm.end), 0.5);
    const out = norm(sub(arm.joint, mid));
    const elbow = add(arm.joint, mul(out, 3));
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
        mesh: ellipsoid(
          along(sub(fist.at, mul(fist.toward, 1)), add(fist.at, fist.toward)),
          9,
          9.5,
          10.5,
          -1,
          1,
          4,
          10,
        ),
        bias: 8,
        over: [`fore.${s}`, "blade.grip", "sheath.grip"],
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
        "dye.ring1",
        ...(s === "L" ? ["dye.over", "dye.sash"] : ["strap"]),
      ],
      flecks: true,
    });
  }

  parts.push(...helmParts(head, look));
  parts.push(...clothParts(sk, look));

  // The scabbard at the left hip, always; the blade in it or in the hands.
  const sh = sheath(pelvis);
  const end = add(sh.guard, mul(sh.toward, BLADE_LONG + 6));
  parts.push(
    {
      id: "sheath",
      tones: LEATHER,
      mesh: segment(add(sh.guard, mul(sh.toward, 2)), end, 6.2, 4.6, 10),
    },
    {
      id: "sheath.chape",
      tones: BRASS,
      mesh: ellipsoid(along(end, add(end, sh.toward)), 5.2, 5.2, 5, -1, 1, 4, 8),
      over: ["sheath"],
      fine: true,
    },
  );
  if (sk.blade.held) {
    // The blade turns on its own length to show its flat: seen edge on it is a line of ink.
    const { guard, toward } = sk.blade;
    const across = cross3(toward, VIEW);
    const width = len(across) > 0.2 ? norm(across) : sk.blade.flat;
    parts.push(
      { id: "blade", tones: BLADE, mesh: bladeMesh(guard, toward, width), flecks: true },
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
    const bundle: readonly Level[] = [
      [6, 19, 11, 0, -33],
      [13, 22, 14, 0, -34],
      [58, 22, 14, 0, -34],
      [67, 19, 11, 0, -33],
      [71, 12, 7, 0, -32],
    ];
    parts.push(
      { id: "bundle", tones: CANVAS, mesh: loft(chest, bundle, 14, 3.2) },
      {
        id: "bundle.tie",
        tones: LEATHER,
        mesh: meshes(
          loft(
            chest,
            [
              [22, 22.8, 14.8, 0, -34],
              [27, 22.8, 14.8, 0, -34],
            ],
            14,
            3.2,
          ),
          loft(
            chest,
            [
              [46, 22.8, 14.8, 0, -34],
              [51, 22.8, 14.8, 0, -34],
            ],
            14,
            3.2,
          ),
        ),
        over: ["bundle"],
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
        over: ["rib", "belt", "dye.sash", "dye.front", "dye.chest"],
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
  return parts;
}

const cache = new Map<string, Frame>();

/** The frame of a pose in a facing for a look. */
export function frameOf(look: Look, pose: Pose, facing: Facing): Frame {
  const key = `${look.helm}/${look.cut}/${look.dye}/${pose}/${facing}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const sk = turn(skeletonOf(pose, facing), facing);
  const parts = order(
    partsOf(sk, look)
      .map(render)
      .filter((p): p is Part2 => p !== null),
  );
  const ankles = sk.feet.map((f) => project([f.ankle[0], f.ankle[1], 0]));
  const [a, b] = ankles as [[number, number], [number, number]];
  const mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const spread = Math.abs(a[0] - b[0]);
  const frame: Frame = {
    look,
    pose,
    facing,
    parts,
    tip: pose === "contact" ? project(bladeTip(sk)) : null,
    shadow: [mid[0], mid[1] + 2, 34 + spread / 2, 9 + Math.abs(a[1] - b[1]) / 2],
    skeleton: sk,
  };
  cache.set(key, frame);
  return frame;
}
