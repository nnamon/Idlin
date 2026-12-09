// The places the sim lays on a landing, at the figure's scale: dens, rocks,
// trees, seams, heaps, chests, shrines and wrecks, plus the small things the
// ground carries (stepping stones and tufts of deep grass). Each is solids from
// citizen/mesh.ts under the citizen's light, in units of the citizen's
// height (TALL is 250), so a place drawn for a 40 px citizen is at that
// citizen's scale. Seams, heaps and chests fit inside the citizen sheet's
// stand-in boxes, so a site worked from the north stays under half a citizen.

import { workPoint } from "../citizen/figure.ts";
import type { Tones } from "../citizen/look.ts";
import {
  along,
  ellipsoid,
  loft,
  type Mesh,
  meshes,
  type Part3,
  project,
  segment,
  slab,
} from "../citizen/mesh.ts";
import { GRID, type Pose } from "../citizen/pose.ts";
import { add, type Basis, type V, WORLD } from "../citizen/vec.ts";
import {
  type Drawing,
  drawing,
  hull,
  inkOf,
  type Op,
  part,
  rng,
  solidOps,
  unitPx,
  type Works,
} from "./draw.ts";
import {
  NORTHWARD,
  LEAF as PAL_LEAF,
  PINE as PAL_PINE,
  ROCK as PAL_ROCK,
  SHADOW,
} from "./palette.ts";

/** Every kind of place drawn on the landing, and the few things the ground carries. */
export const PLACE_KINDS = [
  "den",
  "rock",
  "tree",
  "dark_tree",
  "seam",
  "heap",
  "chest",
  "chest-open",
  "shrine",
  "wreck",
  "stone",
  "tuft",
] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];

/** How many builds each kind has: at least three a family, five for each kind of tree. */
export const BUILDS: Readonly<Record<PlaceKind, number>> = {
  den: 3,
  rock: 5,
  tree: 5,
  dark_tree: 5,
  seam: 3,
  heap: 3,
  chest: 3,
  "chest-open": 3,
  shrine: 3,
  wreck: 3,
  stone: 3,
  tuft: 3,
};

/**
 * The citizen sheet's stand-in boxes for the sites (`SITES` in citizen/sheet.ts), in units: no
 * site is bigger, and `near` is how far inside the face toward the worker its work point is.
 */
export const SITE_BOX = {
  seam: { wide: 100, deep: 40, tall: 110, near: 0 },
  heap: { wide: 180, deep: 90, tall: 70, near: -18 },
  chest: { wide: 90, deep: 60, tall: 60, near: -10 },
} as const;
/** The open chest's lid stands up past the box, but stays under half a citizen. */
export const OPEN_CHEST_TALL = 125;

// The materials, in the day palette (art.md, section 3): rock, leaf and pine are the brief's
// standing tones on #839. Nothing here is in the monsters' red, and the heap's scrap keeps off
// the blue-grey iron so the iron plate a worker hauls free reads against it (#799).
export const ROCK: Tones = PAL_ROCK;
export const ROCK_GREY: Tones = ["#6f6b78", "#9894a0", "#cac6d0"];
export const EARTH: Tones = ["#6e4a30", "#9a6c48", "#c4966a"];
export const MOUTH: Tones = ["#2c2a25", "#2c2a25", "#2c2a25"];
export const LEAF: Tones = PAL_LEAF;
export const LEAF_DRY: Tones = ["#4f7a26", "#7aa83a", "#b8dc6a"];
export const PINE: Tones = PAL_PINE;
export const BARK: Tones = ["#3f3226", "#5f4b37", "#7d6449"];
export const ORE: Tones = ["#4f6a62", "#7fa094", "#c3dccb"];
export const SCRAP_BED: Tones = ["#6c5c49", "#8f7a5f", "#b39c7c"];
export const RUST: Tones = ["#5a4232", "#80603f", "#a8845a"];
export const TIMBER: Tones = ["#7d7058", "#a8987a", "#cdbf9c"];
export const CHAR: Tones = ["#3c3732", "#57514a", "#766e63"];
export const OAK: Tones = ["#553c2b", "#80593b", "#a67d55"];
export const BAND: Tones = ["#4a4038", "#6b5f52", "#8f8372"];
export const HOLLOW: Tones = ["#2a231d", "#2a231d", "#2a231d"];
export const STELE: Tones = ["#88836f", "#b1aa92", "#d8d0b6"];
export const BRASS: Tones = ["#6e5a3a", "#9c8256", "#c2a878"];
export const HULK: Tones = ["#3d3c36", "#5d5a50", "#817c6c"];
export const REED: Tones = ["#2c6a2e", "#3f8a3a", "#6cb85a"];

