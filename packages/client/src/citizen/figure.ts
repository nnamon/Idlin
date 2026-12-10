// The citizen drawn over a skeleton: the body, the surcoat, the coat's pieces,
// the head and the weapon for one look and one set of gear, turned to a
// facing, projected and shaded. A frame is a list of parts in drawing order,
// in screen units (250 to the standing figure, y down) with the ground anchor
// at (0, 0). The figure is the art brief on #932: five heads, a surcoat of the
// first dye from the collar to above the knee, and armour worn over it as dark
// steel pieces, the same build at every coat.

import {
  BOOT,
  BRASS,
  CANVAS,
  type Crest,
  DYE_TONES,
  darker,
  EYE,
  type Gear,
  GRADE_TONES,
  GRIP,
  gearKey,
  HAIR_TONES,
  HOSE,
  IRON,
  JACK,
  LEATHER,
  type Look,
  lookKey,
  MAIL,
  PADDED,
  SKIN,
  STEEL,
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
  BLADE_WIDE,
  type Facing,
  FIST_R,
  GATHER_POSES,
  HAFT_LONG,
  HEAD_UP,
  MAUL_DEEP,
  MAUL_HEAD,
  PICK_HALF,
  type Pose,
  PX40,
  pennonOut,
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
    (_u, v) => within(b, [0, 0, top - (top - 14) * v - 4]),
  );
}

/** Where a point is in a frame's own coordinates. */
const local = (b: Basis, p: V): V => {
  const d = sub(p, b.o);
  return [dot(d, b.x), dot(d, b.y), dot(d, b.z)];
};

/**
 * The trunk in its own frame (origin at the waist): narrow at the belt and broadening to the
 * chest, so the shoulders with the arms are 1.8 heads across, then in to the neck.
 */
const RIB: readonly Level[] = [
  [-6, 21, 17],
  [4, 21.5, 17.5],
  [16, 29, 19.5],
  [27, 37, 21],
  [35, 39, 20],
  [41, 31, 15.5],
  [46, 12, 8],
];
/** The hips in trousers, under the surcoat. */
const PELVIS: readonly Level[] = [
  [-10, 21, 13],
  [0, 23, 14],
  [10, 22.5, 14],
  [20, 20.5, 13.5],
];
/** Round the hips, where the surcoat hangs from and the belt sits. */
const HIPS: readonly Level[] = [
  [-8, 25, 20],
  [8, 24, 19],
  [24, 22, 18.5],
];

/** The head's measurements are the 72-unit head's scaled to the 50-unit one. */
const HK = HEAD_UP / 76;
/** The skull in the head's frame: origin at the top of the neck, the crown at HEAD_UP. */
const SKULL: readonly Level[] = (
  [
    [2, 11, 11, 0, -2],
    [8, 15, 16, 0, 3],
    [14, 19, 20, 0, 3],
    [22, 23, 24, 0, 2],
    [34, 25, 25.5, 0, 0.5],
    [46, 25, 25.5, 0, -1],
    [57, 23, 24, 0, -2],
    [67, 17.5, 19, 0, -3],
    [73, 10, 11, 0, -3],
    [76, 3, 3, 0, -3],
  ] as const
).map(([z, rx, ry, cx, cy]): Level => [z * HK, rx * HK, ry * HK, cx * HK, cy * HK]);
const EYE_Z = 33 * HK;
const BROW_Z = 44 * HK;

/** The dyes for a look: the first is the surcoat and the cloak, the second the belt and the crest. */
interface Dyes {
  readonly coat: Tones;
  readonly band: Tones;
}
const dyesOf = (look: Look): Dyes => ({
  coat: DYE_TONES[look.first],
  band: DYE_TONES[look.second],
});

/** Whether the head wears plate's closed great helm. */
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

// ---- The legs ----

/**
 * The legs: tapered, with no knee balls. Dark trousers and soft boots below plate; plate adds
 * steel cuisses, shaped knee cops, greaves and sabatons, 4 px thick at 40 px where the cloth legs
 * are 3.
 */
function legParts(sk: Skeleton, gear: Gear): Part3[] {
  const parts: Part3[] = [];
  const plate = gear.coat === 3;
  const leg: Tones = plate ? IRON : HOSE;
  const [t0, t1, s0, s1] = plate ? [13.5, 12, 11.5, 9.5] : [11.5, 10, 9.5, 8];
  for (const l of sk.legs) {
    const s = l.side;
    const foot = (s === "L" ? sk.feet[0] : sk.feet[1]).frame;
    parts.push(
      {
        id: `thigh.${s}`,
        tones: leg,
        mesh: segment(l.root, l.joint, t0, t1, 12),
        line: true,
        flecks: plate,
      },
      {
        id: `shin.${s}`,
        tones: leg,
        mesh: segment(l.joint, l.end, s0, s1, 12),
        over: [`thigh.${s}`],
        line: true,
        flecks: plate,
      },
    );
    if (plate) {
      // The knee cop: a plate over the knee drawn out to a blunt point in front.
      const out = norm(foot.y);
      const knee = add(l.joint, mul(out, 7));
      const k = 11;
      parts.push({
        id: `knee.${s}`,
        tones: IRON,
        mesh: loft(
          along(knee, add(knee, out), foot.z),
          [
            [-k * 0.3, k * 0.75, k * 0.85],
            [0, k * 0.9, k],
            [k * 0.35, k * 0.6, k * 0.7],
            [k * 0.6, k * 0.15, k * 0.2],
          ],
          12,
        ),
        over: [`thigh.${s}`, `shin.${s}`],
        flecks: true,
        line: true,
      });
    }
    // A boot with a heel and a toe, its shaft to mid-shin; plate's sabaton is steel to the ankle.
    const shaft = plate ? 6 : 16;
    parts.push({
      id: `boot.${s}`,
      tones: plate ? darker(IRON) : BOOT,
      mesh: loft(
        foot,
        [
          [-ANKLE_UP, 9, 14, 0, 4.5],
          [-ANKLE_UP + 5, 9.5, 14.5, 0, 4],
          [-1, 9, 10.5, 0, 2],
          [5, 9, 9.5, 0, 0],
          [shaft, 9, 9, 0, -0.5],
        ],
        12,
        2.4,
      ),
      over: [`shin.${s}`],
      line: true,
    });
  }
  return parts;
}

// ---- The surcoat ----

