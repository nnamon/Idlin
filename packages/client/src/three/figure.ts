// The lit citizen (#947): an armoured adult five heads tall, built over the rig for one dress,
// pose and facing. One large cloth shape carries the first dye: the surcoat over the chest and
// back and down to mid-thigh in four panels, split at the front, back and sides so the legs
// show, and in mail and plate a cloak from the shoulders. The second dye is the belt, the hems,
// the bandana or plume and the shield's face. Armour is rigid pieces that lap the joints: a plate
// or cop over every elbow and knee in plate, pauldrons as shells over the shoulders, a greave on
// the shin. The weapon is in the hand at the #932 sizes, its business end in the rarity's colour.

import * as THREE from "three";
import type { Load } from "../citizen/figure.ts";
import {
  type Dress,
  DYE_TONES,
  type Gear,
  GRADE_TONES,
  HAIR_TONES,
  type Look,
} from "../citizen/look.ts";
import {
  BAR_LONG,
  type Facing,
  HAFT_LONG,
  MAUL_HEAD,
  PICK_HALF,
  type Pose,
  WEAPON_LONG,
} from "../citizen/pose.ts";
import {
  add,
  type Basis,
  cross,
  dot,
  len,
  lerp,
  mul,
  norm,
  sub,
  type V,
  at as within,
} from "../citizen/vec.ts";
import { type Rig, rigOf } from "./rig.ts";
import { type Ring, Solids, superellipse } from "./shape.ts";

/** The model's units to a citizen's height. */
export const TALL = 250;

const C = (hex: string): THREE.Color => new THREE.Color(hex);
const mix = (a: string, b: string, k: number): THREE.Color => C(a).lerp(C(b), k);

/** The figure's materials, besides the dyes. */
const PAL = {
  steel: C("#7f95a5"),
  steelDark: C("#56697a"),
  mail: C("#59636b"),
  leather: C("#6e4a30"),
  padded: C("#8a6a48"),
  boot: C("#3f2d22"),
  hose: C("#4a4038"),
  skin: C("#dc9c74"),
  eye: C("#20161a"),
  slit: C("#121216"),
  brass: C("#c4923a"),
  wood: C("#76522e"),
  grip: C("#3a2618"),
  canvas: C("#8c7c5a"),
  string: C("#d8ccb0"),
  fletch: C("#d6cdb8"),
};

/** How much a dye gives off besides the light it takes, so it holds in shade (see citizen.ts). */
export const DYE_GLOW = 0.32;

interface Dyes {
  readonly first: THREE.Color;
  readonly firstDark: THREE.Color;
  readonly second: THREE.Color;
}

/** The two dyes, lifted: the lightest saturated things on the ground. */
function dyesOf(look: Look): Dyes {
  const a = DYE_TONES[look.first];
  const b = DYE_TONES[look.second];
  return {
    first: mix(a[1], a[2], 0.2),
    firstDark: mix(a[0], a[1], 0.55),
    second: mix(b[1], b[2], 0.25),
  };
}

/** A look's first and second dyes as the figure wears them. */
export function dyesFor(look: Look): readonly [THREE.Color, THREE.Color] {
  const d = dyesOf(look);
  return [d.first, d.second];
}

const frame = (o: V, x: V, y: V, z: V): Basis => ({ o, x, y, z });

/** A frame at `o` with z along `z0` and y toward `hint`. */
function frameZ(o: V, z0: V, hint: V): Basis {
  const z = norm(z0);
  let y = sub(hint, mul(z, dot(hint, z)));
  if (len(y) < 1e-4) y = Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0];
  y = norm(sub(y, mul(z, dot(y, z))));
  return frame(o, cross(y, z), y, z);
}

// ---------------------------------------------------------------------------
// The body.

/**
 * A rigid plate round a limb from `k0` to `k1` of the way from a to b, its radius going from r0
 * to r1, with a rolled rim at each end a shade darker, so it reads as a shell over the limb.
 */
function plate(
  s: Solids,
  a: V,
  b: V,
  k0: number,
  k1: number,
  r0: number,
  r1: number,
  hint: V,
  colour = PAL.steel,
  back = 0,
): void {
  const p0 = lerp(a, b, k0);
  const p1 = lerp(a, b, k1);
  s.rod(
    p0,
    p1,
    [
      [0, r0],
      [0.5, (r0 + r1) / 2 + 0.6],
      [1, r1],
    ],
    colour,
    { hint, p: 2.3, back },
  );
  const d = sub(p1, p0);
  const rim = Math.min(3, len(d) * 0.12) / len(d);
  for (const [k, rr] of [
    [0, r0],
    [1 - rim, r1],
  ] as const)
    s.rod(
      add(p0, mul(d, k)),
      add(p0, mul(d, k + rim)),
      [
        [0, rr + 0.9],
        [1, rr + 0.9],
      ],
      PAL.steelDark,
      { hint, p: 2.3 },
    );
}

