// Which drawing a citizen or a monster on the landing is on, from the sim's
// state at a tick: the two first-match tables of the art brief on #753. Each
// takes a small summary of the actor, worked out from the viewer message by
// live.ts, so the tables can be tested without a world. Drawings change only
// on a tick, so nothing here takes the part of a tick since.

import {
  type Actor,
  type PackState,
  TICKS_PER_SECOND,
  type Family as WeaponFamily,
} from "@idlin/sim";
import type { Facing, Pose } from "../citizen/pose.ts";
import { SITE_DRAWINGS } from "../citizen/pose.ts";
import type { Family, Facing as MFacing, Pose as MPose } from "../lookdev/c-monster.ts";

export const FACING_OF_ANGLE: readonly Facing[] = ["E", "NE", "N", "NW", "W", "SW", "S", "SE"];

/** The facing nearest a way on the ground, in tiles with y running south. */
export function facingOf(dx: number, dy: number, fallback: Facing = "S"): Facing {
  if (dx === 0 && dy === 0) return fallback;
  const a = Math.atan2(-dy, dx);
  const k = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
  return FACING_OF_ANGLE[k] as Facing;
}

const ORDER: readonly Facing[] = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

/** The diagonal nearest a facing; a facing on the grid turns clockwise to the next one. */
export function nearestDiagonal(f: Facing): Facing {
  const i = ORDER.indexOf(f);
  return (i % 2 === 1 ? f : ORDER[(i + 1) % 8]) as Facing;
}

/** The one of N, E, S and W nearest a way on the ground (y south). */
export function nearestGrid(dx: number, dy: number, fallback: Facing = "S"): Facing {
  if (dx === 0 && dy === 0) return fallback;
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? "E" : "W";
  return dy > 0 ? "S" : "N";
}

/** What a citizen's drawing is chosen from. */
export interface CitizenTick {
  readonly id: number;
  /** Ticks since it was struck down, or null if it is up. */
  readonly downFor: number | null;
  /** Ticks since it was got up, or null if it has been up longer than the rise. */
  readonly upFor: number | null;
  /** Struck on this tick. */
  readonly struck: boolean;
  /** Ticks since its blow last landed, and whether that blow is held two ticks (a crit or a kill above fodder). */
  readonly landedFor: number | null;
  readonly landedHeld: boolean;
  /** Picked something up on this tick. */
  readonly took: boolean;
  /** The sim's wind-up and recovery, in ticks left. */
  readonly windup: number;
  readonly recover: number;
  /** Kneeling over a body. */
  readonly aiding: boolean;
  /** At work on a site, by its kind. */
  readonly work: "pile" | "seam" | "chest" | null;
  /** On a step: ticks into it and its length. */
  readonly step: { readonly k: number; readonly n: number; readonly right: boolean } | null;
  /** The bag holds anything. */
  readonly carrying: boolean;
  /** The world's tick, for the work beat. */
  readonly tick: number;
  /** The weapon family, whose own blow is drawn. */
  readonly family: WeaponFamily;
  /**
   * The current or last blow's number among the citizen's landed blows: during the wind-up the
   * number it will have, after it the number it had. The blade cuts backhand on odd ones, so its
   * cuts alternate. It is a count, not a tick, so a wind-up the sim holds (a freeze) keeps it.
   */
  readonly blowAt: number | null;
}

/** An odd-numbered blade blow is the backhand. */
const backhand = (c: CitizenTick): boolean =>
  c.family === "blade" && c.blowAt !== null && c.blowAt % 2 !== 0;

/** The family's drawing of a blow's beat (art.md, sections 5 and 9). */
export function blowPose(c: CitizenTick, beat: "windup" | "contact" | "recovery"): Pose {
  const back = backhand(c) ? "back-" : "";
  switch (c.family) {
    case "blade":
      return `${back}${beat === "windup" ? "coil" : beat === "contact" ? "contact" : "follow"}` as Pose;
    case "maul":
      // The lift while there is time to raise it, then the top of the swing.
      return beat === "windup"
        ? c.windup > 3
          ? "lift"
          : "top"
        : beat === "contact"
          ? "contact"
          : "follow";
    case "spear":
      return beat === "windup" ? "coil" : beat === "contact" ? "contact" : "follow";
    case "bow":
      return beat === "windup" ? "draw" : "loose";
  }
}