/**
 * The surcoat below the belt: from the hips to above the knee, split at the front so both legs
 * show from the hip, and cut up at the back to mid-thigh. Each front panel is pushed ahead by its
 * own knee and the back by the knee furthest back, so the walk keeps both legs in ink below the
 * hem.
 */
function skirt(pelvis: Basis, knees: readonly V[], top: number, hem: number): Mesh {
  const [kl, kr] = knees as [V, V];
  const nu = 26;
  const m = sheet(
    (u, v) => {
      // The split: shut at the belt and opening wide toward the hem, so the legs come from the
      // hips in the front views and the cloth hangs as two panels, never a bell.
      const half = 3 + 18 * v;
      const deg = 90 + half + (360 - 2 * half) * u;
      const a = rad(deg);
      // The back is cut up in a point, so from behind the legs show from mid-thigh.
      const cut = 26 * Math.max(0, 1 - Math.abs(deg - 270) / 30);
      const z = top + (hem + cut - top) * v;
      const w = (top - z) / (top - hem);
      const [rx0, ry0] = lerpLevel(HIPS, z);
      const rx = rx0 + 2 + w * 12;
      const ry = ry0 + 3 + w * 14;
      const s = Math.sin(a);
      const knee = Math.cos(a) >= 0 ? kr : kl;
      const fore = Math.max(0, knee[1] + 9 - ry * 0.6);
      const aft = Math.min(0, kl[1] - 9, kr[1] - 9);
      const push = w * w * (s > 0 ? fore * s : -aft * s * 0.9);
      // Out from the knees sideways too, so a wide stance keeps the cloth over the thigh.
      const side = Math.max(0, Math.abs(knee[0]) + 10 - rx) * w * Math.abs(Math.cos(a));
      return within(pelvis, [(rx + side) * Math.cos(a), ry * s + push, z]);
    },
    nu,
    4,
    (_u, v) => within(pelvis, [0, 0, top + (hem - top) * v]),
  );
  return byColumn(m, nu);
}

/**
 * The surcoat, the one shape of the first dye: the trunk from the collar to the belt and the
 * skirt to above the knee, belted in the second dye.
 */
function surcoatParts(sk: Skeleton, dyes: Dyes): Part3[] {
  const { chest, pelvis } = sk;
  const knees = sk.legs.map((l) => local(pelvis, l.joint));
  // The hem stands above the knee on a standing figure.
  const hem = -50;
  return [
    {
      id: "pelvis",
      tones: HOSE,
      mesh: loft(pelvis, PELVIS, 14, 2.4),
      over: ["thigh.L", "thigh.R"],
    },
    {
      id: "rib",
      tones: dyes.coat,
      mesh: loft(chest, RIB, 16, 2.3),
      over: ["pelvis"],
      dyed: true,
    },
    dyed("skirt", dyes.coat, skirt(pelvis, knees, 20, hem), ["pelvis", "thigh.*"]),
    dyed(
      "belt",
      dyes.band,
      ring(pelvis, HIPS, 13, 20, 2.5),
      ["rib", "pelvis", "skirt", "cloak"],
      false,
    ),
  ];
}

// ---- The arms and the coat's pieces on them ----

/** The sleeves' material by coat: the dye in a tunic, leather in the jack, mail, then plate. */
function sleeveOf(gear: Gear, dyes: Dyes): { tones: Tones; dyed: boolean } {
  switch (gear.coat) {
    case 0:
      return { tones: dyes.coat, dyed: true };
    case 1:
      return { tones: JACK, dyed: false };
    case 2:
      return { tones: MAIL, dyed: false };
    case 3:
      return { tones: IRON, dyed: false };
  }
}

/** A rounded shoulder piece over the joint, lapping the top of the arm. */
function shoulderPiece(sk: Skeleton, s: "L" | "R", tones: Tones, r: number, id: string): Part3 {
  const side = s === "L" ? -1 : 1;
  const arm = s === "L" ? sk.arms[0] : sk.arms[1];
  const o = add(add(arm.root, mul(sk.chest.z, -2)), mul(sk.chest.x, side * 1));
  const up = norm(add(mul(sk.chest.x, side * 0.45), mul(sk.chest.z, 0.9)));
  const b = along(o, add(o, up), sk.chest.y);
  return {
    id,
    tones,
    mesh: ellipsoid(b, r, r * 0.92, r * 0.85, -0.35, 1, 5, 14),
    bias: 14,
    over: [`upper.${s}`, "rib", "cloak"],
    line: true,
    flecks: tones === IRON,
  };
}