function legs(s: Solids, r: Rig, gear: Gear): void {
  const coat = gear.coat;
  const hose = coat === 2 ? PAL.mail : coat >= 1 ? PAL.leather : PAL.hose;
  for (const side of r.sides) {
    const { hip, knee, ankle, foot } = side;
    const fwd = foot.y;
    // The thigh, full at the top with the front of it rounder, narrowing to the knee.
    s.rod(
      hip,
      knee,
      [
        [-0.1, 12.5],
        [0.3, 12],
        [0.75, 9.8],
        [1.04, 8.2],
      ],
      coat === 3 ? PAL.mail : hose,
      { hint: fwd, back: 1.5 },
    );
    // The shin with the calf behind it.
    s.rod(
      knee,
      ankle,
      [
        [0, 8.2],
        [0.3, 9.4],
        [0.7, 7],
        [1, 5.8],
      ],
      coat >= 2 ? PAL.mail : PAL.hose,
      { hint: fwd, back: -1.8 },
    );
    if (coat === 3) {
      // A cuisse down the thigh, a greave on the shin and a poleyn over the knee with a wing
      // to the outside.
      plate(s, hip, knee, 0.12, 0.84, 13, 10.4, fwd, PAL.steel, 1.4);
      plate(s, knee, ankle, 0.1, 0.96, 10, 7.8, fwd, PAL.steel, -1.2);
      const shinUp = norm(sub(knee, ankle));
      s.blob(frameZ(add(knee, mul(fwd, 6.5)), fwd, shinUp), [9, 10, 3.6], PAL.steel);
      const outside = norm(cross(shinUp, fwd));
      const sideOut = dot(outside, sub(knee, r.pelvis.o)) >= 0 ? outside : mul(outside, -1);
      s.blob(
        frameZ(add(add(knee, mul(sideOut, 7)), mul(fwd, 2)), sideOut, shinUp),
        [6, 7.5, 2.6],
        PAL.steelDark,
      );
    } else {
      // A boot to mid-shin.
      s.rod(
        lerp(knee, ankle, 0.42),
        lerp(knee, ankle, 1.02),
        [
          [0, 9.6],
          [0.25, 9.8],
          [1, 7.8],
        ],
        PAL.boot,
        { hint: fwd, back: -1 },
      );
    }
    // The foot, along its own length from heel to toe; z × x = y, so the frame runs along it.
    const f = frame(ankle, foot.z, foot.x, foot.y);
    s.lathe(
      f,
      [
        [-14, 5, 6, -7],
        [-10, 8, 7.5, -5],
        [0, 9, 8, -4],
        [10, 6.5, 8.2, -6.5],
        [20, 4.6, 7.4, -8],
        [27, 2.6, 5.2, -9.4],
      ],
      coat === 3 ? PAL.steel : PAL.boot,
      { n: 12 },
    );
  }
}

