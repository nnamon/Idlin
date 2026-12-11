// The lit citizen's body (#947): five heads tall, laid over the poses of citizen/pose.ts. That
// module solves every pose the landing asks for (the walk, each family's blows, carrying, the
// hurt and gather poses) on its own 3.5-head body. Here each bone keeps the direction it has
// there, and the weapon its line, and the body is laid again on adult lengths: the head a fifth
// of the height and the legs half of it. Units are the 2D model's, 250 to the standing figure,
// in the world frame `turn` gives (x east, y north, z up).

import type { CoatStep, Gear } from "../citizen/look.ts";
import {
  type Facing,
  FOREARM,
  HEAVY,
  isBlow,
  type Pose,
  type Skeleton,
  skeletonOf,
  type Tool,
  turn,
  UPPER_ARM,
  WEAPON_LONG,
} from "../citizen/pose.ts";
import {
  add,
  type Basis,
  dot,
  len,
  mul,
  norm,
  reach,
  sub,
  type V,
  at as within,
} from "../citizen/vec.ts";

/** Lengths of the five-head body, in units of a 250-unit figure. */
export const BODY = {
  /** Chin to crown. */
  head: 50,
  thigh: 59,
  shin: 54,
  /** The ankle joint above the sole. */
  ankle: 12,
  upper: 50,
  fore: 44,
  /** The wrist to the middle of the fist. */
  fist: 9,
  /** Half the hips' spacing. */
  hip: 15,
  /** The waist above the hip joints, and the neck's base and the shoulders above the waist. */
  waist: 25,
  neck: 50,
  shoulderUp: 44,
} as const;

/** Half the shoulder joints' spacing by coat: 1.8 heads across the deltoids in cloth, 2.0 in armour. */
const SHOULDER_X: Readonly<Record<CoatStep, number>> = { 0: 33, 1: 34, 2: 36, 3: 37 };
/** How high the maul head's middle rests above the sole: its half-height across the corners. */
const MAUL_REST = 20;

export interface Side5 {
  readonly hip: V;
  readonly knee: V;
  readonly ankle: V;
  /** The foot's frame at the ankle: x across, y along the foot, z up from the sole. */
  readonly foot: Basis;
  readonly shoulder: V;
  readonly elbow: V;
  readonly wrist: V;
  /** The middle of the fist, and the forearm's direction into it. */
  readonly fist: V;
  readonly toward: V;
}

export interface Rig {
  readonly pelvis: Basis;
  readonly chest: Basis;
  readonly head: Basis;
  /** Left, then right. */
  readonly sides: readonly [Side5, Side5];
  readonly weapon: Skeleton["weapon"];
  readonly shield: V;
  readonly drawn: boolean;
  readonly carry: boolean;
  readonly tool: Tool | null;
  /** Which way cloth trails, behind the movement. */
  readonly trail: V;
  /** On the ground: the chest's up axis lies near flat. */
  readonly lying: boolean;
}

/** How far a point lies along a line, and how far off it. */
function onLine(p: V, at: V, toward: V): [number, number] {
  const t = dot(sub(p, at), toward);
  return [t, len(sub(p, add(at, mul(toward, t))))];
}

/** How far a fist reaches from its shoulder, a little short of the arm straight. */
const ARM_REACH = (BODY.upper + BODY.fore + BODY.fist) * 0.97;
/** How far apart two hands on one haft stay, along it. */
const GRIP_APART = 16;

/**
 * Where along a haft (from `at`, along `toward`) the other hand takes it: as near `want` as the
 * arm from `shoulder` reaches, at least GRIP_APART from the holding hand at `held`. Out of reach
 * altogether, the nearest point of the haft.
 */