function armParts(sk: Skeleton, gear: Gear, dyes: Dyes): Part3[] {
  const parts: Part3[] = [];
  const coat = gear.coat;
  const sleeve = sleeveOf(gear, dyes);
  const plate = coat === 3;
  const hand: Tones = plate ? IRON : coat === 2 ? LEATHER : SKIN;
  const [u0, u1, f0, f1] = plate ? [13, 12, 12, 10.5] : [10.5, 9.5, 9.5, 8.5];
  // Ink only where two parts of one colour meet: the dyed sleeves over the dyed surcoat, and
  // plate arms over the plate pieces.
  const sleeveLine = coat === 0 || coat === 3;
  for (const arm of sk.arms) {
    const s = arm.side;
    const fist = s === "L" ? sk.fists[0] : sk.fists[1];
    parts.push(
      {
        id: `upper.${s}`,
        tones: sleeve.tones,
        mesh: segment(arm.root, arm.joint, u0, u1, 12),
        bias: 6,
        dyed: sleeve.dyed,
        line: sleeveLine,
        flecks: plate,
      },
      {
        id: `fore.${s}`,
        tones: sleeve.tones,
        mesh: segment(arm.joint, arm.end, f0, f1, 12),
        bias: 6,
        dyed: sleeve.dyed,
        line: sleeveLine,
        flecks: plate,
      },
    );
    const open = sk.open.includes(s);
    const r = plate ? FIST_R + 1.5 : FIST_R;
    const mesh = open
      ? ellipsoid(
          along(add(fist.at, mul(fist.toward, 2)), add(fist.at, mul(fist.toward, 3))),
          9,
          4,
          12,
          -1,
          1,
          4,
          10,
        )
      : ellipsoid(
          along(sub(fist.at, fist.toward), add(fist.at, fist.toward)),
          r,
          r,
          r + 1,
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
  }
  // The jack's one leather shoulder and mail's one pauldron are on the weapon side; plate has two.
  if (coat === 1) parts.push(shoulderPiece(sk, "R", JACK, 14, "pauldron.R"));
  if (coat >= 2)
    for (const s of coat === 3 ? (["L", "R"] as const) : (["R"] as const))
      parts.push(shoulderPiece(sk, s, IRON, 15, `pauldron.${s}`));
  return parts;
}

/**
 * The neck: skin bare and in the jack, which adds a quilted collar; a steel gorget in mail and
 * plate.
 */
function neckParts(sk: Skeleton, gear: Gear): Part3[] {
  const { chest, head } = sk;
  const parts: Part3[] = [
    {
      id: "neck",
      tones: SKIN,
      mesh: segment(within(chest, [0, -1, 40]), within(head, [0, -2, 6]), 7.5, 7.5, 10),
    },
  ];
  const collar = (id: string, tones: Tones, r: number, z0: number, z1: number): Part3 => ({
    id,
    tones,
    mesh: loft(
      chest,
      [
        [z0, r + 3, r * 0.85 + 3, 0, -1],
        [z1, r, r * 0.85, 0, -1],
      ],
      14,
    ),
    over: ["rib", "neck"],
    flecks: tones === IRON,
  });
  if (gear.coat === 1) parts.push(collar("collar", PADDED, 13, 38, 46));
  if (gear.coat >= 2) parts.push(collar("gorget", IRON, 12, 38, 50));
  return parts;
}

// ---- The cloak ----

/**
 * The cloak in the first dye from the shoulders: to the hip in mail, to mid-thigh in plate. It
 * hangs behind the body and trails behind the movement, its hem a drawing behind the body
 * (art.md, section 9).
 */
function cloakParts(sk: Skeleton, gear: Gear, dyes: Dyes): Part3[] {
  if (gear.coat < 2) return [];
  const { chest } = sk;
  const lying = isLying(sk);
  const top = 42;
  const length = gear.coat === 3 ? 96 : 46;
  // Where the cloak falls `drop` below the shoulders, across the back from the left (u = 0).
  const at = (u: number, drop: number): V => {
    const v = drop / length;
    const p = onSurface(chest, RIB, 200 + 140 * u, Math.min(top, 41), 4);
    const off: V = lying
      ? mul(chest.z, -drop)
      : add(mul(chest.z, -drop), mul(sk.trail, 14 * v * v + 4 * v));
    // Hanging nearly straight from the shoulders, a little out from the back.
    const out = mul(chest.y, -(5 + 12 * Math.min(1, v * 1.4)));
    const wide = mul(chest.x, (u - 0.5) * (gear.coat === 3 ? 24 : 34) * v);
    return add(add(add(p, off), out), wide);
  };
  const point = (u: number, v: number): V => {
    const p = at(u, v * length);
    return [p[0], p[1], Math.max(0.5, p[2])];
  };
  const inside = (u: number, v: number): V => within(chest, [(u - 0.5) * 30, 12, top - 40 * v]);
  const over = ["rib", "pelvis", "skirt", "thigh.L", "thigh.R"];
  return [
    {
      ...dyed("cloak", dyes.coat, byColumn(sheet(point, 7, 5, inside), 7), over, true, -10),
      line: true,
    },
  ];
}

// ---- The head ----

/**
 * The head: skull and face, and the hair with its bandana or the helm. The face is two eyes
 * under the brow's shadow; from 96 px a short stroke marks the nose. Under the great helm there
 * is no face.
 */
function headParts(sk: Skeleton, look: Look, gear: Gear, dyes: Dyes): Part3[] {
  const head = sk.head;
  const lying = isLying(sk);
  const parts: Part3[] = [];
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
        mesh: patch(head, SKULL, 55, 125, EYE_Z + 2, BROW_Z, 0.5, 6, 1),
        over: ["skull"],
      },
      {
        id: "nose",
        tones: shade,
        mesh: patch(head, SKULL, 87, 93, 15, EYE_Z, 0.8, 1, 1),
        over: ["skull", "brow"],
        from: 96,
      },
    );
    for (const [id, a0, a1] of [
      ["eye.R", 62, 78],
      ["eye.L", 102, 118],
    ] as const)
      parts.push({
        id,
        tones: flat(EYE),
        mesh: patch(head, SKULL, a0, a1, EYE_Z - 2, EYE_Z + 3, 0.6, 2, 1),
        over: ["skull", "brow"],
      });
  }
  if (gear.head === 0) {
    parts.push(...hairParts(head, look, dyes, lying));
    return parts;
  }
  parts.push(...helmParts(sk, look, gear, dyes, lying));
  return parts;
}

/** Where a bare head's hair comes down to at each angle: the brow in front, the nape behind. */
function hairline(deg: number, low = 0): number {
  const s = Math.sin(rad(deg));
  return s >= 0 ? (28 + (44 + 2 - 28) * s) * HK : (28 + (10 - low) * s) * HK;
}

/** Straight down on a standing figure, along the ground behind the head on a lying one. */
const fallOf = (head: Basis, lying: boolean): V =>
  lying ? norm(mul(head.z, -1)) : norm([0, 0, -1]);

/** A point in the head's frame given in the 72-unit head's measures. */
const inHead = (head: Basis, p: V): V => within(head, mul(p, HK));

