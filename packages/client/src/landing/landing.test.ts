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
import { DYE_TONES, DYES, INK } from "../citizen/look.ts";
import { RED } from "../lookdev/beasts.ts";
import {
  bandFront,
  bodiesAt,
  frontOnRay,
  gatheredShare,
  heldAt,
  hordeBand,
  hordeLanes,
  LANES,
  PACE,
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
import { PLATE } from "./live.ts";
import { apart, DYE_APART, HAZE, HAZE_ALPHA, HAZE_TINT, HIDE_TONES, MEADOW } from "./palette.ts";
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

  it("tints the land under the haze violet, darker than the hide, over every biome", () => {
    // The haze as live.ts lays it: the land multiplied by HAZE_TINT, then HAZE over it.
    const rgb = (h: string): number[] =>
      [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16));
    const hazed = (c: string): string =>
      `#${rgb(c)
        .map((v, i) => {
          const m = ((v * (rgb(HAZE_TINT)[i] as number)) / 255) * (1 - HAZE_ALPHA);
          return Math.round(m + (rgb(HAZE)[i] as number) * HAZE_ALPHA)
            .toString(16)
            .padStart(2, "0");
        })
        .join("")}`;
    for (const [name, wash] of Object.entries(WASHES))
      for (const key of ["open", "outside", "deep", "path", "wood"] as const) {
        const c = hazed(wash[key]);
        const [h, s] = hueSat(c);
        expect(h > 250 && h < 320, `${name} ${key} ${c} hue ${h.toFixed(0)}`).toBe(true);
        expect(s, `${name} ${key} ${c}`).toBeGreaterThan(0.25);
        // The band's bodies stand out of it: it is darker than the hide's base.
        expect(luminance(c), `${name} ${key} ${c}`).toBeLessThan(luminance(HIDE_TONES[2]));
      }
    // The plain wash this replaced came out grey-olive over the meadow.
    const [h] = hueSat("#60724f");
    expect(h > 250 && h < 320).toBe(false);
  });

  it("holds the six dyes, the hide and the meadow apart at 640 wide", () => {
    // Base tones: the dye a citizen is counted by, the hide's base and the open meadow.
    const set: [string, string][] = [
      ...DYES.map((d): [string, string] => [d, DYE_TONES[d][1]]),
      ["hide", HIDE_TONES[2]],
      ["meadow", MEADOW.open],
    ];
    for (let i = 0; i < set.length; i++)
      for (let j = i + 1; j < set.length; j++) {
        const [a, ca] = set[i] as [string, string];
        const [b, cb] = set[j] as [string, string];
        expect(apart(ca, cb), `${a} ${ca} and ${b} ${cb}`).toBeGreaterThanOrEqual(DYE_APART);
      }
    // The plum against every tone of the hide, so a plum citizen isn't taken for a monster.
    for (const hide of HIDE_TONES)
      expect(apart(DYE_TONES.plum[1], hide), hide).toBeGreaterThanOrEqual(DYE_APART);
    // The distance can fail: the green dye and the leaf's base tone are nearer than it.
    expect(apart(DYE_TONES.green[1], "#4ea544")).toBeLessThan(DYE_APART);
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

  it("walks the horde's band in with the front, never jumping or backing out", () => {
    for (const { landing } of LANDINGS.slice(0, 3)) {
      const lanes = hordeLanes(landing, frontOf(landing), gridOf(landing));
      let first = 0;
      let last = 0;
      const wrong: string[] = [];
      for (let j = 0; j < LANES; j++) {
        let was = bandFront(lanes, j, SIGHTING)?.[0] ?? null;
        let then = frontOnRay(lanes, j, SIGHTING);
        for (let tick = SIGHTING + 1; tick <= MARCH + 900; tick++) {
          if (tick === MARCH && j % 8 === 0) first += was ?? 0;
          const r = bandFront(lanes, j, tick)?.[0] ?? null;
          // The front itself only closes in.
          const now = frontOnRay(lanes, j, tick);
          if (now !== null && then !== null && now > then + 1e-9)
            wrong.push(`front on lane ${j} backs out at ${tick}`);
          // The band never backs out, and walks in at PACE a tick at most.
          if (was === null || r === null) wrong.push(`no band on lane ${j} at ${tick}`);
          else if (r > was + 1e-9 || was - r > PACE + 1e-9)
            wrong.push(`band on lane ${j} moves ${(was - r).toFixed(3)} at ${tick}`);
          was = r;
          then = now;
        }
        if (j % 8 === 0) last += was ?? 0;
      }
      expect(wrong.slice(0, 5)).toEqual([]);
      // Over the march the band closes on the city.
      expect(last, landing.seed.toString()).toBeLessThan(first);
    }
  });

  it("moves every body of the band a short way a frame, and fades it in and out", () => {
    // Every body, a quarter tick at a time from the sighting to the siege. Inside the map none
    // moves more than STEP_MOST tiles in a quarter tick (the band's pace is PACE / 4), and none
    // comes or goes in the view (the map and MARGIN tiles round it) above FADED opacity.
    const STEP_MOST = 0.1;
    const MARGIN = 3;
    const FADED = 0.25;
    const meadows = LANDINGS.filter(({ landing }) => landing.biome === "meadow");
    const ones = meadows.filter(({ input }) => input.seed === 1);
    const which = process.env.IDLIN_LONG ? meadows : [ones[0], ones[ones.length - 1]];
    expect(which.length).toBeGreaterThan(1);
    const counts: Record<string, Record<string, number>> = {};
    const firsts: string[] = [];
    const wasX = new Float64Array(LANES);
    const wasY = new Float64Array(LANES);
    const wasA = new Float64Array(LANES);
    const seen = new Int32Array(LANES);
    for (const item of which) {
      const { size, input, landing } = item as (typeof meadows)[number];
      const name = `seed ${input.seed} size ${size} ${input.size}`;
      const W = landing.width;
      const H = landing.height;
      const inMap = (x: number, y: number): boolean => x >= 0 && y >= 0 && x <= W && y <= H;
      const inView = (x: number, y: number): boolean =>
        x >= -MARGIN && y >= -MARGIN && x <= W + MARGIN && y <= H + MARGIN;
      const lanes = hordeLanes(landing, frontOf(landing), gridOf(landing));
      const count = { jumps: 0, overTile: 0, most: 0, appear: 0, vanish: 0 };
      const note = (s: string): void => {
        if (firsts.length < 6) firsts.push(`${name}: ${s}`);
      };
      seen.fill(-1);
      for (let q = SIGHTING * 4; q <= (MARCH + MARCH_TICKS) * 4; q++) {
        const tau = q / 4;
        for (const b of hordeBand(lanes, tau)) {
          const id = b.id as number;
          const alpha = b.alpha ?? 1;
          if (seen[id] !== q - 1) {
            if (q > SIGHTING * 4 && inView(b.x, b.y) && alpha > FADED) {
              count.appear++;
              note(`${id} appears at ${tau}, ${b.x.toFixed(1)} ${b.y.toFixed(1)}`);
            }
          } else {
            const d = Math.hypot(b.x - (wasX[id] as number), b.y - (wasY[id] as number));
            if (
              (inMap(wasX[id] as number, wasY[id] as number) || inMap(b.x, b.y)) &&
              d > STEP_MOST
            ) {
              count.jumps++;
              if (d > 1) count.overTile++;
              count.most = Math.max(count.most, Math.round(d * 100) / 100);
              note(`${id} moves ${d.toFixed(2)} at ${tau}`);
            }
          }
          wasX[id] = b.x;
          wasY[id] = b.y;
          wasA[id] = alpha;
          seen[id] = q;
        }
        for (let id = 0; id < LANES; id++)
          if (seen[id] === q - 1) {
            const x = wasX[id] as number;
            const y = wasY[id] as number;
            if (inView(x, y) && (wasA[id] as number) > FADED) {
              count.vanish++;
              note(`${id} vanishes at ${tau}, ${x.toFixed(1)} ${y.toFixed(1)}`);
            }
          }
      }
      counts[name] = count;
    }
    const none = Object.fromEntries(
      Object.keys(counts).map((k) => [k, { jumps: 0, overTile: 0, most: 0, appear: 0, vanish: 0 }]),
    );
    expect(counts, firsts.join("; ")).toEqual(none);
  });

  it("thickens the band and closes its rows up as the black gathers, by the sim's count", () => {
    const { landing } = LANDINGS[0] as (typeof LANDINGS)[number];
    const lanes = hordeLanes(landing, frontOf(landing), gridOf(landing));
    // Bodies drawn at least half there, and how far behind its lane's paced front each stands.
    const look = (tick: number) => {
      const band = hordeBand(lanes, tick).filter((b) => (b.alpha ?? 1) >= 0.5);
      const behind = band.map((b) => {
        const lane = b.id as number;
        const r = bandFront(lanes, lane, tick)?.[0] as number;
        return Math.hypot(b.x - lanes.cx, b.y - lanes.cy) - r;
      });
      return { count: band.length, behind: behind.reduce((a, b) => a + b, 0) / behind.length };
    };
    expect(gatheredShare(lanes, SIGHTING)).toBe(0);
    expect(gatheredShare(lanes, MARCH)).toBe(1);
    const early = look(SIGHTING + 60);
    const late = look(MARCH - 10);
    // Three rows at the sighting, five by the march: well over a half more bodies.
    expect(late.count * 2, `${early.count} then ${late.count}`).toBeGreaterThan(early.count * 3);
    // The rows close up as two more join behind, so the band stands less than a tile further back
    // on average, where five rows at the sighting's spacing would stand 0.8 further.
    expect(late.behind - early.behind).toBeLessThan(0.5);
    // The share only moves when the sim's gather does, a tenth of a row at a time.
    const steps = new Set<number>();
    for (let t = SIGHTING; t <= MARCH; t++) steps.add(gatheredShare(lanes, t));
    expect(steps.size).toBe(GATHER[landing.citySize] * 10 - 10 + 1);
  });

  it("brings the band in on every side at the sighting, each body from its own distance", () => {
    const { landing } = LANDINGS[0] as (typeof LANDINGS)[number];
    const lanes = hordeLanes(landing, frontOf(landing), gridOf(landing));
    const out = new Set<number>();
    for (let j = 0; j < LANES; j++) out.add(Math.round((lanes.start[j] as number) * 4));
    // Not one distance for all: the lanes' starts spread over many quarter tiles.
    expect(out.size).toBeGreaterThan(40);
    // Within two seconds bodies are in, half there or more, in every quarter round the city.
    const quarters = new Set<number>();
    for (const b of hordeBand(lanes, SIGHTING + 20))
      if ((b.alpha ?? 1) >= 0.5)
        quarters.add(
          Math.floor(((Math.atan2(b.y - lanes.cy, b.x - lanes.cx) + Math.PI) / Math.PI) * 2) % 4,
        );
    expect(quarters.size).toBe(4);
  });

  it("keeps the horde to a band behind the front, on ground the black holds", () => {
    const { landing } = LANDINGS[0] as (typeof LANDINGS)[number];
    const plan = planGround(landing);
    const { w, h, inside } = plan.grid;
    // At the sighting the band walks in from past the map's edge, off the frame; by 30 s it has
    // reached the front.
    for (const tick of [SIGHTING + 300, MARCH, MARCH + 300, MARCH + 600]) {
      const held = heldAt(landing, frontOf(landing), plan.grid, tick);
      const band = hordeBand(hordeLanes(landing, frontOf(landing), plan.grid), tick);
      expect(band.length, `${tick}`).toBeGreaterThan(20);
      for (const b of band) {
        const gx = Math.floor(b.x) + PAD;
        const gy = Math.floor(b.y) + PAD;
        if (gx < 0 || gy < 0 || gx >= w || gy >= h || !inside[gy * w + gx]) continue;
        expect(held[gy * w + gx], `${tick} ${b.x} ${b.y}`).toBe(1);
        // Open ground within the band's depth and a tile of slack for the blend between tiles.
        let near = false;
        for (let dy = -4; dy <= 4 && !near; dy++)
          for (let dx = -4; dx <= 4 && !near; dx++) {
            const i = (gy + dy) * w + gx + dx;
            if (gx + dx >= 0 && gy + dy >= 0 && gx + dx < w && gy + dy < h && held[i] === 0)
              near = true;
          }
        expect(near, `${tick} ${b.x} ${b.y}`).toBe(true);
      }
    }
  });
});
