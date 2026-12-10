// The citizen drawn over a skeleton: the body, the head, the coat, the cape
// and the weapon for one look and one set of gear, turned to a facing,
// projected and shaded. A frame is a list of parts in drawing order, in screen
// units (250 to the standing figure, y down) with the ground anchor at (0, 0).

import {
  BELT,
  BRASS,
  CANVAS,
  type CoatStep,
  type Crest,
  DYE_TONES,
  darker,
  EYE,
  type Gear,
  GRADE_TONES,
  GRIP,
  gearKey,
  HAIR_TONES,
  IRON,
  LEATHER,
  type Look,
  lookKey,
  PADDED,
  SKIN,
  type Tones,
  WOOD,
} from "./look.ts";
import {
  along,
  DEPTH,
  ellipsoid,
  type Level,
  LIGHT,
  loft,
  type Mesh,
  meshes,
  normalOf,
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
  type Facing,
  FIST_R,
  GATHER_POSES,
  HAFT_LONG,
  HEAD_UP,
  MAUL_HEAD,
  PICK_HALF,
  type Pose,
  pickHead,
  SCRAP_TALL,
  SCRAP_WIDE,
  SHOULDERS,
  type Skeleton,
  skeletonOf,
  type Tool,
  toolEnd,
  turn,
  WEAPON_LONG,
  weaponEnd,
} from "./pose.ts";
import {
  add,
  type Basis,
  cross,
  dir,
  dot,
  len,
  mul,
  norm,
  rad,
  sub,
  type V,
  at as within,
} from "./vec.ts";

export interface Frame {
  readonly look: Look;
  readonly gear: Gear;
  readonly pose: Pose;
  readonly facing: Facing;
  readonly parts: readonly Part2[];
  /** The weapon's far end on screen, on a contact or loose frame. */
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
  /** The skeleton in world coordinates, for the tests. */
  readonly skeleton: Skeleton;
}

const flat = (c: string): Tones => [c, c, c];

function lerpLevel(levels: readonly Level[], z: number): [number, number, number, number] {
  const get = (l: Level): [number, number, number, number] => [l[1], l[2], l[3] ?? 0, l[4] ?? 0];
  const first = levels[0] as Level;
  const last = levels[levels.length - 1] as Level;
  if (z <= first[0]) return get(first);
  if (z >= last[0]) return get(last);
  for (let i = 0; i + 1 < levels.length; i++) {
    const a = levels[i] as Level;
    const b = levels[i + 1] as Level;
    if (z <= b[0]) {
      const k = (z - a[0]) / (b[0] - a[0]);
      const ga = get(a);
      const gb = get(b);
      return [0, 1, 2, 3].map(
        (j) => (ga[j] as number) + ((gb[j] as number) - (ga[j] as number)) * k,
      ) as [number, number, number, number];
    }
  }
  return get(last);
}

