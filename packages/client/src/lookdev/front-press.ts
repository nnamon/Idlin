// Sheet poses for the animals at the live front and the one drawing of a
// pack monster going under. Farther in, only groups of backs, eyes and teeth.
import { CREST } from "./beasts.ts";
import { type Draw, FORM, HAIR, INK, PAPER } from "./draw.ts";
import { BRUTE, ELITE, HOUND, MITE } from "./fray.ts";
import { clamp, hash, lerp, smooth } from "./geom.ts";
import type { Frame } from "./landing.ts";
import { drawPressedBody, pressedBodyBounds, type Shape } from "./model.ts";
import {
  BRUTE_TALL,
  bruteShapes,
  HOUND_TALL,
  houndShapes,
  MITE_LONG,
  miteShapes,
} from "./monster-sheet.ts";
import { FRAME } from "./stage.ts";

interface Animal {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly kind: number;
}

interface PressAnimal extends Animal {
  readonly face: -1 | 1;
  readonly lead: boolean;
}

interface PressPose {
  readonly shapes: Shape[];
  readonly bounds: ReturnType<typeof pressedBodyBounds>;
}

const hounds = (
  ["stalk", "walkContact", "walkPassing", "lunge", "walkUp", "stand"] as const
).flatMap((pose) => [0, 1, 2].map((build) => houndShapes(pose, build)));
const mites = (["walkA", "walkB"] as const).flatMap((pose) =>
  [0, 1, 2].map((build) => miteShapes(pose, build)),
);
const brutes = (["walkPassing", "walkContact", "walkDown", "stand"] as const).map((pose) =>
  bruteShapes(pose),
);
const elites = (["walkContact", "walkUp", "stand"] as const).map((pose) =>
  bruteShapes(pose, { elite: true }),
);
const poses: PressPose[][] = [mites, hounds, brutes, elites].map((group) =>
  group.map((shapes) => ({ shapes, bounds: pressedBodyBounds(shapes) })),
);
const measure = [MITE_LONG, HOUND_TALL, BRUTE_TALL, BRUTE_TALL];
const sizeRange = [
  [20, 27],
  [27, 40],
  [46, 58],
  [50, 59],
] as const;
const sinkingSize = [24, 43, 65, 65];

const submerge = (shapes: Shape[]): Shape[] =>
  shapes.map((s) => ({ ...s, pts: s.pts.map((p, i) => (i % 2 ? p * 0.59 : p)) }));
const sinking = [
  submerge(miteShapes("walkB", 1)),
  submerge(houndShapes("hit", 1)),
  submerge(bruteShapes("hit")),
  submerge(bruteShapes("hit", { elite: true })),
];

export function pressChance(depth: number): number {
  return lerp(0.98, 0.26, clamp(depth / 160));
}

const visible = (x: number, y: number, m: number): boolean =>
  x >= FRAME.x0 - m && x <= FRAME.x1 + m && y >= FRAME.y0 - m && y <= FRAME.y1 + m;

const pressPose = (kind: number, id: number): PressPose => {
  const group = poses[kind] as PressPose[];
  return group[id % group.length] as PressPose;
};

function pressSize(kind: number, id: number): number {
  const [small, large] = sizeRange[kind] as readonly [number, number];
  return lerp(small, large, hash(id, 83));
}

interface Segment {
  ax: number;
  ay: number;
  dx: number;
  dy: number;
  hound?: PressAnimal;
}

/** The south bank's fill recedes from the original edge to the new one. */
export interface BankCut {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  readonly inset0: number;
  readonly inset1: number;
}