function torso(s: Solids, r: Rig, gear: Gear, d: Dyes): void {
  const coat = gear.coat;
  const hose =
    coat === 2 ? PAL.mail : coat === 3 ? PAL.steelDark : coat === 1 ? PAL.leather : PAL.hose;
  // The hips under the surcoat.
  s.lathe(
    r.pelvis,
    [
      [-12, 10, 8],
      [-5, 19, 12],
      [6, 21, 13],
      [18, 19.5, 12.5],
      [28, 18, 12],
    ],
    hose,
    { p: 2.2 },
  );
  // The chest in the surcoat: broad at the ribs, tapering to the belt.
  s.lathe(
    r.chest,
    [
      [-6, 18.5, 12.5],
      [6, 20, 13.5, 0, 0.5],
      [20, 23.5, 15, 0, 1.5],
      [34, 25, 15.2, 0, 1],
      [43, 22.5, 13.5],
      [49, 15, 10.5, 0, -0.5],
      [52, 9, 8, 0, -0.5],
    ],
    d.first,
    { p: 2.4, glow: DYE_GLOW, n: 16 },
  );
  // The belt and its buckle.
  s.lathe(
    r.chest,
    [
      [-5, 19.6, 13.7],
      [2.5, 20.6, 14.5],
    ],
    d.second,
    { p: 2.4, glow: DYE_GLOW, n: 16 },
  );
  s.blob(
    frame(within(r.chest, [0, 14.6, -1.2]), r.chest.x, r.chest.y, r.chest.z),
    [4.5, 1.6, 4],
    PAL.brass,
  );

  // The surcoat's four panels, from the belt to mid-thigh, each hung along its thigh: split
  // at the front and back, so the legs show through as they stride, and open at the sides.
  for (const [i, side] of r.sides.entries()) {
    const sx = i === 0 ? -1 : 1;
    const thigh = norm(sub(side.knee, side.hip));
    for (const face of [1, -1] as const) {
      const out0 = mul(r.pelvis.y, face);
      const out = norm(sub(out0, mul(thigh, dot(out0, thigh))));
      const top = within(r.pelvis, [sx * 9, face * 12.5, 22]);
      const hipAt = within(r.pelvis, [sx * 10.5, face * 14.5, 0]);
      const hem = add(add(lerp(side.hip, side.knee, 0.62), mul(out, 12)), mul(r.pelvis.x, sx * -1));
      // Cloth trails a little behind the movement.
      const trail = mul(r.trail, 6);
      const path: V[] = [top, hipAt, add(lerp(hipAt, hem, 0.5), mul(trail, 0.3)), add(hem, trail)];
      const widths = [9.5, 10.5, 11, 11.5];
      const rings: Ring[] = path.map((c, k) => {
        const a = path[Math.max(0, k - 1)] as V;
        const b = path[Math.min(path.length - 1, k + 1)] as V;
        const t = norm(sub(b, a));
        const v = norm(sub(out0, mul(t, dot(out0, t))));
        return { c, u: cross(v, t), v, ru: widths[k] as number, rv: 2.4 };
      });
      s.loft(rings, superellipse(12, 5), d.first, DYE_GLOW);
      // The hem in the second dye.
      const h0 = rings[rings.length - 1] as Ring;
      const h1 = rings[rings.length - 2] as Ring;
      const up = norm(sub(h1.c, h0.c));
      s.loft(
        [
          { ...h0, c: add(h0.c, mul(up, 4)), ru: h0.ru + 0.3, rv: 2.9 },
          { ...h0, c: add(h0.c, mul(up, -0.6)), ru: h0.ru + 0.3, rv: 2.9 },
        ],
        superellipse(12, 5),
        d.second,
        DYE_GLOW,
      );
    }
  }
}

function cloak(s: Solids, r: Rig, gear: Gear, d: Dyes): void {
  if (gear.coat < 2) return;
  // From the shoulders down the back, to the hip in mail and the knee in plate, wrapping round.
  const low = gear.coat === 3 ? -50 : -8;
  const pts: [Basis, number, number, number][] = [
    [r.chest, 0, -4, 47],
    [r.chest, 0, -5, 34],
    [r.chest, 0, -5, 14],
    [r.pelvis, 0, -5, 10],
    [r.pelvis, 0, -5, low * 0.5],
    [r.pelvis, 0, -5, low],
  ];
  const centres = pts.map(([b, x, y, z]) => within(b, [x, y, z]));
  const n = centres.length;
  // Cloth trails behind the movement, more toward the hem.
  for (let k = 1; k < n; k++)
    centres[k] = add(centres[k] as V, mul(r.trail, 10 * (k / (n - 1)) ** 2));
  const rings: Ring[] = centres.map((c, k) => {
    const a = centres[Math.max(0, k - 1)] as V;
    const b = centres[Math.min(n - 1, k + 1)] as V;
    const t = norm(sub(b, a));
    const basis = k < 3 ? r.chest : r.pelvis;
    const v = norm(sub(basis.y, mul(t, dot(basis.y, t))));
    const w = [24, 29, 28, 27, 30, 33][k] as number;
    return { c, u: cross(v, t), v, ru: w, rv: 1 };
  });
  const shape = cloakShape();
  s.loft(rings, shape, d.firstDark, DYE_GLOW * 0.8);
}

let cloakOutline: ReturnType<typeof superellipse> | null = null;
/** The cloak's section: a band bowed round the back, 12 units deep and 2.5 thick. */
function cloakShape(): ReturnType<typeof superellipse> {
  if (cloakOutline) return cloakOutline;
  const out: [number, number][] & { strip?: boolean } = [];
  out.strip = true;
  const m = 10;
  for (let i = 0; i <= m; i++) {
    const x = -1 + (2 * i) / m;
    out.push([x, -13 * (1 - x * x)]);
  }
  for (let i = m; i >= 0; i--) {
    const x = -1 + (2 * i) / m;
    out.push([x * 0.96, -13 * (1 - x * x) + 2.6]);
  }
  cloakOutline = out;
  return out;
}