/** A point on a loft's surface at an angle (0 right, 90 forward, 180 left, 270 back), raised by `lift`. */
function onSurface(b: Basis, levels: readonly Level[], deg: number, z: number, lift: number): V {
  const [rx, ry, cx, cy] = lerpLevel(levels, z);
  const a = rad(deg);
  return within(b, [(rx + lift) * Math.cos(a) + cx, (ry + lift) * Math.sin(a) + cy, z]);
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

/**
 * An open band round a loft between two heights, raised by `lift`: only its side toward the
 * viewer is drawn, so it can sit over the part it wraps without showing through from behind.
 */
const ring = (b: Basis, levels: readonly Level[], z0: number, z1: number, lift: number): Mesh =>
  patch(b, levels, 0, 360, z0, z1, lift, 16, 1);

/**
 * A shell over a loft from an edge that runs round it, closed over the crown: `edge(deg)` is the
 * lowest height at each angle.
 */
function cap(
  b: Basis,
  levels: readonly Level[],
  edge: (deg: number) => number,
  lift: number,
  n = 16,
): Mesh {
  const top = (levels[levels.length - 1] as Level)[0];
  return sheet(
    (u, v) => {
      const deg = 360 * u;
      const z0 = edge(deg);
      return onSurface(b, levels, deg, top - (top - z0) * v, lift);
    },
    n,
    6,
    (_u, v) => within(b, [0, 0, top - (top - 20) * v - 6]),
  );
}

/** Where a point is in a frame's own coordinates. */
const local = (b: Basis, p: V): V => {
  const d = sub(p, b.o);
  return [dot(d, b.x), dot(d, b.y), dot(d, b.z)];
};

/** The rib cage in its own frame (origin at the waist), as wide at the shoulders as the coat. */
function ribFor(coat: CoatStep): Level[] {
  const s = SHOULDERS[coat];
  return [
    [-6, 25, 17],
    [6, 28, 18.5],
    [20, 32, 20],
    [34, s - 14, 21],
    [43, s - 9, 20],
    [50, s - 20, 16],
    [55, 13, 11],
  ];
}
const PELVIS: readonly Level[] = [
  [-8, 22, 15],
  [0, 25, 16],
  [8, 27, 17],
  [16, 27, 17],
  [22, 26, 16.5],
];
/** Round the hips, where the skirt hangs from. */
const HIPS: readonly Level[] = [
  [-60, 31, 22],
  [0, 28, 18.5],
  [24, 27, 17.5],
];

/** The skull in the head's frame: origin at the top of the neck, the crown at HEAD_UP. */
const SKULL: readonly Level[] = [
  [2, 11, 11, 0, -2],
  [8, 15, 16, 0, 3],
  [14, 19, 20, 0, 3],
  [22, 23, 24, 0, 2],
  [34, 25, 25.5, 0, 0.5],
  [46, 25, 25.5, 0, -1],
  [57, 23, 24, 0, -2],
  [67, 17.5, 19, 0, -3],
  [73, 10, 11, 0, -3],
  [HEAD_UP, 3, 3, 0, -3],
];
const EYE_Z = 33;
const BROW_Z = 44;

/** The cloth's dyes for a look. */
interface Dyes {
  readonly coat: Tones;
  readonly sleeve: Tones;
  readonly band: Tones;
}
const dyesOf = (look: Look): Dyes => ({
  coat: DYE_TONES[look.first],
  sleeve: darker(DYE_TONES[look.first]),
  band: DYE_TONES[look.second],
});

/** Whether the body lies on the ground. */
const isLying = (sk: Skeleton): boolean => sk.chest.z[2] < 0.5;

/** A dyed part; cloth that reaches the ground lies on it. */
function dyed(
  id: string,
  tones: Tones,
  mesh: Mesh,
  over: readonly string[] = [],
  isSheet = true,
  bias = 0,
): Part3 {
  return {
    id,
    tones,
    mesh: { ...mesh, verts: mesh.verts.map((p): V => [p[0], p[1], Math.max(0.5, p[2])]) },
    sheet: isSheet,
    dyed: true,
    over,
    bias,
  };
}

/** Cloth hanging from the hips, pushed forward by the leading knee and back by the trailing one. */
function hemPush(deg: number, w: number, knees: readonly V[]): number {
  const s = Math.sin(rad(deg));
  const fore = Math.max(0, ...knees.map((k) => k[1] - 4));
  const aft = Math.min(0, ...knees.map((k) => k[1] + 4));
  return w * w * (s > 0 ? fore * s : aft * -s);
}

/** How far the skirt flares out at its hem, by coat: the plate's tassets stand widest. */
const SKIRT_SPREAD: Readonly<Record<CoatStep, number>> = { 0: 7, 1: 9, 2: 13, 3: 24 };

/** A panel of cloth hanging from the hips between two angles, from `top` down to `hem`. */
function skirt(
  pelvis: Basis,
  knees: readonly V[],
  from: number,
  to: number,
  top: number,
  hem: number,
  nu: number,
  spread = 7,
): Mesh {
  const total = 18 - -22;
  const m = sheet(
    (u, v) => {
      const deg = from + (to - from) * u;
      const z = top + (hem - top) * v;
      const w = (18 - z) / total;
      const [rx, ry] = lerpLevel(HIPS, z);
      const a = rad(deg);
      const flare = 2 + w * spread;
      return within(pelvis, [
        (rx + flare) * Math.cos(a),
        (ry + flare) * Math.sin(a) + hemPush(deg, w, knees),
        z,
      ]);
    },
    nu,
    3,
    (_u, v) => within(pelvis, [0, 0, top + (hem - top) * v]),
  );
  return byColumn(m, nu);
}

function legParts(sk: Skeleton, gear: Gear, dyes: Dyes): Part3[] {
  const parts: Part3[] = [];
  const plate = gear.coat === 3;
  for (const leg of sk.legs) {
    const s = leg.side;
    const foot = (s === "L" ? sk.feet[0] : sk.feet[1]).frame;
    parts.push(
      {
        id: `thigh.${s}`,
        tones: dyes.sleeve,
        mesh: segment(leg.root, leg.joint, 14, 13, 12),
        dyed: true,
      },
      {
        id: `shin.${s}`,
        tones: dyes.sleeve,
        mesh: segment(leg.joint, leg.end, plate ? 18 : 12.5, plate ? 16 : 11, 12),
        dyed: true,
        over: [`thigh.${s}`],
      },
    );
    if (plate) {
      const out = norm(foot.y);
      // The greave: a plate round the front of the shin, strapped over the hose. From behind
      // the calf shows in the hose's dye.
      const axis = norm(sub(leg.end, leg.joint));
      const fwd = norm(sub(out, mul(axis, dot(out, axis))));
      const across = cross(axis, fwd);
      const greave = sheet(
        (u, v) => {
          const a = rad((u - 0.5) * 220);
          const r = 23 - 3 * v;
          const p = add(leg.joint, mul(sub(leg.end, leg.joint), 0.06 + 0.9 * v));
          return add(p, add(mul(fwd, Math.cos(a) * r), mul(across, Math.sin(a) * r)));
        },
        10,
        3,
        (_u, v) => add(leg.joint, mul(sub(leg.end, leg.joint), 0.06 + 0.9 * v)),
      );
      const knee = add(leg.joint, mul(out, 5));
      parts.push(
        {
          id: `greave.${s}`,
          tones: IRON,
          mesh: greave,
          sheet: true,
          over: [`thigh.${s}`, `shin.${s}`],
          flecks: true,
        },
        {
          id: `knee.${s}`,
          tones: IRON,
          mesh: ellipsoid(along(knee, add(knee, out)), 14, 13, 7, -1, 1, 4, 12),
          over: [`thigh.${s}`, `shin.${s}`, `greave.${s}`],
          flecks: true,
        },
      );
    }
    // A boot with a heel, a toe and a cuff turned down; under plate a heavier boot, wide enough
    // to take the greave.
    const k = plate ? 4 : 0;
    parts.push(
      {
        id: `boot.${s}`,
        tones: LEATHER,
        mesh: loft(
          foot,
          [
            [-12, 11 + k, 20 + k, 0, 7],
            [-6, 11.5 + k, 20.5 + k, 0, 6.5],
            [0, 11 + k, 14 + k, 0, 2.5],
            [6, 11 + k, 12 + k, 0, 0],
            [12, 12 + k, 12.5 + k, 0, -1],
          ],
          12,
          2.4,
        ),
        over: [`shin.${s}`, `greave.${s}`],
      },
      {
        id: `cuff.${s}`,
        tones: [LEATHER[1], LEATHER[2], LEATHER[2]],
        mesh: loft(
          foot,
          [
            [12, 14 + k, 14.5 + k, 0, -1],
            [19, 14.5 + k, 15 + k, 0, -1],
          ],
          12,
        ),
        over: [`boot.${s}`, `shin.${s}`, `greave.${s}`],
      },
    );
  }
  return parts;
}

/** The trunk and what is worn over it: the tunic, the jack, or mail or plate under a surcoat. */
function trunkParts(sk: Skeleton, gear: Gear, dyes: Dyes): Part3[] {
  const { chest, pelvis } = sk;
  const coat = gear.coat;
  const rib = ribFor(coat);
  const knees = sk.legs.map((l) => local(pelvis, l.joint));
  const parts: Part3[] = [
    {
      id: "pelvis",
      tones: dyes.sleeve,
      mesh: loft(pelvis, PELVIS, 14, 2.4),
      over: ["thigh.L", "thigh.R"],
      dyed: true,
    },
    {
      id: "rib",
      tones: coat <= 1 ? dyes.coat : IRON,
      mesh: loft(chest, rib, 16, 2.3),
      over: ["pelvis"],
      dyed: coat <= 1,
      flecks: coat >= 2,
    },
  ];
  if (coat >= 2) {
    // The surcoat over the metal: front and back, open at the sides under the arms.
    parts.push(
      dyed("sur.front", dyes.coat, patch(chest, rib, 10, 170, -6, 53, 2.6, 8, 4), ["rib"]),
      dyed("sur.back", dyes.coat, patch(chest, rib, 190, 350, -6, 53, 2.6, 8, 4), ["rib"]),
    );
  }
  if (coat === 1) {
    // The jack's padded rolls across the chest, at full size only.
    for (const z of [8, 20, 32])
      parts.push({
        id: `quilt.${z}`,
        tones: PADDED,
        mesh: patch(chest, rib, 22, 158, z, z + 3, 2.2, 6, 1),
        over: ["rib"],
        fine: true,
      });
  }
  // The skirt to mid-thigh with a band of the second dye at its hem; the surcoat's is split
  // front and back so the legs show between.
  const panels: readonly (readonly [number, number])[] =
    coat >= 2
      ? [
          [102, 258],
          [282, 438],
        ]
      : [[0, 360]];
  const nu = coat >= 2 ? 8 : 16;
  panels.forEach(([from, to], i) => {
    parts.push(
      dyed(
        `skirt.${i}`,
        dyes.coat,
        skirt(pelvis, knees, from, to, 18, -15, nu, SKIRT_SPREAD[coat]),
        ["pelvis", "thigh.*"],
      ),
      dyed(
        `hem.${i}`,
        dyes.band,
        skirt(pelvis, knees, from, to, -15, -22, nu, SKIRT_SPREAD[coat]),
        [`skirt.${i}`, "pelvis", "thigh.*"],
      ),
    );
  });
  parts.push({
    id: "belt",
    tones: BELT,
    mesh: ring(
      pelvis,
      [
        [15, 29, 19],
        [22, 28, 18.5],
      ],
      15,
      22,
      0,
    ),
    over: ["rib", "pelvis", "skirt.*", "sur.*", "hem.*"],
  });
  return parts;
}

function armParts(sk: Skeleton, gear: Gear, dyes: Dyes): Part3[] {
  const parts: Part3[] = [];
  const coat = gear.coat;
  // The sleeves are the first dye, darker, at every step (the art brief on #853); plate adds
  // gauntlets, mail leather gloves.
  const hand: Tones = coat === 3 ? IRON : coat === 2 ? LEATHER : SKIN;
  for (const arm of sk.arms) {
    const s = arm.side;
    const fist = s === "L" ? sk.fists[0] : sk.fists[1];
    parts.push(
      {
        id: `upper.${s}`,
        tones: dyes.sleeve,
        mesh: segment(arm.root, arm.joint, 12.5, 11, 12),
        bias: 6,
        dyed: true,
      },
      {
        id: `fore.${s}`,
        tones: dyes.sleeve,
        mesh: segment(arm.joint, arm.end, 11, 10, 12),
        bias: 6,
        dyed: true,
      },
    );
    const open = sk.open.includes(s);
    const mesh = open
      ? ellipsoid(
          along(add(fist.at, mul(fist.toward, 2)), add(fist.at, mul(fist.toward, 3))),
          11,
          5,
          14,
          -1,
          1,
          4,
          10,
        )
      : ellipsoid(
          along(sub(fist.at, fist.toward), add(fist.at, fist.toward)),
          FIST_R,
          FIST_R,
          FIST_R + 1,
          -1,
          1,
          4,
          10,
        );
    parts.push({
      id: `fist.${s}`,
      tones: hand,
      mesh,
      bias: 8,
      over: [
        `fore.${s}`,
        "w.grip",
        "w.haft",
        "w.shaft",
        "w.limbs",
        "tool.haft",
        "tool.bar",
        "tool.plate",
      ],
    });
    // The shoulders: one leather on the left in the jack, steel in mail, plate pauldrons standing
    // past the head on both sides, the left one smaller so the maul's head over it stays clear.
    const r =
      coat === 3 ? (s === "L" ? 38 : 50) : coat === 2 ? 30 : coat === 1 && s === "L" ? 17 : 0;
    if (r > 0) {
      const side = s === "L" ? -1 : 1;
      const up = norm(add(mul(sk.chest.x, side * 0.5), mul(sk.chest.z, 0.86)));
      const o = add(add(arm.root, mul(sk.chest.z, -3)), mul(sk.chest.x, side * 3));
      const b = along(o, add(o, up), sk.chest.y);
      const shell: Level[] = [
        [-r * 0.35, r, r * 0.92],
        [r * 0.08, r * 1.02, r * 0.95],
        [r * 0.36, r * 0.88, r * 0.82],
        [r * 0.56, r * 0.6, r * 0.56],
        [r * 0.66, r * 0.25, r * 0.22],
      ];
      parts.push({
        id: `pauldron.${s}`,
        tones: coat === 1 ? LEATHER : IRON,
        mesh: loft(b, shell, 14),
        bias: 12,
        over: [`upper.${s}`, "rib", "sur.front", "sur.back", "cape", "cape.hem"],
        flecks: coat !== 1,
      });
      // Over mail and plate the cape's cloth comes up over the back of each steel shoulder as a
      // short capelet, so from behind the dye carries the shoulders and from the front the steel
      // does.
      if (coat >= 2)
        parts.push(
          dyed(
            `mantle.${s}`,
            dyes.coat,
            patch(b, shell, 190, 350, -r * 0.2, r * 0.6, 2.5, 8, 4),
            [`pauldron.${s}`, `upper.${s}`, "rib", "sur.back", "cape", "cape.hem"],
            true,
            12,
          ),
        );
      if (coat === 3)
        parts.push({
          id: `pauldron.${s}.rim`,
          tones: BRASS,
          mesh: ring(
            b,
            [
              [-r * 0.4, r * 1.05, r * 0.97],
              [-r * 0.22, r * 1.06, r * 0.98],
            ],
            -r * 0.4,
            -r * 0.22,
            0,
          ),
          bias: 12,
          over: [`pauldron.${s}`, `upper.${s}`],
        });
    }
  }
  return parts;
}

/** The head: skull, face, and the hair with its bandana or the helm with its crest. */
function headParts(sk: Skeleton, look: Look, gear: Gear, dyes: Dyes): Part3[] {
  const head = sk.head;
  const parts: Part3[] = [
    {
      id: "neck",
      tones: SKIN,
      mesh: segment(within(sk.chest, [0, -1, 48]), within(head, [0, -2, 8]), 11, 11, 10),
    },
    {
      id: "skull",
      tones: SKIN,
      mesh: loft(head, SKULL, 16, 2.1),
      over: ["neck", "rib", "sur.front", "sur.back"],
    },
    {
      id: "nose",
      tones: SKIN,
      mesh: ellipsoid(
        along(within(head, [0, 25, 26]), within(head, [0, 27, 25])),
        4.5,
        4.5,
        6,
        -1,
        1,
        3,
        8,
      ),
      over: ["skull"],
    },
  ];
  // An eye each side of the nose; the far one shows from three quarters.
  for (const [id, a0, a1] of [
    ["eye.R", 62, 77],
    ["eye.L", 103, 118],
  ] as const)
    parts.push({
      id,
      tones: flat(EYE),
      mesh: patch(head, SKULL, a0, a1, EYE_Z - 4, EYE_Z + 6, 0.8, 2, 2),
      over: ["skull"],
    });
  const lying = isLying(sk);
  if (gear.head === 0) parts.push(...hairParts(head, look, dyes, lying));
  else parts.push(...helmParts(head, look, gear, dyes, lying));
  return parts;
}

/** Where a bare head's hair comes down to at each angle: the brow in front, the nape behind. */
function hairline(deg: number, low = 0): number {
  const s = Math.sin(rad(deg));
  return s >= 0 ? 28 + (BROW_Z + 2 - 28) * s : 28 + (10 - low) * s;
}

/** Straight down on a standing figure, along the ground behind the head on a lying one. */
const fallOf = (head: Basis, lying: boolean): V =>
  lying ? norm(mul(head.z, -1)) : norm([0, 0, -1]);

function hairParts(head: Basis, look: Look, dyes: Dyes, lying: boolean): Part3[] {
  const tones = HAIR_TONES[look.hairTone] as Tones;
  const parts: Part3[] = [];
  const hair = (id: string, mesh: Mesh, over: readonly string[], isSheet = false): void => {
    parts.push({ id, tones, mesh, over, sheet: isSheet });
  };
  const onHead = ["skull", "eye.R", "eye.L", "nose"];
  const onHair = ["hair", "bandana", "skull"];
  const down = fallOf(head, lying);
  const back = mul(head.y, -1);
  const shell = (edge: (d: number) => number, lift: number): void =>
    hair("hair", cap(head, SKULL, edge, lift, 18), onHead, true);
  switch (look.hair) {
    case "crop":
      shell((d) => hairline(d), 2.5);
      break;
    case "topknot": {
      shell((d) => hairline(d), 2.5);
      const knot = within(head, [0, -8, HEAD_UP + 6]);
      hair(
        "hair.knot",
        ellipsoid(along(knot, add(knot, head.z)), 12, 12, 11, -1, 1, 4, 10),
        onHair,
      );
      break;
    }
    case "tail": {
      shell((d) => hairline(d), 2.5);
      const root = within(head, [0, -27, 42]);
      const path: V[] = [root];
      for (let i = 1; i <= 4; i++)
        path.push(add(add(root, mul(down, i * 13)), mul(back, 3 + i * 2)));
      hair("hair.tail", tube(path, [9, 9, 8, 6.5, 4], false, 8), [
        ...onHair,
        "rib",
        "sur.back",
        "neck",
      ]);
      break;
    }
    case "spikes": {
      shell((d) => hairline(d), 2.5);
      const dirs: V[] = [
        [0, 0.5, 1],
        [0.65, -0.1, 0.8],
        [-0.65, -0.1, 0.8],
        [0.3, -0.75, 0.6],
        [-0.3, -0.75, 0.6],
      ];
      dirs.forEach((d, i) => {
        const n = norm(d);
        const foot = within(head, [n[0] * 17, n[1] * 17 - 2, 56 + n[2] * 12]);
        const tip = add(foot, mul(norm(dir(head, n)), 24));
        hair(`hair.spike${i}`, segment(foot, tip, 8, 1.5, 6), onHair);
      });
      break;
    }
    case "bob":
      shell((d) => (Math.sin(rad(d)) > 0.6 ? hairline(d) : 8), 6);
      break;
    case "mohawk": {
      shell((d) => hairline(d, -12), 1.2);
      const base: V[] = [];
      const top: V[] = [];
      for (let i = 0; i <= 8; i++) {
        const t = rad(30 + 140 * (i / 8));
        const y = 25 * Math.cos(t) - 2;
        const z = 42 + 34 * Math.sin(t);
        base.push(within(head, [0, y * 0.9, z - 4]));
        top.push(within(head, [0, y * 1.5, 42 + (34 + 16) * Math.sin(t)]));
      }
      hair("hair.fin", slab([...base, ...top.reverse()], head.x, 9), onHair);
      break;
    }
    case "braids": {
      shell((d) => hairline(d), 2.5);
      for (const side of [-1, 1]) {
        const root = within(head, [side * 24, -10, 30]);
        const path: V[] = [root];
        for (let i = 1; i <= 3; i++)
          path.push(add(add(root, mul(down, i * 14)), mul(head.x, side * 3)));
        hair(`hair.braid${side}`, tube(path, [7.5, 7, 6.5, 5], false, 7), [
          ...onHair,
          "neck",
          "rib",
          "sur.front",
        ]);
      }
      break;
    }
    case "curls": {
      const puff: Level[] = SKULL.filter((l) => l[0] >= 22).map(
        ([z, rx, ry, cx, cy]): Level => [z + 4, rx + 8, ry + 7, cx ?? 0, (cy ?? 0) - 3],
      );
      hair(
        "hair",
        cap(head, puff, (d) => hairline(d, 6) + 4, 0, 18),
        onHead,
        true,
      );
      break;
    }
  }
  // The bandana in the second dye, knotted at the back with two short tails.
  const knotAt = within(head, [0, -28, BROW_Z + 4]);
  parts.push(
    dyed(
      "bandana",
      dyes.band,
      ring(head, SKULL, BROW_Z + 1, BROW_Z + 9, 3.5),
      ["skull", "hair", "eye.R", "eye.L", "nose", "hair.braid*", "hair.fin"],
      false,
    ),
    dyed(
      "bandana.knot",
      dyes.band,
      ellipsoid(along(knotAt, add(knotAt, back)), 7, 6, 6, -1, 1, 3, 8),
      ["bandana", "hair", "hair.tail"],
      false,
    ),
    dyed(
      "bandana.tails",
      dyes.band,
      sheet(
        (u, v) =>
          add(add(knotAt, mul(head.x, (u - 0.5) * 11)), add(mul(down, 22 * v), mul(back, 6 * v))),
        2,
        2,
        () => within(head, [0, -6, BROW_Z]),
      ),
      ["bandana.knot", "hair", "hair.tail", "neck"],
    ),
  );
  return parts;
}

/** The helm's shell: the skull grown by its thickness. */
const HELM: readonly Level[] = SKULL.filter((l) => l[0] >= 8).map(
  ([z, rx, ry, cx, cy]): Level => [z, rx + 4.5, ry + 4.5, cx ?? 0, cy ?? 0],
);

function helmParts(head: Basis, look: Look, gear: Gear, dyes: Dyes, lying: boolean): Part3[] {
  const brass = gear.head === 2;
  // Over the crown, down to the brow in front and to the ears behind, with cheek guards to the
  // jaw and the face open between them. A coif in the second dye shows under it at the back.
  const edge = (deg: number): number => {
    const a = ((deg % 360) + 360) % 360;
    if (a > 50 && a < 130) return BROW_Z;
    if (a >= 32 && a <= 148) return 14;
    return 28;
  };
  return [
    {
      id: "helm",
      tones: IRON,
      mesh: cap(head, HELM, edge, 0, 24),
      sheet: true,
      over: ["skull", "eye.R", "eye.L", "nose", "neck", "coif"],
      flecks: true,
    },
    {
      // The brow's lip standing out over the face, round to the cheek guards.
      id: "helm.lip",
      tones: brass ? BRASS : IRON,
      mesh: patch(head, HELM, 44, 136, BROW_Z - 1, BROW_Z + 4, 3, 8, 1),
      over: ["helm", "skull", "eye.R", "eye.L", "nose"],
    },
    dyed(
      "coif",
      dyes.band,
      patch(head, SKULL, 146, 394, 4, 32, 2.5, 12, 2),
      ["skull", "neck"],
      false,
    ),
    ...(brass
      ? [{ id: "helm.trim", tones: BRASS, mesh: ring(head, HELM, 52, 57, 1.2), over: ["helm"] }]
      : []),
    ...crestParts(head, look.crest, brass ? 72 : 36, dyes, brass, lying),
  ];
}

/** The crest by id, `tall` above the helm: half a head from Arms 15, a head from 45. */
function crestParts(
  head: Basis,
  crest: Crest,
  tall: number,
  dyes: Dyes,
  brass: boolean,
  lying: boolean,
): Part3[] {
  const crown = HEAD_UP + 4;
  const over = ["helm", "helm.lip", "helm.trim"];
  const parts: Part3[] = [];
  const post = (h: number): void => {
    parts.push({
      id: "crest.post",
      tones: brass ? BRASS : IRON,
      mesh: segment(
        within(head, [0, -3, crown - 4]),
        within(head, [0, -3, crown + h]),
        4.5,
        4.5,
        6,
      ),
      over,
    });
  };
  const withPost = ["crest.post", ...over];
  switch (crest) {
    case 0: {
      // A comb fore and aft on a short post.
      post(6);
      const base: V[] = [];
      const tip: V[] = [];
      for (let i = 0; i <= 8; i++) {
        const t = i / 8;
        const y = 20 - 46 * t;
        const z = crown + 4 - Math.abs(y + 3) * 0.3;
        base.push(within(head, [0, y, z]));
        tip.push(
          within(head, [0, y - 6 * t, z + 6 + Math.sin(Math.PI * Math.min(1, t * 1.1)) * tall]),
        );
      }
      parts.push(
        dyed("crest", dyes.band, slab([...base, ...tip.reverse()], head.x, 8), withPost, false),
      );
      break;
    }
    case 1: {
      // A brush across, seen edge on from the side: the tallest of the four.
      post(4);
      const h = tall * 1.15;
      const z = crown + 4;
      const outline: V[] = [
        within(head, [-17, -3, z]),
        within(head, [-13, -3, z + h * 0.85]),
        within(head, [0, -3, z + h]),
        within(head, [13, -3, z + h * 0.85]),
        within(head, [17, -3, z]),
      ];
      parts.push(dyed("crest", dyes.band, slab(outline, head.y, 9), withPost, false));
      break;
    }
    case 2: {
      // A horsehair tail swept up, back and down past the neck guard.
      post(8);
      const top = within(head, [0, -3, crown + 8]);
      const back = mul(head.y, -1);
      const down = fallOf(head, lying);
      const path: V[] = [];
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        const rise = Math.sin(Math.PI * Math.min(1, t * 1.4)) * tall * 0.5;
        path.push(
          add(
            add(top, mul(head.z, rise)),
            add(mul(back, t * (24 + tall * 0.4)), mul(down, t * t * (20 + tall * 0.5))),
          ),
        );
      }
      parts.push(
        dyed("crest", dyes.band, tube(path, [7, 9, 10, 10, 9, 7, 4], false, 8), withPost, false),
      );
      break;
    }
    case 3: {
      // A pair of feathers, out to each side.
      for (const side of [-1, 1]) {
        const foot = within(head, [side * 10, -3, crown]);
        const lean = norm(dir(head, [side * 0.35, -0.15, 1]));
        const long = tall + 10;
        const across = norm(cross(lean, head.y));
        const pts: V[] = [
          add(foot, mul(across, 3)),
          add(add(foot, mul(lean, long * 0.5)), mul(across, 7)),
          add(foot, mul(lean, long)),
          add(add(foot, mul(lean, long * 0.5)), mul(across, -7)),
          add(foot, mul(across, -3)),
        ];
        parts.push(dyed(`crest.${side}`, dyes.band, slab(pts, head.y, 5), over, false));
      }
      break;
    }
  }
  return parts;
}

