// The C monster sheet's lookdev pages (#752), one a second, at 1920 x 1080:
// close stands, turnarounds, the blow, every frame at landing scale, shut and
// open gills, the groups the sim lays at rest, silhouettes, and death. Landing,
// deck and close scale are where a citizen stands 40, 65 and 270 px.

import { MEMBERS } from "@idlin/sim";
import {
  awakePoses,
  FACINGS,
  FAMILIES,
  type Facing,
  type Family,
  type Frame,
  groupFamilies,
  LYING_FACINGS,
  LYING_POSES,
  monsterFrame,
  OUTLINE,
  type Pose,
  pawsAndHead,
  standingHeight,
} from "./c-monster.ts";
import type { Draw } from "./draw.ts";
import type { Scene } from "./scenes.ts";

export const LANDING = 40;
export const DECK = 65;
export const CLOSE = 270;

/** The ground colour of the round-3 stills, and a lighter and darker step of it. */
export const GROUND = 0xbea27e;
const GROUND_DARK = 0xad9775;
const TEXT = 0x3b332b;

const W = 1920;
const H = 1080;

function label(d: Draw, s: string, x: number, y: number, size = 20, align = 0.5): void {
  d.text(s, x, y, { face: "roman", size, align, rgb: TEXT });
}

function title(d: Draw, s: string): void {
  d.text(s, 40, 46, { face: "roman", size: 32, rgb: TEXT });
}

function backdrop(d: Draw, rgb = GROUND): void {
  d.fill([0, 0, W, 0, W, H, 0, H], rgb);
}

/** Draws a frame with its ground anchor at (x, y). `flat` fills every part in one colour. */
export function drawFrame(d: Draw, f: Frame, x: number, y: number, flat?: number): void {
  const pts: number[] = [];
  for (const p of f.paints) {
    if (flat !== undefined && p.tag === "shadow") continue;
    pts.length = 0;
    for (let i = 0; i < p.pts.length; i += 2) {
      pts.push((p.pts[i] as number) + x, (p.pts[i + 1] as number) + y);
    }
    d.fill(pts, flat ?? p.rgb, flat !== undefined ? 1 : p.alpha);
  }
}

const frame = (family: Family, pose: Pose, facing: Facing, px: number): Frame => {
  const f = monsterFrame(family, pose, facing, px);
  if (!f) throw new Error(`no frame ${family} ${pose} ${facing}`);
  return f;
};

/** A filled polyline of width w. */
function stroke(d: Draw, pts: readonly number[], w: number, rgb: number, closed = true): void {
  const n = pts.length / 2;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const ax = pts[i * 2] as number;
    const ay = pts[i * 2 + 1] as number;
    const bx = pts[((i + 1) % n) * 2] as number;
    const by = pts[((i + 1) % n) * 2 + 1] as number;
    const l = Math.hypot(bx - ax, by - ay) || 1;
    const nx = (-(by - ay) / l) * (w / 2);
    const ny = ((bx - ax) / l) * (w / 2);
    d.fill([ax + nx, ay + ny, bx + nx, by + ny, bx - nx, by - ny, ax - nx, ay - ny], rgb);
  }
}

/** A citizen-sized outline, standing in for #751's citizen until it merges. */
const STAND_IN = [
  // helm, shoulders, body, two legs, on a 250-unit figure (x right, y up)
  [0, 250],
  [20, 244],
  [27, 222],
  [24, 202],
  [48, 192],
  [44, 140],
  [30, 112],
  [32, 58],
  [24, 0],
  [8, 0],
  [6, 100],
  [-6, 100],
  [-8, 0],
  [-24, 0],
  [-32, 58],
  [-30, 112],
  [-44, 140],
  [-48, 192],
  [-24, 202],
  [-27, 222],
  [-20, 244],
] as const;

function standIn(d: Draw, x: number, y: number, px: number, filled?: number): void {
  const k = px / 250;
  const pts = STAND_IN.flatMap(([u, h]) => [x + u * k, y - h * k]);
  if (filled !== undefined) {
    // Two convex halves are enough for a silhouette: body and legs.
    d.fill(pts, filled);
    return;
  }
  stroke(d, pts, 1, OUTLINE);
}