/** The drawing a blow lands on, whose weapon tip goes on what it strikes. */
export const contactPose = (c: CitizenTick): Pose => blowPose(c, "contact");

/** The pose rows, in order, for the tests and the state sheet. */
export const CITIZEN_ROWS = [
  "downed",
  "contact",
  "hit",
  "take",
  "windup",
  "kneel",
  "work",
  "walk",
  "stand",
] as const;
export type CitizenRow = (typeof CITIZEN_ROWS)[number];

const WALK_STEPS = ["contact", "down", "passing", "up"] as const;

/** Poses that have a `carry-` drawing. */
const CARRIED = new Set<string>([
  "stand",
  "hit",
  "fall",
  "down",
  "rise",
  "kneel",
  "take",
  "seam-a",
  "seam-b",
  "pile-a",
  "pile-b",
  "chest-a",
  "chest-b",
]);

/** The work beat: 6 ticks, 3 on each drawing, phased by id. */
export const WORK_BEAT = 6;

/** A citizen's drawing at a tick, and which row of the table chose it. */
export function citizenPose(c: CitizenTick): { pose: Pose; row: CitizenRow } {
  const carry = (pose: string, row: CitizenRow): { pose: Pose; row: CitizenRow } => {
    const bare = pose.startsWith("walk-") ? pose.slice(5) : null;
    if (c.carrying && bare) return { pose: `carry-${bare}` as Pose, row };
    if (c.carrying && CARRIED.has(pose)) return { pose: `carry-${pose}` as Pose, row };
    return { pose: pose as Pose, row };
  };
  if (c.downFor !== null) {
    if (c.downFor === 0 && c.struck) return carry("hit", "downed");
    if (c.downFor <= 1) return carry("fall", "downed");
    return carry("down", "downed");
  }
  if (c.upFor !== null && c.upFor < 2) return carry("rise", "downed");
  if (c.landedFor !== null && (c.landedFor === 0 || (c.landedHeld && c.landedFor === 1)))
    return carry(blowPose(c, "contact"), "contact");
  if (c.struck) return carry("hit", "hit");
  if (c.took) return carry("take", "take");
  if (c.windup > 0) return carry(blowPose(c, "windup"), "windup");
  if (c.recover > 0) {
    // The follow-through on the recovery's first tick after the contact, then on guard.
    const first = c.landedFor !== null && c.landedFor === (c.landedHeld ? 2 : 1);
    return carry(first ? blowPose(c, "recovery") : "guard", "windup");
  }
  if (c.aiding) return carry("kneel", "kneel");
  if (c.work) {
    const [a, b] = SITE_DRAWINGS[c.work];
    const phase = (((c.tick + c.id) % WORK_BEAT) + WORK_BEAT) % WORK_BEAT;
    return carry(phase < WORK_BEAT / 2 ? a : b, "work");
  }
  if (c.step) {
    const k = Math.min(3, Math.floor((4 * c.step.k) / Math.max(1, c.step.n)));
    return carry(`walk-${c.step.right ? "r" : "l"}-${WALK_STEPS[k]}`, "walk");
  }
  return carry("stand", "stand");
}

/** Whether a pose is a lying one, drawn among the bodies before anything standing. */
export const isLyingPose = (pose: string): boolean => /(^|-)(fall|down)$/.test(pose);

/** What a monster's drawing is chosen from. */
export interface MonsterTick {
  readonly id: number;
  readonly family: Family;
  /** Ticks since it was killed, or null while it lives. */
  readonly deadFor: number | null;
  /** Its blow landed on this tick. */
  readonly bit: boolean;
  readonly struck: boolean;
  readonly windup: number;
  readonly step: { readonly k: number; readonly n: number } | null;
  /** How awake it is drawn: 0 at rest, 1 alert, 2 awake. */
  readonly wake: 0 | 1 | 2;
  /** Its pack's sentinel. */
  readonly sentinel: boolean;
  /** A citizen out within 9 tiles. */
  readonly near: boolean;
}