/**
 * A sheet `nu` cells across lit a column at a time, each column in the tone of its middle cell,
 * so hanging cloth reads as folds rather than as steps where the light falls across the cells.
 */
function byColumn(m: Mesh, nu: number): Mesh {
  const rows = m.faces.length / nu;
  const tones = m.faces.map((_, f) => {
    const n = normalOf(m, Math.floor(rows / 2) * nu + (f % nu));
    const lit = dot(n, LIGHT);
    return lit > 0.64 ? 2 : lit > 0.04 ? 1 : 0;
  }) as (0 | 1 | 2)[];
  return { ...m, tones };
}

/** The hem's height above the soles by coat, standing: the hip, the knee, mid-shin, the ankle. */
const CAPE_HEM: Readonly<Record<CoatStep, number>> = { 0: 80, 1: 48, 2: 30, 3: 14 };
/**
 * The lowest the hem may stand above the soles as seen on screen, by coat: the hip, just over
 * the knee (48 up), the upper shin, and just over the boot (its cuff is 31 up). Behind a citizen facing the
 * viewer the hem stands higher than its height anyway; over a back turned to the viewer this
 * cuts the cape short, so the boots and lower legs show under it and step when it walks away
 * (art.md, section 5).
 */
const CAPE_SEEN: Readonly<Record<CoatStep, number>> = { 0: 80, 1: 52, 2: 40, 3: 36 };
/** How far the cape's sides flare out at the hem, by coat: the longer the cape, the wider. */
const CAPE_FLARE: Readonly<Record<CoatStep, number>> = { 0: 14, 1: 22, 2: 44, 3: 60 };
/**
 * How the flare comes in down the cape, by coat: evenly from the shoulders, or over plate most
 * of it near the top, where the cape falls from the pauldrons.
 */