// The den and the rocks from the round-3 scratch page (ground.js), in its units.
const ROCK = {
  hue: [-15, 4, -18, 0, -10, -5, 2, -8, 13, -5, 17, 1, 11, 5, -3, 7],
  face: [-18, 0, -10, -5, 2, -8, 13, -5, 8, 0, 1, 1, -11, 4],
  top: [-12, 0, -7, -5, 1, -7, 8, -4, 1, -2, -3, 0],
  side: [8, 0, 13, -3, 17, 1, 11, 5, -2, 6, 3, 3],
};

function rock(d: Draw, x: number, y: number, k: number, variant: number, flat?: number): void {
  const sign = variant % 2 ? -1 : 1;
  const a = (variant % 5) * 1.9;
  const b = variant % 3;
  const lift = (pts: readonly number[]): number[] => {
    const out = [...pts];
    // The variant raises the crown points, as on the scratch page.
    for (let i = 1; i < out.length; i += 2) {
      const px = out[i - 1] as number;
      const py = out[i] as number;
      if (py < -4.5) out[i] = py - (px > 5 ? b : a);
    }
    return out.map((q, i) => (i % 2 ? y + q * k : x + q * k * sign));
  };
  d.fill(lift(ROCK.hue), flat ?? 0x8b755c);
  if (flat !== undefined) return;
  d.fill(lift(ROCK.face), 0xaf9776);
  d.fill(lift(ROCK.top), 0xc4ad88);
  d.fill(lift(ROCK.side), 0x9c8164);
}

function den(d: Draw, x: number, y: number, k: number, flat?: number): void {
  rock(d, x - 23 * k, y + 2 * k, k * 1.2, 1, flat);
  rock(d, x + 24 * k, y + 6 * k, k * 0.93, 2, flat);
  const at = (pts: readonly number[]): number[] =>
    pts.map((q, i) => (i % 2 ? y + q * k : x + q * k));
  d.fill(
    at([
      -26, 8, -26, -1, -17, -14, -9, -16, -5, -22, 12, -21, 24, -11, 30, 3, 24, 10, 13, 14, -11, 14,
    ]),
    flat ?? 0x76604b,
  );
  if (flat !== undefined) return;
  d.fill(
    at([
      -27, 3, -17, -13, -9, -16, -5, -22, 12, -21, 24, -11, 27, -1, 12, -3, 5, -8, -10, -5, -15, 7,
    ]),
    0xb09c79,
  );
  d.fill(at([-15, 9, -9, -4, 1, -8, 12, -6, 19, 5, 16, 10, 7, 13, -8, 11]), 0x3d3b34);
  d.fill(at([-26, 7, -12, 10, 2, 12, 19, 8, 26, 6, 24, 11, 12, 15, -12, 15]), 0x958366);
}

const NAMES: Readonly<Record<Family, string>> = {
  fodder: "fodder",
  hunter: "hunter (pack)",
  brute: "brute",
  elite: "elite",
};

// ---------------------------------------------------------------------------
// Pages

type Page = (d: Draw) => void;

/** 1. Each family's stand in E, SE and NW at close scale. */
function closeStands(families: readonly Family[]): Page {
  return (d) => {
    backdrop(d);
    title(d, `Close scale (citizen ${CLOSE} px): stand in E, SE and NW`);
    const rows = families.length;
    families.forEach((fam, r) => {
      const y = rows === 1 ? 760 : 470 + r * 470;
      (["E", "SE", "NW"] as const).forEach((facing, i) => {
        const f = frame(fam, "stand", facing, CLOSE);
        const x = 330 + i * 630 - (f.box[0] + f.box[2]) / 2;
        drawFrame(d, f, x, y);
        label(
          d,
          `${NAMES[fam]} stand ${facing}, ${Math.round((standingHeight(fam) * CLOSE) / 250)} px to the top of the back`,
          x + (f.box[0] + f.box[2]) / 2,
          y + f.box[3] + 26,
        );
      });
    });
    if (families.includes("elite")) standIn(d, 1840, 470, CLOSE);
  };
}

/** 2. Stand in eight facings, every family, at deck scale. */
const turnaroundDeck: Page = (d) => {
  backdrop(d);
  title(d, `Turnarounds at deck scale (citizen ${DECK} px): stand in eight facings`);
  FAMILIES.forEach((fam, r) => {
    const y = 230 + r * 230;
    label(d, NAMES[fam], 120, y - 50, 20);
    standIn(d, 120, y + 30, DECK);
    FACINGS.forEach((facing, i) => {
      const f = frame(fam, "stand", facing, DECK);
      const x = 330 + i * 200;
      drawFrame(d, f, x, y);
      if (r === 0) label(d, facing, x, 120, 20);
    });
  });
};

