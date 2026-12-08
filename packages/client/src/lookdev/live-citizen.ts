import { TICKS_PER_SECOND } from "@idlin/sim";
import {
  aboardShapes,
  CITIZEN_TALL,
  type CitizenPose,
  COLLAR_DEEP,
  cachedShapes,
  citizenPalette,
  citizenShapes,
  drawingFor,
  type Family,
  type Haul,
  HEAD_ACROSS,
  haulKey,
  headShapes,
  type Kit,
  NO_HAUL,
  poleAnchor,
  type Work,
} from "./citizen-sheet.ts";
import { Draw, shade } from "./draw.ts";
import { type CitizenNow, lowLife } from "./feed.ts";
import { BLOW, BLOW_CONTACT, handOf, type Look, type Pose } from "./figure.ts";
import { ACT } from "./fray.ts";
import { lerp } from "./geom.ts";
import { drawPose, type Look as Pen, type Shape } from "./model.ts";
import { CanvasSurface } from "./surface.ts";

const WALK = ["walkContact", "walkDown", "walkPassing", "walkUp"] as const;
const STILL: Readonly<Partial<Record<number, CitizenPose>>> = {
  [ACT.idle]: "stand",
  [ACT.take]: "take",
  [ACT.hurt]: "hit",
  [ACT.thrown]: "fall",
  [ACT.down]: "down",
  [ACT.kneel]: "kneel",
};
const STROKES: Readonly<
  Record<
    Family,
    {
      readonly at: number;
      readonly poses: readonly [CitizenPose, CitizenPose, CitizenPose];
    }
  >
> = {
  blade: { at: BLOW_CONTACT, poses: ["coil", "contact", "follow"] },
  maul: { at: 0.42, poses: ["maulLift", "maulContact", "maulFollow"] },
  spear: { at: 0.3, poses: ["thrustCoil", "thrustContact", "thrustFollow"] },
  bow: { at: 0.15, poses: ["draw", "loose", "loose"] },
};

export interface LiveFigure {
  readonly drawing: CitizenPose;
  readonly kit: Kit;
  readonly face: 1 | -1;
  readonly haul?: Haul;
  readonly work?: Work;
  readonly stowed?: Family | undefined;
  readonly aboard?: boolean;
  readonly flash?: boolean;
  readonly airborne?: boolean;
}

const familyOf = (weapon: string): Family | null =>
  weapon === "blade" || weapon === "maul" || weapon === "spear" || weapon === "bow" ? weapon : null;
const kitOf = (look: Look, weapon: string): Kit =>
  look.sheetKit ?? { family: familyOf(weapon), head: 0, coat: 0, base: 0 };
const faceOf = (face: number): 1 | -1 => (face < 0 ? -1 : 1);
const stride = (phase: number): CitizenPose =>
  WALK[Math.floor((((phase % 1) + 1) % 1) * 4)] ?? "walkContact";

/** The current viewer clock selects a sheet drawing. The sim owns the feet and the facing. */
export function groundFigure(c: CitizenNow, haul: Haul, workPose?: Pose): LiveFigure {
  const { act, since } = c.body;
  const kit = kitOf(c.look, c.weapon);
  const face = faceOf(c.body.face);
  const wounded = lowLife(c.life);
  let drawing = STILL[act] ?? "stand";
  let flash = false;
  if (act === ACT.down && c.rescue && !c.line && since < 0.2) drawing = "fall";
  if (act === ACT.idle && wounded) drawing = "stoop";
  else if (act === ACT.walk || act === ACT.run) {
    const run = act === ACT.run;
    if (wounded) drawing = (c.stepProgress ?? 0) < 0.5 ? "limpContact" : "limpPassing";
    else
      drawing = stride((since * (run ? 5.2 : 3.4) * (c.pace ?? 1) + c.look.id) / (run ? 3.4 : 2.1));
  }
  if (act === ACT.swing || act === ACT.shoot) {
    const family = kit.family ?? "blade";
    const { at, poses } = STROKES[family];
    if (family === "bow" && c.windingUp !== undefined) {
      // The sim starts recovery on the tick it spawns the arrow.
      drawing = c.windingUp ? "draw" : "loose";
    } else if (since < at) drawing = family === "maul" && since >= at * 0.6 ? "maulTop" : poses[0];
    else if (since < at + 0.1) {
      drawing = poses[1];
      flash = family !== "bow";
    } else if (since < at + BLOW.follow) drawing = poses[2];
  }
  if (act === ACT.work && c.work) {
    const { kind, left, dy } = c.work;
    const held = { face, haul, kit: { ...kit, family: null }, stowed: kit.family ?? undefined };
    if (kind === "chest")
      return {
        ...held,
        drawing: "workChest",
        work: { near: [72, -38], far: [86, -47], angle: 0, tool: null },
      };
    if (kind === "pile") {
      const reach = left > 6;
      return {
        ...held,
        drawing: "workPile",
        work: {
          near: [80, reach ? -22 : -48],
          far: [104, reach ? -26 : -52],
          angle: 0,
          tool: reach ? null : "scrap",
        },
      };
    }
    const work: Work =
      left > 6
        ? { near: [68, -150], far: [38, -122], angle: 0.65, tool: "pick" }
        : dy < 0
          ? { near: [72, -108], far: [41, -114], angle: 1.4, tool: "pick" }
          : { near: [78, -65], far: [50, -87], angle: 2.1, tool: "pick" };
    return { ...held, drawing: "workSeam", work };
  }
  if (act === ACT.work && workPose) return worker(workPose, c.chest ? "take" : "stand", kit, haul);
  if (c.line && c.line.done > 0)
    return {
      drawing,
      face,
      kit: { ...kit, family: null },
      haul,
      stowed: kit.family ?? undefined,
      airborne: c.line !== undefined,
    };
  return { drawing, face, kit, haul, flash, airborne: act === ACT.thrown && c.body.z > 0.02 };
}