const CAPE_FALL: Readonly<Record<CoatStep, number>> = { 0: 1, 1: 1, 2: 1, 3: 0.5 };
/** The hem band's depth: 2 px at 40 px. */
const BAND = 12.5;

/** The cape from the shoulders down the back, its hem trailing behind the movement. */
function capeParts(sk: Skeleton, gear: Gear, dyes: Dyes): Part3[] {
  const { chest } = sk;
  const lying = isLying(sk);
  const rib = ribFor(gear.coat);
  const shoulderZ = 45;
  // Lying, the cape runs down the body as far as it hangs from a standing pelvis (83 high), not
  // from one on the ground, which would leave a tunic's short cape no length at all.
  const hemBelow = (lying ? 83 : sk.pelvis.o[2]) + 20 + shoulderZ - CAPE_HEM[gear.coat];
  const length = lying ? hemBelow * 0.9 : hemBelow;
  // Where the cape falls `drop` below the shoulders of a cape `length` long, across the back from
  // the left shoulder (u = 0) to the right.
  const at = (u: number, drop: number): V => {
    const v = drop / length;
    const deg = 172 + 196 * u;
    const top = onSurface(chest, rib, deg, shoulderZ, 3);
    // The cape flares less on the left, where the bow and the quiver hang, and more on the right.
    const spread = Math.cos(rad(deg)) * (u < 0.5 ? 0.7 : 1.25);
    const off: V = lying
      ? add(mul(chest.z, -drop), mul(chest.x, spread * 10 * v))
      : add(
          [0, 0, -drop],
          add(
            mul(chest.x, spread * CAPE_FLARE[gear.coat] * v ** CAPE_FALL[gear.coat]),
            mul(sk.trail, 16 * v * v + 8 * v),
          ),
        );
    // A little fullness behind the back, so the cape clears the shoulder blades.
    const bow = mul(chest.y, -Math.sin(Math.PI * Math.min(1, v * 1.6)) * 7);
    return add(add(top, off), bow);
  };
  // Cloth hanging toward the viewer projects lower on screen than its height (y adds to screen
  // height at DEPTH), so a cape over a back turned to the viewer would reach the ground there and
  // hide the legs. Each column is cut short enough that its hem, as seen, stands no lower than
  // CAPE_SEEN above the soles.
  const feetY = (sk.feet[0].ankle[1] + sk.feet[1].ankle[1]) / 2;
  const seen = (p: V): number => p[2] + DEPTH * (p[1] - feetY);
  const columns = 10;
  const lengths = Array.from({ length: columns + 1 }, (_, i) => {
    if (lying) return length;
    const u = i / columns;
    let l = length;
    for (let pass = 0; pass < 3; pass++) {
      const short = CAPE_SEEN[gear.coat] - seen(at(u, l));
      if (short <= 0.5) break;
      l = Math.max(BAND * 2, l - short);
    }
    return l;
  });
  const lengthAt = (u: number): number => {
    const x = u * columns;
    const i = Math.min(columns - 1, Math.floor(x));
    const f = x - i;
    return (lengths[i] as number) * (1 - f) + (lengths[i + 1] as number) * f;
  };
  const point = (u: number, v: number): V => {
    const l = lengthAt(u);
    // The body runs to BAND above the hem, the band the rest of the way.
    const drop = v <= 1 ? v * (l - BAND) : l - BAND + (v - 1) * BAND;
    const p = at(u, drop);
    return [p[0], p[1], Math.max(0.5, p[2])];
  };
  const inside = (u: number, v: number): V =>
    add(within(chest, [(u - 0.5) * 30, 10, shoulderZ - 40 * v]), [0, 0, 0]);
  const over = [
    "rib",
    "sur.back",
    "pelvis",
    "skirt.0",
    "skirt.1",
    "hem.0",
    "hem.1",
    "belt",
    "thigh.L",
    "thigh.R",
  ];
  return [
    dyed("cape", dyes.coat, byColumn(sheet(point, 10, 6, inside), 10), over, true, -10),
    dyed(
      "cape.hem",
      dyes.band,
      byColumn(
        sheet((u, v) => point(u, 1 + v), 10, 1, inside),
        10,
      ),
      ["cape", ...over],
      true,
      -10,
    ),
  ];
}

