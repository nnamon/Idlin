import {
  BIOMES,
  CITIES,
  type CitySize,
  type Edge,
  frontOf,
  GATHER,
  type Landing,
  type LandingInput,
  landingFor,
  landingGround,
  MARCH,
  MARCH_TICKS,
  SIGHTING,
  SIZE_CLASSES,
  SIZES,
  TERRAINS,
} from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { DYE_TONES, DYES, INK, IRON } from "../citizen/look.ts";
import { RED } from "../lookdev/beasts.ts";
import { FACINGS, LEADER } from "../lookdev/c-monster.ts";
import {
  ARRIVE,
  bandFront,
  bodiesAt,
  bodyCount,
  clumpOf,
  drawnWidth,
  duskIndex,
  duskMask,
  duskOf,
  facingToward,
  frontOnRay,
  frontTangent,
  gatheredShare,
  type Body as HordeBody,
  heldAt,
  horde,
  hordeLanes,
  LANES,
  PACE,
  pacedAt,
  packOf,
  SWEEP,
} from "./black.ts";
import { CITY_PARTS, cityDust, cityParts, citySky, DECK_Z } from "./city.ts";
import { coloursOf, type Drawing, packDrawings } from "./draw.ts";
import { MARKED, MARKER_TALL, markerDrawing, PLATE as UNIQUE_PLATE } from "./drops.ts";
import {
  contours,
  curves,
  GROUND_LAYERS,
  gridOf,
  longestStraight,
  MOST_EXITS,
  PAD,
  pathTiles,
  planGround,
  type Ring,
  segmentHits,
  smooth,
  TERRAIN_DRAWN,
  trails,
  WASHES,
  yardDistance,
  yardStrands,
} from "./ground.ts";
import { HORDE_DRAWINGS, PLATE } from "./live.ts";
import {
  apart,
  DUSK,
  DYE_APART,
  dusked,
  HIDES,
  HORDE_HIDES,
  HORDE_OUTLINE,
  HORDE_RIM,
  MEADOW,
} from "./palette.ts";

/** Every tone of every family's hide, as packs at rest are drawn. */
const HIDE_TONES = [...new Set(Object.values(HIDES).flat())];

import {
  BUILDS,
  OPEN_CHEST_TALL,
  PLACE_KINDS,
  type PlaceKind,
  placeDrawing,
  reachOf,
  SIM_PLACES,
  SITE_BOX,
} from "./places.ts";
import { DEPTH, SHEAR, toScreen, toTile } from "./project.ts";
import { standKey } from "./scene.ts";

const MONSTER_RED = `#${RED.toString(16).padStart(6, "0")}`;

/** WCAG relative luminance and contrast ratio. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

const SIDES: readonly Edge[] = ["north", "east", "south", "west"];

/** Every landing the generator cuts for either city, in every biome, at two seeds. */
function everyLanding(): { size: CitySize; input: LandingInput; landing: Landing }[] {
  const out: { size: CitySize; input: LandingInput; landing: Landing }[] = [];
  for (const size of [1, 2] as const)
    for (const cls of SIZE_CLASSES) {
      if (!SIZES[size][cls]) continue;
      // Every seed of a long run; the gate takes one.
      for (const biome of BIOMES)
        for (const seed of process.env.IDLIN_LONG ? [1, 7, 13] : [1]) {
          const input = { seed, size: cls, biome, level: 5 };
          out.push({ size, input, landing: landingFor(size, input) });
        }
    }
  return out;
}

const LANDINGS = everyLanding();

function everyDrawing(): Drawing[] {
  const out: Drawing[] = [];
  for (const px of [40, 65]) {
    for (const kind of PLACE_KINDS)
      for (let b = 0; b < BUILDS[kind]; b++) out.push(placeDrawing(kind, b, px));
    for (const kind of MARKED)
      out.push(markerDrawing(kind, px, kind === "unique" ? "Last Call" : ""));
  }
  for (const size of [1, 2] as const) {
    for (const side of [null, ...SIDES])
      for (const p of cityParts(size, 30, side)) out.push(p.drawing);
    for (let beat = 0; beat < 4; beat++) out.push(citySky(size, 30, beat).drawing);
    for (const stage of [0, 1, 2] as const)
      for (const p of cityDust(size, 30, stage)) out.push(p.drawing);
  }
  return out;
}

function hueSat(hex: string): [number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (max !== min) {
    if (max === r) h = (((g - b) / (max - min)) % 6) * 60;
    else if (max === g) h = ((b - r) / (max - min) + 2) * 60;
    else h = ((r - g) / (max - min) + 4) * 60;
  }
  return [(h + 360) % 360, s];
}

