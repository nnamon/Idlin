import {
  BIOMES,
  CITIES,
  type CitySize,
  type Edge,
  frontOf,
  type Landing,
  type LandingInput,
  landingFor,
  landingGround,
  MARCH,
  RAMP_WIDTH,
  SIZE_CLASSES,
  SIZES,
  TERRAINS,
} from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { bodiesAt, heldAt } from "./black.ts";
import { CITY_PARTS, cityParts, DECK_Z, legsOf } from "./city.ts";
import { coloursOf, type Drawing, packDrawings } from "./draw.ts";
import { MARKED, MARKER_TALL, markerDrawing } from "./drops.ts";
import {
  contours,
  curves,
  GROUND_LAYERS,
  gridOf,
  longestStraight,
  MOST_EXITS,
  pathTiles,
  planGround,
  type Ring,
  smooth,
  TERRAIN_DRAWN,
  trails,
  WASHES,
  yardDistance,
  yardStrands,
} from "./ground.ts";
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
  for (const size of [1, 2] as const)
    for (const side of [null, ...SIDES])
      for (const p of cityParts(size, 30, side)) out.push(p.drawing);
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
    for (const t of ["grass", "path", "water", "rock", "tree", "dark_tree", "den", "deck", "ramp"])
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

  it("keeps every colour in the set out of the monsters' reds", () => {
    const colours = new Set<string>();
    for (const d of everyDrawing()) for (const c of coloursOf(d)) colours.add(c.slice(0, 7));
    for (const wash of Object.values(WASHES))
      for (const c of Object.values(wash).flat())
        if (typeof c === "string" && c.startsWith("#")) colours.add(c);
    expect(colours.size).toBeGreaterThan(30);
    for (const c of colours) {
      const [h, s] = hueSat(c);
      if (s < 0.25) continue;
      expect(h > 15 && h < 345, `${c} hue ${h.toFixed(0)} saturation ${s.toFixed(2)}`).toBe(true);
    }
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
    for (const { input, landing } of LANDINGS) {
      const grid = gridOf(landing);
      for (const t of trails(landing, grid))
        for (const [x, y] of t) {
          const terrain = grid.at[Math.floor(y) * grid.w + Math.floor(x)] as string;
          expect(
            ["tree", "dark_tree", "water", "rock"],
            `${input.biome} ${input.size} at ${x},${y}`,
          ).not.toContain(terrain);
        }
    }
  });

  it("builds both cities' parts with the ramp on any side, and none while it is up", () => {
    for (const size of [1, 2] as const) {
      expect(CITIES[size].hull).toBeDefined();
      for (const side of [null, ...SIDES]) {
        const parts = cityParts(size, 30, side);
        for (const p of parts) expect(CITY_PARTS).toContain(p.part);
        for (const want of ["hull", "near-legs", "far-legs", "landmarks"] as const) {
          const p = parts.find((q) => q.part === want);
          expect(p?.drawing.ops.length, `${size} ${side} ${want}`).toBeGreaterThan(0);
        }
        const ramp = parts.filter((q) => q.part === "ramp" || q.part === "ramp-far");
        if (side) expect(ramp.length, `${size} ${side}`).toBe(1);
        else expect(ramp.length, `${size} up`).toBe(0);
      }
    }
    // City 2 stands on eight legs to city 1's six, so its legs take more drawing.
    const legs = (size: CitySize): number =>
      cityParts(size, 30, null)
        .filter((q) => q.part.endsWith("legs"))
        .reduce((n, q) => n + q.drawing.ops.length, 0);
    expect(legs(2)).toBeGreaterThan(legs(1));
  });

  it("draws a citizen on a south ramp over the ramp, and brings the ramp down between legs", () => {
    const v = { tile: 30, ox: 0, oy: 0 };
    for (const size of [1, 2] as const) {
      const [W, H] = CITIES[size].hull;
      const city = { x: 20, y: 20, height: H };
      const mid = (W >> 1) + 0.5;
      const keyOf = (side: Edge, part: string): number => {
        const p = cityParts(size, 30, side).find((q) => q.part === part);
        if (!p) throw new Error(`no ${part} with the ramp ${side}`);
        return toScreen(v, city.x + p.x, city.y + p.y)[1];
      };
      // Down the south ramp's run, each citizen sorts after the ramp, in order down it,
      // and before the near legs.
      const run = [0.2, 0.5, 1, 1.5, 1.9].map((d) =>
        standKey(v, size, city, "south", city.x + mid, city.y + H + d, DECK_Z * (1 - d / 2)),
      );
      for (const [i, k] of run.entries()) {
        expect(k, `${size} at ${i}`).toBeGreaterThan(keyOf("south", "ramp"));
        expect(k, `${size} at ${i}`).toBeLessThan(keyOf("south", "near-legs"));
        if (i > 0) expect(k).toBeGreaterThan(run[i - 1] as number);
      }
      // Off the run, a citizen on the deck still sorts before the south ramp.
      const deck = standKey(v, size, city, "south", city.x + mid, city.y + H - 1, DECK_Z);
      expect(deck).toBeLessThan(keyOf("south", "ramp"));
      // East and west ramps lie behind the deck's near edge, so a citizen on them sorts with the deck.
      for (const side of ["east", "west"] as const) {
        const x = side === "east" ? city.x + W + 1 : city.x - 1;
        const k = standKey(v, size, city, side, x, city.y + H / 2, DECK_Z / 2);
        expect(k, `${size} ${side}`).toBeGreaterThan(keyOf(side, "ramp"));
        expect(k, `${size} ${side}`).toBeCloseTo(
          toScreen(v, 0, city.y + H)[1] + 0.01 + (city.y + H / 2) * 0.001,
        );
      }
      // No near leg's hip, knee or foot stands in the south ramp's run.
      const half = RAMP_WIDTH / 2 + 0.3;
      for (const l of legsOf(size).filter((q) => q.near))
        for (const x of [l.hip[0], (2 * l.foot[0] + l.hip[0]) / 3, l.foot[0]])
          expect(Math.abs(x - mid), `${size} leg at ${x}`).toBeGreaterThan(half);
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
});