/** A unique's streamer: 2 px wide and 6 px long at 40 px, tied just under the weapon's head. */
function streamer(sk: Skeleton, at: V, axis: V): Part3 {
  // Behind the movement and out from the body, off the line of the weapon.
  const off = sub(at, sk.chest.o);
  const out = len([off[0], off[1], 0]) > 1 ? norm([off[0], off[1], 0]) : sk.trail;
  const raw = add(add(mul(sk.trail, 0.4), mul(out, 0.7)), [0, 0, -0.5]);
  const along = sub(raw, mul(axis, dot(raw, axis)));
  const d = norm(len(along) > 0.2 ? along : raw);
  let across = cross(d, VIEW);
  if (len(across) < 0.2) across = cross(axis, VIEW);
  const w = norm(across);
  const tones = GRADE_TONES.unique;
  return {
    id: "w.streamer",
    tones: [tones[1], tones[2], tones[2]],
    mesh: sheet(
      (u, v) =>
        add(add(at, mul(d, 38 * v)), mul(w, (u - 0.5) * 12.5 + Math.sin(Math.PI * v * 1.5) * 4)),
      1,
      4,
      () => sub(at, mul(VIEW, 10)),
    ),
    sheet: true,
    over: ["w.*"],
  };
}

/** A flat blade along `toward`, turned to show its face. */
function bladeMesh(at: V, toward: V, faceHint: V, long: number, half: number): Mesh {
  const across = cross(toward, VIEW);
  const width = len(across) > 0.25 ? norm(across) : norm(faceHint);
  const thick = norm(cross(toward, width));
  const pts: V[] = [
    add(at, mul(width, half)),
    add(add(at, mul(toward, long - half * 2.2)), mul(width, half * 0.92)),
    add(at, mul(toward, long)),
    add(add(at, mul(toward, long - half * 2.2)), mul(width, -half * 0.92)),
    add(at, mul(width, -half)),
  ];
  return slab(pts, thick, 3.5);
}

/** A direction across `toward` that shows on screen, or `hint` when `toward` points at the viewer. */
function acrossOf(toward: V, hint: V): V {
  const a = cross(toward, VIEW);
  return len(a) > 0.2 ? norm(a) : norm(hint);
}