function hairParts(head: Basis, look: Look, dyes: Dyes, lying: boolean): Part3[] {
  const tones = HAIR_TONES[look.hairTone] as Tones;
  const parts: Part3[] = [];
  const hair = (id: string, mesh: Mesh, over: readonly string[], isSheet = false): void => {
    parts.push({ id, tones, mesh, over, sheet: isSheet });
  };
  const onHead = ["skull", "eye.R", "eye.L", "nose", "brow"];
  const onHair = ["hair", "bandana", "skull"];
  const down = fallOf(head, lying);
  const back = mul(head.y, -1);
  const shell = (edge: (d: number) => number, lift: number): void =>
    hair("hair", cap(head, SKULL, edge, lift * HK, 18), onHead, true);
  switch (look.hair) {
    case "crop":
      shell((d) => hairline(d), 3);
      break;
    case "topknot": {
      shell((d) => hairline(d), 3);
      const knot = inHead(head, [0, -8, 76 + 8]);
      hair(
        "hair.knot",
        ellipsoid(along(knot, add(knot, head.z)), 14 * HK, 14 * HK, 13 * HK, -1, 1, 4, 10),
        onHair,
      );
      break;
    }
    case "tail": {
      shell((d) => hairline(d), 3);
      const root = inHead(head, [0, -27, 42]);
      const path: V[] = [root];
      for (let i = 1; i <= 4; i++)
        path.push(add(add(root, mul(down, i * 14 * HK)), mul(back, (4 + i * 2.5) * HK)));
      hair(
        "hair.tail",
        tube(
          path,
          [11, 11, 10, 8, 5].map((r) => r * HK),
          false,
          8,
        ),
        [...onHair, "rib", "cloak", "neck"],
      );
      break;
    }
    case "spikes": {
      shell((d) => hairline(d), 3);
      const dirs: V[] = [
        [0, 0.5, 1],
        [0.65, -0.1, 0.8],
        [-0.65, -0.1, 0.8],
        [0.3, -0.75, 0.6],
        [-0.3, -0.75, 0.6],
      ];
      dirs.forEach((d, i) => {
        const n = norm(d);
        const foot = inHead(head, [n[0] * 17, n[1] * 17 - 2, 56 + n[2] * 12]);
        const tip = add(foot, mul(norm(dir(head, n)), 30 * HK));
        hair(`hair.spike${i}`, segment(foot, tip, 10 * HK, 2, 6), onHair);
      });
      break;
    }
    case "bob":
      shell((d) => (Math.sin(rad(d)) > 0.6 ? hairline(d) : 6 * HK), 8);
      break;
    case "mohawk": {
      shell((d) => hairline(d, -12), 1.5);
      const base: V[] = [];
      const top: V[] = [];
      for (let i = 0; i <= 8; i++) {
        const t = rad(30 + 140 * (i / 8));
        const y = 25 * Math.cos(t) - 2;
        const z = 42 + 34 * Math.sin(t);
        base.push(inHead(head, [0, y * 0.9, z - 4]));
        top.push(inHead(head, [0, y * 1.55, 42 + (34 + 22) * Math.sin(t)]));
      }
      hair("hair.fin", slab([...base, ...top.reverse()], head.x, 11 * HK), onHair);
      break;
    }
    case "braids": {
      shell((d) => hairline(d), 3);
      for (const side of [-1, 1]) {
        const root = inHead(head, [side * 24, -10, 30]);
        const path: V[] = [root];
        for (let i = 1; i <= 3; i++)
          path.push(add(add(root, mul(down, i * 17 * HK)), mul(head.x, side * 4 * HK)));
        hair(
          `hair.braid${side}`,
          tube(
            path,
            [9.5, 9, 8.5, 6.5].map((r) => r * HK),
            false,
            7,
          ),
          [...onHair, "neck", "rib"],
        );
      }
      break;
    }
    case "curls": {
      const puff: Level[] = SKULL.filter((l) => l[0] >= 22 * HK).map(
        ([z, rx, ry, cx, cy]): Level => [
          z + 4 * HK,
          rx + 10 * HK,
          ry + 9 * HK,
          cx ?? 0,
          (cy ?? 0) - 3 * HK,
        ],
      );
      hair(
        "hair",
        cap(head, puff, (d) => hairline(d, 6) + 4 * HK, 0, 18),
        onHead,
        true,
      );
      break;
    }
  }
  // The bandana in the second dye, on the brow clear of the eyes, knotted at the back with two
  // short tails.
  const knotAt = inHead(head, [0, look.hair === "curls" ? -34 : -28, 44 + 9]);
  parts.push(
    dyed(
      "bandana",
      dyes.band,
      ring(head, SKULL, BROW_Z + 4, BROW_Z + 10, look.hair === "curls" ? 8 : 3),
      ["skull", "hair", "eye.R", "eye.L", "nose", "brow", "hair.braid*", "hair.fin"],
      false,
    ),
    dyed(
      "bandana.knot",
      dyes.band,
      ellipsoid(along(knotAt, add(knotAt, back)), 6, 5, 5, -1, 1, 3, 8),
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
            add(knotAt, mul(head.x, (u - 0.5) * 8 + 6 * v)),
            add(mul(down, 12 * v), mul(back, 4 * v)),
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

/** A helm's shell: the skull grown by its thickness, the crown rounded and narrowing to the top. */
const shellOf = (grow: number, crown: number): Level[] => [
  ...SKULL.filter((l) => l[0] >= 6 && l[0] <= 40).map(
    ([z, rx, ry, cx, cy]): Level => [z, rx + grow, ry + grow * 0.8, cx ?? 0, cy ?? 0],
  ),
  [46, 16 + grow * 0.9, 17 + grow * 0.7, 0, -2],
  [50, 11 + grow * 0.6, 12 + grow * 0.5, 0, -2],
  [52 + crown, 5, 5.5, 0, -2],
  [53 + crown, 1, 1, 0, -2],
];
const HAT = shellOf(3.5, 1);
const HORNED = shellOf(3.5, 0);
/** The great helm: a straight-sided can over the whole head with a flattened top. */
const GREAT: readonly Level[] = [
  [3, 18, 19, 0, 1],
  [12, 19.5, 20.5, 0, 1],
  [30, 20, 21, 0, 0],
  [44, 19, 20, 0, -1],
  [52, 16, 17, 0, -1.5],
  [56, 11, 12, 0, -2],
  [57.5, 2, 2, 0, -2],
];
const GREAT_TOP = 57.5;

/**
 * The head from Arms 15: a kettle hat with a brim 11 px across; from Arms 45 a horned helm with a
 * brass band; in plate a closed great helm with an eye slit and the crest. Mail adds a coif under
 * the hat or the horned helm. Each is its own outline in black.
 */
function helmParts(sk: Skeleton, look: Look, gear: Gear, dyes: Dyes, lying: boolean): Part3[] {
  const head = sk.head;
  const face = ["skull", "eye.R", "eye.L", "nose", "brow"];
  const parts: Part3[] = [];
  if (gear.coat === 2 && !closedHelm(gear)) {
    // The coif: mail over the head and round the face, down to the gorget.
    parts.push({
      id: "coif",
      tones: MAIL,
      mesh: cap(
        head,
        SKULL,
        (d) => {
          const s = Math.sin(rad(d));
          return s > 0.55 ? 6 + (EYE_Z + 6 - 6) * Math.min(1, (s - 0.55) * 4) : 2;
        },
        2.5,
        18,
      ),
      sheet: true,
      over: [...face, "neck"],
    });
  }
  if (closedHelm(gear)) {
    parts.push(
      {
        id: "helm",
        tones: IRON,
        mesh: loft(head, GREAT, 16, 2.6),
        over: [...face, "neck", "gorget"],
        flecks: true,
        line: true,
      },
      {
        id: "visor.slit",
        tones: flat(EYE),
        mesh: patch(head, GREAT, 50, 130, EYE_Z - 1, EYE_Z + 4, 0.6, 6, 1),
        over: ["helm"],
      },
      {
        // A brass band round the brow, over the slit.
        id: "helm.trim",
        tones: BRASS,
        mesh: ring(head, GREAT, EYE_Z + 6, EYE_Z + 10, 0.8),
        over: ["helm", "visor.slit"],
      },
    );
    parts.push(...crestParts(head, look.crest, dyes, lying));
    return parts;
  }
  if (gear.head === 1) {
    // The kettle hat: a round crown and a wide brim sloping down, over the brow.
    parts.push(
      {
        id: "helm",
        tones: IRON,
        mesh: cap(head, HAT, () => BROW_Z - 1, 0, 18),
        sheet: true,
        over: [...face, "neck", "coif", "hair"],
        flecks: true,
      },
      {
        id: "helm.brim",
        tones: IRON,
        mesh: loft(
          head,
          [
            [BROW_Z - 5, 34, 34, 0, 1],
            [BROW_Z - 3, 34, 34, 0, 1],
            [BROW_Z - 1, 24, 24, 0, 0],
            [BROW_Z + 1, 20, 20.5, 0, 0],
          ],
          18,
        ),
        over: ["helm", ...face, "neck", "coif"],
        flecks: true,
        line: true,
      },
    );
    return parts;
  }
  // The horned helm: a round helm to the ears with a nasal, a brass band and two horns.
  const horn = (side: 1 | -1): Mesh => {
    const path: V[] = [];
    const radii: number[] = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      path.push(
        within(head, [
          side * (17 + 16 * Math.sin(t * 1.4)),
          -2 - 4 * t,
          BROW_Z + 6 + 30 * t * t + 6 * t,
        ]),
      );
      radii.push(7.5 * (1 - t) + 1.5);
    }
    return tube(path, radii, false, 8);
  };
  parts.push(
    {
      id: "helm",
      tones: IRON,
      mesh: cap(
        head,
        HORNED,
        (d) => {
          const s = Math.sin(rad(d));
          return s > 0.6 ? BROW_Z - 2 : s > 0 ? 14 : 10;
        },
        0,
        18,
      ),
      sheet: true,
      over: [...face, "neck", "coif", "hair"],
      flecks: true,
      line: true,
    },
    {
      id: "helm.nasal",
      tones: IRON,
      mesh: patch(head, HORNED, 84, 96, EYE_Z - 6, BROW_Z, 1.5, 1, 2),
      over: ["helm", ...face],
    },
    {
      id: "helm.trim",
      tones: BRASS,
      mesh: ring(head, HORNED, BROW_Z - 1, BROW_Z + 4, 0.8),
      over: ["helm", "helm.nasal"],
    },
    {
      id: "helm.horn.R",
      tones: CANVAS,
      mesh: horn(1),
      over: ["helm", "helm.trim"],
    },
    {
      id: "helm.horn.L",
      tones: CANVAS,
      mesh: horn(-1),
      over: ["helm", "helm.trim"],
    },
  );
  return parts;
}

/** The crest's top above the great helm's crown: 6 px at 40 px or more. */
export const CREST_TALL = 7.5 * PX40;

/**
 * The crest on the great helm by id, in the second dye: 0 a comb arched along the crown, its top
 * cut into strands brushed back; 1 a brush across; 2 a horsehair tail swept up and back; 3 one
 * plume swept back.
 */
function crestParts(head: Basis, crest: Crest, dyes: Dyes, lying: boolean): Part3[] {
  const on = ["helm", "helm.trim", "visor.slit"];
  const z = GREAT_TOP - 3;
  const tall = CREST_TALL;
  switch (crest) {
    case 0: {
      // A low arch from over the brow to the back of the crown, tallest at the crown.
      const pts: V[] = [];
      const tops: V[] = [];
      const strands = 5;
      for (let k = 0; k <= strands * 2; k++) {
        const t = k / (strands * 2);
        const y = 14 - 30 * t;
        const base = z - 4 * Math.abs(t - 0.4) * 2;
        pts.push(within(head, [0, y, base]));
        const rise = (Math.sin(Math.PI * t) ** 0.7 * 0.92 + 0.08) * (k % 2 === 0 ? 1 : 0.82) * tall;
        tops.push(within(head, [0, y - (k % 2 === 0 ? 5 : 0), base + rise]));
      }
      return [dyed("crest", dyes.band, slab([...pts, ...tops.reverse()], head.x, 8), on, false)];
    }
    case 1: {
      // A brush across the crown, seen edge on from the side.
      const h = tall + 2;
      const outline: V[] = [
        within(head, [-11, -1, z]),
        within(head, [-9, -1, z + h * 0.82]),
        within(head, [0, -1, z + h]),
        within(head, [9, -1, z + h * 0.82]),
        within(head, [11, -1, z]),
      ];
      return [dyed("crest", dyes.band, slab(outline, head.y, 9), on, false)];
    }
    case 2: {
      // A horsehair tail swept up and back, falling behind the helm.
      const top = within(head, [0, -2, z]);
      const back = mul(head.y, -1);
      const down = fallOf(head, lying);
      const path: V[] = [];
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        // A little taller than the others, as it sweeps back and down from its peak.
        const rise = Math.sin(Math.PI * Math.min(1, t * 1.6)) * tall * 1.12;
        path.push(add(add(top, mul(head.z, rise)), add(mul(back, t * 25), mul(down, t * t * 22))));
      }
      return [
        dyed("crest", dyes.band, tube(path, [4.5, 6, 6.5, 6, 5, 4, 2.5], false, 8), on, false),
      ];
    }
    case 3: {
      // One plume from the crown, standing up and curling back.
      const foot = within(head, [0, 0, z]);
      const lean = norm(dir(head, [0, -0.4, 1]));
      const curl = norm(dir(head, [0, -1, 0.2]));
      const across = norm(cross(lean, head.y));
      const at = (f: number, w: number): V =>
        add(add(add(foot, mul(lean, tall * 1.12 * f)), mul(curl, 18 * f * f)), mul(across, w));
      const pts: V[] = [
        at(0, 5),
        at(0.4, 11),
        at(0.78, 8),
        at(1, 0),
        at(0.78, -6),
        at(0.4, -9),
        at(0, -5),
      ];
      return [dyed("crest", dyes.band, slab(pts, head.y, 7), on, false)];
    }
  }
}

// ---- The weapon ----

/** A unique's streamer: 3 px wide and 8 px long at 40 px, tied just under the weapon's head. */
function streamer(sk: Skeleton, at: V, axis: V): Part3 {
  // Behind the movement and out from the body, off the line of the weapon.
  const off = sub(at, sk.chest.o);
  const out = len([off[0], off[1], 0]) > 1 ? norm([off[0], off[1], 0]) : sk.trail;
  const raw = add(add(mul(sk.trail, 0.4), mul(out, 0.7)), [0, 0, -0.5]);
  const along2 = sub(raw, mul(axis, dot(raw, axis)));
  const d = norm(len(along2) > 0.2 ? along2 : raw);
  let across = cross(d, VIEW);
  if (len(across) < 0.2) across = cross(axis, VIEW);
  const w = norm(across);
  const tones = GRADE_TONES.unique;
  return {
    id: "w.streamer",
    tones: [tones[1], tones[2], tones[2]],
    mesh: sheet(
      (u, v) =>
        add(add(at, mul(d, 50 * v)), mul(w, (u - 0.5) * 19 + Math.sin(Math.PI * v * 1.5) * 5)),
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
    add(add(at, mul(toward, long - half * 1.8)), mul(width, half * 0.95)),
    add(at, mul(toward, long)),
    add(add(at, mul(toward, long - half * 1.8)), mul(width, -half * 0.95)),
    add(at, mul(width, -half)),
  ];
  return slab(pts, thick, 4);
}

/** A direction across `toward` that shows on screen, or `hint` when `toward` points at the viewer. */
function acrossOf(toward: V, hint: V): V {
  const a = cross(toward, VIEW);
  return len(a) > 0.2 ? norm(a) : norm(hint);
}

/** A weapon part, uninked inside the figure: its colours part it from the body. */
const wpn = (id: string, tones: Tones, mesh: Mesh, extra: Partial<Part3> = {}): Part3 => ({
  id,
  tones,
  mesh,
  line: false,
  ...extra,
});

/**
 * The weapon for its family and base, where the skeleton puts it, with the shield or quiver. The
 * rarity fills the whole business end in its three tones: the blade, the maul's head, the
 * spearhead and the bow's limbs.
 */
function weaponParts(sk: Skeleton, gear: Gear, dyes: Dyes): Part3[] {
  const w = sk.weapon;
  const base = gear.base;
  const long = WEAPON_LONG[gear.family][base];
  const graded = gear.grade !== "common";
  const edge = GRADE_TONES[gear.grade];
  const fittings: Tones = base === 2 ? BRASS : IRON;
  const parts: Part3[] = [];
  const stowed = w.where === "stowed";
  let at = w.at;
  let toward = w.toward;
  let flatV = w.flat;
  if (stowed) {
    // Slung across the back, the business end up over a shoulder; the blade hilt up.
    const backAt = within(sk.chest, [0, -22, 12]);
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
      const half = Math.max(BLADE_WIDE[base], graded ? 5 * PX40 : 0) / 2;
      const gw = acrossOf(toward, flatV);
      parts.push(
        wpn("w.blade", edge, bladeMesh(at, toward, flatV, long, half), {
          flecks: true,
          bias: behind,
        }),
        wpn(
          "w.grip",
          GRIP,
          segment(sub(at, mul(toward, 2)), sub(at, mul(toward, 22)), 4.5, 4.5, 8),
          {
            bias: behind,
          },
        ),
        wpn(
          "w.guard",
          fittings,
          segment(add(at, mul(gw, -half - 3)), add(at, mul(gw, half + 3)), 4, 4, 8),
          { over: ["w.grip", "w.blade"], bias: behind },
        ),
        wpn(
          "w.pommel",
          fittings,
          ellipsoid(
            along(sub(at, mul(toward, 24)), sub(at, mul(toward, 25))),
            6,
            6,
            6,
            -1,
            1,
            4,
            8,
          ),
          { over: ["w.grip"], bias: behind },
        ),
      );
      if (gear.grade === "unique")
        parts.push(streamer(sk, add(at, mul(toward, long * 0.45)), toward));
      parts.push(...shieldParts(sk, gear, dyes, stowed));
      break;
    }
    case "maul": {
      const headAt = add(at, mul(toward, long));
      parts.push(
        wpn("w.haft", WOOD, segment(at, add(at, mul(toward, long)), 5, 5, 8), { bias: behind }),
      );
      // The head across the haft's end, its faces along the swing.
      const axis = norm(cross(toward, flatV));
      const across = MAUL_HEAD[base];
      const r = MAUL_DEEP[base] / 2;
      const hb = along(
        sub(headAt, mul(axis, across / 2)),
        add(headAt, mul(axis, across / 2)),
        toward,
      );
      // A wooden head, banded in leather, iron, then brass; a graded head is its rarity whole.
      const body: Tones = graded ? edge : WOOD;
      parts.push(
        wpn(
          "w.head",
          body,
          loft(
            hb,
            [
              [0, r * 0.9, r * 0.9],
              [across * 0.08, r, r],
              [across * 0.92, r, r],
              [across, r * 0.9, r * 0.9],
            ],
            12,
            2.6,
          ),
          { over: ["w.haft"], bias: behind, flecks: graded },
        ),
      );
      // Bands round its middle, open at the ends: seen end on, as the rested maul is, a band
      // would otherwise cover the head's face and hide its rarity.
      for (const [i, z] of [across * 0.3, across * 0.7].entries()) {
        const ring = loft(
          hb,
          [
            [z - 3.5, r * 1.06, r * 1.06],
            [z + 3.5, r * 1.06, r * 1.06],
          ],
          12,
          2.6,
        );
        ring.faces.splice(-2);
        ring.refs.splice(-2);
        parts.push(
          wpn(`w.band${i}`, base === 0 ? LEATHER : fittings, ring, {
            over: ["w.head", "w.haft"],
            bias: behind,
            line: false,
          }),
        );
      }
      if (gear.grade === "unique")
        parts.push(streamer(sk, sub(headAt, mul(toward, r + 8)), toward));
      break;
    }
    case "spear": {
      const headLong = 50;
      const headHalf = 5 * PX40 * 0.5;
      const tipBase = add(at, mul(toward, long - headLong));
      parts.push(
        wpn("w.shaft", WOOD, segment(at, tipBase, 4.5, 4.5, 8), { bias: behind }),
        wpn(
          "w.head",
          edge,
          bladeMesh(sub(tipBase, mul(toward, 2)), toward, flatV, headLong + 2, headHalf),
          { over: ["w.shaft"], bias: behind, flecks: true },
        ),
        wpn(
          "w.socket",
          fittings,
          segment(sub(tipBase, mul(toward, 10)), add(tipBase, mul(toward, 2)), 5.5, 5, 8),
          { over: ["w.shaft", "w.head"], bias: behind, line: false },
        ),
      );
      if (base === 2) {
        const a = acrossOf(toward, flatV);
        const wing = sub(tipBase, mul(toward, 6));
        parts.push(
          wpn("w.wings", edge, segment(add(wing, mul(a, -20)), add(wing, mul(a, 20)), 4, 4, 6), {
            over: ["w.shaft", "w.socket"],
            bias: behind,
          }),
          wpn("w.ferrule", BRASS, segment(at, add(at, mul(toward, 10)), 5.5, 5.5, 8), {
            over: ["w.shaft"],
            bias: behind,
            line: false,
          }),
        );
      }
      if (base >= 1) {
        // The pennon in the second dye, under the head, flying out from the body; longer on the
        // third base.
        const tie = sub(tipBase, mul(toward, 14));
        const out = pennonOut(toward, sk.trail, sub(at, sk.chest.o));
        parts.push({
          ...dyed(
            "w.pennon",
            dyes.band,
            sheet(
              (u, v) =>
                add(
                  add(tie, mul(toward, -u * (base === 2 ? 46 : 42) * (1 - v * 0.6))),
                  mul(out, v * (base === 2 ? 28 : 25)),
                ),
              2,
              3,
              () => sub(tie, mul(VIEW, 10)),
            ),
            ["w.shaft"],
            true,
            behind,
          ),
        });
      }
      if (gear.grade === "unique") parts.push(streamer(sk, sub(tipBase, mul(toward, 20)), toward));
      break;
    }
    case "bow": {
      // The limbs bow away from the string, tip to tip, with the grip at `at`.
      const half = long / 2;
      const out = mul(flatV, -1);
      const curve = (t: number): V => {
        const bend = (1 - t * t) * half * 0.2;
        const recurve = base === 2 ? Math.max(0, Math.abs(t) - 0.8) * half * 0.7 : 0;
        return add(add(at, mul(toward, t * half)), mul(out, bend - recurve));
      };
      const ts = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];
      // 3 px thick at 40 px.
      const thick = 1.5 * PX40;
      parts.push(
        wpn(
          "w.limbs",
          graded ? edge : WOOD,
          tube(
            ts.map(curve),
            [0.7, 0.9, 1, 1, 1, 1, 1, 0.9, 0.7].map((k) => k * thick),
            false,
            7,
          ),
          { bias: behind },
        ),
        wpn(
          "w.grip",
          LEATHER,
          segment(
            add(curve(0), mul(toward, -11)),
            add(curve(0), mul(toward, 11)),
            thick + 1,
            thick + 1,
            8,
          ),
          { over: ["w.limbs"], bias: behind, line: false },
        ),
      );
      if (base === 2)
        for (const [i, t] of [-0.96, 0.96].entries())
          parts.push(
            wpn(
              `w.nock${i}`,
              BRASS,
              ellipsoid(along(curve(t), add(curve(t), toward)), 5.5, 5.5, 5.5, -1, 1, 3, 6),
              { over: ["w.limbs"], bias: behind, line: false },
            ),
          );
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
          bare: true,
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
          bare: true,
        },
      );
      if (gear.grade === "unique") parts.push(streamer(sk, curve(0.62), toward));
      parts.push(...quiverParts(sk, dyes));
      break;
    }
  }
  return parts;
}