function onReach(shoulder: V, at: V, toward: V, want: number, held: number): number {
  const [mid, off] = onLine(shoulder, at, toward);
  if (off >= ARM_REACH) return mid;
  const h = Math.sqrt(ARM_REACH * ARM_REACH - off * off);
  let t = Math.min(mid + h, Math.max(mid - h, want));
  if (Math.abs(t - held) < GRIP_APART) {
    const ahead = held + GRIP_APART;
    const behind = held - GRIP_APART;
    const fits = (x: number) => x >= mid - h && x <= mid + h;
    if (want >= held && fits(ahead)) t = ahead;
    else if (fits(behind)) t = behind;
    else if (fits(ahead)) t = ahead;
  }
  return t;
}

/** The pole an elbow or knee bends toward: from the middle of root and end out to the joint. */
const pole = (root: V, joint: V, end: V): V => {
  const mid = mul(add(root, end), 0.5);
  const p = sub(joint, mid);
  return len(p) < 1e-3 ? [0, 0, -1] : norm(p);
};

/**
 * The weapon at rest, in the chest's frame (origin at the waist): the blade upright before the
 * right shoulder with the shield forward on the left arm, the maul grounded with its head by the
 * lead foot, the spear upright with its butt by the right boot, and the bow upright in the left
 * hand with the string toward the body. Gives the weapon and the fists that hold it.
 */
function restOf(
  gear: Gear,
  chest: Basis,
): { weapon: Skeleton["weapon"]; fists: [0 | 1, V][]; shield?: V } {
  const P = (x: number, y: number, z: number): V => within(chest, [x, y, z]);
  const D = (x: number, y: number, z: number): V =>
    norm(add(mul(chest.x, x), add(mul(chest.y, y), mul(chest.z, z))));
  const held = (at: V, toward: V, flat: V): Skeleton["weapon"] => ({
    where: "hand",
    at,
    toward,
    flat: norm(sub(flat, mul(toward, dot(flat, toward)))),
  });
  switch (gear.family) {
    case "blade": {
      const fist = P(30, 16, -26);
      const toward = D(0.06, 0.2, 1);
      return {
        weapon: held(sub(fist, mul(toward, -12)), toward, D(1, -0.3, 0)),
        fists: [
          [1, fist],
          [0, P(-28, 18, -30)],
        ],
        shield: D(-0.45, 1, 0),
      };
    }
    case "maul": {
      // Toward a point by the lead foot, tipped so the head's middle sits its own half-height
      // above the sole, resting on the ground.
      const fist = P(24, 18, -26);
      const aim = sub(P(-6, 44, -136), fist);
      const flatAim = norm([aim[0], aim[1], 0]);
      const reachOut = WEAPON_LONG.maul[gear.base] - 14;
      const sin = Math.min(1, Math.max(0, (fist[2] - MAUL_REST) / reachOut));
      const toward = norm(add(mul(flatAim, Math.sqrt(1 - sin * sin)), [0, 0, -sin]));
      return { weapon: held(sub(fist, mul(toward, 14)), toward, D(0, 0, 1)), fists: [[1, fist]] };
    }
    case "spear": {
      const fist = P(32, 14, -24);
      const toward = D(0.03, 0.05, 1);
      return { weapon: held(sub(fist, mul(toward, 124)), toward, D(1, 0, 0)), fists: [[1, fist]] };
    }
    case "bow": {
      const fist = P(-31, 20, -30);
      return { weapon: held(fist, D(0, 0.1, 1), D(0.45, -1, 0)), fists: [[0, fist]] };
    }
  }
}

/**
 * The five-head body for a pose and facing. `gear` decides the coat's stance and which hand
 * holds the weapon; everything else is the pose's.
 */