/** 2. Stand at close scale, for one family: four facings a row, two rows a page. */
function turnaroundClose(fam: Family, facings: readonly Facing[], perRow: number): Page {
  return (d) => {
    backdrop(d);
    title(d, `${NAMES[fam]} turnaround at close scale: stand in ${facings.join(", ")}`);
    const step = 1840 / perRow;
    facings.forEach((facing, i) => {
      const f = frame(fam, "stand", facing, CLOSE);
      const col = i % perRow;
      const row = Math.floor(i / perRow);
      const x = 40 + step * (col + 0.5) - (f.box[0] + f.box[2]) / 2;
      const y = 470 + row * 470;
      drawFrame(d, f, x, y);
      label(d, facing, x + (f.box[0] + f.box[2]) / 2, y + f.box[3] + 30, 24);
    });
  };
}

/** 3. Wind-up, contact and hit at close scale in E and SE, with the bite anchor marked. */
function blowClose(fam: Family, facings: readonly Facing[]): Page {
  return (d) => {
    backdrop(d);
    title(
      d,
      `${NAMES[fam]}, the blow at close scale: wind-up, contact, hit in ${facings.join(" and ")}`,
    );
    facings.forEach((facing, r) => {
      const y = facings.length > 1 ? 450 + r * 460 : 800;
      // Laid side by side by their widths, so a long tail can't cross the next frame.
      const frames = (["windup", "contact", "hit"] as const).map((pose) => ({
        pose,
        f: frame(fam, pose, facing, CLOSE),
      }));
      const gap = 40;
      const total = frames.reduce((s, { f }) => s + f.box[2] - f.box[0], 0) + gap * 2;
      let left = Math.max(20, (1920 - total) / 2);
      frames.forEach(({ pose, f }) => {
        const x = left - f.box[0];
        left += f.box[2] - f.box[0] + gap;
        drawFrame(d, f, x, y);
        if (f.bite) {
          // The bite anchor, as a pale cross.
          const [bx, by] = f.bite;
          stroke(d, [x + bx - 14, y + by, x + bx + 14, y + by], 3, MARK, false);
          stroke(d, [x + bx, y + by - 14, x + bx, y + by + 14], 3, MARK, false);
        }
        label(
          d,
          `${pose} ${facing}${f.bite ? ", cross on the bite anchor" : ""}`,
          x + (f.box[0] + f.box[2]) / 2,
          y + f.box[3] + 26,
        );
      });
    });
  };
}

const MARK = 0xf7f0dc;

/** 3. Wind-up, contact and hit in eight facings at deck scale. */
function blowDeck(families: readonly Family[]): Page {
  return (d) => {
    backdrop(d);
    title(d, `The blow at deck scale (citizen ${DECK} px): wind-up, contact, hit in eight facings`);
    // A rear stands much taller than the contact and the hit, so its row gets more room.
    const step = { windup: 185, contact: 125, hit: 130 } as const;
    let r = 0;
    let y = 60;
    for (const fam of families) {
      for (const pose of ["windup", "contact", "hit"] as const) {
        y += step[pose];
        label(d, `${NAMES[fam]} ${pose}`, 130, y - 10, 20);
        FACINGS.forEach((facing, i) => {
          const f = frame(fam, pose, facing, DECK);
          const x = 340 + i * 200;
          drawFrame(d, f, x, y);
          if (r === 0) label(d, facing, x, 92, 20);
        });
        r++;
      }
    }
  };
}

/** 4. Every frame at landing scale at 1:1, with a 40 px citizen beside each row. */
function landingAll(fam: Family): Page {
  return (d) => {
    backdrop(d);
    title(d, `${NAMES[fam]} at landing scale, 1:1 (citizen ${LANDING} px): every frame`);
    const row = 96;
    // The brute's and elite's rear stands twice a citizen's height, so its row and the
    // ones under it move down to keep its head off the walk above.
    const poses = awakePoses(fam);
    const rear = fam === "brute" || fam === "elite" ? poses.indexOf("windup") : poses.length;
    poses.forEach((pose, r) => {
      const y = 190 + r * row + (r >= rear ? 22 : 0);
      standIn(d, 70, y, LANDING);
      label(d, pose, 110, y - 10, 20, 0);
      FACINGS.forEach((facing, i) => {
        drawFrame(d, frame(fam, pose, facing, LANDING), 300 + i * 92, y);
      });
    });
    LYING_POSES.forEach((pose, r) => {
      const y = 190 + r * row;
      standIn(d, 1090, y, LANDING);
      label(d, pose, 1120, y - 10, 20, 0);
      LYING_FACINGS.forEach((facing, i) => {
        drawFrame(d, frame(fam, pose, facing, LANDING), 1290 + i * 100, y);
      });
    });
    FACINGS.forEach((facing, i) => {
      label(d, facing, 300 + i * 92, 112, 20);
    });
    LYING_FACINGS.forEach((facing, i) => {
      label(d, facing, 1290 + i * 100, 112, 20);
    });
    if (fam === "elite") {
      // The elite's four rest frames apart, for the capture's four-times crop.
      label(d, "rest, NE SE / SW NW, for the 4x crop", 1500, 740, 20, 0);
      LYING_FACINGS.forEach((facing, i) => {
        drawFrame(
          d,
          frame("elite", "rest", facing, LANDING),
          1560 + (i % 2) * 120,
          830 + Math.floor(i / 2) * 90,
        );
      });
    }
  };
}