function worker(p: Pose, drawing: CitizenPose, kit: Kit, haul: Haul): LiveFigure {
  // Sample the existing station motion in finite drawings. Hands are still part of the sheet's
  // arms, and tool geometry starts at the resulting fist. The feet stay at the station.
  const snap = (n: number): number => Math.round(n * 12) / 12;
  const pose = {
    ...p,
    arm: snap(p.arm),
    arm2: snap(p.arm2),
    lean: snap(p.lean),
    crouch: snap(p.crouch),
  };
  const hand = (far: boolean): Work["near"] => {
    const [x, y] = handOf(pose, far);
    return [(x * CITIZEN_TALL) / 3, (y * CITIZEN_TALL) / 3];
  };
  const tool = p.tool === "hammer" || p.tool === "pole" || p.tool === "ladle" ? p.tool : null;
  return {
    drawing,
    face: faceOf(p.face),
    kit: { ...kit, family: null },
    haul,
    stowed: kit.family ?? undefined,
    work: { near: hand(false), far: hand(true), angle: Math.PI - snap(p.arm + p.grip), tool },
  };
}

export function deckFigure(look: Look, p: Pose, duty: boolean, aboard: boolean): LiveFigure {
  const kit = kitOf(look, p.tool ?? look.tool);
  const face = faceOf(p.face);
  if (aboard) return { drawing: "stand", face, kit, aboard: true };
  const haul: Haul = p.haul > 0 ? { fill: p.haul >= 1 ? 2 : 1, pennants: [] } : NO_HAUL;
  const drawing =
    Math.abs(p.down) > 0.5 ? "down" : p.sit > 0 ? "rest" : p.step > 0 ? stride(p.stride) : "stand";
  if (duty && drawing !== "down" && drawing !== "rest" && p.haul === 0)
    return worker(p, drawing, kit, haul);
  if (drawing === "down") return { drawing, face, kit: { ...kit, family: null }, haul };
  if (duty || p.haul > 0 || drawing === "rest")
    return { drawing, face, kit: { ...kit, family: null }, haul, stowed: kit.family ?? undefined };
  return { drawing, face, kit, haul };
}

/** The ladle turns in the cook's near hand while the weapon hangs behind the shoulder. */
export function galleyFigure(look: Look, p: Pose, t: number): LiveFigure {
  const kit = kitOf(look, look.tool);
  const beat = Math.floor(((t + 1e-6) * TICKS_PER_SECOND) / 4) % 4;
  const lift = beat === 0 ? 2 : beat === 2 ? 0 : 1;
  return {
    drawing: "workGalley",
    face: faceOf(p.face),
    kit: { ...kit, family: null },
    stowed: kit.family ?? undefined,
    work: {
      near: [66 - 3 * lift, -136 - 3 * lift],
      far: [12, -102],
      angle: Math.PI / 2 + 0.19 - 0.1 * lift,
      tool: "ladle",
    },
  };
}

/** The collar starts under the 9 px head, above the deck point. */
export const LANDED_HEAD_SIZE = (9 * CITIZEN_TALL) / HEAD_ACROSS;