function arms(s: Solids, r: Rig, gear: Gear, d: Dyes): void {
  const coat = gear.coat;
  const sleeve = coat === 0 ? d.firstDark : coat === 1 ? PAL.leather : PAL.mail;
  const sleeveGlow = coat === 0 ? DYE_GLOW * 0.6 : 0;
  for (const [i, side] of r.sides.entries()) {
    const sx = i === 0 ? -1 : 1;
    const { shoulder, elbow, wrist, fist, toward } = side;
    const bend = norm(sub(elbow, lerp(shoulder, wrist, 0.5)));
    // The upper arm, with the biceps toward the inside of the bend.
    const inside = norm(sub(lerp(shoulder, wrist, 0.5), elbow));
    s.rod(
      add(shoulder, mul(r.chest.z, 3)),
      elbow,
      [
        [-0.1, 11],
        [0.25, 10.4],
        [0.55, 9.4],
        [0.85, 8],
        [1.05, 7.2],
      ],
      sleeve,
      { hint: inside, back: 1.4, glow: sleeveGlow },
    );
    // The forearm, full below the elbow and slim at the wrist.
    s.rod(
      elbow,
      wrist,
      [
        [0, 7.6],
        [0.2, 8.8],
        [0.55, 7.4],
        [1, 5.4],
      ],
      sleeve,
      { hint: bend, glow: sleeveGlow },
    );
    if (coat === 3) {
      // A rerebrace, a vambrace with a flared gauntlet cuff, and a couter over the elbow with a
      // wing to the inside, each a shell lapping the next.
      plate(s, shoulder, elbow, 0.3, 0.86, 10.8, 8.6, inside, PAL.steel, 1);
      plate(s, elbow, wrist, 0.14, 0.92, 9.2, 7, bend);
      s.rod(
        sub(wrist, mul(toward, 3)),
        add(wrist, mul(toward, 5)),
        [
          [0, 7],
          [1, 9],
        ],
        PAL.steel,
        { hint: bend, p: 2.3 },
      );
      s.blob(frameZ(add(elbow, mul(bend, 4)), bend, r.chest.z), [8.5, 9, 3.4], PAL.steel);
    } else {
      // A leather bracer, rigid, a little flared at the wrist.
      plate(s, elbow, wrist, 0.42, 1.04, 8.6, 7, bend, PAL.leather);
    }
    // The hand, a glove or a gauntlet, closed round what it holds.
    s.rod(
      sub(wrist, mul(toward, 1)),
      add(fist, mul(toward, 6)),
      [
        [0, 5.6, 6.2],
        [0.45, 7.2, 7.6],
        [1, 5, 5.8],
      ],
      coat === 3 ? PAL.steel : PAL.leather,
      { hint: bend },
    );
    // Shoulders: a leather pad on the weapon side in the jack, a pauldron there in mail, and both
    // in plate, each a shell lapping the top of the arm.
    const pad = coat === 3 || (coat >= 1 && sx === 1);
    if (pad) {
      const axis = norm(add(mul(r.chest.x, sx * 0.5), mul(r.chest.z, 0.86)));
      const f = frameZ(
        add(shoulder, add(mul(r.chest.z, 3), mul(r.chest.x, sx * 3))),
        axis,
        r.chest.y,
      );
      const k = coat === 1 ? 0.85 : 1;
      s.lathe(
        f,
        [
          [-6, 15.5 * k, 18 * k],
          [-3, 16 * k, 18.5 * k],
          [1, 14.5 * k, 17 * k],
          [4, 10.5 * k, 12.5 * k],
          [6, 4, 5],
          [6.5, 0.5, 0.5],
        ],
        coat === 1 ? PAL.padded : PAL.steel,
        { p: 2.6 },
      );
      if (coat >= 2) {
        // Two lames below it, each a little narrower, lapping down the arm.
        for (const [z0, z1, w] of [
          [-11, -6, 0.95],
          [-16, -11, 0.88],
        ] as const)
          s.lathe(
            f,
            [
              [z0, 15 * w, 17.5 * w],
              [z1, 15.8 * w, 18.2 * w],
            ],
            PAL.steelDark,
            { p: 2.6 },
          );
      }
    }
  }
}

// ---------------------------------------------------------------------------
// The head.