function southBank(
  edges: readonly (readonly number[])[],
  contours: readonly Segment[][],
  tile: number,
  city: { x: number; y: number },
): { cuts: BankCut[]; edges: number[][] } {
  const cuts: BankCut[] = [];
  const painted = edges.map((edge, k) => {
    const segments = contours[k] as Segment[];
    const line = edge.slice();
    for (const [i, next] of segments.entries()) {
      const { ax: x, ay: y } = next;
      const south = smooth(0, 3, y - city.y - Math.abs(x - city.x) * 0.68);
      if (south === 0) continue;
      const prev = segments[(i + segments.length - 1) % segments.length] as Segment;
      if (prev.dx <= 0 || next.dx <= 0) continue;
      // Only the animals placed by the two pieces at this join can move it.
      // A hound can fit well to one side of its piece on a steep turn.
      const inset = ({ hound, dx, dy }: Segment): number => {
        if (!hound) return 0;
        const height = pressSize(HOUND, hound.id) / tile;
        const facing = smooth(0.65, 0.9, dx / Math.hypot(dx, dy));
        const along = 1 - smooth(0.7, 2, Math.abs(hound.x - x));
        const near = 1 - smooth(0.8, 1.8, Math.abs(hound.y - height - y));
        return clamp(hound.y - height * 0.32 - y, 0, 1.8) * facing * along * near;
      };
      line[i * 2 + 1] = y + south * Math.max(inset(prev), inset(next));
    }
    for (let i = 0; i < edge.length; i += 2) {
      const j = (i + 2) % edge.length;
      const y0 = edge[i + 1] as number;
      const y1 = edge[j + 1] as number;
      const inset0 = (line[i + 1] as number) - y0;
      const inset1 = (line[j + 1] as number) - y1;
      if (inset0 > 0 || inset1 > 0)
        cuts.push({ x0: edge[i] as number, x1: edge[j] as number, y0, y1, inset0, inset1 });
    }
    return line;
  });
  return { cuts, edges: painted };
}

function edgeSegments(edges: readonly (readonly number[])[]): Segment[][] {
  return edges.map((edge) => {
    const segments: Segment[] = [];
    for (let i = 0; i < edge.length; i += 2) {
      const j = (i + 2) % edge.length;
      const ax = edge[i] as number;
      const ay = edge[i + 1] as number;
      const dx = (edge[j] as number) - ax;
      const dy = (edge[j + 1] as number) - ay;
      segments.push({ ax, ay, dx, dy });
    }
    return segments;
  });
}

/** Check a body box against the same edge segments used for the black fill. */
function bodyFit(segments: readonly Segment[], depthAt: (x: number, y: number) => number) {
  const rows = new Map<number, Segment[]>();
  for (const segment of segments) {
    const { ay, dy } = segment;
    for (
      let row = Math.floor(Math.min(ay, ay + dy));
      row <= Math.floor(Math.max(ay, ay + dy));
      row++
    ) {
      const here = rows.get(row);
      if (here) here.push(segment);
      else rows.set(row, [segment]);
    }
  }
  return (x: number, y: number, halfWidth: number, halfHeight: number): boolean => {
    if (depthAt(x, y) <= 0) return false;
    for (let row = Math.floor(y - halfHeight); row <= Math.floor(y + halfHeight); row++) {
      for (const { ax, ay, dx, dy } of rows.get(row) ?? []) {
        const mx = ax + dx / 2 - x;
        const my = ay + dy / 2 - y;
        // A segment misses the box if one of the two axes or its own normal separates them.
        if (
          Math.abs(mx) <= halfWidth + Math.abs(dx) / 2 &&
          Math.abs(my) <= halfHeight + Math.abs(dy) / 2 &&
          Math.abs(mx * dy - my * dx) <= halfWidth * Math.abs(dy) + halfHeight * Math.abs(dx)
        )
          return false;
      }
    }
    // The tile estimate and the cut edge can disagree in the corners. Count
    // crossings from the right to confirm which side contains the whole box.
    let inside = depthAt(Number.POSITIVE_INFINITY, y) > 0;
    for (const { ax, ay, dx, dy } of rows.get(Math.floor(y)) ?? [])
      if (ay > y !== ay + dy > y && ax + ((y - ay) * dx) / dy > x) inside = !inside;
    return inside;
  };
}

/** Move an eye or tooth away from its neighbours within an uneven pocket of black. */
function flecks(d: Draw, x: number, y: number, seed: number, unit: number): void {
  const count = 5 + Math.floor(hash(seed, 23) * 8);
  const spread = lerp(13, 29, hash(seed, 19)) * unit;
  for (let i = 0; i < count; i++) {
    const fx = x + (hash(seed, i, 31) - 0.5) * spread * 2;
    const fy = y + (hash(seed, i, 48) - 0.5) * spread;
    const alpha = lerp(0.35, 0.69, hash(seed, i, 17));
    if (i % 3 === 0) d.fill([fx - 1.3, fy, fx + 1.2, fy - 0.4, fx + 0.1, fy + 2.3], PAPER, alpha);
    else if (i % 3 === 1) {
      d.dot(fx, fy, 1.55, PAPER, alpha);
      d.dot(fx + 4.1, fy + 0.3, 1.15, PAPER, alpha);
    }
  }
}