describe("the landing set", () => {
  it(`draws every terrain the landing lays, on all ${LANDINGS.length} landings, with the ramp up and down`, () => {
    const cityLayers = new Set(["city:deck", "city:ramp", "city:hull"]);
    const layers = new Set<string>(GROUND_LAYERS);
    const seen = new Set<string>();
    for (const { size, input, landing } of LANDINGS) {
      const tiles = [
        ...landing.tiles,
        ...landingGround(size, input, false).map.tiles,
        ...landingGround(size, input, true).map.tiles,
      ];
      for (const t of new Set(tiles)) {
        const name = TERRAINS[t] as (typeof TERRAINS)[number];
        seen.add(name);
        const drawn = TERRAIN_DRAWN[name];
        expect(drawn, `${name} on ${landing.name}`).toBeDefined();
        expect(
          layers.has(drawn as string) || cityLayers.has(drawn as string),
          `${name} → ${drawn}`,
        ).toBe(true);
      }
    }
    // The landings do lay these; a generator change that drops one should be looked at here.
    for (const t of [
      "grass",
      "path",
      "water",
      "rock",
      "tree",
      "dark_tree",
      "den",
      "deck",
      "ramp",
      "lee",
    ])
      expect(seen.has(t), t).toBe(true);
  });

  it("knows every list of things the sim stands on a landing", () => {
    // Read off the landing itself: any list of positions on it is a place list SIM_PLACES draws,
    // or one of these, which are not things stood on the ground: the horde's gaps, the wall's
    // stations, the layout graph, and the map's named points and resource nodes.
    const notPlaces = new Set(["entries", "stations", "passages", "districts", "places", "nodes"]);
    for (const { landing } of LANDINGS)
      for (const [key, value] of Object.entries(landing)) {
        if (!Array.isArray(value) || value.length === 0) continue;
        const first = value[0] as { x?: unknown; y?: unknown };
        if (typeof first !== "object" || typeof first.x !== "number" || typeof first.y !== "number")
          continue;
        if (notPlaces.has(key)) continue;
        expect(Object.keys(SIM_PLACES), `${landing.name}: ${key} has no drawing`).toContain(key);
      }
  });

  it("stands a drawing for every place the sim lays, on every landing", () => {
    for (const { landing } of LANDINGS) {
      const plan = planGround(landing);
      let laid = 0;
      for (const [list, kind] of Object.entries(SIM_PLACES)) {
        const places = (landing as unknown as Record<string, readonly unknown[]>)[list];
        expect(Array.isArray(places), `${landing.name} has ${list}`).toBe(true);
        laid += (places as readonly unknown[]).length;
        expect(PLACE_KINDS).toContain(kind);
      }
      expect(plan.places.length, landing.name).toBe(laid);
      for (const p of plan.places) {
        const d = placeDrawing(p.kind as PlaceKind, p.build, 40);
        expect(d.ops.length).toBeGreaterThan(0);
        expect(d.box[3] - d.box[1]).toBeGreaterThan(2);
      }
    }
  });

  it("gives every place three builds or more, and every kind of tree five", () => {
    for (const kind of PLACE_KINDS) expect(BUILDS[kind], kind).toBeGreaterThanOrEqual(3);
    expect(BUILDS.tree).toBe(5);
    expect(BUILDS.dark_tree).toBe(5);
    for (const kind of PLACE_KINDS)
      for (let b = 0; b < BUILDS[kind]; b++)
        for (let c = b + 1; c < BUILDS[kind]; c++)
          expect(placeDrawing(kind, b, 40).ops, `${kind} ${b} and ${c}`).not.toEqual(
            placeDrawing(kind, c, 40).ops,
          );
  });

  it("keeps each site about the size of the stand-in box the workers were drawn to", () => {
    const sites: [PlaceKind, keyof typeof SITE_BOX, number][] = [
      ["seam", "seam", SITE_BOX.seam.tall],
      ["heap", "heap", SITE_BOX.heap.tall],
      ["chest", "chest", SITE_BOX.chest.tall],
      ["chest-open", "chest", OPEN_CHEST_TALL],
    ];
    for (const [kind, site, tall] of sites)
      for (let b = 0; b < BUILDS[kind]; b++) {
        const [x0, x1, y0, y1, z1] = reachOf(kind, b);
        expect(z1, `${kind} ${b} height`).toBeLessThanOrEqual(tall * 1.15);
        expect(z1, `${kind} ${b} height`).toBeGreaterThanOrEqual(tall * 0.6);
        expect(x1 - x0, `${kind} ${b} width`).toBeLessThanOrEqual(SITE_BOX[site].wide * 1.3);
        expect(y1 - y0, `${kind} ${b} depth`).toBeLessThanOrEqual(
          Math.max(SITE_BOX[site].wide, SITE_BOX[site].deep) * 1.3,
        );
      }
  });

  it("puts a site's work points on the side the worker stands", () => {
    for (const kind of ["seam", "heap", "chest", "chest-open"] as const)
      for (let b = 0; b < BUILDS[kind]; b++) {
        const w = placeDrawing(kind, b, 40).works;
        expect(w, `${kind} ${b}`).toBeDefined();
        const { N, E, S, W } = w as Required<NonNullable<typeof w>>;
        // Facing W the worker stands east of the site, so further right than one facing E.
        expect(W[0], `${kind} ${b}`).toBeGreaterThan(E[0]);
        // Facing N the worker stands south, so lower on the screen than one facing S.
        expect(N[1], `${kind} ${b}`).toBeGreaterThan(S[1]);
      }
    expect(placeDrawing("den", 0, 40).works).toBeUndefined();
  });

  it("stands each drop marker at its height in citizens", () => {
    for (const px of [40, 65])
      for (const kind of MARKED) {
        const d = markerDrawing(kind, px, kind === "unique" ? "Last Call" : "");
        const tall = -d.box[1] / px;
        expect(tall, `${kind} at ${px}`).toBeGreaterThan(MARKER_TALL[kind] * 0.85);
        expect(tall, `${kind} at ${px}`).toBeLessThan(MARKER_TALL[kind] * 1.15);
      }
    expect(
      markerDrawing("unique", 40, "Last Call").ops.some(
        (o) => o.k === "text" && o.s === "Last Call",
      ),
    ).toBe(true);
  });

  it("projects tiles on the citizens' bearing, and back", () => {
    const v = { tile: 30, ox: 412, oy: 97 };
    const [ax, ay] = toScreen(v, 10, 10);
    const [bx, by] = toScreen(v, 10, 9);
    expect((bx - ax) / 30).toBeCloseTo(SHEAR, 6);
    expect((ay - by) / 30).toBeCloseTo(DEPTH, 6);
    expect(SHEAR).toBeCloseTo(0.179, 3);
    expect(DEPTH).toBeCloseTo(0.467, 3);
    for (const [x, y] of [
      [0, 0],
      [13.5, 6.25],
      [143, 80],
    ] as const) {
      const [sx, sy] = toScreen(v, x, y);
      const [tx, ty] = toTile(v, sx, sy);
      expect(tx).toBeCloseTo(x, 9);
      expect(ty).toBeCloseTo(y, 9);
    }
  });

  it("keeps the monsters' violet and their red out of the set", () => {
    const colours = new Set<string>();
    for (const d of everyDrawing()) for (const c of coloursOf(d)) colours.add(c.slice(0, 7));
    for (const wash of Object.values(WASHES))
      for (const c of Object.values(wash).flat())
        if (typeof c === "string" && c.startsWith("#")) colours.add(c);
    expect(colours.size).toBeGreaterThan(30);
    for (const c of colours) {
      const [h, s] = hueSat(c);
      expect(apart(c, MONSTER_RED), `${c} against the monsters' red`).toBeGreaterThanOrEqual(15);
      if (s < 0.25) continue;
      expect(h < 250 || h > 320, `${c} hue ${h.toFixed(0)} saturation ${s.toFixed(2)}`).toBe(true);
    }
  });

  /** Every biome's ground colours, the city's planks left out. */
  const groundOf = (wash: (typeof WASHES)[keyof typeof WASHES]): string[] =>
    Object.entries(wash).flatMap(([k, v]) => (k === "plank" ? [] : [v].flat()));

  it("keeps every biome's ground colours off the dyes and the hide, as saturated as the meadow", () => {
    // No ground colour is a dye or a hide tone. The bar is half DYE_APART: the meadow's wood
    // (#4e8d3e) is 20.6 from the green dye and the ridge's fall (#8a88a2) 17.1 from the hide's
    // top, both as the brief gives them. The open meadow is held to the full distance below.
    for (const [name, wash] of Object.entries(WASHES)) {
      for (const c of groundOf(wash)) {
        for (const dye of DYES) {
          const base = DYE_TONES[dye][1];
          expect(apart(c, base), `${name} ${c} against ${dye} ${base}`).toBeGreaterThanOrEqual(
            DYE_APART / 2,
          );
        }
        for (const hide of HIDE_TONES)
          expect(apart(c, hide), `${name} ${c} against the hide ${hide}`).toBeGreaterThanOrEqual(
            DYE_APART / 2,
          );
      }
      // A biome turns the meadow's hue, never its saturation (#850's look pass).
      for (const key of ["open", "outside", "deep", "wood"] as const)
        expect(hueSat(wash[key])[1], `${name} ${key} ${wash[key]}`).toBeGreaterThanOrEqual(
          hueSat(WASHES.meadow[key])[1] - 0.02,
        );
    }
  });

  it("darkens the land the horde holds to dusk, and the horde stands 2.5 times darker on it", () => {
    // The meadow's held ground lands in the brief's range, a quarter as bright as the open.
    const held = dusked(MEADOW.open, DUSK);
    expect(apart(held, "#51604c"), held).toBeLessThan(6);
    expect(luminance(MEADOW.open) / luminance(held)).toBeGreaterThanOrEqual(4);
    expect(apart(dusked(MEADOW.wood), "#30423a")).toBeLessThan(8);
    expect(apart(dusked(MEADOW.water), "#284566")).toBeLessThan(6);
    for (const [name, wash] of Object.entries(WASHES))
      for (const key of ["open", "outside", "deep", "path", "wood", "water"] as const) {
        const c = dusked(wash[key]);
        const [h, s] = hueSat(c);
        // Never violet, and less saturated than the day.
        if (s >= 0.25) expect(h < 250 || h > 320, `${name} ${key} ${c}`).toBe(true);
        expect(s, `${name} ${key} ${c}`).toBeLessThan(hueSat(wash[key])[1]);
        // Each family's body, at its base, is 2.5 times darker than the ground it stands on.
        for (const [family, hide] of Object.entries(HORDE_HIDES))
          expect(
            luminance(c) / luminance(hide[2]),
            `${family} on ${name} ${key} ${c}`,
          ).toBeGreaterThanOrEqual(2.5);
      }
    // The rim is warm and lighter than the hide; the outline is darker than every tone of it.
    const [rimHue] = hueSat(HORDE_RIM);
    expect(rimHue).toBeLessThan(45);
    for (const hide of Object.values(HORDE_HIDES))
      for (const tone of hide) {
        expect(luminance(HORDE_RIM)).toBeGreaterThan(luminance(tone) * 3);
        expect(luminance(HORDE_OUTLINE)).toBeLessThanOrEqual(luminance(tone));
      }
  });

  it("holds the six dyes, the hides, the steel and the meadow apart at 640 wide", () => {
    // Base tones: the dye a citizen is counted by, each family's hide and the open meadow. The
    // families' hides are one palette and are not held apart from each other.
    const set: [string, string][] = [
      ...DYES.map((d): [string, string] => [d, DYE_TONES[d][1]]),
      ...Object.entries(HIDES)
        .filter(([family]) => family !== "elite")
        .map(([family, hide]): [string, string] => [family, hide[2]]),
      ["meadow", MEADOW.open],
    ];
    for (let i = 0; i < set.length; i++)
      for (let j = i + 1; j < set.length; j++) {
        const [a, ca] = set[i] as [string, string];
        const [b, cb] = set[j] as [string, string];
        if (a in HIDES && b in HIDES) continue;
        expect(apart(ca, cb), `${a} ${ca} and ${b} ${cb}`).toBeGreaterThanOrEqual(DYE_APART);
      }
    // The plum against every tone of the hide, so a plum citizen isn't taken for a monster.
    for (const hide of HIDE_TONES)
      expect(apart(DYE_TONES.plum[1], hide), hide).toBeGreaterThanOrEqual(DYE_APART);
    // The distance can fail: the green dye and the leaf's base tone are nearer than it.
    expect(apart(DYE_TONES.green[1], "#4ea544")).toBeLessThan(DYE_APART);
    // The citizen's dark steel against the hounds' slate: its base tone a full step from the
    // horde's hound and half one from a pack's, and its light tone a full step from both.
    expect(apart(IRON[1], HORDE_HIDES.hunter[2])).toBeGreaterThanOrEqual(DYE_APART);
    expect(apart(IRON[1], HIDES.hunter[2])).toBeGreaterThanOrEqual(DYE_APART / 2);
    expect(apart(IRON[2], HORDE_HIDES.hunter[2])).toBeGreaterThanOrEqual(DYE_APART);
    expect(apart(IRON[2], HIDES.hunter[2])).toBeGreaterThanOrEqual(DYE_APART);
  });

  it("letters every plate and number at 7:1 or better", () => {
    const pairs: [string, string, string][] = [
      ["name", INK, PLATE],
      ["called name", PLATE, INK],
      ...UNIQUE_PLATE.map((p): [string, string, string] => ["unique", INK, p]),
      // A number is the ink with a 3 px edge in the plate's cream.
      ["number", INK, PLATE],
    ];
    for (const [what, ink, ground] of pairs)
      expect(contrast(ink, ground), `${what} ${ink} on ${ground}`).toBeGreaterThanOrEqual(7);
    // The plate is the lightest flat shape on the ground: lighter than every biome's colours.
    for (const wash of Object.values(WASHES))
      for (const c of groundOf(wash)) expect(luminance(PLATE), c).toBeGreaterThan(luminance(c));
  });

  it("packs the set pieces into rows without overlap, inside the texture's width", () => {
    const list = everyDrawing().filter((d, i, all) => all.findIndex((e) => e.key === d.key) === i);
    const packed = packDrawings(list, 1024);
    const cells = [...packed.cells.values()];
    expect(cells.length).toBe(list.length);
    for (const c of cells) {
      if (c.w <= 1024) expect(c.x + c.w, c.key).toBeLessThanOrEqual(1024);
      expect(c.y + c.h).toBeLessThanOrEqual(packed.height);
    }
    for (let i = 0; i < cells.length; i++)
      for (let j = i + 1; j < cells.length; j++) {
        const a = cells[i] as (typeof cells)[number];
        const b = cells[j] as (typeof cells)[number];
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        expect(apart, `${a.key} and ${b.key}`).toBe(true);
      }
  });

  it("rounds a staircase of tile edges off into a slope", () => {
    // A right triangle of tiles: its hypotenuse is a staircase.
    const n = 8;
    const w = n + 2;
    const mask = new Uint8Array(w * w);
    for (let y = 0; y < n; y++) for (let x = 0; x <= y; x++) mask[(y + 1) * w + x + 1] = 1;
    const rings = contours(mask, w, w);
    expect(rings.length).toBe(1);
    const turns = (ring: Ring): number[] =>
      ring.map((p, i) => {
        const q = ring[(i + 1) % ring.length] as [number, number];
        const r = ring[(i + 2) % ring.length] as [number, number];
        const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
        const b = Math.atan2(r[1] - q[1], r[0] - q[0]);
        let d = Math.abs(b - a) * (180 / Math.PI);
        if (d > 180) d = 360 - d;
        return d;
      });
    const raw = rings[0] as Ring;
    expect(Math.max(...turns(raw))).toBeCloseTo(90, 6);
    // The staircase alone has n - 1 inside corners; rounded, no turn is sharper than 46 degrees.
    expect(Math.max(...turns(smooth(raw)))).toBeLessThan(46);
  });

  it("draws mass edges as closed curves with no tile-grid staircase", () => {
    // The same staircase through the marching squares the ground is drawn with.
    const n = 12;
    const w = n + 4;
    const mask = new Uint8Array(w * w);
    for (let y = 0; y < n; y++) for (let x = 0; x <= y; x++) mask[(y + 2) * w + x + 2] = 1;
    const rings = curves(mask, w, w);
    expect(rings.length).toBe(1);
    const ring = rings[0] as Ring;
    expect(ring.length).toBeGreaterThan(20);
    // Closed: the last point is near the first.
    const a = ring[0] as [number, number];
    const z = ring[ring.length - 1] as [number, number];
    expect(Math.hypot(a[0] - z[0], a[1] - z[1])).toBeLessThan(1);
    // No sharp turns, and no straight run along the grid as long as a tile and a half.
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i] as [number, number];
      const q = ring[(i + 1) % ring.length] as [number, number];
      const r = ring[(i + 2) % ring.length] as [number, number];
      const t = Math.abs(
        Math.atan2(r[1] - q[1], r[0] - q[0]) - Math.atan2(q[1] - p[1], q[0] - p[0]),
      );
      expect(Math.min(t, 2 * Math.PI - t) * (180 / Math.PI)).toBeLessThan(60);
    }
  });

  it("bends every worn path, with no straight run over ten tiles, on every landing", () => {
    for (const { input, landing } of LANDINGS) {
      const grid = gridOf(landing);
      for (const t of trails(landing, grid))
        expect(longestStraight(t, 0.3), `${input.biome} ${input.size}`).toBeLessThanOrEqual(10);
    }
  });

  it("lets at most five paths leave the yard, on every landing", () => {
    for (const { input, landing } of LANDINGS) {
      const grid = gridOf(landing);
      const far = yardDistance(landing, grid);
      // The tiles the drawn paths cover, then the strands among them that leave the yard.
      const drawn = pathTiles(trails(landing, grid), grid.w, grid.h);
      const leaving = yardStrands((x, y) => drawn.has(y * grid.w + x), far, grid.w, grid.h);
      expect(leaving.length, `${input.biome} ${input.size}`).toBeLessThanOrEqual(MOST_EXITS);
    }
  });

  it("keeps every path off woods, water and ridges, on every landing", () => {
    // Every point of each drawn line, and the line between them every twentieth of a tile, so a
    // step that clips a wood's corner between two points is caught too.
    const masses = new Set(["tree", "dark_tree", "water", "rock"]);
    for (const { input, landing } of LANDINGS) {
      const grid = gridOf(landing);
      for (const t of trails(landing, grid))
        for (let k = 0; k < t.length; k++) {
          const [bx, by] = t[k] as [number, number];
          const [ax, ay] = (t[k - 1] ?? t[k]) as [number, number];
          const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 20));
          for (let q = 0; q <= n; q++) {
            const x = ax + ((bx - ax) * q) / n;
            const y = ay + ((by - ay) * q) / n;
            const terrain = grid.at[Math.floor(y) * grid.w + Math.floor(x)] as string;
            if (masses.has(terrain))
              expect.fail(
                `${input.biome} ${input.size} seed ${input.seed}: ${terrain} at ${x},${y}`,
              );
          }
        }
    }
  });

  it("finds every tile a segment passes through, corners included", () => {
    const hits = (a: [number, number], b: [number, number], tile: [number, number]) =>
      segmentHits(a, b, (gx, gy) => gx === tile[0] && gy === tile[1]);
    // A diagonal from (0.5, 0.5) to (2.5, 1.4) runs through (1, 0), (1, 1) and (2, 1), not (0, 1).
    expect(hits([0.5, 0.5], [2.5, 1.4], [1, 0])).toBe(true);
    expect(hits([0.5, 0.5], [2.5, 1.4], [1, 1])).toBe(true);
    expect(hits([0.5, 0.5], [2.5, 1.4], [0, 1])).toBe(false);
    expect(hits([0.5, 0.5], [2.5, 1.4], [2, 0])).toBe(false);
    // Through a corner exactly, both tiles beside it count.
    expect(hits([0.5, 0.5], [1.5, 1.5], [1, 0])).toBe(true);
    expect(hits([0.5, 0.5], [1.5, 1.5], [0, 1])).toBe(true);
    // Backwards and straight along a row.
    expect(hits([3.5, 2.5], [0.2, 2.5], [1, 2])).toBe(true);
    expect(hits([3.5, 2.5], [0.2, 2.5], [1, 3])).toBe(false);
    expect(hits([1.5, 1.5], [1.6, 1.7], [1, 1])).toBe(true);
  });

  it("builds both cities' parts with the ramp on any side, and none while it is up", () => {
    for (const size of [1, 2] as const) {
      expect(CITIES[size].hull).toBeDefined();
      for (const side of [null, ...SIDES]) {
        const parts = cityParts(size, 30, side);
        // In the order they are drawn.
        const order = parts.map((p) => CITY_PARTS.indexOf(p.part));
        expect(order, `${size} ${side}`).toEqual([...order].sort((a, b) => a - b));
        for (const want of ["ground", "hull", "top", "near-legs", "far-legs"] as const) {
          const p = parts.find((q) => q.part === want);
          expect(p?.drawing.ops.length, `${size} ${side} ${want}`).toBeGreaterThan(0);
        }
        // The sim never lowers the ramp north, so nothing draws one there.
        const ramp = parts.filter((q) => q.part === "ramp");
        if (side && side !== "north") expect(ramp.length, `${size} ${side}`).toBe(1);
        else expect(ramp.length, `${size} ${side}`).toBe(0);
      }
    }
    // City 2 stands on eight legs to city 1's six, so its legs take more drawing.
    const legs = (size: CitySize): number =>
      cityParts(size, 30, null)
        .filter((q) => q.part.endsWith("legs"))
        .reduce((n, q) => n + q.drawing.ops.length, 0);
    expect(legs(2)).toBeGreaterThan(legs(1));
  });

  it("sorts a citizen aboard with the ground at the hull's near edge, and one on a ramp by their feet", () => {
    const v = { tile: 30, ox: 0, oy: 0 };
    for (const size of [1, 2] as const) {
      const [W, H] = CITIES[size].hull;
      const city = { x: 20, y: 20, width: W, height: H };
      const mid = city.x + (W >> 1) + 0.5;
      const edge = toScreen(v, mid, city.y + H)[1];
      // Aboard, further south sorts later, and all of the deck sorts just after the near edge's
      // ground and before the ground a step south of it.
      const deck = [3.2, 5, 7.9].map((y) => standKey(v, city, mid, city.y + y, DECK_Z));
      for (const [i, k] of deck.entries()) {
        expect(k, `${size} row ${i}`).toBeGreaterThan(edge);
        expect(k, `${size} row ${i}`).toBeLessThan(toScreen(v, mid, city.y + H + 0.1)[1]);
        if (i > 0) expect(k).toBeGreaterThan(deck[i - 1] as number);
      }
      // Down the south ramp's run, by their feet, in order down it.
      const steps = [0.2, 1, 1.9];
      const run = steps.map((d) => standKey(v, city, mid, city.y + H + d, DECK_Z * (1 - d / 2)));
      for (const [i, k] of run.entries()) {
        expect(k).toBeCloseTo(toScreen(v, mid, city.y + H + (steps[i] as number))[1]);
        if (i > 0) expect(k).toBeGreaterThan(run[i - 1] as number);
      }
      // On an east ramp, beside the hull, by their feet too.
      const east = standKey(v, city, city.x + W + 1, city.y + H / 2, DECK_Z / 2);
      expect(east).toBeCloseTo(toScreen(v, city.x + W + 1, city.y + H / 2)[1]);
    }
  });

  it("letters a unique's name at 18 to 20 px", () => {
    for (const px of [40, 65]) {
      const text = markerDrawing("unique", px, "Last Call").ops.find((o) => o.k === "text");
      expect(text?.k === "text" && text.size, `at ${px}`).toBeGreaterThanOrEqual(18);
      expect(text?.k === "text" && text.size, `at ${px}`).toBeLessThanOrEqual(20);
    }
  });

  it("puts at most one body on each square of the black's edge", () => {
    const { landing } = LANDINGS[0] as (typeof LANDINGS)[number];
    const plan = planGround(landing);
    const tick = MARCH + 300;
    const held = heldAt(landing, frontOf(landing), plan.grid, tick);
    const all = bodiesAt(landing, plan.grid, held, tick, 1);
    const thin = bodiesAt(landing, plan.grid, held, tick, 4);
    expect(all.length).toBeGreaterThan(0);
    expect(thin.length).toBeGreaterThan(0);
    expect(thin.length).toBeLessThan(all.length);
    const squares = new Set<string>();
    for (const b of thin) {
      const key = `${Math.floor((Math.floor(b.x) + 8) / 4)},${Math.floor((Math.floor(b.y) + 8) / 4)}`;
      expect(squares.has(key), key).toBe(false);
      squares.add(key);
      expect(b.pose.startsWith("walk"), b.pose).toBe(true);
    }
  });

  it("draws the map up to the land's edge, and holds the land past it from the sighting", () => {
    for (const { input, landing } of LANDINGS) {
      const grid = gridOf(landing);
      const front = frontOf(landing);
      const before = heldAt(landing, front, grid, SIGHTING - 1);
      const held = heldAt(landing, front, grid, SIGHTING);
      const what = `${input.biome} ${input.size}`;
      let past = 0;
      for (let gy = 0; gy < grid.h; gy++)
        for (let gx = 0; gx < grid.w; gx++) {
          const g = gy * grid.w + gx;
          const x = gx - PAD;
          const y = gy - PAD;
          const on = x >= 0 && y >= 0 && x < landing.width && y < landing.height;
          const outside = !on || landing.outside[y * landing.width + x] === true;
          if (outside && on) past++;
          if ((grid.inside[g] === 1) === outside) expect.fail(`${what}: (${x}, ${y}) drawn wrong`);
          if (outside && held[g] !== 1) expect.fail(`${what}: (${x}, ${y}) open at the sighting`);
        }
      expect(before.every((h) => h === 0)).toBe(true);
      // The rim alone is 2 tiles round the map; the land's edge takes more.
      expect(past, what).toBeGreaterThan(4 * (landing.width + landing.height));
    }
  });

  it("sweeps the dusk in over the country at the sighting, not in one frame", () => {
    for (const { input, landing } of LANDINGS) {
      const what = `${input.biome} ${input.size}`;
      const grid = gridOf(landing);
      const front = frontOf(landing);
      const dusk = duskOf(landing, front, grid);
      const plan = (mask: Uint8Array): Uint8Array => {
        const out = new Uint8Array(grid.w * grid.h);
        for (let gy = 0; gy < grid.h; gy++)
          for (let gx = 0; gx < grid.w; gx++)
            out[gy * grid.w + gx] = mask[duskIndex(dusk, gx - PAD, gy - PAD)] as number;
        return out;
      };
      expect(duskMask(dusk, SIGHTING - 1).every((d) => d === 0)).toBe(true);
      // At the sighting the black holds the land past the edge, but the country is still drawn
      // by day next to the open ground. Over the sweep, every tile of the map the black holds
      // is at dusk, since the sim acts on it from the tick it is taken.
      const first = plan(duskMask(dusk, SIGHTING));
      let edge = 0;
      for (let tick = SIGHTING; tick <= SIGHTING + SWEEP; tick++) {
        const held = heldAt(landing, front, grid, tick);
        const now = plan(duskMask(dusk, tick));
        for (let g = 0; g < held.length; g++)
          if (grid.inside[g] === 1 && held[g] === 1 && now[g] !== 1)
            expect.fail(`${what}: map tile ${g} held but drawn by day at ${tick}`);
        if (tick !== SIGHTING) continue;
        for (let gy = 1; gy < grid.h - 1; gy++)
          for (let gx = 1; gx < grid.w - 1; gx++) {
            const g = gy * grid.w + gx;
            if (held[g] !== 1 || grid.inside[g] === 1) continue;
            if (held[g - 1] && held[g + 1] && held[g - grid.w] && held[g + grid.w]) continue;
            edge++;
            if (first[g] === 1) expect.fail(`${what}: (${gx}, ${gy}) at dusk at the sighting`);
          }
      }
      expect(edge, what).toBeGreaterThan(0);
      // Over the sweep, no tick turns more than a tenth of what the sweep turns, past the tiles
      // the sweep starts from.
      let was = duskMask(dusk, SIGHTING);
      let turned = 0;
      const steps: number[] = [];
      for (let tick = SIGHTING + 1; tick <= SIGHTING + SWEEP; tick++) {
        const now = duskMask(dusk, tick);
        let n = 0;
        for (let i = 0; i < now.length; i++) {
          if ((now[i] as number) < (was[i] as number))
            expect.fail(`${what}: dusk lifts at ${tick}`);
          if (now[i] !== was[i]) n++;
        }
        steps.push(n);
        turned += n;
        was = now;
      }
      expect(turned, what).toBeGreaterThan(0);
      expect(Math.max(...steps), what).toBeLessThanOrEqual(turned / 10);
      // Once the sweep is over the dusk is the black, tile for tile.
      for (const tick of [SIGHTING + SWEEP, MARCH, MARCH + 300]) {
        const a = plan(duskMask(dusk, tick));
        const b = heldAt(landing, front, grid, tick);
        expect(
          a.every((d, i) => d === b[i]),
          `${what} at ${tick}`,
        ).toBe(true);
      }
    }
  });

  it("brings the horde in behind the sweep a body of a group at a time, only on dusk ground", () => {
    for (const { landing } of LANDINGS.slice(0, 3)) {
      const grid = gridOf(landing);
      const lanes = hordeLanes(landing, frontOf(landing), grid);
      const mask = (tau: number): Uint8Array => duskMask(lanes.dusk, Math.floor(tau));
      const wrong: string[] = [];
      let late = 0;
      for (let tau = SIGHTING; tau <= SIGHTING + SWEEP + ARRIVE + 10; tau += 0.5) {
        const bodies = horde(lanes, tau, 10);
        const at = mask(tau);
        const fading = new Map<string, number>();
        for (const b of bodies) {
          const i = duskIndex(lanes.dusk, b.x, b.y);
          if (tau < SIGHTING + SWEEP && i >= 0 && at[i] !== 1)
            wrong.push(`${b.kind} at (${b.x.toFixed(1)}, ${b.y.toFixed(1)}) at ${tau}`);
          const key = `${b.kind} ${b.group}`;
          if ((b.alpha ?? 1) < 0.999) fading.set(key, (fading.get(key) ?? 0) + 1);
        }
        // Arriving, a group gains whole bodies: never two of it part faded at once (#937).
        for (const [key, n] of fading) if (n > 1) wrong.push(`${key} has ${n} fading at ${tau}`);
        if (tau === SIGHTING + SWEEP + ARRIVE + 10) late = bodies.length;
      }
      expect(wrong.slice(0, 5)).toEqual([]);
      expect(late, landing.seed.toString()).toBeGreaterThan(0);
    }
  });

  it("walks the horde's front in with the black, never jumping or backing out", () => {
    for (const { landing } of LANDINGS.slice(0, 3)) {
      const lanes = hordeLanes(landing, frontOf(landing), gridOf(landing));
      let first = 0;
      let last = 0;
      const wrong: string[] = [];
      for (let j = 0; j < LANES; j += 3) {
        let was = bandFront(lanes, j, SIGHTING)?.[0] ?? null;
        let then = frontOnRay(lanes, j, SIGHTING);
        for (let tick = SIGHTING + 1; tick <= MARCH + 900; tick++) {
          if (tick === MARCH && j % 24 === 0) first += was ?? 0;
          const r = bandFront(lanes, j, tick)?.[0] ?? null;
          // The front itself only closes in.
          const now = frontOnRay(lanes, j, tick);
          if (now !== null && then !== null && now > then + 1e-9)
            wrong.push(`front on lane ${j} backs out at ${tick}`);
          // The paced front never backs out, and walks in at PACE a tick at most.
          if (was === null || r === null) wrong.push(`no front on lane ${j} at ${tick}`);
          else if (r > was + 1e-5 || was - r > PACE + 1e-5)
            wrong.push(`lane ${j} moves ${(was - r).toFixed(3)} at ${tick}`);
          was = r;
          then = now;
        }
        if (j % 24 === 0) last += was ?? 0;
      }
      expect(wrong.slice(0, 5)).toEqual([]);
      // Over the march the front closes on the city.
      expect(last, landing.seed.toString()).toBeLessThan(first);
    }
  });

  // Every body, a quarter tick at a time from the sighting to the siege. Inside the map none
  // moves more than STEP_MOST tiles in a quarter tick (the front's pace is PACE / 4), and none
  // comes or goes in the view (the map and MARGIN tiles round it) above FADED opacity.
  // A body reads the front between two lanes, and one to the side of its group slides along
  // the front as the ring closes, so it can go a little past PACE / 4.
  // The gate takes two meadows and walks windows of ticks: the arrival fade after the sighting,
  // the start and the end of the march, and short ones through the gather and the march. Each
  // window starts afresh, so no step is measured across a gap. IDLIN_LONG=1 walks the whole span
  // on every meadow, one test to a landing, each up to a few seconds.
  const frames = (() => {
    const meadows = LANDINGS.filter(({ landing }) => landing.biome === "meadow");
    const ones = meadows.filter(({ input }) => input.seed === 1);
    const long = process.env.IDLIN_LONG === "1";
    const END = MARCH + MARCH_TICKS;
    const spread = (from: number, to: number, n: number, w: number): [number, number][] =>
      Array.from({ length: n }, (_, k) => {
        const t = Math.round(from + ((to - from) * (k + 1)) / (n + 1));
        return [t, t + w];
      });
    const windows: [number, number][] = long
      ? [[SIGHTING, END]]
      : [
          [SIGHTING, SIGHTING + 40],
          ...spread(SIGHTING, MARCH, 3, 25),
          [MARCH - 50, MARCH + 75],
          ...spread(MARCH, END, 2, 25),
          [END - 40, END],
        ];
    const which = (long ? meadows : [ones[0], ones[ones.length - 1]]).filter(
      (item): item is (typeof meadows)[number] => item !== undefined,
    );
    return { which, windows, timeout: long ? 120_000 : undefined };
  })();

  it("walks more than one meadow for the frame test", () => {
    expect(frames.which.length).toBeGreaterThan(1);
  });

  for (const { size, input, landing } of frames.which) {
    const name = `seed ${input.seed} size ${size} ${input.size}`;
    it(
      `moves every body of the horde a short way a frame, and fades it in and out, ${name}`,
      () => {
        const STEP_MOST = 0.15;
        const MARGIN = 3;
        const FADED = 0.25;
        const firsts: string[] = [];
        const W = landing.width;
        const H = landing.height;
        const inMap = (x: number, y: number): boolean => x >= 0 && y >= 0 && x <= W && y <= H;
        const inView = (x: number, y: number): boolean =>
          x >= -MARGIN && y >= -MARGIN && x <= W + MARGIN && y <= H + MARGIN;
        const lanes = hordeLanes(landing, frontOf(landing), gridOf(landing));
        const count = { jumps: 0, overTile: 0, most: 0, appear: 0, vanish: 0 };
        const note = (s: string): void => {
          if (firsts.length < 6) firsts.push(s);
        };
        for (const [from, to] of frames.windows) {
          let was = new Map<number, { x: number; y: number; a: number }>();
          for (let q = from * 4; q <= to * 4; q++) {
            const tau = q / 4;
            const now = new Map<number, { x: number; y: number; a: number }>();
            for (const b of horde(lanes, tau)) {
              const id = b.id as number;
              const alpha = b.alpha ?? 1;
              const before = was.get(id);
              if (!before) {
                if (q > from * 4 && inView(b.x, b.y) && alpha > FADED) {
                  count.appear++;
                  note(
                    `${b.kind} ${id} appears at ${tau}, ${b.x.toFixed(1)} ${b.y.toFixed(1)} at ${alpha.toFixed(2)}`,
                  );
                }
              } else {
                const d = Math.hypot(b.x - before.x, b.y - before.y);
                if ((inMap(before.x, before.y) || inMap(b.x, b.y)) && d > STEP_MOST) {
                  count.jumps++;
                  if (d > 1) count.overTile++;
                  count.most = Math.max(count.most, Math.round(d * 100) / 100);
                  note(`${b.kind} ${id} moves ${d.toFixed(2)} at ${tau}`);
                }
              }
              now.set(id, { x: b.x, y: b.y, a: alpha });
            }
            for (const [id, b] of was)
              if (!now.has(id) && inView(b.x, b.y) && b.a > FADED) {
                count.vanish++;
                note(
                  `${id} vanishes at ${tau}, ${b.x.toFixed(1)} ${b.y.toFixed(1)} at ${b.a.toFixed(2)}`,
                );
              }
            was = now;
          }
        }
        expect(count, firsts.join("; ")).toEqual({
          jumps: 0,
          overTile: 0,
          most: 0,
          appear: 0,
          vanish: 0,
        });
      },
      frames.timeout,
    );
  }

  /** The horde's bodies at least half there, by group. */
  const groupsAt = (lanes: ReturnType<typeof hordeLanes>, tick: number, px = 14) => {
    const out = new Map<string, HordeBody[]>();
    for (const b of horde(lanes, tick, px)) {
      if ((b.alpha ?? 1) < 0.5) continue;
      const key = `${b.kind} ${b.group}`;
      const list = out.get(key);
      if (list) list.push(b);
      else out.set(key, [b]);
    }
    return out;
  };

  it("thickens the horde as the black gathers, by the sim's count", () => {
    const { landing } = LANDINGS[0] as (typeof LANDINGS)[number];
    const lanes = hordeLanes(landing, frontOf(landing), gridOf(landing));
    const look = (tick: number) => {
      const groups = [...groupsAt(lanes, tick).entries()];
      const of = (kind: string) => groups.filter(([k]) => k.startsWith(kind));
      return {
        clumps: of("clump").length,
        packs: of("pack").length,
        bodies: bodyCount(groups.flatMap(([, list]) => list)),
      };
    };
    expect(gatheredShare(lanes, SIGHTING)).toBe(0);
    expect(gatheredShare(lanes, MARCH)).toBe(1);
    const early = look(SIGHTING + 60);
    const late = look(MARCH - 10);
    const say = `${JSON.stringify(early)} then ${JSON.stringify(late)}`;
    // The packs behind the front are the clock: few at the sighting, all by the march.
    expect(late.packs, say).toBeGreaterThan(early.packs * 3);
    // The bare edge between clumps narrows, but the front grows sharp corners as the black
    // gathers in from the bays of the land's edge, and a clump at a corner keeps its room and
    // is held out while the next one stands too near on screen, so the clumps hold to within
    // about a seventh of their number (23 to 20 here) and the bodies come with the packs.
    expect(late.clumps, say).toBeGreaterThanOrEqual(early.clumps * 0.85);
    expect(late.bodies, say).toBeGreaterThan(early.bodies * 1.25);
    // The share only moves when the sim's gather does, a tenth of a row at a time.
    const steps = new Set<number>();
    for (let t = SIGHTING; t <= MARCH; t++) steps.add(gatheredShare(lanes, t));
    expect(steps.size).toBe(GATHER[landing.citySize] * 10 - 10 + 1);
  });

  it("brings the horde in on every side at the sighting, each lane from its own distance", () => {
    const { landing } = LANDINGS[0] as (typeof LANDINGS)[number];
    const lanes = hordeLanes(landing, frontOf(landing), gridOf(landing));
    const out = new Set<number>();
    for (let j = 0; j < LANES; j++) out.add(Math.round((lanes.start[j] as number) * 4));
    // Not one distance for all: the lanes' starts spread over many quarter tiles.
    expect(out.size).toBeGreaterThan(40);
    // A second after the dusk's sweep, bodies are in, half there or more, in every quarter
    // round the city.
    const quarters = new Set<number>();
    for (const b of horde(lanes, SIGHTING + SWEEP + ARRIVE / 2))
      if ((b.alpha ?? 1) >= 0.5)
        quarters.add(
          Math.floor(((Math.atan2(b.y - lanes.cy, b.x - lanes.cx) + Math.PI) / Math.PI) * 2) % 4,
        );
    expect(quarters.size).toBe(4);
  });

  it("stands the horde on held ground, clumps at the front, packs behind, walkers far out", () => {
    for (const { landing } of LANDINGS.slice(0, 4)) {
      const plan = planGround(landing);
      const { w, h, inside } = plan.grid;
      const lanes = hordeLanes(landing, frontOf(landing), plan.grid);
      const wrong: string[] = [];
      for (const tick of [SIGHTING + 300, MARCH, MARCH + 300, MARCH + MARCH_TICKS]) {
        const held = heldAt(landing, frontOf(landing), plan.grid, tick);
        const list = horde(lanes, tick);
        expect(list.length, `${tick}`).toBeGreaterThan(20);
        for (const b of list) {
          const gx = Math.floor(b.x) + PAD;
          const gy = Math.floor(b.y) + PAD;
          if (
            gx >= 0 &&
            gy >= 0 &&
            gx < w &&
            gy < h &&
            inside[gy * w + gx] &&
            held[gy * w + gx] !== 1
          )
            wrong.push(`${b.kind} on open ground at ${tick}, ${b.x.toFixed(1)} ${b.y.toFixed(1)}`);
          // How far back it stands from the front, along its own line out from the middle.
          const a = Math.atan2(b.y - lanes.cy, b.x - lanes.cx);
          const back = Math.hypot(b.x - lanes.cx, b.y - lanes.cy) - pacedAt(lanes, a, tick);
          const [least, most] =
            b.kind === "clump" ? [0, 5] : b.kind === "pack" ? [3, 30] : [10, 1e9];
          // Where the front steps out between two lanes it runs along the line out for a few
          // tiles, and a clump's body beside the step stands further in than the front on its
          // own line but next to the step: it is that near the front, measured to the front's
          // nearest point within the two lanes either side that bodies' depth is smoothed over.
          let near = back;
          const da = (Math.PI * 2) / LANES;
          for (let q = -8; q <= 8; q++) {
            const fa = a + (q / 4) * da;
            const fr = pacedAt(lanes, fa, tick);
            near = Math.min(
              near,
              Math.hypot(b.x - lanes.cx - Math.cos(fa) * fr, b.y - lanes.cy - Math.sin(fa) * fr),
            );
          }
          if (back < least - 0.05 || Math.min(back, near) > most + 0.05)
            wrong.push(`${b.kind} ${back.toFixed(2)} back at ${tick}`);
          // Every body faces the city, or the facing beside it: a body looks within half an
          // octant of the way to the city, so its facing is at most one off.
          const off = Math.abs(
            FACINGS.indexOf(b.facing) - FACINGS.indexOf(facingToward(b.x, b.y, lanes.cx, lanes.cy)),
          );
          if (Math.min(off, 8 - off) > 1) wrong.push(`${b.kind} facing ${b.facing} at ${tick}`);
          if (b.kind === "walker" && !b.pose.startsWith("walk"))
            wrong.push(`walker standing at ${tick}`);
        }
      }
      expect(wrong.slice(0, 5), landing.seed.toString()).toEqual([]);
    }
  });

  it("makes every clump of 6 to 20 bodies, mostly spiders in swarms, and packs of 3 to 8", () => {
    let spiders = 0;
    let all = 0;
    for (let c = 0; c < 256; c++) {
      const list = clumpOf(c) as unknown as HordeBody[];
      const n = bodyCount(list);
      expect(n, `clump ${c}`).toBeGreaterThanOrEqual(6);
      expect(n, `clump ${c}`).toBeLessThanOrEqual(20);
      spiders += bodyCount(list.filter((m) => m.swarm !== undefined));
      all += n;
      // Each body's place across the clump, and back in it, as shares of the clump.
      for (const m of list as unknown as { side: number; back: number }[]) {
        expect(Math.abs(m.side)).toBeLessThanOrEqual(1);
        expect(m.back).toBeGreaterThanOrEqual(0);
        expect(m.back).toBeLessThanOrEqual(1);
      }
    }
    expect(spiders / all).toBeGreaterThan(0.5);
    for (let p = 0; p < 128; p++) {
      const list = packOf(p) as unknown as HordeBody[];
      expect(bodyCount(list), `pack ${p}`).toBeGreaterThanOrEqual(3);
      expect(bodyCount(list), `pack ${p}`).toBeLessThanOrEqual(8);
      // Led by a brute or a hound leader.
      expect(list[0]?.family === "brute" || list[0]?.build === LEADER, `pack ${p}`).toBe(true);
    }
  });

  it("gathers the front into clumps with bare edge between as drawn, none a long run", () => {
    // Measured on screen at the camera of the moment, from each body's drawn width: two bodies
    // of the front are in one run when their boxes come within JOIN px. No run is longer than 6
    // tiles along the front, and the bare edge between runs is at least JOIN px.
    const JOIN = 44;
    const TALL = 30;
    const moments: [number, number][] = [
      [SIGHTING + 300, 14],
      [MARCH - 10, 14],
      [MARCH + 300, 28],
      [MARCH + MARCH_TICKS, 44],
    ];
    for (const { landing } of LANDINGS.slice(0, 4)) {
      const lanes = hordeLanes(landing, frontOf(landing), gridOf(landing));
      const wrong: string[] = [];
      for (const [tick, px] of moments) {
        const front: { sx: number; sy: number; w: number; a: number; g: string }[] = [];
        for (const [key, list] of groupsAt(lanes, tick, px)) {
          if (!key.startsWith("clump")) continue;
          // A clump never draws more than its slot holds.
          const slot = Number(key.split(" ")[1]);
          expect(bodyCount(list)).toBeLessThanOrEqual(bodyCount(clumpOf(slot)));
          for (const b of list)
            front.push({
              sx: (b.x - SHEAR * b.y) * px,
              sy: DEPTH * b.y * px,
              w: drawnWidth(b),
              a: Math.atan2(b.y - lanes.cy, b.x - lanes.cx),
              g: key,
            });
        }
        const gap = (p: (typeof front)[number], q: (typeof front)[number]): number =>
          Math.max(Math.abs(p.sx - q.sx) - (p.w + q.w) / 2, Math.abs(p.sy - q.sy) - TALL);
        const run = new Int32Array(front.length).fill(-1);
        let runs = 0;
        for (let i = 0; i < front.length; i++) {
          if (run[i] !== -1) continue;
          runs++;
          run[i] = i;
          const stack = [i];
          const members: (typeof front)[number][] = [];
          while (stack.length > 0) {
            const p = front[stack.pop() as number] as (typeof front)[number];
            members.push(p);
            for (let j = 0; j < front.length; j++)
              if (run[j] === -1 && gap(p, front[j] as (typeof front)[number]) < JOIN) {
                run[j] = i;
                stack.push(j);
              }
          }
          // Its length along the front on screen, edge to edge, against 6 tiles along the front
          // there.
          const [fx, fy] = frontTangent(lanes, members[0]?.a ?? 0);
          const tx = fx - SHEAR * fy;
          const ty = DEPTH * fy;
          const along = px * Math.hypot(tx, ty);
          const ux = tx / Math.hypot(tx, ty);
          const uy = ty / Math.hypot(tx, ty);
          let most = 0;
          for (const p of members)
            for (const q of members)
              most = Math.max(
                most,
                Math.abs((p.sx - q.sx) * ux + (p.sy - q.sy) * uy) +
                  ((p.w + q.w) / 2) * Math.abs(ux) +
                  TALL * Math.abs(uy),
              );
          // Where the ring runs aslant on screen one body can be longer than that: then a run
          // is at most a body and a quarter.
          const body = Math.max(...members.map((p) => p.w * Math.abs(ux) + TALL * Math.abs(uy)));
          if (most > Math.max(6 * along, body * 1.25) + 2)
            wrong.push(
              `run of ${members.length} ${most.toFixed(0)} px at ${tick}, ${px} px a tile, ${[...new Set(members.map((p) => p.g))].join(", ")} ${members.map((p) => `${p.sx.toFixed(0)},${p.sy.toFixed(0)}`).join(" ")}`,
            );
        }
        // Plenty of bare stretches round the ring: at the gather camera, more than twenty.
        if (px === 14 && runs < 20) wrong.push(`only ${runs} runs at ${tick}`);
      }
      expect(wrong.slice(0, 5), landing.seed.toString()).toEqual([]);
    }
  });

  it("varies the bodies of a pack, and fades at most one body of a group at a time", () => {
    for (const { landing } of LANDINGS.slice(0, 4)) {
      const lanes = hordeLanes(landing, frontOf(landing), gridOf(landing));
      const wrong: string[] = [];
      let packs = 0;
      let even = 0;
      for (let tick = SIGHTING + 40; tick <= MARCH + MARCH_TICKS; tick += 37) {
        const groups = new Map<string, HordeBody[]>();
        for (const b of horde(lanes, tick + 0.5, 30)) {
          const key = `${b.kind} ${b.group}`;
          groups.set(key, [...(groups.get(key) ?? []), b]);
        }
        for (const [key, list] of groups) {
          // One body part faded at a time.
          const fading = list.filter((b) => (b.alpha ?? 1) < 0.999).length;
          if (fading > 1) wrong.push(`${key} has ${fading} fading at ${tick}`);
          if (!key.startsWith("pack")) continue;
          const hounds = list.filter((b) => b.family === "hunter" && b.build !== LEADER);
          if (hounds.length < 2) continue;
          packs++;
          // No two hounds side by side in one build.
          const builds = new Set(hounds.slice(0, 3).map((b) => b.build));
          if (builds.size < Math.min(3, hounds.length))
            wrong.push(`${key} hounds in builds ${[...builds]} at ${tick}`);
          // And not all one drawing at one offset: their steps from one to the next differ.
          if (hounds.length >= 3) {
            const steps = hounds
              .slice(1)
              .map((b, i) =>
                Math.hypot(b.x - (hounds[i] as HordeBody).x, b.y - (hounds[i] as HordeBody).y),
              );
            if (Math.max(...steps) - Math.min(...steps) < 0.05) even++;
          }
        }
      }
      expect(packs).toBeGreaterThan(10);
      // Hardly a pack has its hounds a step apart each, as a hand of cards fans.
      expect(even, `${even} of ${packs}`).toBeLessThan(packs * 0.15);
      expect(wrong.slice(0, 5), landing.seed.toString()).toEqual([]);
    }
  });

  it("walks at most one pack into any 15 by 15 tiles past 10 tiles back", () => {
    for (const { landing } of LANDINGS.slice(0, 4)) {
      const lanes = hordeLanes(landing, frontOf(landing), gridOf(landing));
      let seen = 0;
      const wrong: string[] = [];
      for (let tick = SIGHTING; tick <= MARCH + MARCH_TICKS; tick += 5) {
        const middles: [number, number][] = [];
        for (const [key, list] of groupsAt(lanes, tick)) {
          if (!key.startsWith("walker")) continue;
          middles.push([
            list.reduce((s, b) => s + b.x, 0) / list.length,
            list.reduce((s, b) => s + b.y, 0) / list.length,
          ]);
        }
        seen += middles.length;
        for (let i = 0; i < middles.length; i++)
          for (let j = i + 1; j < middles.length; j++) {
            const [ax, ay] = middles[i] as [number, number];
            const [bx, by] = middles[j] as [number, number];
            if (Math.max(Math.abs(ax - bx), Math.abs(ay - by)) < 15)
              wrong.push(
                `${tick}: ${ax.toFixed(0)},${ay.toFixed(0)} and ${bx.toFixed(0)},${by.toFixed(0)}`,
              );
          }
      }
      expect(seen).toBeGreaterThan(0);
      expect(wrong.slice(0, 5), landing.seed.toString()).toEqual([]);
    }
  });

  it("draws the whole horde in at most 400 drawings, a swarm as one", () => {
    let most = 0;
    for (const { landing } of LANDINGS) {
      const lanes = hordeLanes(landing, frontOf(landing), gridOf(landing));
      // At the widest camera and at the siege's: a clump holds more bodies when it has room.
      for (let tick = SIGHTING; tick <= MARCH + MARCH_TICKS; tick += 50)
        for (const px of [12, 44]) most = Math.max(most, horde(lanes, tick, px).length);
    }
    expect(most).toBeLessThanOrEqual(HORDE_DRAWINGS);
    expect(most).toBeGreaterThan(100);
  });
});
