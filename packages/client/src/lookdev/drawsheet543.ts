// Mockup hack for #543 (not for main): the model sheets drawn on the landing.
// Each call takes what the old drawing routine was given and picks the nearest
// pose on the sheet; nothing is blended in this still.

import { CITIZEN, CITIZEN_BOX, CITIZEN_TALL, HATS, TOOLS } from "./citizen543.ts";
import { type Draw, INK, shade } from "./draw.ts";
import { assemble, drawPlaced, drawShapes, type Look, type Placed, type Pose, type Shape } from "./model.ts";
import {
  BRUTE,
  BRUTE_BOX,
  BRUTE_TALL,
  HOUND,
  HOUND_BOX,
  HOUND_SHOULDER,
  MITE,
  MITE_BOX,
  MITE_LONG,
  MONSTER_PALETTE,
} from "./monsters543.ts";
import { DEN, DEN_WIDE, PILE, PILE_WIDE, PINE_TALL, PINES, PLACE_PALETTE } from "./places543.ts";

/** The colours a citizen's slots take, from its cloak and hat. */
export function citizenPalette(cloak: number, hood: number): Record<string, number> {
  return {
    cloak,
    cloakShade: shade(cloak, 0.22),
    farSleeve: shade(cloak, 0.38),
    skin: 0xf6e7cc,
    hat: hood,
    hatShade: shade(hood, 0.3),
    steel: 0xdedad0,
    wood: 0x9c7048,
    iron: 0x6a5e54,
    flame: 0xe8a23a,
    leather: 0x8a6a4a,
    ink: INK,
  };
}

export function citizenShapes(pose: Pose, hat: number, tool: string): Shape[] {
  // A bow and a pot are carried upright and a sling hangs, whatever the arm does.
  const turn = tool === "bow" ? 0.12 : tool === "pot" ? 0.2 : tool === "sling" ? Math.PI : null;
  const hand = pose.anchors.hand;
  const p =
    turn === null || !hand
      ? pose
      : { ...pose, anchors: { ...pose.anchors, hand: [hand[0], hand[1], turn, "nearArm"] as const } };
  return assemble(p, { head: HATS[hat % 4] ?? [], hand: TOOLS[tool] ?? TOOLS.blade ?? [] });
}

/** A flat shadow under a body's feet, hard-edged, to the lower right. */
function footShadow(d: Draw, x: number, y: number, w: number): void {
  const pts: number[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    pts.push(d.sx(x + w * 0.12 + Math.cos(a) * w * 0.5, y + 1 + Math.sin(a) * w * 0.13), d.sy(x + w * 0.12 + Math.cos(a) * w * 0.5, y + 1 + Math.sin(a) * w * 0.13));
  }
  d.surface.poly(pts, 12, 0x4a4038, d.strength * 0.2);
}

interface CitizenLike {
  readonly cloak: number;
  readonly hood: number;
  readonly hat: number;
  readonly tool: string;
}

interface CitizenPoseLike {
  readonly face: number;
  readonly lean: number;
  readonly coil: number;
  readonly crouch: number;
  readonly step: number;
  readonly arm: number;
  readonly grip: number;
  readonly down: number;
  readonly flash: boolean;
  readonly tool: string | null;
}

/** The sheet pose nearest the simulation's pose. */
export function citizenKey(p: CitizenPoseLike, tool: string): keyof typeof CITIZEN {
  if (p.coil > 0.2 && p.arm > 1.8) return "coil";
  if (p.lean > 0.3 && p.crouch > 0.15) return "strike";
  if ((tool === "bow" || tool === "sling") && p.grip === 0 && Math.abs(p.arm - 1.5) < 0.01) return "stand";
  if (p.step > 0.3) return "walk";
  return "stand";
}

/** A citizen on the landing, feet at (x, y), `size` px to the top of its head. */
export function sheetCitizen(d: Draw, look: CitizenLike, p: CitizenPoseLike, x: number, y: number, size: number): void {
  const tool = p.tool && p.tool !== "none" ? p.tool : look.tool;
  const known = TOOLS[tool] ? tool : "blade";
  const shapes = citizenShapes(CITIZEN[citizenKey(p, known)], look.hat, p.tool === "none" ? "none" : known);
  const px = (size * CITIZEN_BOX) / CITIZEN_TALL;
  const palette = citizenPalette(look.cloak, look.hood);
  if (Math.abs(p.down) >= 0.5) {
    // Lying: the standing drawing laid on its back or its face.
    d.push();
    d.move(x, y);
    d.turn((p.down < 0 ? -1 : 1) * (Math.PI / 2) * (p.face || 1));
    drawShapes(d, shapes, 0, size * 0.25, px, CITIZEN_BOX, p.face || 1, { palette });
    d.pop();
    return;
  }
  footShadow(d, x, y, size * 0.7);
  drawShapes(d, shapes, x, y, px, CITIZEN_BOX, p.face || 1, { palette });
}