function head(s: Solids, r: Rig, gear: Gear, look: Look, d: Dyes): void {
  const h = r.head;
  const coat = gear.coat;
  // The neck, and what is round it.
  s.rod(
    sub(h.o, mul(h.z, 6)),
    within(h, [0, 0, 12]),
    [
      [0, 8.5],
      [1, 8],
    ],
    PAL.skin,
    {
      hint: h.y,
    },
  );
  if (coat === 3)
    s.lathe(
      h,
      [
        [-6, 15.5, 13],
        [0, 14.5, 12.5],
        [5, 11.5, 10.5],
      ],
      PAL.steel,
      { p: 2.2 },
    );
  else if (coat === 1)
    s.lathe(
      h,
      [
        [-6, 14.5, 12],
        [3, 12, 10.5],
      ],
      PAL.padded,
    );
  // The head itself, chin to crown, 50 units.
  s.lathe(
    h,
    [
      [2, 6, 7, 0, 7],
      [7, 12.5, 14.5, 0, 4],
      [16, 16, 18, 0, 1.5],
      [28, 17.5, 19.5],
      [38, 16.5, 18.5, 0, -0.5],
      [45, 12, 14, 0, -1],
      [49, 5, 6, 0, -1],
    ],
    PAL.skin,
    { n: 14 },
  );
  // Eyes under a brow, and a nose.
  for (const sx of [-1, 1])
    s.blob(frame(within(h, [sx * 6.3, 17.2, 27]), h.x, h.y, h.z), [2.3, 1.4, 2.8], PAL.eye);
  s.blob(frame(within(h, [0, 19.5, 21.5]), h.x, h.y, h.z), [2.6, 3, 4.5], PAL.skin);

  // The helm, from the coif up, is in the second dye through a monster.
  if (gear.head > 0) s.part = 1;
  if (coat === 2 && gear.head > 0) {
    // A mail coif under the helm, round the cheeks and the back of the head.
    s.lathe(
      h,
      [
        [-4, 16, 15, 0, -1],
        [8, 18.5, 18.5, 0, -2.5],
        [22, 18.8, 20, 0, -2.5],
        [30, 18.6, 20.5, 0, -2],
      ],
      PAL.mail,
    );
  }

  if (gear.head === 0) {
    hair(s, h, look);
    // The bandana in the second dye, knotted at the back; bareheaded, it stands for the helm.
    s.part = 1;
    s.lathe(
      h,
      [
        [32, 19.4, 21.4, 0, -0.6],
        [39, 18.6, 20.6, 0, -0.9],
      ],
      d.second,
      { glow: DYE_GLOW },
    );
    s.tube(
      [within(h, [0, -20, 35]), within(h, [3, -27, 30]), within(h, [6, -30, 22])],
      [
        [4, 2],
        [3.4, 1.6],
        [2.2, 1.2],
      ],
      h.x,
      d.second,
      { glow: DYE_GLOW },
    );
    return;
  }
  if (gear.head === 1) {
    // A nasal helm: a pointed dome to the brow, a brim band and the nasal.
    s.lathe(
      h,
      [
        [26, 19.8, 21.8, 0, -0.6],
        [31, 20.2, 22.2, 0, -0.6],
        [39, 19, 21, 0, -0.8],
        [47, 14.5, 16.5, 0, -1],
        [53, 7, 8, 0, -1],
        [57.5, 0.6, 0.6, 0, -1],
      ],
      PAL.steel,
      { n: 16 },
    );
    s.lathe(
      h,
      [
        [26, 20.8, 22.8, 0, -0.6],
        [30.5, 21, 23, 0, -0.6],
      ],
      PAL.steelDark,
      { n: 16 },
    );
    s.rod(
      within(h, [0, 22.6, 31]),
      within(h, [0, 22, 18]),
      [
        [0, 2.4, 1.4],
        [1, 2, 1.2],
      ],
      PAL.steelDark,
      {
        hint: h.y,
      },
    );
    return;
  }
  // A great helm with a slit, trimmed in brass, and a plume swept back in the second dye.
  s.lathe(
    h,
    [
      [1, 18, 20, 0, 1.5],
      [12, 20, 22, 0, 1],
      [30, 20.6, 22.6],
      [44, 19.6, 21.6],
      [50.5, 16, 18],
      [54, 9, 10],
      [55, 0.6, 0.6],
    ],
    PAL.steel,
    { p: 2.6, n: 16 },
  );
  for (const sx of [-1, 1])
    s.rod(
      within(h, [sx * 15, 18.5, 29.5]),
      within(h, [sx * 1.5, 23.2, 29.5]),
      [
        [0, 1.5, 1.9],
        [1, 1.5, 1.9],
      ],
      PAL.slit,
      {
        hint: h.z,
      },
    );
  s.lathe(
    h,
    [
      [38, 20.2, 22.2],
      [41.5, 20.2, 22.2],
    ],
    PAL.brass,
    { p: 2.6, n: 16 },
  );
  s.tube(
    [
      within(h, [0, 4, 51]),
      within(h, [0, 0, 61]),
      within(h, [0, -11, 67]),
      within(h, [0, -24, 64]),
      within(h, [0, -33, 54]),
      within(h, [0, -37, 42]),
    ],
    [
      [4.5, 5.5],
      [6.5, 8],
      [7.5, 8.5],
      [7, 7.5],
      [5, 5.5],
      [1.5, 1.5],
    ],
    h.x,
    d.second,
    { glow: DYE_GLOW },
  );
}