/**
 * The blade's shield on the left forearm, its face in the second dye: a buckler, a round, and a
 * tall one pointed at the foot. Its face is turned to the viewer by the pose.
 */
function shieldParts(sk: Skeleton, gear: Gear, dyes: Dyes, onBack = false): Part3[] {
  // On the back, when both hands are busy, it hangs over the slung blade.
  // Held, its face is turned most of the way to the viewer in every facing, so the second dye
  // shows on it even where the arm is side on (the art brief on #932).
  const n = onBack ? mul(sk.chest.y, -1) : norm(add(norm(sk.shield), mul(VIEW, 1.2)));
  const c = onBack ? within(sk.chest, [0, -28, 16]) : add(sk.fists[0].at, mul(n, 8));
  let up = sub([0, 0, 1], mul(n, n[2]));
  up = len(up) < 0.2 ? norm(cross(n, [1, 0, 0])) : norm(up);
  const right = norm(cross(up, n));
  const base = gear.base;
  const outline: V[] = [];
  if (base < 2) {
    const r = base === 0 ? 14.5 : 19;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      outline.push(add(c, add(mul(right, Math.cos(a) * r), mul(up, Math.sin(a) * r))));
    }
  } else {
    // Flat across the top, the sides running down to a point.
    for (const [x, y] of [
      [-17, 24],
      [17, 24],
      [17.5, 4],
      [12, -18],
      [0, -35],
      [-12, -18],
      [-17.5, 4],
    ] as const)
      outline.push(add(c, add(mul(right, x * 0.74), mul(up, y * 0.74))));
  }
  // A broad rim, so the second dye on the face stays a tenth of the figure.
  const rim = outline.map((p) =>
    add(add(c, mul(n, -1.5)), mul(sub(p, c), base === 2 ? 1.4 : 1.17)),
  );
  // A leather rim on the first two bases and brass on the third; the boss is iron below brass.
  const rimTones = base === 2 ? BRASS : LEATHER;
  const metal = base === 2 ? BRASS : IRON;
  const held = onBack
    ? ["w.blade", "w.grip", "w.guard", "w.pommel", "cloak"]
    : ["fist.L", "fore.L", "upper.L"];
  const bias = onBack ? -16 : 10;
  return [
    { id: "shield.rim", tones: rimTones, mesh: slab(rim, n, 4), over: held, bias },
    dyed("shield", dyes.band, slab(outline, n, 5), ["shield.rim", ...held], false, bias),
    {
      id: "shield.boss",
      tones: metal,
      mesh: ellipsoid(along(add(c, mul(n, 2)), add(c, mul(n, 3))), 6.5, 6.5, 4, 0, 1, 3, 10),
      over: ["shield"],
      bias,
    },
  ];
}