/** 5. Each family lying at rest beside the same family standing, at landing and deck scale. */
const shutOpen: Page = (d) => {
  backdrop(d);
  title(d, "Gill covers shut at rest and open awake, at landing and deck scale");
  FAMILIES.forEach((fam, r) => {
    const y = 240 + r * 220;
    label(d, NAMES[fam], 110, y - 20, 20);
    let x = 260;
    for (const px of [LANDING, DECK]) {
      const step = px === LANDING ? 150 : 250;
      if (r === 0) label(d, px === LANDING ? "landing" : "deck", x + step * 1.5, 96, 20);
      for (const [pose, facing] of [
        ["rest", "SE"],
        ["stand", "SE"],
        ["rest", "NW"],
        ["stand", "NW"],
      ] as const) {
        drawFrame(d, frame(fam, pose, facing, px), x, y);
        if (r === 0) label(d, `${pose} ${facing}`, x, 130, 20);
        x += step;
      }
      x += 60;
    }
  });
};

/** One body of a group: family, drawing, facing and offset in tiles of 40 px. */
interface Body {
  readonly fam: Family;
  readonly pose: Pose;
  readonly facing: Facing;
  readonly dx: number;
  readonly dy: number;
}

const REST: readonly [Pose, Facing][] = [
  ["rest", "SE"],
  ["rest-up", "SW"],
  ["rest-low", "NE"],
  ["rest", "NW"],
  ["rest-up", "NE"],
  ["rest-low", "SW"],
  ["rest", "SW"],
  ["rest-up", "NW"],
  ["rest-low", "SE"],
  ["rest", "NE"],
  ["rest-up", "SE"],
  ["rest-low", "NW"],
];

/** The five groups the sim lays (`MEMBERS`), at rest, with no drawing used twice in a group. */
export function groupBodies(kind: keyof typeof MEMBERS): Body[] {
  const fams = groupFamilies(kind);
  const used = new Map<Family, number>();
  const spots: Record<string, readonly (readonly [number, number])[]> = {
    // A hunter beside a heap of ten fodder, overlapped by a third to a half.
    swarm: [
      [-1.2, -0.3],
      [0, 0],
      [0.42, 0.06],
      [0.84, -0.06],
      [0.2, 0.38],
      [0.64, 0.42],
      [1.06, 0.3],
      [0.1, -0.36],
      [0.54, -0.4],
      [0.98, -0.44],
      [1.3, 0.02],
    ],
    pack: [
      [0, 0],
      [-1.5, 0.7],
      [1.4, 0.9],
      [-0.2, 1.5],
    ],
    brutes: [
      [0, 0],
      [-1.9, 0.9],
      [1.8, 1.0],
    ],
    guard: [
      [0, 0],
      [1.6, -0.5],
      [-1.6, -0.4],
      [0.2, -1.3],
    ],
    elite: [[0, 0]],
  };
  return fams.map((fam, i) => {
    const n = used.get(fam) ?? 0;
    used.set(fam, n + 1);
    // Steps of 5 through the 12 rest drawings visit each once before any repeats.
    const start = FAMILIES.indexOf(fam) * 3;
    const [pose, facing] = REST[(start + n * 5) % REST.length] as [Pose, Facing];
    const [dx, dy] = (spots[kind]?.[i] ?? [0, 0]) as readonly [number, number];
    return { fam, pose, facing, dx, dy };
  });
}