function hair(s: Solids, h: Basis, look: Look): void {
  const tone = C((HAIR_TONES[look.hairTone] ?? HAIR_TONES[0])?.[1] ?? "#4a2c1c");
  s.lathe(
    h,
    [
      [16, 18.4, 20.4, 0, -4],
      [28, 19.4, 21.4, 0, -2.4],
      [38, 18, 20, 0, -1.6],
      [46, 13, 15, 0, -1.2],
      [51, 4.5, 5.5, 0, -1],
    ],
    tone,
  );
  switch (look.hair) {
    case "topknot":
      s.blob(frame(within(h, [0, -4, 52]), h.x, h.y, h.z), [6.5, 6.5, 6], tone);
      break;
    case "tail":
    case "braids":
      s.tube(
        [within(h, [0, -19, 34]), within(h, [0, -25, 20]), within(h, [0, -26, 6])],
        [
          [5, 5],
          [4, 4],
          [2.5, 2.5],
        ],
        h.x,
        tone,
      );
      break;
    case "mohawk":
    case "spikes":
      s.tube(
        [within(h, [0, 14, 47]), within(h, [0, 0, 54]), within(h, [0, -14, 51])],
        [
          [3, 4],
          [3.5, 5],
          [3, 4],
        ],
        h.z,
        tone,
      );
      break;
    default:
      break;
  }
}

// ---------------------------------------------------------------------------
// What the citizen holds.

function weapon(s: Solids, r: Rig, gear: Gear, d: Dyes): void {
  const w = r.weapon;
  const base = gear.base;
  const long = WEAPON_LONG[gear.family][base];
  const edge = C(GRADE_TONES[gear.grade][gear.grade === "common" ? 2 : 1]);
  const edgeGlow = gear.grade === "common" ? 0 : 0.25;
  const fittings = base === 2 ? PAL.brass : PAL.steelDark;
  let at = w.at;
  let toward = w.toward;
  let flat = w.flat;
  const stowed = w.where === "stowed";
  if (stowed) {
    // Slung across the back, the business end up over a shoulder; the blade hilt up.
    const backAt = within(r.chest, [0, -24, 18]);
    toward = norm(add(mul(r.chest.z, 0.9), mul(r.chest.x, gear.family === "bow" ? -0.45 : 0.45)));
    flat = mul(r.chest.y, -1);
    if (gear.family === "blade") {
      toward = mul(norm(add(mul(r.chest.z, 0.85), mul(r.chest.x, -0.5))), -1);
      at = sub(backAt, mul(toward, long * 0.55));
    } else at = sub(backAt, mul(toward, gear.family === "bow" ? 0 : long * 0.45));
  }
  const across = norm(cross(toward, flat));
  const off = { body: false };
  switch (gear.family) {
    case "blade": {
      s.rod(
        sub(at, mul(toward, 2)),
        sub(at, mul(toward, 26)),
        [
          [0, 4.4],
          [1, 4.4],
        ],
        PAL.grip,
        {
          ...off,
          hint: flat,
        },
      );
      s.rod(
        add(at, mul(across, -17)),
        add(at, mul(across, 17)),
        [
          [0, 3.6],
          [0.5, 4.6],
          [1, 3.6],
        ],
        fittings,
        { ...off, hint: toward },
      );
      s.blob(frame(sub(at, mul(toward, 29)), across, flat, toward), [6.5, 6.5, 6.5], fittings, off);
      const hw = [10, 11.5, 13][base] as number;
      s.lathe(
        frame(at, across, flat, toward),
        [
          [0, hw, 3.2],
          [long * 0.15, hw * 1.02, 3],
          [long * 0.72, hw * 0.92, 2.6],
          [long * 0.9, hw * 0.6, 2.2],
          [long, 0.8, 0.8],
        ],
        edge,
        { ...off, n: 10, glow: edgeGlow, p: 1.6 },
      );
      shield(s, r, gear, d, stowed);
      break;
    }
    case "maul": {
      s.rod(
        at,
        add(at, mul(toward, long + 4)),
        [
          [0, 4.6],
          [1, 4.2],
        ],
        PAL.wood,
        { ...off, hint: flat },
      );
      const L = MAUL_HEAD[base];
      const c = add(at, mul(toward, long));
      s.lathe(
        frame(sub(c, mul(across, L / 2)), toward, flat, across),
        [
          [0, 13, 13],
          [3, 15.5, 15.5],
          [L - 3, 15.5, 15.5],
          [L, 13, 13],
        ],
        edge,
        { ...off, p: 4, n: 16, glow: edgeGlow },
      );
      s.rod(
        add(c, mul(across, -L * 0.18)),
        add(c, mul(across, L * 0.18)),
        [
          [0, 16.8],
          [1, 16.8],
        ],
        fittings,
        {
          ...off,
          hint: toward,
          p: 4,
        },
      );
      break;
    }
    case "spear": {
      const shaft = long - 46;
      s.rod(
        at,
        add(at, mul(toward, shaft + 2)),
        [
          [0, 3.8],
          [1, 3.4],
        ],
        PAL.wood,
        { ...off, hint: flat },
      );
      s.lathe(
        frame(add(at, mul(toward, shaft)), across, flat, toward),
        [
          [0, 4, 4],
          [6, 4.4, 4.4],
          [10, 9.5, 2.6],
          [24, 10, 2.4],
          [46, 0.6, 0.6],
        ],
        edge,
        { ...off, n: 10, glow: edgeGlow, p: 1.8 },
      );
      // The pennon in the second dye, under the head, trailing.
      const p0 = add(at, mul(toward, shaft - 6));
      const trail = norm(sub(r.trail, mul(toward, dot(r.trail, toward))));
      s.lathe(
        frame(p0, trail, across, mul(toward, -1)),
        [
          [0, 14, 1.2, 12],
          [20, 10, 1, 9],
        ],
        d.second,
        { ...off, glow: DYE_GLOW, p: 4, n: 8 },
      );
      break;
    }
    case "bow": {
      const D = long * 0.15;
      const path: V[] = [];
      const radii: [number, number][] = [];
      for (let k = -4; k <= 4; k++) {
        const t = k / 4;
        path.push(add(add(at, mul(toward, (t * long) / 2)), mul(flat, D * t * t)));
        const rr = 4.4 - 1.8 * Math.abs(t);
        radii.push([rr, rr]);
      }
      s.tube(path, radii, flat, gear.grade === "common" ? PAL.wood : edge, {
        ...off,
        glow: edgeGlow,
      });
      s.rod(
        sub(at, mul(toward, 9)),
        add(at, mul(toward, 9)),
        [
          [0, 5.2],
          [1, 5.2],
        ],
        PAL.leather,
        {
          ...off,
          hint: flat,
        },
      );
      const top = path[path.length - 1] as V;
      const bottom = path[0] as V;
      const nock = r.drawn && !stowed ? (r.sides[1] as { fist: V }).fist : null;
      if (nock) {
        s.rod(
          top,
          nock,
          [
            [0, 0.9],
            [1, 0.9],
          ],
          PAL.string,
          off,
        );
        s.rod(
          nock,
          bottom,
          [
            [0, 0.9],
            [1, 0.9],
          ],
          PAL.string,
          off,
        );
      } else
        s.rod(
          top,
          bottom,
          [
            [0, 0.9],
            [1, 0.9],
          ],
          PAL.string,
          off,
        );
      // The quiver on the back.
      const q0 = within(r.chest, [11, -17, -2]);
      const q1 = within(r.chest, [-9, -19, 40]);
      s.rod(
        q0,
        q1,
        [
          [0, 6.5],
          [1, 7],
        ],
        PAL.leather,
        { ...off, hint: r.chest.y },
      );
      s.blob(
        frame(add(q1, mul(norm(sub(q1, q0)), 5)), r.chest.x, r.chest.y, norm(sub(q1, q0))),
        [6, 6, 6],
        PAL.fletch,
        off,
      );
      break;
    }
  }
}