/** The weapon for its family and base, where the skeleton puts it, with the shield or quiver. */
function weaponParts(sk: Skeleton, gear: Gear, dyes: Dyes): Part3[] {
  const w = sk.weapon;
  const base = gear.base;
  const long = WEAPON_LONG[gear.family][base];
  const edge = GRADE_TONES[gear.grade];
  const fittings: Tones = base === 2 ? BRASS : IRON;
  const parts: Part3[] = [];
  const stowed = w.where === "stowed";
  let at = w.at;
  let toward = w.toward;
  let flatV = w.flat;
  if (stowed) {
    // Slung across the back, the business end up over a shoulder; the blade hilt up.
    const backAt = within(sk.chest, [0, -28, 12]);
    toward = norm(add(mul(sk.chest.z, 0.9), mul(sk.chest.x, gear.family === "bow" ? -0.45 : 0.45)));
    flatV = mul(sk.chest.y, -1);
    if (gear.family === "blade") {
      toward = mul(norm(add(mul(sk.chest.z, 0.85), mul(sk.chest.x, -0.5))), -1);
      at = sub(backAt, mul(toward, long * 0.55));
    } else at = sub(backAt, mul(toward, gear.family === "bow" ? 0 : long * 0.45));
  }
  const behind = stowed ? -14 : 0;
  switch (gear.family) {
    case "blade": {
      const half = [7.5, 8.5, 9.5][base] as number;
      const gw = acrossOf(toward, flatV);
      parts.push(
        {
          id: "w.blade",
          tones: edge,
          mesh: bladeMesh(at, toward, flatV, long, half),
          flecks: true,
          bias: behind,
        },
        {
          id: "w.grip",
          tones: GRIP,
          mesh: segment(sub(at, mul(toward, 2)), sub(at, mul(toward, 24)), 4.5, 4.5, 8),
          bias: behind,
        },
        {
          id: "w.guard",
          tones: fittings,
          mesh: segment(add(at, mul(gw, -15)), add(at, mul(gw, 15)), 3.8, 3.8, 8),
          over: ["w.grip", "w.blade"],
          bias: behind,
        },
        {
          id: "w.pommel",
          tones: fittings,
          mesh: ellipsoid(
            along(sub(at, mul(toward, 26)), sub(at, mul(toward, 27))),
            6.5,
            6.5,
            6.5,
            -1,
            1,
            4,
            8,
          ),
          over: ["w.grip"],
          bias: behind,
        },
      );
      if (gear.grade === "unique")
        parts.push(streamer(sk, add(at, mul(toward, long * 0.5)), toward));
      parts.push(...shieldParts(sk, gear, dyes, stowed));
      break;
    }
    case "maul": {
      const headAt = add(at, mul(toward, long));
      parts.push({
        id: "w.haft",
        tones: WOOD,
        mesh: segment(at, add(at, mul(toward, long + 6)), 5, 5, 8),
        bias: behind,
      });
      // The head across the haft's end, its faces along the swing.
      const axis = norm(cross(toward, flatV));
      const across = MAUL_HEAD[base];
      const r = across * ([0.34, 0.36, 0.38][base] as number);
      const hb = along(
        sub(headAt, mul(axis, across / 2)),
        add(headAt, mul(axis, across / 2)),
        toward,
      );
      // A wooden head on every base, banded in leather, iron, then brass.
      const body: Tones = WOOD;
      parts.push({
        id: "w.head",
        tones: body,
        mesh: loft(
          hb,
          [
            [0, r * 0.92, r * 0.92],
            [across * 0.1, r, r],
            [across * 0.9, r, r],
            [across, r * 0.92, r * 0.92],
          ],
          12,
          2.6,
        ),
        over: ["w.haft"],
        bias: behind,
        flecks: base > 0,
      });
      // The striking faces carry the rarity; common faces are the head's own stuff.
      const face = gear.grade === "common" ? body : edge;
      for (const [id, z0, z1] of [
        ["w.face0", -2, across * 0.14],
        ["w.face1", across * 0.86, across + 2],
      ] as const)
        parts.push({
          id,
          tones: face,
          mesh: loft(
            hb,
            [
              [z0, r * 1.05, r * 1.05],
              [z1, r * 1.05, r * 1.05],
            ],
            12,
            2.6,
          ),
          over: ["w.head", "w.haft"],
          bias: behind,
        });
      // Bands round its middle, in brass on the third base.
      for (const [i, z] of [across * 0.36, across * 0.64].entries())
        parts.push({
          id: `w.band${i}`,
          tones: base === 0 ? LEATHER : fittings,
          mesh: loft(
            hb,
            [
              [z - 3.5, r * 1.06, r * 1.06],
              [z + 3.5, r * 1.06, r * 1.06],
            ],
            12,
            2.6,
          ),
          over: ["w.head", "w.haft"],
          bias: behind,
        });
      if (gear.grade === "unique")
        parts.push(streamer(sk, sub(headAt, mul(toward, r + 6)), toward));
      break;
    }
    case "spear": {
      const headLong = [34, 40, 46][base] as number;
      const tipBase = add(at, mul(toward, long - headLong));
      parts.push(
        { id: "w.shaft", tones: WOOD, mesh: segment(at, tipBase, 4.5, 4.5, 8), bias: behind },
        {
          id: "w.head",
          tones: edge,
          mesh: bladeMesh(
            sub(tipBase, mul(toward, 2)),
            toward,
            flatV,
            headLong + 2,
            [8, 9, 10][base] as number,
          ),
          over: ["w.shaft"],
          bias: behind,
          flecks: true,
        },
        {
          id: "w.socket",
          tones: fittings,
          mesh: segment(sub(tipBase, mul(toward, 10)), add(tipBase, mul(toward, 2)), 5.5, 5, 8),
          over: ["w.shaft", "w.head"],
          bias: behind,
        },
      );
      if (base === 2) {
        const a = acrossOf(toward, flatV);
        const wing = sub(tipBase, mul(toward, 6));
        parts.push(
          {
            id: "w.wings",
            tones: edge,
            mesh: segment(add(wing, mul(a, -15)), add(wing, mul(a, 15)), 3.5, 3.5, 6),
            over: ["w.shaft", "w.socket"],
            bias: behind,
          },
          {
            id: "w.ferrule",
            tones: BRASS,
            mesh: segment(at, add(at, mul(toward, 10)), 5.5, 5.5, 8),
            over: ["w.shaft"],
            bias: behind,
          },
        );
      }
      if (base >= 1) {
        // The pennon in the second dye, under the head on the trailing side, longer on the third base.
        const tie = sub(tipBase, mul(toward, 14));
        const t = sub(sk.trail, mul(toward, dot(sk.trail, toward)));
        const out = len(t) > 0.2 ? norm(t) : acrossOf(toward, flatV);
        parts.push(
          dyed(
            "w.pennon",
            dyes.band,
            sheet(
              (u, v) =>
                add(
                  add(tie, mul(toward, -u * (base === 2 ? 40 : 32) * (1 - v * 0.6))),
                  mul(out, v * (base === 2 ? 54 : 40)),
                ),
              2,
              3,
              () => sub(tie, mul(VIEW, 10)),
            ),
            ["w.shaft"],
            true,
            behind,
          ),
        );
      }
      if (gear.grade === "unique") parts.push(streamer(sk, sub(tipBase, mul(toward, 20)), toward));
      break;
    }
    case "bow": {
      // The limbs bow away from the string, tip to tip, with the grip at `at`.
      const half = long / 2;
      const out = mul(flatV, -1);
      const curve = (t: number): V => {
        const bend = (1 - t * t) * half * 0.22;
        const recurve = base === 2 ? Math.max(0, Math.abs(t) - 0.8) * half * 0.7 : 0;
        return add(add(at, mul(toward, t * half)), mul(out, bend - recurve));
      };
      const ts = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];
      parts.push(
        {
          id: "w.limbs",
          tones: gear.grade === "common" ? WOOD : edge,
          mesh: tube(ts.map(curve), [3.5, 4.5, 5.5, 6, 6.5, 6, 5.5, 4.5, 3.5], false, 7),
          bias: behind,
        },
        {
          id: "w.grip",
          tones: LEATHER,
          mesh: segment(add(curve(0), mul(toward, -10)), add(curve(0), mul(toward, 10)), 7, 7, 8),
          over: ["w.limbs"],
          bias: behind,
        },
      );
      if (base === 2)
        for (const [i, t] of [-0.96, 0.96].entries())
          parts.push({
            id: `w.nock${i}`,
            tones: BRASS,
            mesh: ellipsoid(along(curve(t), add(curve(t), toward)), 5, 5, 5, -1, 1, 3, 6),
            over: ["w.limbs"],
            bias: behind,
          });
      // The string straight from tip to tip, or drawn back to the right fist.
      const lo = curve(-1);
      const hi = curve(1);
      const string: V[] = sk.drawn && !stowed ? [lo, sk.fists[1].at, hi] : [lo, hi];
      const cord: Tones = ["#b8ae96", "#e8e0c8", "#fffbe8"];
      parts.push(
        {
          id: "w.string",
          tones: cord,
          mesh: tube(
            string,
            string.map(() => 1.6),
            false,
            5,
          ),
          fine: true,
          bias: behind,
        },
        {
          id: "w.string.small",
          tones: cord,
          mesh: tube(
            string,
            string.map(() => 3),
            false,
            5,
          ),
          coarse: true,
          bias: behind,
        },
      );
      if (gear.grade === "unique") parts.push(streamer(sk, curve(0.62), toward));
      parts.push(...quiverParts(sk, dyes));
      break;
    }
  }
  return parts;
}