/** A group's make-up in words: "hunter, 10 fodder". */
function groupLabel(kind: keyof typeof MEMBERS): string {
  const counts = new Map<Family, number>();
  for (const f of groupFamilies(kind)) counts.set(f, (counts.get(f) ?? 0) + 1);
  return [...counts].map(([f, n]) => (n === 1 ? f : `${n} ${f}`)).join(", ");
}

/** 6. The groups at rest, at landing and deck scale, beside a den and two rocks. */
const groupsPage: Page = (d) => {
  backdrop(d);
  title(d, "The five groups the sim lays, at rest: landing scale above, deck scale below");
  const kinds = Object.keys(MEMBERS) as (keyof typeof MEMBERS)[];
  for (const [row, px] of [
    [0, LANDING],
    [1, DECK],
  ] as const) {
    const tile = px === LANDING ? 44 : 64;
    // Five groups fit one row at landing scale. At deck scale they take two, so
    // no group runs into the next.
    const at: readonly (readonly [number, number])[] =
      row === 0
        ? [
            [180, 300],
            [520, 300],
            [860, 300],
            [1200, 300],
            [1500, 300],
          ]
        : [
            [220, 630],
            [700, 630],
            [1200, 630],
            [500, 900],
            [1060, 900],
          ];
    kinds.forEach((kind, i) => {
      const [x0, y0] = at[i] as readonly [number, number];
      const bodies = groupBodies(kind)
        .map((b) => ({
          ...b,
          sx: x0 + b.dx * tile * 1.3 + b.dy * tile * 0.18,
          sy: y0 - b.dy * tile * 0.47,
        }))
        .sort((a, b) => a.sy - b.sy);
      for (const b of bodies) drawFrame(d, frame(b.fam, b.pose, b.facing, px), b.sx, b.sy);
      const below = row === 0 ? 70 : i < 3 ? 90 : 120;
      label(d, `${kind}: ${groupLabel(kind)}`, x0 + tile * 0.4, y0 + below, 20);
    });
    const k = px / 40;
    if (row === 0) {
      den(d, 1760, 180, k * 2.2);
      rock(d, 1650, 150, k * 1.4, 3);
      rock(d, 1840, 260, k * 1.2, 4);
    } else {
      den(d, 1660, 700, k * 2.2);
      rock(d, 1480, 900, k * 1.4, 3);
      rock(d, 1820, 900, k * 1.2, 4);
    }
  }
};

/** The citizen size at which a family's stand in a facing is 12 px tall. */
function px12(fam: Family, facing: Facing): number {
  const f0 = frame(fam, "stand", facing, LANDING);
  return Math.round((LANDING * 12) / (f0.box[3] - f0.box[1] - 4)) || LANDING;
}

/** The 12 px row's drawings: each family's stand E and SE, and its curled rest at the SE size. */
const TWELVE: readonly { fam: Family; pose: Pose; facing: Facing }[] = FAMILIES.flatMap((fam) => [
  { fam, pose: "stand" as Pose, facing: "E" as Facing },
  { fam, pose: "stand" as Pose, facing: "SE" as Facing },
  { fam, pose: "rest" as Pose, facing: "SE" as Facing },
]);

/** The unlabelled row's order: a fixed shuffle of `TWELVE`. Its key is on the last page. */
export const BLIND = [3, 8, 0, 11, 6, 1, 9, 4, 2, 10, 7, 5] as const;

function twelve(d: Draw, i: number, x: number, y: number): void {
  const t = TWELVE[i];
  if (!t) return;
  const px = px12(t.fam, t.pose === "stand" ? t.facing : "SE");
  drawFrame(d, frame(t.fam, t.pose, t.facing, px), x, y, OUTLINE);
}