function shapesOf(look: Look, f: LiveFigure, px = 0): readonly Shape[] {
  if (f.aboard) return aboardShapes(f.kit.head, look.hat);
  const drawing = drawingFor(f.drawing, f.kit.family, px);
  if (f.work || f.stowed)
    return citizenShapes(drawing, f.kit, look.hat, look.id % 4, f.haul, f.work, f.stowed);
  return cachedShapes(drawing, f.kit, look.hat, look.id % 4, f.haul ?? NO_HAUL);
}

type Box = [number, number, number, number];
function bounds(shapes: readonly Shape[], px: number, face: 1 | -1): Box {
  const scale = px / CITIZEN_TALL;
  const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const s of shapes) {
    if ((s.from !== undefined && s.from > px) || (s.face !== undefined && s.face !== face))
      continue;
    for (let i = 0; i < s.pts.length; i += 2) {
      const x = (s.pts[i] as number) * scale * face;
      const y = (s.pts[i + 1] as number) * scale;
      box[0] = Math.min(box[0], x);
      box[1] = Math.min(box[1], y);
      box[2] = Math.max(box[2], x);
      box[3] = Math.max(box[3], y);
    }
  }
  return box;
}

const sizeOf = (px: number): number => Math.max(1, Math.floor(px));
const yOf = (f: LiveFigure, y: number, px: number): number =>
  f.aboard ? y - ((1 + COLLAR_DEEP) * px) / CITIZEN_TALL : y;
const headBounds = new Map<string, Box>();
const kitKey = (k: Kit): string => `${k.family}/${k.head}/${k.coat}/${k.base}`;

export function figureHead(look: Look, f: LiveFigure, x: number, y: number, px: number): Box {
  // Arms, stowed kit, dye and bags cannot change the position of a head.
  const size = sizeOf(px);
  const k = `${f.aboard}/${f.drawing}/${kitKey(f.kit)}/${look.hat}/${size}/${f.face}`;
  let b = headBounds.get(k);
  if (!b) {
    const shapes = f.aboard
      ? aboardShapes(f.kit.head, look.hat)
      : cachedShapes(
          drawingFor(f.drawing, f.kit.family, size),
          f.kit,
          look.hat,
          look.id % 4,
          NO_HAUL,
        );
    b = bounds(headShapes(shapes, f.kit.head, look.hat), size, f.face);
    if (headBounds.size >= 4096) headBounds.clear();
    headBounds.set(k, b);
  }
  const base = yOf(f, y, size);
  return [x + b[0] - 2, base + b[1] - 2, x + b[2] + 2, base + b[3] + 2];
}

/** Screen span of both boots, including the gap that opens between them during a step. */
export function figureBootSpan(
  look: Look,
  f: LiveFigure,
  x: number,
  y: number,
  px: number,
): Box | undefined {
  const size = sizeOf(px);
  const boots = shapesOf(look, f, size).filter(
    (shape) => shape.name === "nearBoot" || shape.name === "farBoot",
  );
  if (boots.length === 0) return undefined;
  const [left, top, right, bottom] = bounds(boots, size, f.face);
  return [x + left, y + top, x + right, y + bottom];
}

/** The figure's painted extent, including what sticks out past the lettering box. */
export function figureInkBounds(look: Look, f: LiveFigure, x: number, y: number, px: number): Box {
  const size = sizeOf(px);
  const [left, top, right, bottom] = bounds(shapesOf(look, f, size), size, f.face);
  const pad = 2;
  return [x + left - pad, y + top - pad, x + right + pad, y + bottom + pad];
}

export function raisedAt(
  f: LiveFigure,
  x: number,
  y: number,
  px: number,
  inHand: boolean,
): [number, number] {
  const a = poleAnchor(f.drawing, f.kit, inHand);
  const k = sizeOf(px) / CITIZEN_TALL;
  return [x + a.x * k * f.face, y + a.y * k];
}