/**
 * How a thing worn on the back sorts: over the cloak when the back is toward the viewer, and far
 * behind everything when it isn't, so it shows only where it stands past the body.
 */
function onTheBack(sk: Skeleton, extra: readonly string[] = []): Pick<Part3, "over" | "bias"> {
  return dot(sk.chest.y, VIEW) < 0.15
    ? { over: ["cloak", "rib", "belt", ...extra], bias: -12 }
    : { over: [], bias: -60 };
}

/** The bow's quiver on the back, its fletching over the left shoulder. */
function quiverParts(sk: Skeleton, dyes: Dyes): Part3[] {
  const chest = sk.chest;
  const foot = within(chest, [14, -22, -4]);
  const mouth = within(chest, [-20, -22, 50]);
  const toward = norm(sub(mouth, foot));
  const back = onTheBack(sk);
  const parts: Part3[] = [
    { id: "quiver", tones: LEATHER, mesh: segment(foot, mouth, 8, 9.5, 10), ...back },
  ];
  for (let i = 0; i < 3; i++) {
    const a = add(add(mouth, mul(chest.x, (i - 1) * 6)), mul(toward, 2));
    parts.push(
      dyed(
        `quiver.f${i}`,
        dyes.band,
        segment(a, add(a, mul(toward, 16)), 4.5, 2.5, 6),
        ["quiver"],
        false,
        back.bias,
      ),
    );
  }
  return parts;
}