/** 7. Silhouettes in flat dark: landing scale, 12 px tall with labels, and 12 px tall unlabelled. */
const silhouettes: Page = (d) => {
  backdrop(d);
  title(d, "Silhouettes in one flat colour: landing scale, 12 px tall, and 12 px tall unlabelled");
  const dark = OUTLINE;
  // Landing scale: each family's stand E and SE.
  let y = 300;
  let x = 200;
  label(d, "landing scale", 100, y - 80, 20, 0);
  for (const fam of FAMILIES)
    for (const facing of ["E", "SE"] as const) {
      drawFrame(d, frame(fam, "stand", facing, LANDING), x, y, dark);
      label(d, `${fam} ${facing}`, x, y + 40, 20);
      x += 150;
    }
  const props = (x0: number, y0: number, small: boolean): void => {
    // A citizen, a rock and a den in the same colour.
    standIn(d, x0 + 20, y0, small ? 12 : LANDING, dark);
    label(d, "citizen stand-in", x0 + 20, y0 + 40, 20);
    rock(d, x0 + 150, y0, small ? 0.6 : 2, 3, dark);
    label(d, "rock", x0 + 150, y0 + 40, 20);
    den(d, x0 + 280, y0, small ? 0.5 : 1.6, dark);
    label(d, "den", x0 + 280, y0 + 40, 20);
  };
  props(x, y, false);
  // 12 px tall, labelled: stand E, stand SE and the curled rest SE for each family.
  y = 600;
  label(d, "12 px tall: stand E, stand SE, rest SE", 100, y - 80, 20, 0);
  TWELVE.forEach((t, i) => {
    const xi = 160 + i * 110;
    twelve(d, i, xi, y);
    label(d, t.fam, xi, y + 34, 18);
    label(d, t.pose === "rest" ? "rest SE" : t.facing, xi, y + 56, 18);
  });
  props(1500, y, true);
  // The same twelve unlabelled, in a fixed shuffled order, numbered for the key.
  y = 880;
  label(d, "12 px tall, unlabelled (key on the last page)", 100, y - 80, 20, 0);
  BLIND.forEach((i, n) => {
    const xi = 160 + n * 110;
    twelve(d, i, xi, y);
    label(d, `${n + 1}`, xi, y + 34, 18);
  });
};

/**
 * 25 and 26. Two families side by side: stand, stalk where the family has it, and a walk
 * drawing, in E, SE, S and NW, in colour and flat dark, at deck scale above and landing below.
 */
function compare(pair: readonly [Family, Family]): Page {
  return (d) => {
    backdrop(d);
    const cap = NAMES[pair[0]].charAt(0).toUpperCase() + NAMES[pair[0]].slice(1);
    title(d, `${cap} beside ${NAMES[pair[1]]}: stand, stalk and walk, colour and flat`);
    const rows: { fam: Family; pose: Pose }[] = [];
    for (const pose of ["stand", "stalk", "walk1"] as const)
      for (const fam of pair) if (awakePoses(fam).includes(pose)) rows.push({ fam, pose });
    const facings = ["E", "SE", "S", "NW"] as const;
    facings.forEach((facing, i) => {
      label(d, facing, 430 + i * 400, 110, 22);
      label(d, "colour", 330 + i * 400, 136, 18);
      label(d, "flat", 530 + i * 400, 136, 18);
    });
    for (const [px, top, step, name] of [
      [DECK, 250, 100, `deck scale (citizen ${DECK} px)`],
      [LANDING, 790, 60, `landing scale (citizen ${LANDING} px)`],
    ] as const) {
      label(d, name, 40, top - 70, 20, 0);
      rows.forEach(({ fam, pose }, r) => {
        const y = top + r * step;
        label(d, `${fam} ${pose}`, 40, y - 6, 18, 0);
        facings.forEach((facing, i) => {
          const f = frame(fam, pose, facing, px);
          drawFrame(d, f, 330 + i * 400, y);
          drawFrame(d, f, 530 + i * 400, y, OUTLINE);
        });
      });
    }
  };
}

/** 27. The fodder's stand, walk and wind-up in E and SE at landing scale, and the key to page 21. */
const fodderLanding: Page = (d) => {
  backdrop(d);
  title(d, `Fodder at landing scale (citizen ${LANDING} px), for the crop at four times`);
  const shown = [
    ["stand", "E"],
    ["walk0", "E"],
    ["windup", "E"],
    ["stand", "SE"],
    ["walk0", "SE"],
    ["windup", "SE"],
  ] as const;
  shown.forEach(([pose, facing], i) => {
    const x = 100 + i * 70;
    drawFrame(d, frame("fodder", pose, facing, LANDING), x, 220);
    label(d, `${pose} ${facing}`, x, 262, 14);
  });
  label(d, "Key to the unlabelled 12 px row on page 21", 40, 400, 22, 0);
  BLIND.forEach((i, n) => {
    const t = TWELVE[i];
    if (!t) return;
    const what = t.pose === "rest" ? "rest SE" : `stand ${t.facing}`;
    label(d, `${n + 1}: ${t.fam} ${what}`, 60 + Math.floor(n / 6) * 420, 450 + (n % 6) * 34, 20, 0);
  });
};