/** The blade's shield on the left forearm, its face in the second dye: a buckler, a round, a tall. */
function shieldParts(sk: Skeleton, gear: Gear, dyes: Dyes, onBack = false): Part3[] {
  // On the back, when both hands are busy, it hangs over the slung blade.
  const n = onBack ? mul(sk.chest.y, -1) : norm(sk.shield);
  const c = onBack ? within(sk.chest, [0, -34, 18]) : add(sk.fists[0].at, mul(n, 9));
  let up = sub([0, 0, 1], mul(n, n[2]));
  up = len(up) < 0.2 ? norm(cross(n, [1, 0, 0])) : norm(up);
  const right = norm(cross(up, n));
  const base = gear.base;
  const outline: V[] = [];
  if (base < 2) {
    const r = base === 0 ? 22 : 30;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      outline.push(add(c, add(mul(right, Math.cos(a) * r), mul(up, Math.sin(a) * r))));
    }
  } else {
    // Flat across the top, the sides running down to a point.
    for (const [x, y] of [
      [-24, 32],
      [24, 32],
      [25, 6],
      [18, -24],
      [0, -46],
      [-18, -24],
      [-25, 6],
    ] as const)
      outline.push(add(c, add(mul(right, x), mul(up, y))));
  }
  const rim = outline.map((p) => add(add(c, mul(n, -1.5)), mul(sub(p, c), 1.12)));
  // A leather rim on the first two bases and brass on the third; the boss is iron below brass.
  const rimTones = base === 2 ? BRASS : LEATHER;
  const metal = base === 2 ? BRASS : IRON;
  const held = onBack
    ? ["w.blade", "w.grip", "w.guard", "w.pommel", "cape", "cape.hem"]
    : ["fist.L", "fore.L"];
  const bias = onBack ? -16 : 10;
  return [
    { id: "shield.rim", tones: rimTones, mesh: slab(rim, n, 4), over: held, bias },
    dyed("shield", dyes.band, slab(outline, n, 5), ["shield.rim", ...held], false, bias),
    {
      id: "shield.boss",
      tones: metal,
      mesh: ellipsoid(along(add(c, mul(n, 2)), add(c, mul(n, 3))), 7.5, 7.5, 4.5, 0, 1, 3, 10),
      over: ["shield"],
      bias,
    },
  ];
}

/**
 * How a thing worn on the back sorts: over the cape when the back is toward the viewer, and far
 * behind everything when it isn't, so it shows only where it stands past the body.
 */
function onTheBack(sk: Skeleton, extra: readonly string[] = []): Pick<Part3, "over" | "bias"> {
  return dot(sk.chest.y, VIEW) < 0.15
    ? { over: ["cape", "cape.hem", ...extra], bias: -12 }
    : { over: [], bias: -60 };
}

/** The bow's quiver on the back, its fletching over the left shoulder. */
function quiverParts(sk: Skeleton, dyes: Dyes): Part3[] {
  const chest = sk.chest;
  const foot = within(chest, [16, -27, -6]);
  const mouth = within(chest, [-22, -25, 58]);
  const toward = norm(sub(mouth, foot));
  const parts: Part3[] = [
    { id: "quiver", tones: LEATHER, mesh: segment(foot, mouth, 9, 10.5, 10), ...onTheBack(sk) },
  ];
  for (let i = 0; i < 3; i++) {
    const a = add(add(mouth, mul(chest.x, (i - 1) * 6.5)), mul(toward, 2));
    const back = onTheBack(sk);
    parts.push(
      dyed(
        `quiver.f${i}`,
        dyes.band,
        segment(a, add(a, mul(toward, 17)), 5, 2.5, 6),
        ["quiver"],
        false,
        back.bias,
      ),
    );
  }
  return parts;
}

/** The bundle's three sizes (#753): the one loft scaled for a bag of 1, 2, and 3 or more slots. */
export const LOADS = [1, 2, 3] as const;
export type Load = (typeof LOADS)[number];
export const LOAD_SCALE: Readonly<Record<Load, number>> = { 1: 0.7, 2: 0.85, 3: 1 };

/** The bundle size for a bag holding `slots` slots: 0 for an empty bag. */
export const loadOf = (slots: number): Load | 0 =>
  slots <= 0 ? 0 : slots === 1 ? 1 : slots === 2 ? 2 : 3;

/**
 * The standing sack by load, in the chest's frame: its height above its base, and its half-width
 * and half-depth at the widest. A full bag stands to the brow beside the head; one slot shows a
 * hand's width over the shoulder. Each step is 4 px or more taller at 40 px.
 */
const SACK: Readonly<Record<Load, readonly [number, number, number]>> = {
  1: [82, 21, 13],
  2: [106, 25, 15],
  3: [130, 29, 17],
};
/** The sack's base above the waist, its offset toward a shoulder, and its lean as it rises. */
const SACK_BASE = 8;
const SACK_OUT = 14;
const SACK_LEAN = 0.3;

function bundleParts(sk: Skeleton, gear: Gear, load: Load): Part3[] {
  const { chest } = sk;
  const lying = isLying(sk);
  if (lying) return lyingBundle(sk, load);
  // The sack rides high on the back and leans out over a shoulder, so from the front it stands
  // past the shoulder beside the head and from behind it is the tallest thing on the back. Facing
  // the viewer it leans over the shoulder turned toward them, as over the far shoulder the body
  // would hide it: the right in SE and E, the left in S, SW and W. With the back turned it is in
  // view whichever way it leans, and it takes the right. The maul's head and the bow are held on
  // the left, so their sacks always take the right, clear of them.
  const [tall, rx, ry] = SACK[load];
  const back = -36 - ry;
  const leftHeld = gear.family === "maul" || gear.family === "bow";
  const lean = leftHeld || dot(chest.x, VIEW) > 0.2 || dot(chest.y, VIEW) < -0.2 ? 1 : -1;
  const side = (z: number): number => lean * (SACK_OUT + SACK_LEAN * z);
  const bundle: Level[] = (
    [
      [0, 0.8, 0.8],
      [0.1, 1, 1],
      [0.84, 1, 1],
      [0.95, 0.88, 0.85],
      [1, 0.6, 0.6],
    ] as const
  ).map(([f, kx, ky]): Level => {
    const z = SACK_BASE + f * tall;
    return [z, rx * kx, ry * ky, side(z - SACK_BASE), back];
  });
  const tie = (f: number): Mesh => {
    const z = SACK_BASE + f * tall;
    return loft(
      chest,
      [
        [z, rx + 0.8, ry + 0.8, side(z - SACK_BASE), back],
        [z + 6, rx + 0.8, ry + 0.8, side(z + 6 - SACK_BASE), back],
      ],
      14,
      3.2,
    );
  };
  return [
    {
      id: "bundle",
      tones: CANVAS,
      mesh: loft(chest, bundle, 14, 3.2),
      ...onTheBack(sk, ["quiver", "quiver.f*"]),
    },
    {
      id: "bundle.tie",
      tones: LEATHER,
      mesh: meshes(tie(0.3), tie(0.62)),
      over: ["bundle"],
      bias: -4,
    },
  ];
}