export function rigOf(pose: Pose, facing: Facing, gear: Gear): Rig {
  const sk = turn(skeletonOf(pose, gear.family, facing, gear.coat, gear.base), facing);
  const hv = gear.coat >= 2 ? HEAVY[gear.coat as 2 | 3] : null;
  const oldLeg =
    len(sub(sk.legs[0].joint, sk.legs[0].root)) + len(sub(sk.legs[0].end, sk.legs[0].joint));
  const leg = BODY.thigh + BODY.shin;
  const sLeg = leg / oldLeg;
  // The 2D model stands mail and plate wide to clear its bulk; this body needs less of that.
  const sideways = gear.coat >= 2 ? 0.62 : 0.85;
  // Plate stands the 2D figure on thicker soles; this body has its own boots.
  const sole = hv?.sole ?? 0;

  // The pelvis across the ground by the legs' scale. Each ankle goes where the 2D one is from its
  // hip, scaled, drawn in a little across, and at the 2D ankle's height scaled from the sole.
  const o = sk.pelvis.o;
  const flat: Basis = { ...sk.pelvis, o: [o[0] * sLeg, o[1] * sLeg, 0] };
  const hipOf = (b: Basis, i: 0 | 1): V => within(b, [(i === 0 ? -1 : 1) * BODY.hip, 0, 0]);
  const ankleGoal = ([0, 1] as const).map((i): V => {
    const l = sk.legs[i];
    const r = mul(sub(l.end, l.root), sLeg);
    const across = dot(r, flat.x);
    const xy = add(hipOf(flat, i), sub(r, mul(flat.x, across * (1 - sideways))));
    return [xy[0], xy[1], (l.end[2] - 12 - sole) * sLeg + BODY.ankle];
  });
  // The hips as high as those ankles allow with the knees soft, less as far again as the 2D pose
  // drops them below its own such height, scaled. A body on the ground keeps its scaled height.
  const highest = (hips: readonly V[], ankles: readonly V[], long: number, z0: number): number =>
    Math.min(
      ...[0, 1].map((i) => {
        const h = hips[i] as V;
        const a = ankles[i] as V;
        const across = Math.hypot(h[0] - a[0], h[1] - a[1]);
        return a[2] + Math.sqrt(Math.max(0, long * long - across * across)) - (h[2] - z0);
      }),
    );
  const lying = sk.chest.z[2] < 0.5;
  const oldHigh = highest(
    sk.legs.map((l) => l.root),
    sk.legs.map((l) => l.end),
    oldLeg * 0.985,
    o[2],
  );
  const newHigh = highest([hipOf(flat, 0), hipOf(flat, 1)], ankleGoal, leg * 0.985, 0);
  // Standing and walking, an adult's knees ease rather than crouch: less of the 2D drop.
  const ease = /^(carry-)?(stand$|walk-|[lr]-)/.test(pose) ? 0.35 : 1;
  const z = lying
    ? (o[2] - 12 - sole) * sLeg + BODY.ankle
    : newHigh - Math.max(0, oldHigh - o[2]) * sLeg * ease;
  const pelvis: Basis = { ...sk.pelvis, o: [flat.o[0], flat.o[1], z] };
  const chest: Basis = { ...sk.chest, o: within(pelvis, [0, 0, BODY.waist]) };
  const head: Basis = { ...sk.head, o: within(chest, [0, -1, BODY.neck]) };

  // The arms: each fist where the 2D one is from its shoulder, scaled to the longer arm.
  const oldArm = (hv?.upper ?? UPPER_ARM) + (hv?.fore ?? FOREARM);
  const sArm = (BODY.upper + BODY.fore) / oldArm;
  const shoulderAt = (i: 0 | 1): V =>
    within(chest, [(i === 0 ? -1 : 1) * SHOULDER_X[gear.coat], -1, BODY.shoulderUp]);
  const fistGoal: V[] = [0, 1].map((i) => {
    const arm = sk.arms[i as 0 | 1];
    const fist = sk.fists[i as 0 | 1].at;
    return add(shoulderAt(i as 0 | 1), mul(sub(fist, arm.root), sArm));
  });

  // The weapon follows the hand that holds it at its root, the left for the bow and the right
  // for the rest; the other hand stays on it where the 2D pose has it on the haft or string.
  const w = sk.weapon;
  let weapon = w;
  let tool = sk.tool;
  if (w.where !== "stowed") {
    const anchor = gear.family === "bow" ? 0 : 1;
    const other = anchor === 0 ? 1 : 0;
    const [tA] = onLine(sk.fists[anchor].at, w.at, w.toward);
    const at = sub(fistGoal[anchor] as V, mul(w.toward, tA));
    if (w.where === "hand") weapon = { ...w, at };
    else {
      // Grounded: the root stays on the ground and the hand follows it.
      weapon = { ...w, at: [w.at[0] * sLeg, w.at[1] * sLeg, w.at[2]] };
      fistGoal[anchor] = add(weapon.at, mul(w.toward, tA));
    }
    const [tB, off] = onLine(sk.fists[other].at, w.at, w.toward);
    // A spear's blows have both hands on the shaft (#932), wherever the 2D fist falls.
    const both = gear.family === "spear" && w.where === "hand" && isBlow(pose);
    if ((off < 16 || both) && gear.family !== "bow") {
      const s = shoulderAt(other);
      fistGoal[other] = add(weapon.at, mul(w.toward, onReach(s, weapon.at, w.toward, tB, tA)));
    }
  }
  // Standing and walking, the weapon is carried at rest as the #932 brief has it, which suits
  // this body better than the 2D carries drawn for a 3.5-head silhouette.
  let shield = sk.shield;
  /** Elbows that point back and a little out, for hands the rest carry places. */
  const elbowBack: (V | null)[] = [null, null];
  if (w.where === "hand" && /^(carry-)?(stand$|walk-|[lr]-)/.test(pose)) {
    const r = restOf(gear, chest);
    weapon = r.weapon;
    // A hand the weapon leaves free hangs by the thigh and swings against its own leg's stride.
    for (const i of [0, 1] as const) {
      if (r.fists.some(([k]) => k === i)) continue;
      const stride = dot(sub(sk.legs[i].end, sk.pelvis.o), sk.pelvis.y) * sLeg;
      fistGoal[i] = within(chest, [(i === 0 ? -1 : 1) * 31, 6 - 0.4 * stride, -58]);
    }
    for (const i of [0, 1] as const) {
      const x = (i === 0 ? -1 : 1) * 0.35;
      elbowBack[i] = norm(add(mul(chest.x, x), add(mul(chest.y, -1), mul(chest.z, -0.4))));
    }
    for (const [i, goal] of r.fists) fistGoal[i] = goal;
    shield = r.shield ?? shield;
  }
  if (tool) {
    const [tR] = onLine(sk.fists[1].at, tool.at, tool.toward);
    const at = sub(fistGoal[1] as V, mul(tool.toward, tR));
    tool = { ...tool, at };
    const [tL, off] = onLine(sk.fists[0].at, sk.tool?.at ?? at, tool.toward);
    if (off < 20) fistGoal[0] = add(at, mul(tool.toward, tL));
  }

  const sides = ([0, 1] as const).map((i): Side5 => {
    const l = sk.legs[i];
    const hip = hipOf(pelvis, i);
    const knee0 = reach(
      hip,
      ankleGoal[i] as V,
      BODY.thigh,
      BODY.shin,
      pole(l.root, l.joint, l.end),
    );
    const footOld = sk.feet[i].frame;
    const foot: Basis = { ...footOld, o: knee0.end };

    const a = sk.arms[i];
    const shoulder = shoulderAt(i);
    const fist = fistGoal[i] as V;
    const bend = elbowBack[i] ?? pole(a.root, a.joint, a.end);
    // The fist lies on the forearm's line past the wrist, so the elbow is solved to the fist
    // with the forearm and fist as one, and the wrist put back along it.
    const solved = reach(shoulder, fist, BODY.upper, BODY.fore + BODY.fist, bend);
    const toward = norm(sub(solved.end, solved.joint));
    return {
      hip,
      knee: knee0.joint,
      ankle: knee0.end,
      foot,
      shoulder,
      elbow: solved.joint,
      wrist: add(solved.joint, mul(toward, BODY.fore)),
      fist: solved.end,
      toward,
    };
  }) as unknown as [Side5, Side5];

  return {
    pelvis,
    chest,
    head,
    sides,
    weapon,
    shield,
    drawn: sk.drawn,
    carry: sk.carry,
    tool,
    trail: sk.trail,
    lying: sk.chest.z[2] < 0.5,
  };
}