/** 8. Lying drawings in four facings at deck scale, two poses a page. */
function lyingDeck(poses: readonly Pose[]): Page {
  return (d) => {
    backdrop(d);
    title(d, `${poses.join(" and ")} in four facings at deck scale (citizen ${DECK} px)`);
    FAMILIES.forEach((fam, r) => {
      const y = 260 + r * 220;
      label(d, NAMES[fam], 70, y - 10, 20, 0);
      poses.forEach((pose, p) => {
        LYING_FACINGS.forEach((facing, i) => {
          const x = 330 + p * 820 + i * 200;
          drawFrame(d, frame(fam, pose, facing, DECK), x, y);
          if (r === 0) label(d, `${pose} ${facing}`, x, 110, 20);
        });
      });
    });
  };
}

/** 8. Rest, rest with the head up, fall and dead, in four facings at landing scale. */
const lyingLanding: Page = (d) => {
  backdrop(d);
  title(
    d,
    `Rest, rest with the head up, fall and dead in four facings at landing scale (citizen ${LANDING} px)`,
  );
  const poses = ["rest", "rest-up", "fall", "dead"] as const;
  FAMILIES.forEach((fam, r) => {
    const y = 240 + r * 200;
    label(d, NAMES[fam], 60, y - 8, 20, 0);
    standIn(d, 220, y, LANDING);
    poses.forEach((pose, p) => {
      LYING_FACINGS.forEach((facing, i) => {
        const x = 330 + p * 400 + i * 95;
        drawFrame(d, frame(fam, pose, facing, LANDING), x, y);
        if (r === 0) label(d, facing, x, 128, 20);
      });
      if (r === 0) label(d, pose, 330 + p * 400 + 1.5 * 95, 96, 20);
    });
  });
};

/** Half close scale: a citizen 135 px tall. */
export const HALF = 135;

/**
 * 28 and 29. One pose in all eight facings for the four families at half close scale, laid
 * left to right by each frame's width and wrapped onto a new row where the page runs out.
 */
function eightHalf(pose: "stand" | "hit"): Page {
  return (d) => {
    backdrop(d);
    title(d, `${pose} in eight facings at half close scale (citizen ${HALF} px)`);
    const gap = 14;
    const x0 = 140;
    type It = { fam: Family; facing: Facing; f: Frame };
    const rows: It[][] = [];
    for (const fam of FAMILIES) {
      let used = W;
      for (const facing of FACINGS) {
        const f = frame(fam, pose, facing, HALF);
        const w = f.box[2] - f.box[0];
        if (used + w > W - 10) {
          rows.push([]);
          used = x0;
        }
        (rows[rows.length - 1] as It[]).push({ fam, facing, f });
        used += w + gap;
      }
    }
    // The rows' heights, and the room left spread between them under each row's labels.
    const heights = rows.map(
      (row) =>
        Math.max(...row.map((it) => it.f.box[3])) - Math.min(...row.map((it) => it.f.box[1])),
    );
    const spare = (H - 70 - heights.reduce((s, h) => s + h, 0)) / rows.length;
    let y = 66;
    rows.forEach((row, r) => {
      const top = Math.min(...row.map((it) => it.f.box[1]));
      const bottom = Math.max(...row.map((it) => it.f.box[3]));
      const base = y - top;
      const first = row[0] as It;
      if (r === 0 || (rows[r - 1] as It[])[0]?.fam !== first.fam)
        label(d, NAMES[first.fam], 16, y + 24, 20, 0);
      let left = x0;
      for (const { facing, f } of row) {
        const x = left - f.box[0];
        drawFrame(d, f, x, base);
        label(
          d,
          facing,
          x + (f.box[0] + f.box[2]) / 2,
          base + bottom + Math.min(18, spare - 2),
          16,
        );
        left += f.box[2] - f.box[0] + gap;
      }
      y += (heights[r] as number) + spare;
    });
  };
}