/** The bundle on a body lying down: the sack slid a little down the back. */
function lyingBundle(sk: Skeleton, load: Load): Part3[] {
  const { chest } = sk;
  const slide = -8;
  const k = LOAD_SCALE[load];
  const at = (z: number): number => 4 + (z - 4) * k + slide;
  const back = (ry: number): number => -37 + ry * (1 - k);
  const bundle: Level[] = (
    [
      [4, 21, 12],
      [11, 24, 15],
      [52, 24, 15],
      [60, 21, 12],
      [64, 12, 7],
    ] as const
  ).map(([z, rx, ry]): Level => [at(z), rx * k, ry * k, 0, back(ry)]);
  return [
    {
      id: "bundle",
      tones: CANVAS,
      mesh: loft(chest, bundle, 14, 3.2),
      over: ["cape", "cape.hem", "rib", "pelvis", "belt", "sur.front", "sur.back", "quiver"],
      bias: -4,
    },
    {
      id: "bundle.tie",
      tones: LEATHER,
      mesh: meshes(
        ...[20, 40].map((z) =>
          loft(
            chest,
            [
              [at(z), 24.8 * k, 15.8 * k, 0, back(15)],
              [at(z) + 5 * k, 24.8 * k, 15.8 * k, 0, back(15)],
            ],
            14,
            3.2,
          ),
        ),
      ),
      over: ["bundle"],
      bias: -4,
    },
  ];
}

/** Half the haft's and the bar's thickness, so they read 2 px or more at landing size. */
const TOOL_HALF = 4.5;

/** The gather poses' tools. */
function toolParts(t: Tool): Part3[] {
  if (t.kind === "scrap") {
    const up = norm(t.up);
    const back = norm(cross(up, t.toward));
    const half = (side: 1 | -1): Mesh => {
      const out = norm(add(mul(t.toward, side * Math.cos(rad(24))), mul(back, Math.sin(rad(24)))));
      const far = add(t.at, mul(out, SCRAP_WIDE / 2));
      const h = mul(up, SCRAP_TALL / 2);
      return slab([sub(t.at, h), sub(far, h), add(far, h), add(t.at, h)], cross(out, up), 3);
    };
    return [{ id: "tool.plate", tones: IRON, mesh: meshes(half(-1), half(1)), flecks: true }];
  }
  if (t.kind === "bar")
    return [
      {
        id: "tool.bar",
        tones: IRON,
        mesh: segment(t.at, add(t.at, mul(t.toward, BAR_LONG)), TOOL_HALF, TOOL_HALF, 8),
      },
    ];
  const head = pickHead(t);
  const path: V[] = [];
  const radii: number[] = [];
  for (const s of [-1, -0.7, -0.3, 0, 0.35, 0.7, 1]) {
    path.push(add(add(head, mul(t.up, s * PICK_HALF)), mul(t.toward, -5 * s * s)));
    radii.push(s < 0 ? 5 : 5 - 3.8 * s);
  }
  return [
    {
      id: "tool.haft",
      tones: GRIP,
      mesh: segment(t.at, add(t.at, mul(t.toward, HAFT_LONG)), TOOL_HALF, TOOL_HALF, 8),
    },
    {
      id: "tool.head",
      tones: IRON,
      mesh: tube(path, radii, false, 8),
      over: ["tool.haft"],
      flecks: true,
    },
  ];
}

/** The parts of a citizen in world coordinates; `load` sizes the bundle on a carrying frame. */
export function partsOf(sk: Skeleton, look: Look, gear: Gear, load: Load = 3): Part3[] {
  const dyes = dyesOf(look);
  const parts = [
    ...legParts(sk, gear, dyes),
    ...trunkParts(sk, gear, dyes),
    ...armParts(sk, gear, dyes),
    ...headParts(sk, look, gear, dyes),
    ...capeParts(sk, gear, dyes),
    ...weaponParts(sk, gear, dyes),
  ];
  if (sk.carry) parts.push(...bundleParts(sk, gear, load));
  if (sk.tool) parts.push(...toolParts(sk.tool));
  return parts;
}

/** The shadow under a body lying on the ground: an ellipse round its trunk. */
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
  return [(x0 + x1) / 2, (y0 + y1) / 2 + 2, (x1 - x0) / 2 + 28, (y1 - y0) / 2 + 13];
}

/** The work anchor of a pose in a facing, in the world: see Frame.work. */
export function workPoint(pose: Pose, facing: Facing): V | null {
  if (!(GATHER_POSES as readonly string[]).includes(pose)) return null;
  const m = /^(carry-)?(seam|pile|chest)-[ab]$/.exec(pose);
  if (!m) return null;
  const site = m[2] as "seam" | "pile" | "chest";
  const by = `${m[1] ?? ""}${site}-${site === "seam" ? "b" : "a"}` as Pose;
  const sk = turn(skeletonOf(by, "blade", facing), facing);
  if (site === "pile") return mul(add(sk.fists[0].at, sk.fists[1].at), 0.5);
  return sk.tool ? toolEnd(sk.tool) : null;
}

const cache = new Map<string, Frame>();
/** Frames kept, the least recently asked for dropped first, so a live landing can't grow it without end. */
const CACHE_MOST = 3000;

/** The frame of a pose in a facing for a look and its gear, with the bundle at size `load`. */
export function frameOf(look: Look, gear: Gear, pose: Pose, facing: Facing, load: Load = 3): Frame {
  const key = `${lookKey(look)}/${gearKey(gear)}/${pose}/${facing}/${load}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  if (cache.size >= CACHE_MOST) cache.delete(cache.keys().next().value as string);
  const frame = buildFrame(look, gear, pose, facing, load);
  cache.set(key, frame);
  return frame;
}

/**
 * The same frame built afresh and not kept. The live landing paints each frame once into its
 * pages, so keeping the mesh as well would only hold thousands of them on the heap.
 */
export function buildFrame(
  look: Look,
  gear: Gear,
  pose: Pose,
  facing: Facing,
  load: Load = 3,
): Frame {
  const sk = turn(skeletonOf(pose, gear.family, facing, gear.coat, gear.base), facing);
  const parts = order(partsOf(sk, look, gear, load).flatMap(render));
  const ankles = sk.feet.map((f) => project([f.ankle[0], f.ankle[1], 0]));
  const [a, b] = ankles as [[number, number], [number, number]];
  const mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const spread = Math.abs(a[0] - b[0]);
  const [l, r] = sk.fists.map((f) => project(f.at)) as [[number, number], [number, number]];
  const bare = pose.replace(/^carry-/, "");
  const work = workPoint(pose, facing);
  const frame: Frame = {
    look,
    gear,
    pose,
    facing,
    parts,
    tip: bare.endsWith("contact") || bare === "loose" ? project(weaponEnd(sk, gear.base)) : null,
    hand: bare === "kneel" ? [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2] : bare === "take" ? l : null,
    work: work ? project(work) : null,
    shadow:
      bare === "down"
        ? lyingShadow(sk)
        : [mid[0], mid[1] + 2, 32 + spread / 2, 9 + Math.abs(a[1] - b[1]) / 2],
    skeleton: sk,
  };
  return frame;
}