/** Whole bodies at the edge, then grouped backs, then isolated eyes and teeth. */
export function drawPress(
  d: Draw,
  f: Frame,
  edges: readonly (readonly number[])[],
  depthAt: (x: number, y: number) => number,
  lanternX: number,
  lanternY: number,
  wholeTile: number,
  city: { x: number; y: number },
  ground: (cuts: readonly BankCut[], edges: readonly (readonly number[])[]) => void,
): void {
  // Use a fixed march drawing scale on wide landings so the press does not
  // grow out of proportion as the camera closes. Smaller landings keep theirs.
  const layoutTile = Math.max(17, wholeTile);
  const unit = f.v.T / layoutTile;
  const contours = edgeSegments(edges);
  const segments = contours.flat();
  const fits = bodyFit(segments, depthAt);
  const bodies: PressAnimal[] = [];
  const put = (
    x: number,
    y: number,
    id: number,
    inwardX = 0,
    inwardY = 0,
  ): PressAnimal | undefined => {
    const rank = hash(id, 59);
    const kind = rank < 0.009 ? ELITE : rank < 0.044 ? BRUTE : rank < 0.21 ? MITE : HOUND;
    const lead = inwardX !== 0 || inwardY !== 0;
    const towardCity = x < city.x + lerp(-1, 1, hash(id, 21));
    const acrossBank = kind === HOUND && Math.abs(inwardY) > 0.85;
    const face = towardCity !== (acrossBank && hash(id, 36) < 0.28) ? 1 : -1;
    const { bounds } = pressPose(kind, id);
    const k = pressSize(kind, id) / ((measure[kind] as number) * layoutTile);
    const rim = 1.75 / layoutTile;
    const limit = lead ? 4 : 0;
    // On a broad bank some hounds advance a little behind the lead animals.
    const first = acrossBank && hash(id, 84) < 0.42 ? 0.75 : 0;
    for (let inset = first; inset <= limit; inset += 0.125) {
      const bx = x + inwardX * inset;
      const by = y + inwardY * inset;
      if (
        bounds.every(([mx, my, rx, ry]) =>
          fits(bx + mx * k * face, by + my * k, rx * k + rim, ry * k + rim),
        )
      ) {
        const body: PressAnimal = { id, x: bx, y: by, kind, face, lead };
        bodies.push(body);
        return body;
      }
    }
  };
  for (const segment of segments) {
    const { ax, ay, dx, dy } = segment;
    const length = Math.hypot(dx, dy);
    if (length === 0) continue;
    // Unchanged pieces of the edge keep their animals when nearby tiles are taken.
    const id = Math.floor(
      hash(Math.round((ax + dx / 2) * 8), Math.round((ay + dy / 2) * 8), 181) * 1_000_000,
    );
    const rank = hash(id, 59);
    if (rank >= 0.044 && hash(id, 7) > Math.min(0.96, (length * layoutTile) / 26)) continue;
    const along = lerp(0.2, 0.8, hash(id, 81));
    const back = lerp(1, 6, hash(id, 17)) / layoutTile;
    const inwardX = -dy / length;
    const inwardY = dx / length;
    const body = put(
      ax + dx * along + inwardX * back,
      ay + dy * along + inwardY * back,
      id,
      inwardX,
      inwardY,
    );
    if (body?.kind === HOUND) segment.hound = body;
  }
  const painted = southBank(edges, contours, layoutTile, city);
  ground(painted.cuts, painted.edges);

  const fit = (
    sx: (x: number) => number,
    lo: number,
    hi: number,
    step: number,
  ): [number, number] => [
    Math.floor((lo - sx(0) - 75 * unit) / (f.v.T * step)),
    Math.ceil((hi - sx(0) + 75 * unit) / (f.v.T * step)),
  ];
  const walk = (
    step: number,
    salt: number,
    draw: (x: number, y: number, id: number) => void,
  ): void => {
    const [x0, x1] = fit(f.sx, FRAME.x0, FRAME.x1, step);
    const [y0, y1] = fit(f.sy, FRAME.y0, FRAME.y1, step);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const id = Math.floor(hash(x, y, salt) * 1_000_000);
        draw(
          (x + lerp(0.12, 0.88, hash(id, 17))) * step,
          (y + lerp(0.12, 0.88, hash(id, 29))) * step,
          id,
        );
      }
  };

  walk(4, 95, (x, y, id) => {
    if (depthAt(x, y) * layoutTile > 160) flecks(d, f.sx(x), f.sy(y), id, unit);
  });
  const ink = d.ink;
  d.ink = PAPER;
  walk(2.1, 94, (x, y, id) => {
    const depth = depthAt(x, y) * layoutTile;
    if (depth < 70 || depth > 168 || hash(id, 73) > pressChance(depth)) return;
    const face = f.sx(x) < lanternX ? 1 : -1;
    const n = 2 + Math.floor(hash(id, 91) * 4);
    for (let i = 0; i < n; i++) {
      const tx = x + ((hash(id, i, 27) - 0.5) * 50) / layoutTile;
      const ty = y + ((hash(id, i, 31) - 0.5) * 34) / layoutTile;
      const back = depthAt(tx, ty) * layoutTile;
      if (back < 62 || back > 174) continue;
      const bx = f.sx(tx);
      const by = f.sy(ty);
      const s = lerp(10, 23, hash(id, i, 72)) * unit;
      const rise = lerp(0.16, 0.42, hash(id, i, 79));
      const alpha = lerp(0.28, 0.62, hash(id, i, 63)) * lerp(1, 0.62, clamp(back / 160));
      d.curve(
        [
          bx - s * face,
          by,
          bx - s * 0.33 * face,
          by - s * rise,
          bx + s * 0.22 * face,
          by - s * rise * 0.74,
          bx + s * 0.5 * face,
          by - s * 0.13,
        ],
        i % 3 ? HAIR : FORM,
        id + i,
        false,
        alpha,
      );
      if (hash(id, i, 65) < 0.62) d.dot(bx + s * 0.65 * face, by, 1.35, PAPER, alpha + 0.1);
    }
  });
  d.ink = ink;
  walk(1.4, 93, (x, y, id) => {
    const depth = depthAt(x, y) * layoutTile;
    if (depth > 16 && depth <= 61 && hash(id, 54) < pressChance(depth)) put(x, y, id);
  });

  // The first rank stands clear of the marks behind it. Keep the taller
  // animals' heads and striking arms readable through the smaller bodies.
  bodies.sort((a, b) => +a.lead - +b.lead || +(a.kind >= BRUTE) - +(b.kind >= BRUTE) || a.y - b.y);
  for (const animal of bodies) {
    const x = f.sx(animal.x);
    const y = f.sy(animal.y);
    if (visible(x, y, 75 * unit)) drawAnimal(d, { ...animal, x, y }, unit, lanternX, lanternY);
  }
}