/** A solid and its work points, in units with its ground anchor at the origin. */
interface Built {
  readonly parts: Part3[];
  readonly site?: keyof typeof SITE_BOX;
}

/**
 * A lump: rings up from the ground, each pulled in or out a little at every corner, the
 * sides cut into triangles so each facet takes its own value under the light.
 */
export function lump(
  o: V,
  w: number,
  d: number,
  h: number,
  seed: number,
  shape: readonly (readonly [z: number, r: number])[] = [
    [0, 1],
    [0.55, 0.88],
    [1, 0.42],
  ],
  n = 7,
  jitter = 0.16,
): Mesh {
  const r = rng(seed);
  const verts: V[] = [];
  const turn = r() * Math.PI * 2;
  const pulls = Array.from({ length: n }, () => 1 + (r() - 0.5) * 2 * jitter);
  for (const [z, k] of shape) {
    for (let i = 0; i < n; i++) {
      const a = turn + ((i + (r() - 0.5) * 0.35) / n) * Math.PI * 2;
      const p = (pulls[i] as number) * (1 + (r() - 0.5) * jitter);
      verts.push(add(o, [Math.cos(a) * (w / 2) * k * p, Math.sin(a) * (d / 2) * k * p, z * h]));
    }
  }
  const faces: number[][] = [];
  for (let l = 0; l + 1 < shape.length; l++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [a, b, c, e] = [l * n + i, l * n + j, (l + 1) * n + j, (l + 1) * n + i];
      faces.push([a, b, c], [a, c, e]);
    }
  }
  faces.push(Array.from({ length: n }, (_, i) => i));
  faces.push(Array.from({ length: n }, (_, i) => (shape.length - 1) * n + i));
  const mid = add(o, [0, 0, h * 0.4]);
  return { verts, faces, refs: faces.map(() => mid) };
}

/** An upright box from its plan middle at the ground. */
function box(o: V, w: number, d: number, h: number): Mesh {
  const [x, y, z] = o;
  return slab(
    [
      [x - w / 2, y - d / 2, z + h / 2],
      [x + w / 2, y - d / 2, z + h / 2],
      [x + w / 2, y + d / 2, z + h / 2],
      [x - w / 2, y + d / 2, z + h / 2],
    ],
    [0, 0, 1],
    h,
  );
}

/** A flat plate of outline `pts` (each [x, y, z]) pushed `thick` along `normal`. */
const plate = (pts: V[], normal: V, thick: number): Mesh => slab(pts, normal, thick);

const at = (o: V): Basis => ({ ...WORLD, o });

/** A plate tilted from flat: `w` by `d`, turned `yaw` degrees and tipped `tip` degrees about x. */
function tilted(o: V, w: number, d: number, yaw: number, tip: number, thick: number): Mesh {
  const cy = Math.cos((yaw * Math.PI) / 180);
  const sy = Math.sin((yaw * Math.PI) / 180);
  const ct = Math.cos((tip * Math.PI) / 180);
  const st = Math.sin((tip * Math.PI) / 180);
  const corner = (u: number, v: number): V => {
    const y = v * ct;
    const z = v * st;
    return add(o, [u * cy - y * sy, u * sy + y * cy, z + Math.abs(st) * (d / 2)]);
  };
  const n: V = [-st * -sy, -st * cy, ct];
  return plate(
    [corner(-w / 2, -d / 2), corner(w / 2, -d / 2), corner(w / 2, d / 2), corner(-w / 2, d / 2)],
    n,
    thick,
  );
}