export const MONSTER_ROWS = [
  "dead",
  "contact",
  "hit",
  "windup",
  "walk",
  "stalk",
  "stand",
  "rest-up",
  "rest",
] as const;
export type MonsterRow = (typeof MONSTER_ROWS)[number];

/** A killed monster is on `fall` this many ticks, then on `dead` until DEAD_TICKS. */
export const FALL_TICKS = 2;
export const DEAD_TICKS = 200;

/** A monster's drawing at a tick, or null once its body is gone. */
export function monsterPose(m: MonsterTick): { pose: MPose; row: MonsterRow } | null {
  if (m.deadFor !== null) {
    if (m.deadFor >= DEAD_TICKS) return null;
    return { pose: m.deadFor < FALL_TICKS ? "fall" : "dead", row: "dead" };
  }
  if (m.bit) return { pose: "contact", row: "contact" };
  if (m.struck) return { pose: "hit", row: "hit" };
  if (m.windup > 0) return { pose: "windup", row: "windup" };
  if (m.step) {
    const steps = m.family === "fodder" ? 2 : 4;
    const k = Math.min(steps - 1, Math.floor((steps * m.step.k) / Math.max(1, m.step.n)));
    return { pose: `walk${k}` as MPose, row: "walk" };
  }
  if (m.wake === 2) {
    if ((m.family === "hunter" || m.family === "brute") && m.near)
      return { pose: "stalk", row: "stalk" };
    return { pose: "stand", row: "stand" };
  }
  // A swarm keeps no sentinel up: at rest every eye is shut, so the swarm reads as one pale shape.
  if (m.wake === 1 || (m.sentinel && m.family !== "fodder"))
    return { pose: "rest-up", row: "rest-up" };
  return { pose: m.id % 2 === 0 ? "rest" : "rest-low", row: "rest" };
}

/** Lying monster drawings, in the four diagonals. */
export const isLyingMonster = (pose: MPose): boolean =>
  pose === "rest" ||
  pose === "rest-up" ||
  pose === "rest-low" ||
  pose === "fall" ||
  pose === "dead";

/** A monster facing for a lying drawing. */
export const lyingFacing = (f: MFacing): MFacing => nearestDiagonal(f as Facing) as MFacing;

/** How awake a monster is (docs/art.md, section 6): its ink follows this. */
export const REST = 0;
export const ALERT = 1;
export const AWAKE = 2;
/** A monster with a citizen out this near, in tiles, is alert. */
const ALERT_NEAR = 10;
/** Ticks a blow keeps a monster awake: two seconds. */
const STRUCK_TICKS = 2 * TICKS_PER_SECOND;

/**
 * How awake a monster is in the world as the sim has it (docs/art.md, section 6). Awake: it is
 * winding up or recovering from a blow, was struck in the last two seconds, or its pack is going
 * for a citizen within ten tiles. Alert: a citizen out is within ten tiles, its pack is going for
 * one farther off, or it leads its pack, which is the sentinel that shows one darker head. At
 * rest otherwise. A monster in no pack is awake walking with a citizen within ten tiles.
 */
export function wantWake(
  a: Actor,
  pack: PackState | undefined,
  out: readonly Actor[],
  struckTick: number | undefined,
  tick: number,
): number {
  if (a.windup > 0 || a.recover > 0) return AWAKE;
  if (struckTick !== undefined && tick - struckTick < STRUCK_TICKS) return AWAKE;
  const near = (c: Actor): boolean => Math.hypot(c.x - a.x, c.y - a.y) <= ALERT_NEAR;
  if (pack && pack.target !== 0) {
    const quarry = out.find((c) => c.id === pack.target);
    if (quarry) return near(quarry) ? AWAKE : ALERT;
  }
  const seen = out.some(near);
  if (seen && !pack && a.moveTicksLeft > 0) return AWAKE;
  if (seen || pack?.leader === a.id) return ALERT;
  return REST;
}