/** The front takes the feet; the shoulder, head and wash break the ink for one tick. */
export function drawDrowning(
  d: Draw,
  f: Frame,
  animal: Animal,
  lanternX: number,
  lanternY: number,
): void {
  const x = f.sx(animal.x);
  const y = f.sy(animal.y);
  if (visible(x, y, 75)) drawAnimal(d, { ...animal, x, y }, f.size / 40, lanternX, lanternY);
}

function drawAnimal(
  d: Draw,
  animal: Animal | PressAnimal,
  unit: number,
  lanternX: number,
  lanternY: number,
): void {
  const { x, y, id, kind } = animal;
  const press = "lead" in animal ? animal : undefined;
  const drowned = press === undefined;
  const shapes = drowned ? (sinking[kind] as Shape[]) : pressPose(kind, id).shapes;
  const tall = measure[kind] as number;
  const size = (drowned ? (sinkingSize[kind] as number) : pressSize(kind, id)) * unit;
  const dx = lanternX - x;
  const dy = lanternY - (y - size * 0.4);
  const length = Math.hypot(dx, dy) || 1;
  const face =
    press?.face ?? (Math.abs(dx) < length * 0.15 ? (hash(id, 21) < 0.5 ? -1 : 1) : dx < 0 ? -1 : 1);
  const glint = drowned ? 1 : lerp(0.2, 0.62, hash(id, 79));
  const wash = press?.lead ? (kind >= BRUTE ? 0.2 : lerp(0.11, 0.25, hash(id, 67))) : 0;
  drawPressedBody(
    d,
    { x, y, face, k: size / tall, seed: id, shapes },
    size,
    dx / length,
    dy / length,
    kind === ELITE && !drowned ? CREST : INK,
    glint,
    wash,
  );
  if (drowned) {
    const ink = d.ink;
    d.ink = PAPER;
    d.curve(
      [x - size * 0.6, y - 2, x - size * 0.38, y + 2, x - size * 0.12, y + 3],
      FORM,
      id,
      false,
      0.8,
    );
    d.curve(
      [x + size * 0.18, y + 4, x + size * 0.42, y + 2, x + size * 0.62, y - 2],
      FORM,
      id + 1,
      false,
      0.8,
    );
    d.ink = ink;
  }
}