function den(build: number): Built {
  const r = rng(101 + build);
  const w = [560, 620, 500][build] as number;
  const d = [380, 360, 400][build] as number;
  const h = [300, 250, 340][build] as number;
  const mound = lump([0, 30, 0], w, d, h, 11 + build, [
    [0, 1],
    [0.35, 0.94],
    [0.7, 0.72],
    [1, 0.3],
  ]);
  // The mouth: a dark arch on the side toward the viewer, its foot on the ground.
  const mw = w * (0.42 + r() * 0.08);
  const mh = h * 0.62;
  const y = 30 - d * 0.42;
  const arch: V[] = [];
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI - (i / 8) * Math.PI;
    arch.push([Math.cos(a) * (mw / 2), y, Math.max(0, Math.sin(a)) * mh]);
  }
  const mouth = plate(arch, [0, -1, 0], 6);
  const parts: Part3[] = [
    part("den-mound", EARTH, mound),
    part("den-mouth", MOUTH, mouth, { over: ["den-mound"] }),
  ];
  // Rocks lie against the flanks, as round 3 drew them.
  const sides: [number, number, number][] = [
    [-w * 0.46, -d * 0.18, 1.1],
    [w * 0.47, -d * 0.1, 0.9],
    [w * 0.2, -d * 0.48, 0.55],
  ];
  sides.slice(0, build === 1 ? 3 : 2).forEach(([x, yy, s], i) => {
    parts.push(
      part(`den-rock${i}`, ROCK, lump([x, yy, 0], 150 * s, 110 * s, 110 * s, 31 + build * 7 + i), {
        over: ["den-mound"],
      }),
    );
  });
  return { parts };
}

function rock(build: number): Built {
  const parts: Part3[] = [];
  const add1 = (id: string, m: Mesh, tones: Tones = ROCK): void => {
    parts.push(part(id, tones, m));
  };
  if (build === 0) {
    // A boulder.
    add1("rock", lump([0, 0, 0], 170, 120, 115, 7));
  } else if (build === 1) {
    // A split boulder: two halves leaning apart.
    add1("rock-a", lump([-48, 4, 0], 110, 120, 125, 8));
    add1("rock-b", lump([52, -6, 0], 100, 110, 95, 9));
  } else if (build === 2) {
    // A low slab with a stone beside it.
    add1(
      "rock-a",
      lump(
        [0, 0, 0],
        250,
        150,
        70,
        10,
        [
          [0, 1],
          [0.7, 0.96],
          [1, 0.7],
        ],
        8,
      ),
    );
    add1("rock-b", lump([118, -58, 0], 70, 60, 50, 12));
  } else if (build === 3) {
    // A tall crag.
    add1(
      "rock",
      lump(
        [0, 0, 0],
        150,
        120,
        230,
        13,
        [
          [0, 1],
          [0.45, 0.82],
          [0.8, 0.55],
          [1, 0.22],
        ],
        6,
      ),
    );
  } else {
    // Three small stones.
    add1("rock-a", lump([-40, 10, 0], 80, 70, 55, 14));
    add1("rock-b", lump([30, 24, 0], 64, 56, 42, 15));
    add1("rock-c", lump([10, -30, 0], 56, 50, 38, 16));
  }
  return { parts };
}

function tree(build: number): Built {
  // A broadleaf tree: a short trunk and three or four faceted clumps of crown.
  const r = rng(201 + build);
  const tall = [380, 460, 330, 520, 420][build] as number;
  const spread = [230, 270, 210, 260, 300][build] as number;
  const lean = (r() - 0.5) * 30;
  const trunkTop: V = [lean, 0, tall * 0.5];
  const parts: Part3[] = [part("trunk", BARK, segment([0, 0, 0], trunkTop, 30, 18, 6))];
  const clumps = 4 + (build % 2);
  for (let i = 0; i < clumps; i++) {
    const a = (i / clumps) * Math.PI * 2 + r();
    const rad = spread * (0.22 + r() * 0.12);
    const cz = tall * (0.52 + r() * 0.14);
    const c: V = [lean + Math.cos(a) * rad, Math.sin(a) * rad * 0.7, cz];
    const s = spread * (0.34 + r() * 0.1);
    parts.push(
      part(
        `crown${i}`,
        build === 2 || build === 4 ? LEAF_DRY : LEAF,
        ellipsoid(at(c), s, s * 0.85, s * 0.8, -1, 1, 4, 7),
      ),
    );
  }
  parts.push(
    part(
      "crown-top",
      build === 2 || build === 4 ? LEAF_DRY : LEAF,
      ellipsoid(
        at([lean, 0, tall - spread * 0.32]),
        spread * 0.34,
        spread * 0.3,
        spread * 0.3,
        -1,
        1,
        4,
        7,
      ),
    ),
  );
  return {
    parts,
  };
}

