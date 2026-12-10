// The citizen drawn over a skeleton: the body, the head, the coat, the cape
// and the weapon for one look and one set of gear, turned to a facing,
// projected and shaded. A frame is a list of parts in drawing order, in screen
// units (250 to the standing figure, y down) with the ground anchor at (0, 0).

import {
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
  ANKLE_UP,
  BAR_LONG,
  type Facing,
  FIST_R,
  GATHER_POSES,
  HAFT_LONG,
  HEAD_UP,
  HEAVY,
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

/**
 * The rib cage in its own frame (origin at the waist), as wide at the shoulders as the coat. The
 * shirt narrows to the belt; the padded jack stays fuller.
 */
function ribFor(coat: CoatStep): Level[] {
  const s = SHOULDERS[coat];
  if (coat === 0)
    return [
      [-6, 22.5, 16],
      [6, 25, 17],
      [20, 30.5, 19.5],
      [34, s - 11, 21],
      [43, s - 7, 20],
      [50, s - 18, 16],
      [55, 13, 11],
    ];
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
/** The hips in trousers, wide enough to take the legs at the stance's spacing. */
const PELVIS: readonly Level[] = [
  [-8, 27, 15.5],
  [0, 30.5, 16.5],
  [8, 31.5, 17],
  [16, 30, 17],
  [22, 28, 16.5],
];
/** Round the hips, where the shirt or the jack hangs to. */
const HIPS: readonly Level[] = [
  [-8, 32.5, 19],
  [6, 32, 18.5],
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

/** The cloth's dyes for a look: the trousers two steps under the shirt, so the two read apart. */
interface Dyes {
  readonly coat: Tones;
  readonly sleeve: Tones;
  readonly hose: Tones;
  readonly band: Tones;
}
const dyesOf = (look: Look): Dyes => ({
  coat: DYE_TONES[look.first],
  sleeve: darker(DYE_TONES[look.first]),
  hose: darker(darker(DYE_TONES[look.first])),
  band: DYE_TONES[look.second],
});

/** Whether the head wears plate's closed helm, with no face showing. */
const closedHelm = (gear: Gear): boolean => gear.coat === 3 && gear.head > 0;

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

/**
 * Cloth round the hips from `top` down to `hem`, a little out from the hips and pushed by the
 * knees, with no flare: the shirt or the jack below the belt.
 */
function skirt(
  pelvis: Basis,
  knees: readonly V[],
  top: number,
  hem: number,
  out: number,
  nu: number,
): Mesh {
  const m = sheet(
    (u, v) => {
      const deg = 360 * u;
      const z = top + (hem - top) * v;
      const w = (top - z) / 40;
      const [rx, ry] = lerpLevel(HIPS, z);
      const a = rad(deg);
      return within(pelvis, [
        (rx + out) * Math.cos(a),
        (ry + out) * Math.sin(a) + hemPush(deg, w, knees),
        z,
      ]);
    },
    nu,
    3,
    (_u, v) => within(pelvis, [0, 0, top + (hem - top) * v]),
  );
  return byColumn(m, nu);
}

/** The legs in a tunic or the jack: trousers two steps darker than the shirt, and boots. */
function legParts(sk: Skeleton, dyes: Dyes): Part3[] {
  const parts: Part3[] = [];
  for (const leg of sk.legs) {
    const s = leg.side;
    const foot = (s === "L" ? sk.feet[0] : sk.feet[1]).frame;
    parts.push(
      {
        id: `thigh.${s}`,
        tones: dyes.hose,
        mesh: segment(leg.root, leg.joint, 14, 13, 12),
        dyed: true,
      },
      {
        id: `shin.${s}`,
        tones: dyes.hose,
        mesh: segment(leg.joint, leg.end, 12.5, 11, 12),
        dyed: true,
        over: [`thigh.${s}`],
      },
    );
    // A boot with a heel, a toe and a cuff turned down.
    parts.push(
      {
        id: `boot.${s}`,
        tones: LEATHER,
        mesh: loft(
          foot,
          [
            [-12, 11, 20, 0, 7],
            [-6, 11.5, 20.5, 0, 6.5],
            [0, 11, 14, 0, 2.5],
            [6, 11, 12, 0, 0],
            [12, 12, 12.5, 0, -1],
          ],
          12,
          2.4,
        ),
        over: [`shin.${s}`],
      },
      {
        id: `cuff.${s}`,
        tones: [LEATHER[1], LEATHER[2], LEATHER[2]],
        mesh: loft(
          foot,
          [
            [12, 14, 14.5, 0, -1],
            [19, 14.5, 15, 0, -1],
          ],
          12,
        ),
        over: [`boot.${s}`, `shin.${s}`],
      },
    );
  }
  return parts;
}

/**
 * The trunk in a tunic or the jack: a shirt or a padded coat belted at the waist and cut at the
 * hip with a straight edge, over trousers. The second dye is the belt.
 */
function trunkParts(sk: Skeleton, gear: Gear, dyes: Dyes): Part3[] {
  const { chest, pelvis } = sk;
  const jack = gear.coat === 1;
  const rib = ribFor(gear.coat);
  const knees = sk.legs.map((l) => local(pelvis, l.joint));
  const out = jack ? 3 : 1.5;
  const parts: Part3[] = [
    {
      id: "pelvis",
      tones: dyes.hose,
      mesh: loft(pelvis, PELVIS, 14, 2.4),
      over: ["thigh.L", "thigh.R"],
      dyed: true,
    },
    {
      id: "rib",
      tones: dyes.coat,
      mesh: loft(chest, rib, 16, 2.3),
      over: ["pelvis"],
      dyed: true,
    },
    // Below the belt the cloth hangs straight to the hip joints, the jack's a little lower.
    dyed("shirt", dyes.coat, skirt(pelvis, knees, 18, jack ? -11 : -3, out, 16), [
      "pelvis",
      "thigh.*",
    ]),
  ];
  if (jack) {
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
  parts.push(
    dyed("belt", dyes.band, ring(pelvis, HIPS, 13, 21, out + 1), ["rib", "pelvis", "shirt"], false),
  );
  return parts;
}

function armParts(sk: Skeleton, gear: Gear, dyes: Dyes): Part3[] {
  const parts: Part3[] = [];
  const coat = gear.coat;
  const hv = heavyOf(gear);
  // The sleeves are the first dye, darker, at every step (the art brief on #853); plate adds
  // gauntlets, mail leather gloves.
  const hand: Tones = coat === 3 ? IRON : coat === 2 ? LEATHER : SKIN;
  for (const arm of sk.arms) {
    const s = arm.side;
    const fist = s === "L" ? sk.fists[0] : sk.fists[1];
    const up = hv ? hvMat(hv, "upper", dyes) : { tones: dyes.sleeve, dyed: true };
    const fo = hv ? hvMat(hv, "fore", dyes) : { tones: dyes.sleeve, dyed: true };
    const [u0, u1] = hv ? HV_UPPER[hv.coat] : [12.5, 11];
    const [f0, f1] = hv ? HV_FORE[hv.coat] : [11, 10];
    parts.push(
      {
        id: `upper.${s}`,
        tones: up.tones,
        mesh: segment(arm.root, arm.joint, u0, u1, 12),
        bias: 6,
        dyed: up.dyed,
        flecks: !up.dyed && up.tones === IRON,
      },
      {
        id: `fore.${s}`,
        tones: fo.tones,
        mesh: segment(arm.joint, arm.end, f0, f1, 12),
        bias: 6,
        dyed: fo.dyed,
        flecks: !fo.dyed && fo.tones === IRON,
      },
    );
    // Plate's elbow cop: a cup over the joint drawn out to a blunt point past it.
    if (hv && hv.coat === 3)
      parts.push({
        id: `elbow.${s}`,
        tones: IRON,
        mesh: loft(
          along(arm.joint, add(arm.joint, norm(sub(arm.joint, arm.root)))),
          [
            [-12, 19, 18],
            [-3, 23.5, 22.5],
            [6, 18, 17],
            [14, 5, 5],
          ],
          12,
        ),
        bias: 7,
        over: [`upper.${s}`, `fore.${s}`],
        flecks: true,
      });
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
          hv ? HV_FIST[hv.coat] : FIST_R,
          hv ? HV_FIST[hv.coat] : FIST_R,
          (hv ? HV_FIST[hv.coat] : FIST_R) + 1,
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
    // The shoulders: pauldrons in mail and plate, and the jack's two of leather with a rim in the
    // second dye.
    if (hv) {
      parts.push(...hvPauldron(sk, s, hv, dyes));
      continue;
    }
    if (coat !== 1) continue;
    const side = s === "L" ? -1 : 1;
    const r = 15.5;
    const o = add(add(arm.root, mul(sk.chest.z, -3)), mul(sk.chest.x, side * 3));
    const b = along(
      o,
      add(o, norm(add(mul(sk.chest.x, side * 0.5), mul(sk.chest.z, 0.86)))),
      sk.chest.y,
    );
    const shell: Level[] = [
      [-r * 0.35, r, r * 0.92],
      [r * 0.08, r * 1.02, r * 0.95],
      [r * 0.36, r * 0.88, r * 0.82],
      [r * 0.56, r * 0.6, r * 0.56],
      [r * 0.66, r * 0.25, r * 0.22],
    ];
    const rim: Level[] = [
      [-r * 0.4, r * 1.05, r * 0.97],
      [r * 0.3, r * 0.95, r * 0.88],
    ];
    parts.push(
      {
        id: `pauldron.${s}`,
        tones: LEATHER,
        mesh: loft(b, shell, 14),
        bias: 12,
        over: [`upper.${s}`, "rib", "cape"],
      },
      dyed(
        `pauldron.${s}.rim`,
        dyes.band,
        ring(b, rim, -r * 0.4, r * 0.3, 0),
        [`pauldron.${s}`, `upper.${s}`],
        false,
        12,
      ),
    );
  }
  return parts;
}

/**
 * The head: skull and face, and the hair with its bandana or the helm with its crest. The face is
 * two eyes under the brow's shadow; from 96 px a short stroke marks the nose. Under a closed helm
 * there is no face, and in mail and plate no neck: the head sits down in the gorget.
 */
function headParts(sk: Skeleton, look: Look, gear: Gear, dyes: Dyes): Part3[] {
  const head = sk.head;
  const lying = isLying(sk);
  const hv = heavyOf(gear);
  const parts: Part3[] = [];
  if (!hv)
    parts.push({
      id: "neck",
      tones: SKIN,
      mesh: segment(within(sk.chest, [0, -1, 48]), within(head, [0, -2, 8]), 11, 11, 10),
    });
  parts.push({
    id: "skull",
    tones: SKIN,
    mesh: loft(head, SKULL, 16, 2.1),
    over: ["neck", "rib"],
  });
  if (!closedHelm(gear)) {
    const shade = flat(darker(SKIN)[0]);
    parts.push(
      {
        id: "brow",
        tones: shade,
        mesh: patch(head, SKULL, 55, 125, EYE_Z + 3, BROW_Z, 0.5, 6, 1),
        over: ["skull"],
      },
      {
        id: "nose",
        tones: shade,
        mesh: patch(head, SKULL, 87, 93, 21, EYE_Z, 1, 1, 1),
        over: ["skull", "brow"],
        from: 96,
      },
    );
    for (const [id, a0, a1] of [
      ["eye.R", 63, 77],
      ["eye.L", 103, 117],
    ] as const)
      parts.push({
        id,
        tones: flat(EYE),
        mesh: patch(head, SKULL, a0, a1, EYE_Z - 2, EYE_Z + 5, 0.8, 2, 1),
        over: ["skull", "brow"],
      });
  }
  if (gear.head === 0) {
    parts.push(...hairParts(head, look, dyes, lying));
    return parts;
  }
  // Where the gorget's rim comes to on the head, or the neck's foot without one.
  const rim = hv ? hvGorgetTop(hv) - local(sk.chest, head.o)[2] : 0;
  parts.push(...helmParts(head, look, gear, dyes, lying, rim));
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
  // The bandana in the second dye, on the brow clear of the eyes, knotted at the back with two
  // short tails.
  const knotAt = within(head, [0, look.hair === "curls" ? -32 : -27, BROW_Z + 9]);
  parts.push(
    dyed(
      "bandana",
      dyes.band,
      ring(head, SKULL, BROW_Z + 6, BROW_Z + 13, look.hair === "curls" ? 9 : 3.5),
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
        // Short, and hanging off to one side, so from behind the knot and tails are not a face.
        (u, v) =>
          add(
            add(knotAt, mul(head.x, (u - 0.5) * 9 + 7 * v)),
            add(mul(down, 13 * v), mul(back, 5 * v)),
          ),
        2,
        2,
        () => within(head, [0, -6, BROW_Z]),
      ),
      ["bandana.knot", "hair", "hair.tail", "neck"],
    ),
  );
  return parts;
}

/** The helm's shell: the skull grown by its thickness, the crown rounded and narrowing to the top. */
const helmShell = (wide: number): Level[] => [
  ...SKULL.filter((l) => l[0] >= 8 && l[0] <= 57).map(
    ([z, rx, ry, cx, cy]): Level => [z, rx + 4.5 + wide, ry + 4.5 + wide * 0.6, cx ?? 0, cy ?? 0],
  ),
  [66, 27.5 + wide * 0.8, 29 + wide * 0.5, 0, -2.5],
  [72, 23 + wide * 0.5, 24.5 + wide * 0.3, 0, -3],
  [77, 12 + wide * 0.3, 13 + wide * 0.2, 0, -3],
  [78.5, 1, 1, 0, -3],
];
/** The open helm a little wider than the skull; the closed one at plate wider still. */
const HELM_OPEN = helmShell(0.8);
const HELM_SHUT = helmShell(5.5);
const HELM_TOP = 78.5;

/**
 * The helm: open over the face below plate, with cheek guards to the jaw, and closed with an eye
 * slit at plate. One lame at the back guards the neck, standing out over the gorget's rim at
 * `rim` (in the head's frame), and the crest sits on the crown.
 */
function helmParts(
  head: Basis,
  look: Look,
  gear: Gear,
  dyes: Dyes,
  lying: boolean,
  rim: number,
): Part3[] {
  const closed = closedHelm(gear);
  const brass = gear.head === 2 || closed;
  const shell = closed ? HELM_SHUT : HELM_OPEN;
  const edge = (deg: number): number => {
    if (closed) return 10;
    const a = ((deg % 360) + 360) % 360;
    if (a > 52 && a < 128) return BROW_Z;
    if (a >= 34 && a <= 146) return 16;
    return 14;
  };
  const low = Math.max(closed ? 10 : 14, rim + 1);
  const face = ["skull", "eye.R", "eye.L", "nose", "brow"];
  const parts: Part3[] = [
    {
      id: "helm",
      tones: IRON,
      mesh: cap(head, shell, edge, 0, 24),
      sheet: true,
      over: [...face, "neck", "gorget.far"],
      flecks: true,
    },
    {
      // The brow ridge standing out over the face, brass at plate and from Arms 45.
      id: "helm.lip",
      tones: brass ? BRASS : IRON,
      mesh: patch(head, shell, 40, 140, BROW_Z - 2, BROW_Z + 5, 3.5, 10, 1),
      over: ["helm", ...face],
    },
    {
      // The neck guard: one lame round the back, flaring out at its lower edge.
      id: "helm.guard",
      tones: IRON,
      mesh: sheet(
        (u, v) => onSurface(head, shell, 200 + 140 * u, low + 10 - 10 * v, 1.5 + 3.5 * v),
        10,
        2,
        (_u, v) => within(head, [0, 0, low + 10 - 10 * v]),
      ),
      sheet: true,
      over: ["helm", "skull", "neck", "gorget.far"],
      flecks: true,
    },
  ];
  if (gear.head === 2)
    parts.push({
      id: "helm.trim",
      tones: BRASS,
      mesh: ring(head, shell, 52, 57, 1.2),
      over: ["helm"],
    });
  if (closed)
    parts.push({
      id: "visor.slit",
      tones: flat(EYE),
      mesh: patch(head, shell, 54, 126, EYE_Z - 1, EYE_Z + 5, 0.6, 6, 1),
      over: ["helm", "helm.lip"],
    });
  // The crest: 0.4 of a head above the crown, 0.6 at plate.
  const tall = (closed ? 0.6 : 0.4) * HD;
  parts.push(...crestParts(head, shell, look.crest, tall, dyes, lying, low));
  return parts;
}

/**
 * The crest by id, its top `tall` above the crown. Each sits on the crown with no post, on a comb
 * that runs down the back of the helm to the neck guard (`low`); the comb is crest 0 itself.
 */
function crestParts(
  head: Basis,
  shell: readonly Level[],
  crest: Crest,
  tall: number,
  dyes: Dyes,
  lying: boolean,
  low: number,
): Part3[] {
  const over = ["helm", "helm.lip", "helm.trim", "helm.guard"];
  // The comb: a strip along the helm's middle from the crown down the back to just above the neck
  // guard, `thick` across and `deep` off the steel.
  const comb = (id: string, deep: number, thick: number): Part3 => {
    const ridge: [number, number][] = [
      [90, 77.5],
      [270, 77.5],
      [270, 72],
      [270, 64],
      [270, 54],
      [270, 44],
      [270, low + 14],
    ];
    const base = ridge.map(([deg, z]) => onSurface(head, shell, deg, z, -1));
    const tip = ridge.map(([deg, z]) => onSurface(head, shell, deg, z, deep));
    return dyed(id, dyes.band, slab([...base, ...tip.reverse()], head.x, thick), over, false);
  };
  const parts: Part3[] = [comb("crest.comb", crest === 0 ? 3 : 5, crest === 0 ? 8 : 6)];
  const on = ["crest.comb", ...over];
  const z = HELM_TOP - 5;
  switch (crest) {
    case 0: {
      // The comb raised into a low arch of horsehair along the crown, from over the brow to the back
      // of the crown, tallest at the crown and tapering to the steel at both ends. Its top is cut
      // into strands brushed back. It stops above the back of the helm, so steel shows behind and
      // below it.
      const foot: [number, number][] = [
        [90, 70.5],
        [90, 74],
        [90, 76.5],
        [90, 78],
        [270, 78],
        [270, 76.5],
        [270, 74],
        [270, 71.5],
      ];
      const centre: V = [0, -3, 52];
      const base = foot.map(([deg, fz]) => local(head, onSurface(head, shell, deg, fz, -1)));
      // Along the arch, `t` from the front (0) to the back (1): the point on the steel and the
      // way out from the helm's middle.
      const at = (t: number): [V, V] => {
        const f = t * (base.length - 1);
        const i = Math.min(base.length - 2, Math.floor(f));
        const p = add(base[i] as V, mul(sub(base[i + 1] as V, base[i] as V), f - i));
        const out = norm([0, p[1] - centre[1], p[2] - centre[2]]);
        return [p, out];
      };
      const strands = 6;
      const pts: V[] = [];
      for (let k = 0; k <= 12; k++) {
        const [p] = at(k / 12);
        pts.push(within(head, [0, p[1], p[2] - 1]));
      }
      // The top edge: a tip per strand, brushed back, with a notch between each two.
      const tops: V[] = [];
      for (let k = 0; k <= strands * 2; k++) {
        const t = k / (strands * 2);
        const [p, out] = at(t);
        const rise = Math.sin(Math.PI * t) ** 0.8 * tall * (k % 2 === 0 ? 0.68 : 0.52);
        const tip = k % 2 === 0 && k > 0 && k < strands * 2;
        tops.push(within(head, add(add(p, mul(out, rise)), [0, tip ? -4 : 0, 0])));
      }
      parts.push(dyed("crest", dyes.band, slab([...pts, ...tops.reverse()], head.x, 8), on, false));
      break;
    }
    case 1: {
      // A brush across, seen edge on from the side.
      const h = tall + 5;
      const outline: V[] = [
        within(head, [-13, -3, z]),
        within(head, [-10, -3, z + h * 0.85]),
        within(head, [0, -3, z + h]),
        within(head, [10, -3, z + h * 0.85]),
        within(head, [13, -3, z]),
      ];
      parts.push(dyed("crest", dyes.band, slab(outline, head.y, 7), on, false));
      break;
    }
    case 2: {
      // A horsehair tail swept up and back, falling to the brow's height behind the helm.
      const top = within(head, [0, -3, z]);
      const back = mul(head.y, -1);
      const down = fallOf(head, lying);
      const path: V[] = [];
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        const rise = Math.sin(Math.PI * Math.min(1, t * 1.5)) * tall * 0.92;
        path.push(
          add(
            add(top, mul(head.z, rise)),
            add(mul(back, t * (18 + tall * 0.3)), mul(down, t * t * (14 + tall * 0.3))),
          ),
        );
      }
      parts.push(
        dyed("crest", dyes.band, tube(path, [5, 6.5, 7, 7, 6, 5, 3], false, 8), on, false),
      );
      break;
    }
    case 3: {
      // A pair of feathers from one root on the crown, leaning back and swept the same way, the
      // second shorter and further over, so that from the front they are a plume and not ears.
      for (const [side, x, over, back, k] of [
        [-1, -3, 0.08, 0.14, 1],
        [1, 3, 0.45, 0.3, 0.92],
      ] as const) {
        const foot = within(head, [x, -3, z]);
        const lean = norm(dir(head, [over, -back, 1]));
        const long = (tall + 4) * k;
        const across = norm(cross(lean, head.y));
        const at = (f: number, w: number): V => add(add(foot, mul(lean, long * f)), mul(across, w));
        const pts: V[] = [
          at(0, 4),
          at(0.45, 12),
          at(0.8, 7),
          at(1, 0),
          at(0.8, -7),
          at(0.45, -12),
          at(0, -4),
        ];
        parts.push(dyed(`crest.${side}`, dyes.band, slab(pts, head.y, 5), on, false));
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

/** The tunic's cape: from the shoulders to the small of the back, narrower than the shoulders. */
function capeParts(sk: Skeleton, gear: Gear, dyes: Dyes): Part3[] {
  if (gear.coat !== 0) return [];
  const { chest } = sk;
  const lying = isLying(sk);
  const rib = ribFor(0);
  const top = 45;
  const length = 40;
  // Where the cape falls `drop` below the shoulders, across the back from the left (u = 0).
  const at = (u: number, drop: number): V => {
    const v = drop / length;
    const p = onSurface(chest, rib, 208 + 124 * u, top, 3);
    const off: V = lying
      ? mul(chest.z, -drop)
      : add(mul(chest.z, -drop), mul(sk.trail, 8 * v * v + 4 * v));
    // A little fullness behind the back, so the cape clears the shoulder blades.
    return add(add(p, off), mul(chest.y, -Math.sin(Math.PI * Math.min(1, v * 1.6)) * 5));
  };
  const point = (u: number, v: number): V => {
    const p = at(u, v * length);
    return [p[0], p[1], Math.max(0.5, p[2])];
  };
  const inside = (u: number, v: number): V => within(chest, [(u - 0.5) * 30, 10, top - 40 * v]);
  const over = ["rib", "pelvis", "shirt", "belt", "thigh.L", "thigh.R"];
  return [dyed("cape", dyes.coat, byColumn(sheet(point, 6, 4, inside), 6), over, true, -10)];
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
      parts.push(...quiverParts(sk, gear, dyes));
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
function quiverParts(sk: Skeleton, gear: Gear, dyes: Dyes): Part3[] {
  const chest = sk.chest;
  // On mail and plate it sits on the backplate and leans out to the far pauldron, so from the
  // side the fletching shows over the shoulder and not behind the helm.
  const hv = heavyOf(gear);
  const back = hv ? -hvDepth(hv) - 6 : 0;
  const foot = within(chest, [16, back || -27, -6]);
  const mouth = within(chest, [hv ? -0.62 * HEAVY[hv.coat].shoulderX : -22, back || -25, 58]);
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

// ---- Mail and plate: the enamelled heavy armour, drawn to the art brief on #898. ----

/** The head's height, the unit the art brief measures in. */
const HD = 72;

interface Heavy {
  readonly coat: 2 | 3;
}
const heavyOf = (gear: Gear): Heavy | null => (gear.coat < 2 ? null : { coat: gear.coat as 2 | 3 });
type HvPart = "upper" | "fore" | "thigh" | "shin";
/**
 * Mail: steel arms and legs. Plate: every limb enamelled, the vambraces and greaves a step darker
 * than the rerebraces and cuisses.
 */
function hvMat(hv: Heavy, part: HvPart, dyes: Dyes): { tones: Tones; dyed: boolean } {
  if (hv.coat === 2) return { tones: IRON, dyed: false };
  return { tones: part === "fore" || part === "shin" ? dyes.sleeve : dyes.coat, dyed: true };
}
/** Arms as thick as the thighs: 0.55 of a head across at mail, 0.65 at plate. */
const HV_UPPER: Readonly<Record<2 | 3, readonly [number, number]>> = {
  2: [0.275 * HD, 0.26 * HD],
  3: [0.325 * HD, 0.31 * HD],
};
const HV_FORE: Readonly<Record<2 | 3, readonly [number, number]>> = {
  2: [0.26 * HD, 0.25 * HD],
  3: [0.31 * HD, 0.3 * HD],
};
/** The glove at mail and the gauntlet at plate, a little bigger than a bare fist. */
const HV_FIST: Readonly<Record<2 | 3, number>> = { 2: 0.2 * HD, 3: 0.21 * HD };
const hvPart = (
  id: string,
  m: { tones: Tones; dyed: boolean },
  mesh: Mesh,
  extra: Partial<Part3> = {},
): Part3 => ({ id, tones: m.tones, mesh, dyed: m.dyed, flecks: m.tones === IRON, ...extra });
const SOLE: Tones = ["#2a2420", "#3d332c", "#544639"];

/**
 * The pauldron's half-width and half-depth, its height and where it sits on the chest, by coat:
 * 0.8 of a head across at mail and 1.1 at plate, the two of them 2.7 and 3.1 heads across
 * the figure, their tops at the chin and at the eye slit. They are shallower than they are wide
 * and set back on the shoulder (`cy`), so that from the side the breast stands forward of them.
 */
function hvShoulder(hv: Heavy): {
  hx: number;
  hy: number;
  tall: number;
  cx: number;
  cy: number;
  z0: number;
} {
  const plate = hv.coat === 3;
  const hx = (plate ? 1.0 : 0.74) * HD * 0.5;
  return {
    hx,
    hy: hx * (plate ? 0.55 : 0.69),
    tall: (plate ? 0.52 : 0.55) * hx * 2,
    cx: (plate ? 3.1 : 2.7) * HD * 0.5 - hx * 1.07 - 3,
    cy: plate ? -10 : -6,
    z0: plate ? 29 : 27,
  };
}
/** The gorget's rim, in the chest's frame: just under the pauldrons' tops. */
function hvGorgetTop(hv: Heavy): number {
  const p = hvShoulder(hv);
  return p.z0 + p.tall - 3;
}

function hvLegs(sk: Skeleton, hv: Heavy, dyes: Dyes): Part3[] {
  const parts: Part3[] = [];
  const plate = hv.coat === 3;
  const th = hvMat(hv, "thigh", dyes);
  const sh = hvMat(hv, "shin", dyes);
  // Thighs 0.55 and 0.65 of a head across; the greave narrows to the ankle.
  const tr = plate ? 0.325 * HD : 0.275 * HD;
  const lift = plate ? 8 : 0;
  for (const leg of sk.legs) {
    const s = leg.side;
    const foot = (s === "L" ? sk.feet[0] : sk.feet[1]).frame;
    parts.push(
      hvPart(`thigh.${s}`, th, segment(leg.root, leg.joint, tr, tr * 0.95, 12)),
      hvPart(
        `shin.${s}`,
        sh,
        segment(leg.joint, leg.end, tr * (plate ? 0.88 : 0.8), tr * (plate ? 0.9 : 0.68), 12),
        {
          over: [`thigh.${s}`],
        },
      ),
    );
    const out = norm(foot.y);
    const knee = add(leg.joint, mul(out, tr * 0.55));
    const k = plate ? 0.27 * HD : 0.21 * HD;
    // The knee cop: a cup drawn out to a blunt point in front, with a fan-shaped wing on the
    // outside of the knee at plate.
    parts.push({
      id: `knee.${s}`,
      tones: IRON,
      mesh: loft(
        along(knee, add(knee, out), foot.z),
        [
          [-k * 0.3, k * 0.7, k * 0.74],
          [0, k * 0.9, k * 0.94],
          [k * 0.3, k * 0.62, k * 0.66],
          [k * 0.55, k * 0.14, k * 0.16],
        ],
        12,
      ),
      over: [`thigh.${s}`, `shin.${s}`],
      flecks: true,
    });
    if (plate) {
      const outside = mul(norm(foot.x), s === "L" ? -1 : 1);
      const up = norm(foot.z);
      const c = add(add(leg.joint, mul(outside, tr * 0.9)), mul(out, tr * 0.15));
      const at = (f: number, u: number): V => add(add(c, mul(out, f * k)), mul(up, u * k));
      parts.push({
        id: `knee.${s}.wing`,
        tones: IRON,
        mesh: slab(
          [at(-0.35, 0.85), at(0.45, 0.6), at(0.7, 0), at(0.45, -0.6), at(-0.35, -0.85)],
          outside,
          3,
        ),
        over: [`thigh.${s}`, `shin.${s}`, `knee.${s}`],
        flecks: true,
      });
    }
    // A boot cut at the ankle so the greave shows above it, long for its width, with a toe that
    // runs out in front of the instep and a heel, as the tunic's boot has, on a sole that shows:
    // plate's sabaton, enamelled darkest, stands on a thicker one.
    const bw = 0.3 * HD;
    const bl = 0.47 * HD;
    const z0 = -ANKLE_UP - lift;
    const top = tr * 0.78;
    parts.push(
      {
        id: `boot.${s}`,
        tones: plate ? darker(dyes.sleeve) : LEATHER,
        dyed: plate,
        mesh: loft(
          foot,
          [
            [z0 + 3, bw, bl, 0, 13],
            [z0 + 8 + lift * 0.4, bw * 1.02, bl * 0.98, 0, 12.5],
            [-1, bw * 0.92, bl * 0.64, 0, 5],
            [4, top, top, 0, 1],
          ],
          14,
          2.4,
        ),
        over: [`shin.${s}`, `sole.${s}`],
      },
      {
        id: `sole.${s}`,
        tones: SOLE,
        mesh: loft(
          foot,
          [
            [z0, bw * 1.03, bl * 1.02, 0, 13],
            [z0 + 4 + lift * 0.6, bw * 1.05, bl * 1.03, 0, 13],
          ],
          14,
          2.4,
        ),
        over: [`shin.${s}`],
      },
    );
    if (!plate)
      parts.push({
        id: `cuff.${s}`,
        tones: [LEATHER[1], LEATHER[2], LEATHER[2]],
        mesh: loft(
          foot,
          [
            [0, top + 1.5, top + 1.5, 0, 1],
            [4, top + 2, top + 2, 0, 1],
          ],
          12,
        ),
        over: [`boot.${s}`, `shin.${s}`],
      });
  }
  return parts;
}

/** A plate hanging from the hips between two angles, `top` to `hem`, flaring by `spread`. */
function hang(
  pelvis: Basis,
  knees: readonly V[],
  levels: readonly Level[],
  from: number,
  to: number,
  top: number,
  hem: number,
  nu: number,
  spread: number,
): Mesh {
  const m = sheet(
    (u, v) => {
      const deg = from + (to - from) * u;
      const z = top + (hem - top) * v;
      const w = (top - z) / 40;
      const [rx, ry] = lerpLevel(levels, Math.max(z, levels[0]?.[0] ?? -8));
      const a = rad(deg);
      return within(pelvis, [
        (rx + 3 + w * spread) * Math.cos(a),
        (ry + 3 + w * spread * 0.6) * Math.sin(a) + hemPush(deg, w, knees),
        z,
      ]);
    },
    nu,
    3,
    (_u, v) => within(pelvis, [0, 0, top + (hem - top) * v]),
  );
  return byColumn(m, nu);
}

/**
 * The chest as a block: 2 heads wide and 1.2 deep at mail, 2.3 and 1.4 at plate, standing a little
 * forward at the breast, up to just under the gorget.
 */
const hvDepth = (hv: Heavy): number => (hv.coat === 3 ? 1.4 : 1.2) * HD * 0.5;
function hvRib(hv: Heavy): Level[] {
  const w = (hv.coat === 3 ? 2.3 : 2) * HD * 0.5;
  const d = hvDepth(hv);
  const top = hvGorgetTop(hv) - 2;
  return [
    [-8, w * 0.6, d * 0.68],
    [6, w * 0.74, d * 0.8],
    [top * 0.34, w * 0.9, d * 0.93, 0, d * 0.04],
    [top * 0.56, w, d, 0, d * 0.1],
    [top * 0.8, w, d, 0, d * 0.08],
    [top * 0.92, w * 0.88, d * 0.9, 0, d * 0.04],
    [top, w * 0.52, d * 0.68],
  ];
}
const hvPelvis = (hv: Heavy): Level[] => {
  const r = hv.coat === 3 ? 57 : 48;
  return [
    [-8, r * 0.82, r * 0.5],
    [0, r * 0.95, r * 0.56],
    [10, r, r * 0.6],
    [24, r * 1.02, r * 0.62],
  ];
};

function hvTrunk(sk: Skeleton, hv: Heavy, dyes: Dyes): Part3[] {
  const { chest, pelvis } = sk;
  const rib = hvRib(hv);
  const pv = hvPelvis(hv);
  const knees = sk.legs.map((l) => local(pelvis, l.joint));
  const plate = hv.coat === 3;
  const enamel = { tones: dyes.coat, dyed: true };
  // Tassets and the tail a step darker than the breastplate, the arming coat under them darker
  // again.
  const lower = { tones: dyes.sleeve, dyed: true };
  const top = rib[rib.length - 1]?.[0] ?? 60;
  const d = hvDepth(hv);
  const parts: Part3[] = [
    {
      id: "pelvis",
      tones: darker(dyes.sleeve),
      mesh: loft(pelvis, pv, 14, 2.6),
      over: ["thigh.L", "thigh.R"],
      dyed: true,
    },
    hvPart("rib", enamel, loft(chest, rib, 18, 3.2), { over: ["pelvis"] }),
    // A stripe of the second dye down the breastplate, and a raised spine down the back.
    dyed("stripe.front", dyes.band, patch(chest, rib, 84, 96, 2, top - 4, 1.2, 2, 5), ["rib"]),
    {
      id: "spine",
      tones: dyes.band,
      dyed: true,
      mesh: segment(
        within(chest, [0, -d * 0.82, 6]),
        within(chest, [0, -d * 1.0, top - 8]),
        6,
        7,
        8,
      ),
      over: ["rib"],
      bias: -2,
    },
  ];
  // Tassets to mid-thigh, straight down with daylight between them: at mail round the front and
  // the hips, at plate over the front of each thigh with the cuisses at the sides.
  const panels: [string, number, number][] = plate
    ? [
        ["tasset.R", 18, 82],
        ["tasset.L", 98, 162],
      ]
    : [
        ["tasset.R", 24, 84],
        ["tasset.L", 96, 156],
        ["tasset.SR", -44, 18],
        ["tasset.SL", 162, 224],
      ];
  for (const [id, from, to] of panels)
    parts.push(
      hvPart(
        id,
        lower,
        hang(pelvis, knees, pv, from, to, 18, plate ? -18 : -24, 5, plate ? 5 : 2),
        {
          sheet: true,
          over: ["pelvis", "thigh.*"],
        },
      ),
    );
  if (plate) {
    // The plate tail: three lames from the belt down over the seat.
    for (let i = 0; i < 3; i++) {
      const t = 18 - i * 13;
      parts.push(
        hvPart(
          `tail.${i}`,
          lower,
          hang(pelvis, knees, pv, 230 + i * 3, 310 - i * 3, t, t - 20, 5, 6 + i * 4),
          {
            sheet: true,
            over: ["pelvis", "thigh.*", ...(i > 0 ? [`tail.${i - 1}`] : [])],
            bias: -i,
          },
        ),
      );
    }
  }
  const r = pv[3]?.[1] ?? 48;
  // The belt in the second dye.
  parts.push(
    dyed(
      "belt",
      dyes.band,
      ring(
        pelvis,
        [
          [15, r + 2, r * 0.62 + 2],
          [23, r + 2, r * 0.62 + 2],
        ],
        15,
        23,
        1,
      ),
      ["rib", "pelvis", "tasset.*", "tail.*", "stripe.*", "spine"],
      false,
    ),
  );
  return parts;
}

/** A pauldron: a flat-topped slab tilted out a little, with a rim in the second dye or brass. */
function hvPauldron(sk: Skeleton, s: "L" | "R", hv: Heavy, dyes: Dyes): Part3[] {
  const side = s === "L" ? -1 : 1;
  const plate = hv.coat === 3;
  const { hx, hy, tall, cx, cy, z0 } = hvShoulder(hv);
  const up = norm(add(mul(sk.chest.x, side * 0.12), sk.chest.z));
  const o = within(sk.chest, [side * cx, cy, z0]);
  const b = along(o, add(o, up), sk.chest.y);
  const over = [`upper.${s}`, "rib", "stripe.front", "spine"];
  // The mail rim hangs a little lower, a cloth edge over the top of the sleeve.
  const rimLow = plate ? -1 : -3;
  // Flat on top with a hard edge, so the top takes the light and the side doesn't, and from the
  // side it reads as a slab.
  const slab: Level[] = [
    [0, hx, hy],
    [tall * 0.1, hx * 1.02, hy * 1.02],
    [tall, hx * 0.92, hy * 0.84],
  ];
  return [
    hvPart(`pauldron.${s}`, { tones: dyes.coat, dyed: true }, loft(b, slab, 16, 4), {
      bias: 12,
      over,
    }),
    {
      id: `pauldron.${s}.rim`,
      tones: plate ? BRASS : dyes.band,
      dyed: !plate,
      mesh: ring(
        b,
        [
          [rimLow, hx * 1.07, hy * 1.08],
          [tall * 0.24, hx * 1.08, hy * 1.09],
        ],
        rimLow,
        tall * 0.24,
        0.5,
      ),
      bias: 12,
      over: [`pauldron.${s}`, `upper.${s}`],
    },
  ];
}

/**
 * The gorget, its rim just under the pauldrons' tops, and lower at the front at mail so the face
 * shows. The half toward the viewer is drawn over the helm's lower edge, so the head sits down in
 * it; the far half behind the head.
 */
function hvNeck(sk: Skeleton, hv: Heavy): Part3[] {
  const { chest } = sk;
  const rim = hvGorgetTop(hv);
  const open = hv.coat === 2;
  const r = hv.coat === 3 ? 40 : 30;
  const near = Math.atan2(dot(VIEW, chest.y), dot(VIEW, chest.x));
  const half = (from: number): Mesh =>
    sheet(
      (u, v) => {
        const a = from + Math.PI * u;
        const lip = rim - (open && Math.sin(a) > 0.5 ? 6 : 0);
        const z = rim - 14 + (lip - rim + 14) * v;
        const k = 1 - 0.14 * v;
        return within(chest, [Math.cos(a) * r * k, Math.sin(a) * r * 0.92 * k - 1, z]);
      },
      8,
      2,
      (_u, v) => within(chest, [0, -1, rim - 14 + 10 * v]),
    );
  const base = ["rib", "stripe.front", "spine"];
  return [
    {
      id: "gorget.far",
      tones: IRON,
      mesh: half(near + Math.PI / 2),
      sheet: true,
      over: base,
      flecks: true,
    },
    {
      id: "gorget",
      tones: IRON,
      mesh: half(near - Math.PI / 2),
      sheet: true,
      over: [...base, "gorget.far", "helm", "helm.*", "skull", "hair", "brow", "eye.*", "visor.*"],
      flecks: true,
      bias: 4,
    },
  ];
}

/** The parts of a citizen in world coordinates; `load` sizes the bundle on a carrying frame. */
export function partsOf(sk: Skeleton, look: Look, gear: Gear, load: Load = 3): Part3[] {
  const dyes = dyesOf(look);
  const hv = heavyOf(gear);
  const parts = hv
    ? [
        ...hvLegs(sk, hv, dyes),
        ...hvTrunk(sk, hv, dyes),
        ...armParts(sk, gear, dyes),
        ...headParts(sk, look, gear, dyes),
        ...hvNeck(sk, hv),
        ...weaponParts(sk, gear, dyes),
      ]
    : [
        ...legParts(sk, dyes),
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