/** The blade's shield on the left forearm, its face in the second dye: a buckler, a round, a heater. */
function shield(s: Solids, r: Rig, gear: Gear, d: Dyes, onBack: boolean): void {
  const left = r.sides[0];
  // Down, the shield lies face up on the ground by the left hand.
  const flat = r.lying && !onBack;
  const n: V = flat ? [0, 0, 1] : onBack ? mul(r.chest.y, -1) : norm(r.shield);
  const c: V = flat
    ? [left.fist[0], left.fist[1], 4]
    : onBack
      ? within(r.chest, [0, -30, 18])
      : add(left.fist, mul(n, 8));
  let up = sub([0, 0, 1], mul(n, n[2]));
  up = len(up) < 0.2 ? norm(cross(n, [1, 0, 0])) : norm(up);
  const right = norm(cross(up, n));
  const base = gear.base;
  let outline: [number, number][];
  if (base < 2) {
    const rr = base === 0 ? 25 : 33;
    outline = superellipse(18, 2).map(([a, b]) => [a * rr, b * rr]);
  } else {
    // Flat across the top, the sides running down to a point.
    outline = (
      [
        [-27, 34],
        [-13, 36],
        [0, 37],
        [13, 36],
        [27, 34],
        [28, 8],
        [21, -24],
        [11, -42],
        [0, -52],
        [-11, -42],
        [-21, -24],
        [-28, 8],
      ] as [number, number][]
    ).reverse();
  }
  // Centred on its middle, so the fan of each face stays inside it.
  const ring = (o: V, k: number): Ring => ({ c: o, u: right, v: up, ru: k, rv: k });
  const shape = outline;
  const rim = base === 2 ? PAL.brass : base === 1 ? PAL.steelDark : PAL.leather;
  s.loft([ring(add(c, mul(n, -3)), 1.06), ring(add(c, mul(n, 1.5)), 1.06)], shape, rim, 0, false);
  s.loft(
    [ring(add(c, mul(n, 0)), 1), ring(add(c, mul(n, 3.4)), 0.95)],
    shape,
    d.second,
    DYE_GLOW,
    false,
  );
  s.blob(frame(add(c, mul(n, 3)), right, up, n), [8, 8, 4.5], base === 2 ? PAL.brass : PAL.steel, {
    body: false,
  });
}