function darkTree(build: number): Built {
  // A conifer: a trunk and three to five stacked tiers, each a low cone.
  const tall = [460, 560, 400, 620, 500][build] as number;
  const base = [130, 150, 120, 160, 140][build] as number;
  const tiers = [4, 5, 3, 5, 4][build] as number;
  const parts: Part3[] = [part("trunk", BARK, segment([0, 0, 0], [0, 0, tall * 0.3], 18, 14, 6))];
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const z0 = tall * (0.16 + t * 0.66);
    const z1 = z0 + tall * (0.34 - t * 0.08);
    const rr = base * (1 - t * 0.62);
    parts.push(
      part(
        `tier${i}`,
        PINE,
        loft(
          at([0, 0, 0]),
          [
            [z0, rr, rr * 0.9],
            [z0 + (z1 - z0) * 0.3, rr * 0.8, rr * 0.72],
            [z1, rr * 0.08, rr * 0.08],
          ],
          7,
        ),
        { bias: i * 2 },
      ),
    );
  }
  return {
    parts,
  };
}

function seam(build: number): Built {
  // An angular outcrop with ore crystals breaking out of it, inside 100 by 40 by 110 units.
  const s = SITE_BOX.seam;
  const tall = [104, 90, 98][build] as number;
  const host = lump(
    [build === 1 ? 6 : -4, 0, 0],
    s.wide * 0.86,
    s.deep * 0.9,
    tall * 0.86,
    41 + build,
    [
      [0, 1],
      [0.55, 0.86],
      [1, 0.36],
    ],
    5,
    0.2,
  );
  const r = rng(141 + build);
  const crystals: Part3[] = [];
  const count = [4, 3, 5][build] as number;
  for (let i = 0; i < count; i++) {
    const x = -34 + (68 * (i + 0.5)) / count + (r() - 0.5) * 8;
    const z0 = tall * (0.2 + r() * 0.35);
    const len = 24 + r() * 18;
    const lean = (x / 50) * 0.9;
    const a: V = [x, -s.deep * 0.3, z0];
    const b: V = [x + lean * len, -s.deep * 0.5, Math.min(tall, z0 + len)];
    const rr = 6 + r() * 3;
    crystals.push(
      part(
        `seam-ore${i}`,
        ORE,
        loft(
          along(a, b),
          [
            [0, rr, rr * 0.8],
            [Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 0.7, rr * 0.9, rr * 0.7],
            [Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), 0.5, 0.5],
          ],
          4,
        ),
        { over: ["seam-rock"] },
      ),
    );
  }
  return {
    site: "seam",
    parts: [part("seam-rock", build === 1 ? ROCK_GREY : ROCK, host), ...crystals],
  };
}

function heap(build: number): Built {
  // Scrap: plates of rusted sheet, timbers and charred bits, inside 180 by 90 by 70 units.
  const r = rng(301 + build);
  const parts: Part3[] = [
    part(
      "heap-bed",
      SCRAP_BED,
      lump(
        [0, 0, 0],
        172,
        84,
        30,
        51 + build,
        [
          [0, 1],
          [0.6, 0.85],
          [1, 0.5],
        ],
        8,
        0.12,
      ),
    ),
  ];
  const kinds: Tones[] = [RUST, TIMBER, RUST, CHAR, TIMBER, RUST, TIMBER];
  for (let i = 0; i < 7; i++) {
    const x = (r() - 0.5) * 120;
    const y = (r() - 0.5) * 44;
    const w = 40 + r() * 30;
    const d = 22 + r() * 16;
    const tones = kinds[(i + build) % kinds.length] as Tones;
    const m =
      tones === TIMBER
        ? segment(
            [x - w / 2, y, 26 + r() * 10],
            [x + w / 2, y + (r() - 0.5) * 20, 30 + r() * 20],
            6,
            6,
            5,
          )
        : tilted([x, y, 22 + r() * 12], w, d, r() * 180, 20 + r() * 25, 4);
    parts.push(part(`heap-${i}`, tones, m));
  }
  return { site: "heap", parts };
}