// ---- The haul's bundle ----

/** The bundle's three sizes (#753): the one loft scaled for a bag of 1, 2, and 3 or more slots. */
export const LOADS = [1, 2, 3] as const;
export type Load = (typeof LOADS)[number];
export const LOAD_SCALE: Readonly<Record<Load, number>> = { 1: 0.7, 2: 0.85, 3: 1 };

/** The bundle size for a bag holding `slots` slots: 0 for an empty bag. */
export const loadOf = (slots: number): Load | 0 =>
  slots <= 0 ? 0 : slots === 1 ? 1 : slots === 2 ? 2 : 3;

/**
 * The standing sack by load, in the chest's frame: its height above its base, and its half-width
 * and half-depth at the widest. A full bag stands to the crown beside the head; one slot shows a
 * hand's width over the shoulder. Each step is 4 px or more taller at 40 px.
 */
const SACK: Readonly<Record<Load, readonly [number, number, number]>> = {
  1: [72, 19, 12],
  2: [98, 22, 14],
  3: [124, 25, 15],
};
/** The sack's base above the waist, its offset toward a shoulder, and its lean as it rises. */
const SACK_BASE = 2;
const SACK_OUT = 12;
const SACK_LEAN = 0.3;

function bundleParts(sk: Skeleton, gear: Gear, load: Load): Part3[] {
  const { chest } = sk;
  const lying = isLying(sk);
  if (lying) return lyingBundle(sk, load);
  // The sack rides high on the back and leans out over a shoulder, so from the front it stands
  // past the shoulder beside the head and from behind it is the tallest thing on the back. Facing
  // the viewer it leans over the shoulder turned toward them, as over the far shoulder the body
  // would hide it: the right in SE and E, the left in S, SW and W. With the back turned it is in
  // view whichever way it leans, and it takes the right. The maul and the bow are carried on the
  // left, so their sacks always take the right, clear of them.
  const [tall, rx, ry] = SACK[load];
  const back = -26 - ry;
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
  const back = (ry: number): number => -28 + ry * (1 - k);
  const bundle: Level[] = (
    [
      [4, 19, 11],
      [11, 22, 14],
      [52, 22, 14],
      [60, 19, 11],
      [64, 11, 6],
    ] as const
  ).map(([z, rx, ry]): Level => [at(z), rx * k, ry * k, 0, back(ry)]);
  return [
    {
      id: "bundle",
      tones: CANVAS,
      mesh: loft(chest, bundle, 14, 3.2),
      over: ["cloak", "rib", "pelvis", "belt", "skirt", "quiver"],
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
              [at(z), 22.8 * k, 14.8 * k, 0, back(14)],
              [at(z) + 5 * k, 22.8 * k, 14.8 * k, 0, back(14)],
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

// ---- The tools of the work drawings ----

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
    return [
      { id: "tool.plate", tones: STEEL, mesh: meshes(half(-1), half(1)), flecks: true, line: true },
    ];
  }
  if (t.kind === "bar")
    return [
      {
        id: "tool.bar",
        tones: STEEL,
        mesh: segment(t.at, add(t.at, mul(t.toward, BAR_LONG)), TOOL_HALF, TOOL_HALF, 8),
        line: true,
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
      line: true,
    },
    {
      id: "tool.head",
      tones: STEEL,
      mesh: tube(path, radii, false, 8),
      over: ["tool.haft"],
      flecks: true,
      line: true,
    },
  ];
}

/** The parts of a citizen in world coordinates; `load` sizes the bundle on a carrying frame. */
export function partsOf(sk: Skeleton, look: Look, gear: Gear, load: Load = 3): Part3[] {
  const dyes = dyesOf(look);
  const parts = [
    ...legParts(sk, gear),
    ...surcoatParts(sk, dyes),
    ...armParts(sk, gear, dyes),
    ...neckParts(sk, gear),
    ...headParts(sk, look, gear, dyes),
    ...cloakParts(sk, gear, dyes),
    ...weaponParts(sk, gear, dyes),
  ];
  if (sk.carry) parts.push(...bundleParts(sk, gear, load));
  if (sk.tool) parts.push(...toolParts(sk.tool));
  return parts;
}

/** The shoulders' span with the arms, for the tests: 1.8 heads in a tunic, 2.0 in plate. */
export const shoulderSpan = (gear: Gear): number => 2 * (SHOULDERS[gear.coat] + 9.5);

/** The shadow under a body lying on the ground: an ellipse round its trunk. */
function lyingShadow(sk: Skeleton): [number, number, number, number] {
  const pts = [
    sk.pelvis.o,
    sk.chest.o,
    within(sk.head, [0, 0, 20]),
    sk.legs[0].joint,
    sk.legs[1].joint,
  ].map((p) => project([p[0], p[1], 0]));
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return [(x0 + x1) / 2, (y0 + y1) / 2 + 2, (x1 - x0) / 2 + 24, (y1 - y0) / 2 + 11];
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
  const sk = turn(skeletonOf(pose, gear.family, facing, gear.coat, gear.base, gear.head), facing);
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
        : [mid[0], mid[1] + 2, 26 + spread / 2, 8 + Math.abs(a[1] - b[1]) / 2],
    skeleton: sk,
  };
  return frame;
}