/** Where a frame's head lies, pixels from the anchor: x0, y0, x1, y1. */
function headBox(fam: Family, pose: Pose, facing: Facing, px: number): number[] {
  const { head } = pawsAndHead(fam, pose, facing, px);
  const xs = head.map((p) => p[0]);
  const ys = head.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/**
 * 30. At close scale: the lower jaw of the elite and the hunter in SE, S and SW, each in a
 * window round the head, and the brute's and the elite's wind-up in E and W.
 */
const jawsAndRears: Page = (d) => {
  backdrop(d);
  const windows: number[][] = [];
  const jaws = (["elite", "hunter"] as const).flatMap((fam) =>
    (["SE", "S", "SW"] as const).map((facing) => ({ fam, facing })),
  );
  const ww = 290;
  const wh = 230;
  jaws.forEach(({ fam, facing }, i) => {
    const f = frame(fam, "stand", facing, CLOSE);
    const [hx0, hy0, hx1, hy1] = headBox(fam, "stand", facing, CLOSE) as [
      number,
      number,
      number,
      number,
    ];
    const wx = 30 + i * (ww + 20);
    const wy = 80;
    drawFrame(d, f, wx + ww / 2 - (hx0 + hx1) / 2, wy + wh / 2 - (hy0 + hy1) / 2);
    windows.push([wx, wy, wx + ww, wy + wh]);
  });
  const rears = (["brute", "elite"] as const).flatMap((fam) =>
    (["E", "W"] as const).map((facing) => ({
      fam,
      facing,
      f: frame(fam, "windup", facing, CLOSE),
    })),
  );
  const top = 360;
  rears.forEach(({ f }, i) => {
    const wx = 40 + i * 470;
    const x = wx + 220 - (f.box[0] + f.box[2]) / 2;
    const y = top + 10 - f.box[1];
    drawFrame(d, f, x, y);
    windows.push([wx, top, wx + 440, 1040]);
  });
  // Ground over everything outside the windows, so a frame shows only inside its own.
  const cover = (x0: number, y0: number, x1: number, y1: number): void => {
    if (x1 > x0 && y1 > y0) d.fill([x0, y0, x1, y0, x1, y1, x0, y1], GROUND);
  };
  cover(0, 0, W, 80);
  cover(0, 80 + wh, W, top);
  cover(0, 1040, W, H);
  for (const band of [windows.slice(0, 6), windows.slice(6)]) {
    const y0 = (band[0] as number[])[1] as number;
    const y1 = (band[0] as number[])[3] as number;
    let x = 0;
    for (const [wx0, , wx1] of band as [number, number, number, number][]) {
      cover(x, y0, wx0, y1);
      x = wx1;
    }
    cover(x, y0, W, y1);
  }
  title(
    d,
    `Close scale (citizen ${CLOSE} px): lower jaws in SE, S and SW, and the wind-up in E and W`,
  );
  jaws.forEach(({ fam, facing }, i) => {
    label(d, `${NAMES[fam]} stand ${facing}`, 30 + i * (ww + 20) + ww / 2, 80 + wh + 24, 18);
  });
  rears.forEach(({ fam, facing }, i) => {
    label(d, `${NAMES[fam]} wind-up ${facing}`, 40 + i * 470 + 220, 1062, 18);
  });
};

export const PAGES: readonly Page[] = [
  closeStands(["elite", "brute"]),
  closeStands(["hunter", "fodder"]),
  turnaroundDeck,
  turnaroundClose("elite", ["N", "NE", "E", "SE"], 2),
  turnaroundClose("elite", ["S", "SW", "W", "NW"], 2),
  turnaroundClose("hunter", FACINGS, 4),
  blowClose("elite", ["E"]),
  blowClose("elite", ["SE"]),
  blowClose("brute", ["E"]),
  blowClose("brute", ["SE"]),
  blowClose("hunter", ["E", "SE"]),
  blowClose("fodder", ["E", "SE"]),
  blowDeck(["fodder", "hunter"]),
  blowDeck(["brute", "elite"]),
  landingAll("fodder"),
  landingAll("hunter"),
  landingAll("brute"),
  landingAll("elite"),
  shutOpen,
  groupsPage,
  silhouettes,
  lyingDeck(["rest", "rest-up"]),
  lyingDeck(["fall", "dead"]),
  lyingLanding,
  compare(["brute", "elite"]),
  compare(["fodder", "hunter"]),
  fodderLanding,
  eightHalf("stand"),
  eightHalf("hit"),
  jawsAndRears,
];

/** The sheet as a lookdev scene: page n is drawn from n to n + 1 seconds in. */
export function cMonstersScene(): Scene {
  return {
    duration: PAGES.length,
    paper: { pale: 0 },
    draw(d: Draw, t: number): void {
      const page = PAGES[Math.min(PAGES.length - 1, Math.max(0, Math.floor(t)))];
      page?.(d);
      d.text(`${Math.floor(t) + 1} / ${PAGES.length}`, 1880, 46, {
        face: "roman",
        size: 20,
        align: 1,
        rgb: TEXT,
      });
    },
  };
}

export { GROUND_DARK };