function chest(build: number, open: boolean): Built {
  // A chest inside 90 by 60 by 60 units: a body, a lid, two bands and a hasp.
  const s = SITE_BOX.chest;
  const w = [84, 80, 88][build] as number;
  const d = [52, 56, 50][build] as number;
  const body = [38, 42, 34][build] as number;
  const lid = [16, 14, 20][build] as number;
  const wood = build === 2 ? BAND : OAK;
  const bands = build === 2 ? BRASS : BAND;
  const parts: Part3[] = [part("chest-body", wood, box([0, 0, 0], w, d, body))];
  if (!open) {
    parts.push(part("chest-lid", wood, box([0, 0, body], w + 4, d + 4, lid)));
    for (const x of [-w * 0.3, w * 0.3])
      parts.push(
        part(`chest-band${x > 0 ? 1 : 0}`, bands, box([x, 0, 0], 7, d + 6, body + lid + 2), {
          over: ["chest-body", "chest-lid"],
        }),
      );
    parts.push(
      part(
        "chest-hasp",
        BRASS,
        plate(
          [
            [-7, -d / 2 - 3, body - 10],
            [7, -d / 2 - 3, body - 10],
            [7, -d / 2 - 3, body + 8],
            [-7, -d / 2 - 3, body + 8],
          ],
          [0, -1, 0],
          3,
        ),
        { over: ["chest-*"] },
      ),
    );
  } else {
    // The lid swung back past upright on its hinge, and the dark inside showing.
    parts.push(
      part(
        "chest-inside",
        HOLLOW,
        plate(
          [
            [-w / 2 + 5, -d / 2 + 5, body + 0.5],
            [w / 2 - 5, -d / 2 + 5, body + 0.5],
            [w / 2 - 5, d / 2 - 5, body + 0.5],
            [-w / 2 + 5, d / 2 - 5, body + 0.5],
          ],
          [0, 0, 1],
          1,
        ),
        { over: ["chest-body"] },
      ),
    );
    const a = (105 * Math.PI) / 180;
    const hy = d / 2;
    const hz = body;
    const reach = d + 4;
    const tip: V = [0, hy - Math.cos(a) * reach, hz + Math.sin(a) * reach];
    const lidPlate: V[] = [
      [-(w + 4) / 2, hy, hz],
      [(w + 4) / 2, hy, hz],
      [(w + 4) / 2, tip[1], tip[2]],
      [-(w + 4) / 2, tip[1], tip[2]],
    ];
    parts.push(
      part("chest-lid", wood, plate(lidPlate, [0, -Math.sin(a), -Math.cos(a)], lid * 0.6)),
    );
    for (const x of [-w * 0.3, w * 0.3])
      parts.push(
        part(`chest-band${x > 0 ? 1 : 0}`, bands, box([x, 0, 0], 7, d + 6, body + 1), {
          over: ["chest-body", "chest-inside"],
        }),
      );
  }
  return {
    site: "chest",
    parts,
  };
}

function shrine(build: number): Built {
  // Scenery, since nothing works one yet: a stone for each boon the sim gives (quick, keen, lucky).
  const parts: Part3[] = [
    part(
      "shrine-step",
      ROCK_GREY,
      lump(
        [0, 0, 0],
        200,
        140,
        26,
        61 + build,
        [
          [0, 1],
          [1, 0.92],
        ],
        8,
        0.05,
      ),
    ),
  ];
  if (build === 0) {
    // Quick: a slender stone with a brass disc set in its face.
    parts.push(part("shrine-stone", STELE, box([0, 0, 26], 54, 40, 270)));
    parts.push(
      part(
        "shrine-disc",
        BRASS,
        loft(
          { o: [0, -21, 220], x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0] },
          [
            [0, 20, 20],
            [3, 20, 20],
          ],
          10,
        ),
        { over: ["shrine-stone"] },
      ),
    );
  } else if (build === 1) {
    // Keen: a pointed obelisk.
    parts.push(
      part(
        "shrine-stone",
        STELE,
        loft(
          at([0, 0, 26]),
          [
            [0, 40, 34],
            [230, 26, 22],
            [290, 2, 2],
          ],
          4,
          4,
        ),
      ),
    );
  } else {
    // Lucky: a cairn of flat stones, each set off the one under it, under a flat cap. The
    // stones are slabs, wider than they are tall, so the stack doesn't read as three balls.
    [
      [0, 0, 26, 140, 104, 30],
      [14, -4, 56, 112, 84, 26],
      [-10, 4, 82, 96, 74, 26],
      [10, -2, 108, 74, 60, 24],
      [-4, 2, 132, 54, 46, 22],
    ].forEach(([x, y, z, w, d, h], i) => {
      parts.push(
        part(
          `shrine-stone${i}`,
          STELE,
          lump(
            [x as number, y as number, z as number],
            w as number,
            d as number,
            h as number,
            71 + i,
            [
              [0, 0.96],
              [0.6, 1],
              [1, 0.86],
            ],
            7,
            0.12,
          ),
        ),
      );
    });
    parts.push(part("shrine-cap", BRASS, box([-2, 2, 154], 26, 26, 8)));
  }
  return { parts };
}