/** The visible span of the sack's strap, from the shoulder side out across the sack. */
export function raisedPackStrap(
  look: Look,
  f: LiveFigure,
  x: number,
  y: number,
  px: number,
): [number, number, number, number] | undefined {
  const strap = shapesOf(look, f).find((s) => s.name === "sackStrap");
  if (!strap) return undefined;
  const [ax, ay, bx, by, cx, cy, dx, dy] = strap.pts as readonly [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const nearX = (bx + cx) / 2;
  const nearY = (by + cy) / 2;
  const farX = (ax + dx) / 2;
  const farY = (ay + dy) / 2;
  const k = sizeOf(px) / CITIZEN_TALL;
  return [
    x + lerp(nearX, farX, 0.2) * k * f.face,
    y + lerp(nearY, farY, 0.2) * k,
    x + lerp(nearX, farX, 0.75) * k * f.face,
    y + lerp(nearY, farY, 0.75) * k,
  ];
}

/** Recover the sack under a raised pole where the crowd hides its attachment. */
export function drawRaisedSack(
  d: Draw,
  look: Look,
  f: LiveFigure,
  x: number,
  y: number,
  px: number,
): void {
  const sack = shapesOf(look, f).filter(
    (s) => s.name === "sack" || s.name === "sackShade" || s.name === "sackStrap",
  );
  drawPose(d, sack, x, y, sizeOf(px), CITIZEN_TALL, f.face, 0, penOf(look, f, false));
}

interface Bitmap {
  readonly image: HTMLCanvasElement;
  readonly left: number;
  readonly top: number;
  readonly bytes: number;
}
const bitmaps = new Map<string, Bitmap>();
const CACHE_BYTES = 24 * 1024 * 1024;
let bytes = 0;
let hits = 0;
let lookups = 0;
export const citizenCacheStats = () => ({ entries: bitmaps.size, bytes, hits, lookups });

const STOOP_EDGE = ["head", "bandana", "helm", "tunic", "nearArm", "nearPauldron"];
const LIMP_EDGE = ["nearBoot", "farBoot"];

function penOf(look: Look, f: LiveFigure, cover: boolean): Pen {
  const limp = f.drawing === "limpContact" || f.drawing === "limpPassing";
  return {
    palette: citizenPalette(look.cloak, look.hood, look.id),
    registered: true,
    noShadow: f.airborne === true,
    ...(cover ? { cover: shade(look.cloak, 0.25) } : { flash: f.flash === true }),
    ...(f.drawing === "stoop"
      ? { paperEdge: STOOP_EDGE }
      : cover && limp
        ? { paperEdge: LIMP_EDGE }
        : {}),
  };
}

/** One bitmap for a visible drawing. A new placement changes only where its foot lands. */
export function drawLiveCitizen(
  d: Draw,
  look: Look,
  f: LiveFigure,
  x: number,
  y: number,
  px: number,
  cover = false,
): void {
  const size = sizeOf(px);
  y = yOf(f, y, size);
  const drawing = f.aboard ? "aboard" : drawingFor(f.drawing, f.kit.family, size);
  const paint = (dest: Draw, x: number, y: number): void =>
    drawPose(
      dest,
      shapesOf(look, f, size),
      x,
      y,
      size,
      CITIZEN_TALL,
      f.face,
      0,
      penOf(look, f, cover),
    );
  if (
    !d.surface.sprite ||
    typeof document === "undefined" ||
    d.a <= 0 ||
    d.a !== d.d ||
    d.b ||
    d.c
  ) {
    paint(d, x, y);
    return;
  }
  const work = f.work && [...f.work.near, ...f.work.far, f.work.angle, f.work.tool].join("/");
  const key = `${drawing} ${kitKey(f.kit)} ${look.cloak} ${look.hood} ${look.hat} ${look.id % 4} ${size} ${f.face} ${cover ? "cover" : f.flash ? "flash" : "colour"} ${haulKey(f.haul ?? NO_HAUL)} ${work ?? ""} ${f.stowed ?? ""} ${f.airborne ? 1 : 0}`;
  lookups++;
  let bitmap = bitmaps.get(key);
  if (bitmap) {
    hits++;
    bitmaps.delete(key);
  } else {
    const b = bounds(shapesOf(look, f, size), size, f.face);
    // Clear space for the contour, rounded corners and the sampler's transparent border.
    const pad = 4 + Math.ceil(size * 0.06);
    const left = Math.floor(b[0]) - pad;
    const top = Math.floor(b[1]) - pad;
    const image = document.createElement("canvas");
    image.width = Math.ceil(b[2]) + pad - left;
    image.height = Math.ceil(b[3]) + pad - top;
    paint(new Draw(new CanvasSurface(image, null)), -left, -top);
    bitmap = { image, left, top, bytes: image.width * image.height * 4 };
    bytes += bitmap.bytes;
    for (const [k, old] of bitmaps) {
      if (bytes <= CACHE_BYTES) break;
      bitmaps.delete(k);
      bytes -= old.bytes;
    }
  }
  bitmaps.set(key, bitmap);
  if (
    !d.surface.sprite(bitmap.image, d.sx(x, y) + bitmap.left, d.sy(x, y) + bitmap.top, d.strength)
  )
    paint(d, x, y);
}