function bundle(s: Solids, r: Rig, load: Load): void {
  if (!r.carry) return;
  const [h, w, dp] = (
    [
      [82, 21, 13],
      [106, 25, 15],
      [130, 29, 17],
    ] as const
  )[load - 1] as readonly [number, number, number];
  const ch = r.chest;
  const f = frameZ(within(ch, [12, -27, 4]), add(ch.z, mul(ch.x, 0.28)), ch.y);
  s.lathe(
    f,
    [
      [0, w * 0.6, dp * 0.6],
      [h * 0.12, w, dp],
      [h * 0.55, w * 1.04, dp * 1.02],
      [h * 0.82, w * 0.82, dp * 0.84],
      [h * 0.9, w * 0.36, dp * 0.4],
      [h * 0.96, w * 0.5, dp * 0.5],
      [h, w * 0.3, dp * 0.3],
    ],
    PAL.canvas,
    { body: false },
  );
  // The strap across the chest.
  s.rod(
    within(ch, [-20, 4, 44]),
    within(ch, [18, 6, 0]),
    [
      [0, 3, 1.6],
      [1, 3, 1.6],
    ],
    PAL.leather,
    {
      hint: ch.y,
    },
  );
}

function tool(s: Solids, r: Rig): void {
  const t = r.tool;
  if (!t) return;
  const off = { body: false };
  if (t.kind === "pick") {
    s.rod(
      t.at,
      add(t.at, mul(t.toward, HAFT_LONG + 2)),
      [
        [0, 3.6],
        [1, 3.6],
      ],
      PAL.wood,
      {
        ...off,
        hint: t.up,
      },
    );
    const hd = add(t.at, mul(t.toward, HAFT_LONG - 2));
    s.rod(
      sub(hd, mul(t.up, PICK_HALF * 1.1)),
      add(hd, mul(t.up, PICK_HALF * 1.3)),
      [
        [0, 1.5],
        [0.45, 4.6],
        [1, 0.8],
      ],
      PAL.steel,
      { ...off, hint: t.toward },
    );
  } else if (t.kind === "bar") {
    s.rod(
      t.at,
      add(t.at, mul(t.toward, BAR_LONG)),
      [
        [0, 3],
        [1, 2.4],
      ],
      PAL.steelDark,
      {
        ...off,
        hint: t.up,
      },
    );
  } else {
    s.lathe(
      frame(sub(t.at, mul(t.up, 10)), t.toward, cross(t.up, t.toward), t.up),
      [
        [0, 20, 2],
        [20, 18, 2],
      ],
      PAL.steelDark,
      { ...off, p: 5 },
    );
  }
}

/** A built figure: geometry one unit tall in three's axes, and its footprint for the shadow. */
export interface Built {
  readonly geometry: THREE.BufferGeometry;
  /** Middle and half-sizes of the body on the ground, in three's X and Z, one unit to the height. */
  readonly footprint: readonly [number, number, number, number];
  /** On the ground: a fall or a down. */
  readonly lying: boolean;
}

/** The citizen in a dress, pose and facing, put down with the body's lowest point on the ground. */
export function buildFigure(dress: Dress, pose: Pose, facing: Facing, load: Load): Built {
  const { look, gear } = dress;
  const r = rigOf(pose, facing, gear);
  const d = dyesOf(look);
  const s = new Solids();
  legs(s, r, gear);
  torso(s, r, gear, d);
  cloak(s, r, gear, d);
  arms(s, r, gear, d);
  head(s, r, gear, look, d);
  // The helm, the weapon, its shield and a tool: the second dye through a monster.
  s.part = 1;
  weapon(s, r, gear, d);
  tool(s, r);
  s.part = 0;
  bundle(s, r, load);
  s.ground(0);
  const [x, y, hx, hy] = s.footprint();
  return {
    geometry: s.geometry(TALL),
    footprint: [x / TALL, -y / TALL, hx / TALL, hy / TALL],
    lying: r.lying,
  };
}