function wreck(build: number): Built {
  // Scenery: an old walker's remains half sunk in the ground.
  const parts: Part3[] = [];
  const r = rng(401 + build);
  if (build === 0) {
    // A hull section on its side, ribs showing.
    parts.push(
      part(
        "wreck-hull",
        HULK,
        lump(
          [0, 0, 0],
          420,
          240,
          150,
          81,
          [
            [0, 1],
            [0.5, 0.96],
            [1, 0.6],
          ],
          8,
          0.06,
        ),
      ),
    );
    for (let i = 0; i < 4; i++)
      parts.push(
        part(
          `wreck-rib${i}`,
          RUST,
          segment([-150 + i * 95, -60, 0], [-140 + i * 95, -40, 190], 9, 7, 5),
          {
            bias: 30,
          },
        ),
      );
  } else if (build === 1) {
    // A leg: a thigh strut, a knee and a foot plate tipped over.
    parts.push(part("wreck-foot", HULK, tilted([120, 20, 0], 160, 120, 20, 18, 22)));
    parts.push(part("wreck-thigh", HULK, segment([-200, 30, 10], [40, -20, 150], 28, 22, 7)));
    parts.push(part("wreck-shin", RUST, segment([40, -20, 150], [110, 10, 30], 22, 18, 7)));
    parts.push(part("wreck-knee", BRASS, ellipsoid(at([40, -20, 150]), 36, 36, 36, -1, 1, 4, 8)));
  } else {
    // Plates and a boiler, scattered.
    parts.push(part("wreck-boiler", RUST, segment([-120, 0, 50], [80, 20, 60], 55, 55, 9)));
    for (let i = 0; i < 4; i++)
      parts.push(
        part(
          `wreck-plate${i}`,
          HULK,
          tilted(
            [(r() - 0.3) * 320, (r() - 0.5) * 160, 0],
            90 + r() * 60,
            60 + r() * 30,
            r() * 180,
            10 + r() * 30,
            8,
          ),
        ),
      );
  }
  return { parts };
}

function stone(build: number): Built {
  // A stepping stone for a ford: flat, wider than tall.
  return {
    parts: [
      part(
        "stone",
        ROCK_GREY,
        lump(
          [0, 0, 0],
          [90, 76, 104][build] as number,
          [60, 54, 66][build] as number,
          18,
          91 + build,
          [
            [0, 1],
            [0.7, 0.95],
            [1, 0.7],
          ],
          7,
          0.12,
        ),
      ),
    ],
  };
}

function tuft(build: number): Built {
  // Deep grass: a fan of blades.
  const r = rng(501 + build);
  const blades: Mesh[] = [];
  const n = 5 + build;
  for (let i = 0; i < n; i++) {
    const x = (i - n / 2) * 9 + (r() - 0.5) * 6;
    const h = 40 + r() * 30;
    blades.push(
      segment([x, 0, 0], [x + (x / n) * 3 + (r() - 0.5) * 12, (r() - 0.5) * 8, h], 4, 1, 4),
    );
  }
  return {
    parts: [part("tuft", REED, meshes(...blades))],
  };
}

const BUILDERS: Readonly<Record<PlaceKind, (build: number) => Built>> = {
  den,
  rock,
  tree,
  dark_tree: darkTree,
  seam,
  heap,
  chest: (b) => chest(b, false),
  "chest-open": (b) => chest(b, true),
  shrine,
  wreck,
  stone,
  tuft,
};

/** The solids of a build, in units with the ground anchor at the origin. */
export function placeSolids(kind: PlaceKind, build: number): Built {
  return (BUILDERS[kind] as (b: number) => Built)(build % BUILDS[kind]);
}