interface BeastLike {
  readonly face: number;
  readonly lunge: number;
  readonly coil: number;
  readonly head: number;
  readonly speed: number;
  readonly wake: number;
  readonly dead: boolean;
}

const monsterLook = (wake: number, ring: number): Look => ({ palette: MONSTER_PALETTE, wake, ring });

/** A hound, `size` px at the shoulder, feet at (x, y). */
export function sheetHound(d: Draw, x: number, y: number, size: number, p: BeastLike, build: number, ring: number): void {
  const key = p.lunge > 0.25 ? "lunge" : p.head < -0.3 || p.speed > 0.3 ? "stalk" : "stand";
  const s = size * [1, 0.94, 1.07][build % 3]!;
  footShadow(d, x, y, s * 2);
  drawShapes(d, HOUND[key].shapes, x, y, (s * HOUND_BOX) / HOUND_SHOULDER, HOUND_BOX, p.face || 1, monsterLook(p.dead ? Math.min(p.wake, 1) : p.wake, p.dead ? 0 : ring));
}

/** A brute, `size` px tall, feet at (x, y). */
export function sheetBrute(d: Draw, x: number, y: number, size: number, p: BeastLike, ring: number): void {
  const key = p.coil > 0.3 ? "rear" : "stand";
  footShadow(d, x, y, size * 1.2);
  drawShapes(d, BRUTE[key].shapes, x, y, (size * BRUTE_BOX) / BRUTE_TALL, BRUTE_BOX, p.face || 1, monsterLook(p.dead ? Math.min(p.wake, 1) : p.wake, p.dead ? 0 : ring));
}

interface MiteLike {
  readonly x: number;
  readonly y: number;
  readonly z?: number;
  readonly face: number;
  readonly build?: number;
  readonly seed: number;
}

/** Mites as one drawing with one contour, `size` px long each. */
export function sheetSwarm(d: Draw, mites: readonly MiteLike[], size: number, wake: number, ring: number): void {
  const k = size / MITE_LONG / (d.zoom || 1);
  const bodies: Placed[] = [...mites]
    .sort((a, b) => a.y - b.y)
    .map((m) => ({
      shapes: (MITE[(m.build ?? m.seed) % 3] as Pose).shapes,
      x: m.x,
      y: m.y - (m.z ?? 0),
      k,
      face: m.face || 1,
    }));
  drawPlaced(d, bodies, monsterLook(wake, ring), (size * MITE_BOX) / MITE_LONG);
}

/** Draws `fn` at the screen point under the origin, with no scale or turn. */
function onScreen(d: Draw, fn: (x: number, y: number) => void): void {
  const x = d.sx(0, 0);
  const y = d.sy(0, 0);
  d.push();
  d.a = 1;
  d.b = 0;
  d.c = 0;
  d.d = 1;
  d.e = 0;
  d.f = 0;
  fn(x, y);
  d.pop();
}

const placeLook: Look = { palette: PLACE_PALETTE };

/** A den with its foot at the origin of the current transform, `wide` px across. */
export function sheetDen(d: Draw, wide: number, build: number): void {
  onScreen(d, (x, y) => drawShapes(d, DEN, x, y, (wide / DEN_WIDE) * 240, 240, build % 2 ? -1 : 1, placeLook));
}

/** A pile of scrap with its foot at the origin of the current transform, `wide` px across. */
export function sheetPile(d: Draw, wide: number, build: number): void {
  onScreen(d, (x, y) => drawShapes(d, PILE, x, y, (wide / PILE_WIDE) * 240, 240, build % 2 ? -1 : 1, placeLook));
}

/** A pine at a point of the current transform, `tall` px for the tallest build, its line at `line`. */
export function sheetPine(d: Draw, x: number, y: number, tall: number, build: number, flip: boolean, line: number): void {
  const sx = d.sx(x, y);
  const sy = d.sy(x, y);
  onScreen(d, () =>
    drawShapes(d, PINES[build % 8] as readonly Shape[], sx, sy, tall, PINE_TALL, flip ? -1 : 1, { palette: PLACE_PALETTE, line }),
  );
}