/** How far every vertex of a build reaches: x0, x1, y0, y1, z1 in units. */
export function reachOf(kind: PlaceKind, build: number): [number, number, number, number, number] {
  let x0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  let z1 = Number.NEGATIVE_INFINITY;
  for (const p of placeSolids(kind, build).parts) {
    for (const v of p.mesh.verts) {
      x0 = Math.min(x0, v[0]);
      x1 = Math.max(x1, v[0]);
      y0 = Math.min(y0, v[1]);
      y1 = Math.max(y1, v[1]);
      z1 = Math.max(z1, v[2]);
    }
  }
  return [x0, x1, y0, y1, z1];
}

const HEADING = { N: [0, 1], E: [1, 0], S: [0, -1], W: [-1, 0] } as const;

/**
 * Where a worker's work anchor goes on a site, in units, by the way the worker faces: on the
 * centre line, `near` inside the face toward the worker (as the stand-in boxes had it), at the
 * height the citizen's work drawing puts its anchor.
 */
export function workPoints(
  kind: PlaceKind,
  build: number,
): Partial<Record<"N" | "E" | "S" | "W", V>> {
  const site = placeSolids(kind, build).site;
  if (!site) return {};
  const box = SITE_BOX[site];
  const [x0, x1, y0, y1] = reachOf(kind, build);
  const out: Partial<Record<"N" | "E" | "S" | "W", V>> = {};
  for (const f of GRID) {
    const [fx, fy] = HEADING[f];
    const face = fx > 0 ? -x0 : fx < 0 ? x1 : fy > 0 ? -y0 : y1;
    const along = face + box.near;
    const pose = `${site === "heap" ? "pile" : site}-a` as Pose;
    const anchor = workPoint(pose, f);
    out[f] = [-fx * along, -fy * along, anchor ? anchor[2] : 0];
  }
  return out;
}

const projected = project;

/** A place drawn for a citizen `citizenPx` tall. */
export function placeDrawing(kind: PlaceKind, build: number, citizenPx: number): Drawing {
  const b = build % BUILDS[kind];
  const key = `${kind}/${b}@${citizenPx}`;
  const hit = drawn.get(key);
  if (hit) return hit;
  const built = placeSolids(kind, b);
  const k = unitPx(citizenPx);
  const ops: Op[] = [];
  ops.push(...solidOps(built.parts, k, inkOf(citizenPx)));
  let works: Works | undefined;
  if (built.site) {
    const w: Record<string, readonly [number, number]> = {};
    for (const [f, p] of Object.entries(workPoints(kind, b))) {
      const [x, y] = projected(p as V);
      w[f] = [x * k, y * k];
    }
    works = w;
  }
  const out = drawing(key, ops, works);
  drawn.set(key, out);
  return out;
}

const drawn = new Map<string, Drawing>();

/**
 * The shadow a place casts (art.md, section 4): each part's points moved along the light onto
 * the ground, a hull a part, in the shadow's colour at full strength, with the same ground
 * anchor as `placeDrawing`. The renderer lays it at the shadow's strength under every figure.
 */
export function placeShadow(kind: PlaceKind, build: number, citizenPx: number): Drawing {
  const b = build % BUILDS[kind];
  const key = `shadow/${kind}/${b}@${citizenPx}`;
  const hit = drawn.get(key);
  if (hit) return hit;
  const k = unitPx(citizenPx);
  const ops: Op[] = [];
  for (const p of placeSolids(kind, b).parts) {
    // The meshes' y runs north, so the light's lean north adds to it.
    const pts = p.mesh.verts.map((v): [number, number] => {
      const [sx, sy] = projected([v[0] + v[2], v[1] + NORTHWARD * v[2], 0]);
      return [sx * k, sy * k];
    });
    if (pts.length >= 3) ops.push({ k: "fill", pts: hull(pts), c: SHADOW });
  }
  const out = drawing(key, ops);
  drawn.set(key, out);
  return out;
}

/** The sim's place lists on a landing, and the kind each is drawn as. */
export const SIM_PLACES = {
  dens: "den",
  caches: "chest",
  piles: "heap",
  seams: "seam",
  shrines: "shrine",
  wrecks: "wreck",
} as const satisfies Readonly<Record<string, PlaceKind>>;
