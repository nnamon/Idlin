// The landing set's sheet pages, at `?landing=<page>`: 1920 by 1080, drawn
// through gl.ts from baked bitmaps. Landing scale is a 40 px citizen, deck
// scale a 65 px one (decision 0063). Every piece stands beside a citizen from
// the citizen sheet and a monster from the monster sheet. Nothing in the live
// viewer draws from here yet (#753).

import {
  BIOMES,
  type Biome,
  CITIES,
  type CitySize,
  type Edge,
  MARCH,
  rampTiles,
  SIGHTING,
} from "@idlin/sim";
import { bake } from "../citizen/atlas.ts";
import { type Look, lookOf, NEWCOMER } from "../citizen/look.ts";
import type { Facing, Pose } from "../citizen/pose.ts";
import { CROWD_15 } from "../citizen/sheet.ts";
import { cityParts, citySky } from "./city.ts";
import { bakeAtlas, type Drawing } from "./draw.ts";
import { MARKED, markerDrawing } from "./drops.ts";
import { drawSprites } from "./gl.ts";
import { PAD } from "./ground.ts";
import { type PlateLook, paintPlate } from "./live.ts";
import { MONSTER_PAGES } from "./monster-sheet.ts";
import { H, Page, W } from "./page.ts";
import { BUILDS, PLACE_KINDS, type PlaceKind, placeDrawing } from "./places.ts";
import { SHADOW_DX, SHADOW_DY } from "./plates.ts";
import { toScreen } from "./project.ts";
import { DECK_Z, type Figure, landingOf, seedOneInput, shoot, standKey, viewAt } from "./scene.ts";
import { gaugePx } from "./tag-state.ts";

export const GROUND = "#c8ad86";
export const LANDING = 40;
export const DECK = 65;

/** The scale figure: a newcomer named Jen, as on the citizen sheet. */
const JEN: Look = lookOf("jen");
const crowd = (i: number): Look => lookOf(CROWD_15[i % CROWD_15.length] as string);

type PageFn = (p: Page) => void;

/** A citizen and a hunter standing side by side for scale, ground anchors on y. */
function scale(p: Page, x: number, y: number, px: number, s = 1): number {
  p.citizen(JEN, "stand", "SE", px, x, y, s);
  p.monster("hunter", "stand", "SW", px, x + px * 1.5 * s, y, s);
  return x + px * 3 * s;
}

/** How far a kind's builds reach above and below their ground line, in pixels at 1:1. */
function reach(kind: PlaceKind, px: number): [number, number] {
  let up = 0;
  let down = 0;
  for (let b = 0; b < BUILDS[kind]; b++) {
    const d = placeDrawing(kind, b, px);
    up = Math.max(up, -d.box[1]);
    down = Math.max(down, d.box[3]);
  }
  return [up, down];
}

/** A row of a kind's builds at `px`, `s` times, from x on ground line y; returns where it ends. */
function row(
  p: Page,
  kind: PlaceKind,
  x: number,
  y: number,
  px: number,
  gap: number,
  s = 1,
): number {
  let at = x;
  for (let b = 0; b < BUILDS[kind]; b++) {
    const d = placeDrawing(kind, b, px);
    at += -d.box[0] * s;
    p.piece(d, at, y, s);
    at += d.box[2] * s + gap;
  }
  return at;
}

function placesPage(kinds: readonly PlaceKind[], heading: string, px = LANDING, times = 3): PageFn {
  return (p) => {
    p.title(heading);
    // Kinds flow left to right, each with its own scale figures, and wrap at the page edge.
    let y = 50;
    for (const s of times > 1 ? [1, times] : [1]) {
      const groups = kinds.map((kind) => {
        const [up, down] = reach(kind, px);
        let width = 0;
        for (let b = 0; b < BUILDS[kind]; b++) {
          const d = placeDrawing(kind, b, px);
          width += (d.box[2] - d.box[0]) * s + 16 * s;
        }
        return {
          kind,
          up: Math.max(up, px * 1.1) * s,
          down: Math.max(down, px * 0.15) * s,
          width: width + px * 3.2 * s,
        };
      });
      let i = 0;
      while (i < groups.length) {
        const line = [];
        let w = 0;
        while (i < groups.length) {
          const g = groups[i] as (typeof groups)[number];
          if (line.length > 0 && w + g.width > W - 60) break;
          line.push(g);
          w += g.width + 50;
          i++;
        }
        const up = Math.max(...line.map((g) => g.up));
        const down = Math.max(...line.map((g) => g.down));
        let x = 40;
        for (const g of line) {
          p.text(s === 1 ? g.kind : `${g.kind}, ${s} times`, x, y + 18, 15);
          const end = row(p, g.kind, x, y + 28 + up, px, 16 * s, s);
          scale(p, end + 16 * s, y + 28 + up, px, s);
          x += g.width + 50;
        }
        y += 28 + up + down + 14;
      }
    }
  };
}

/** A citizen frame's work anchor from its ground anchor, in pixels. */
function worksOf(pose: Pose, facing: Facing, px: number): [number, number] {
  const b = bake(JEN, NEWCOMER, pose, facing, px);
  if (!b.work) return [0, 0];
  return [b.work[0] - b.ax, b.work[1] - b.ay];
}

const SITES: readonly [PlaceKind, string][] = [
  ["seam", "seam"],
  ["heap", "pile"],
  ["chest", "chest"],
  ["chest-open", "chest"],
];

/**
 * A worker on each side of each kind of site, its work anchor on the site's
 * work point: one row a build at 1:1, the first build only at `s` times.
 */
function sitesPage(px: number, s: number, sites = SITES): PageFn {
  return (p) => {
    p.title(
      `Workers at ${px} px${s > 1 ? `, ${s} times` : ", one row a build"}: a worker on each side of each site, the citizen's work anchor on the site's work point`,
    );
    const cell = px * (s > 1 ? 1.65 : 1.9) * s;
    const rowH = px * (s > 1 ? 1.45 : 1.6) * s;
    let y = 60;
    for (const [kind, work] of sites) {
      p.text(kind, 24, y + 16, 15);
      y += 20 + px * (s > 1 ? 0.9 : 0.6) * s;
      const builds = s > 1 ? 1 : BUILDS[kind];
      for (let b = 0; b < builds; b++) {
        const d = placeDrawing(kind, b, px);
        p.piece(d, 60 - d.box[0] * s, y, s);
        let x = 60 + px * 1.6 * s;
        for (const f of ["W", "E", "N", "S"] as const) {
          for (const half of ["a", "b"] as const) {
            const pose = `${work}-${half}` as Pose;
            const cx = x + cell / 2;
            x += cell;
            const works = d.works?.[f];
            if (!works) continue;
            const wa = worksOf(pose, f, px);
            const fig = (): void =>
              p.citizen(
                JEN,
                pose,
                f,
                px,
                cx + (works[0] - wa[0]) * s,
                y + (works[1] - wa[1]) * s,
                s,
              );
            // A worker facing S stands on the site's north side, behind it.
            if (f === "S") fig();
            p.piece(d, cx, y, s);
            if (f !== "S") fig();
            if (b === builds - 1) p.text(`${pose} ${f}`, cx, y + px * 0.5 * s + 8, 12, "center");
          }
        }
        y += rowH;
      }
      y += px * 0.25 * s;
    }
  };
}

/** Where to look on a landing: its city, and a crossing or a den. */
function sights(
  size: CitySize,
  biome: Biome,
): {
  city: [number, number];
  spot: [number, number];
  spotName: string;
} {
  const input = { ...seedOneInput(), biome };
  const { landing } = landingOf(size, input);
  const city: [number, number] = [
    landing.city.x + landing.city.width / 2,
    landing.city.y + landing.city.height / 2,
  ];
  const crossing = landing.passages.find((q) => q.kind === "ford" || q.kind === "bridge");
  const ridge = landing.passages.find((q) => q.kind === "pass");
  const den = landing.dens[0];
  if (crossing) return { city, spot: [crossing.x, crossing.y], spotName: `a ${crossing.kind}` };
  if (ridge) return { city, spot: [ridge.x, ridge.y], spotName: "a pass through a ridge" };
  return { city, spot: den ? [den.x, den.y] : city, spotName: "Den A" };
}

/** Citizens about the city: three on the deck, one on the ramp and four ashore, and a hunter. */
function crew(size: CitySize, biome: Biome): Figure[] {
  const input = { ...seedOneInput(), biome };
  const { landing } = landingOf(size, input);
  const { x: cx, y: cy, width, height } = landing.city;
  const ramp = rampTiles(landing);
  const foot = ramp[ramp.length - 2] ?? { x: cx, y: cy - 2 };
  const top = ramp[1] ?? foot;
  const out: Figure[] = [
    {
      kind: "citizen",
      look: crowd(0),
      pose: "stand",
      facing: "SE",
      x: cx + 3.5,
      y: cy + 4.5,
      z: DECK_Z,
    },
    {
      kind: "citizen",
      look: crowd(1),
      pose: "walk-l-passing",
      facing: "E",
      x: cx + 6.5,
      y: cy + 6.5,
      z: DECK_Z,
    },
    {
      kind: "citizen",
      look: crowd(2),
      pose: "stand",
      facing: "SW",
      x: cx + width - 3.5,
      y: cy + 5,
      z: DECK_Z,
    },
    {
      kind: "citizen",
      look: crowd(3),
      pose: "walk-r-passing",
      facing: "S",
      x: (foot.x + top.x) / 2 + 0.5,
      y: (foot.y + top.y) / 2 + 0.5,
      z: DECK_Z * 0.5,
    },
    {
      kind: "citizen",
      look: crowd(4),
      pose: "stand",
      facing: "S",
      x: cx - 3.5,
      y: cy + height + 2.5,
    },
    {
      kind: "citizen",
      look: crowd(5),
      pose: "walk-l-down",
      facing: "W",
      x: cx + width + 3.5,
      y: cy + 1.5,
    },
    { kind: "citizen", look: crowd(6), pose: "stand", facing: "N", x: cx + 4.5, y: cy - 1.5 },
    {
      kind: "citizen",
      look: crowd(7),
      pose: "stand",
      facing: "NE",
      x: cx + width / 2 + 0.5,
      y: cy + height + 4.5,
    },
    {
      kind: "monster",
      family: "hunter",
      pose: "stalk",
      facing: "W",
      x: cx + width + 7.5,
      y: cy + height + 3.5,
    },
  ];
  return out;
}

function groundPage(biome: Biome): PageFn {
  return (p) => {
    const size: CitySize = 1;
    const input = { ...seedOneInput(), biome };
    const own = seedOneInput().biome === biome;
    const { landing, plan } = landingOf(size, input);
    p.title(
      `The ${biome.replace("_", " ")} ground: ${own ? "the seed-1 world's own landing" : `seed 1's landing laid as ${biome.replace("_", " ")}`} (${landing.width} by ${landing.height}), whole at 10 px a tile, then at 30 px a tile with citizens at 40 px`,
    );
    // The whole landing, with a few tiles of ground round it.
    const t = 10;
    const pad = 3;
    const top = 52;
    const left = 20;
    const vWhole = viewAt(
      t,
      -pad,
      -pad,
      left + (landing.height + pad * 2) * 0.1792 * t,
      top + DECK_Z * t + 30,
    );
    const [, , , bottom] = [0, 0, 0, toScreen(vWhole, 0, landing.height + pad)[1]];
    const wholeH = Math.min(440, Math.ceil(bottom - top) + 10);
    const wholeW = W - left * 2;
    const whole = shoot({
      size,
      landing,
      plan,
      view: { ...vWhole, ox: vWhole.ox - left, oy: vWhole.oy - top },
      width: wholeW,
      height: wholeH,
      px: LANDING,
      ramp: landing.rampSide,
    });
    p.image(whole, left, top);
    // Two close stretches at 30 px a tile: the city with citizens about it, and a crossing or a den.
    const s = sights(size, biome);
    const t2 = 30;
    const cw = 930;
    const ch = H - top - wholeH - 50;
    const y2 = top + wholeH + 34;
    const close = (centre: [number, number], x: number, figures: readonly Figure[]): void => {
      const v = viewAt(t2, centre[0], centre[1], cw / 2, ch / 2 + 30);
      p.image(
        shoot({
          size,
          landing,
          plan,
          view: v,
          width: cw,
          height: ch,
          px: LANDING,
          ramp: landing.rampSide,
          figures,
        }),
        x,
        y2,
      );
    };
    p.text(
      "the city, its ramp down, citizens on the deck, the ramp and the ground",
      left,
      y2 - 8,
      15,
    );
    close(s.city, left, crew(size, biome));
    p.text(`${s.spotName}, with a citizen and a hunter for scale`, left + cw + 20, y2 - 8, 15);
    close(s.spot, left + cw + 20, [
      {
        kind: "citizen",
        look: crowd(8),
        pose: "stand",
        facing: "SE",
        x: s.spot[0] - 2.5,
        y: s.spot[1] + 2.5,
      },
      {
        kind: "monster",
        family: "hunter",
        pose: "stand",
        facing: "SW",
        x: s.spot[0] + 3.5,
        y: s.spot[1] + 3.5,
      },
    ]);
  };
}

/** The city on bare ground, with citizens aboard and ashore, at a tile size and a citizen size. */
function cityShot(
  p: Page,
  size: CitySize,
  side: Edge | null,
  tile: number,
  px: number,
  x: number,
  y: number,
  figures: readonly Figure[] = [],
): void {
  // The hull's north-west corner at (x, y) on the page.
  const v = { tile, ox: x, oy: y };
  const [Wd, Hd] = CITIES[size].hull;
  // The city first, whole, then everything standing by its sort key.
  for (const part of [citySky(size, tile, 0), ...cityParts(size, tile, side)]) {
    const [sx, sy] = toScreen(v, part.x, part.y);
    p.piece(part.drawing, sx, sy);
  }
  const items: { key: number; order: number; draw: () => void }[] = [];
  for (const f of figures) {
    if (f.kind !== "citizen") {
      const [sx, sy] = toScreen(v, f.x, f.y);
      items.push({
        key: sy,
        order: 9,
        draw: () => p.monster(f.family, f.pose, f.facing, px, sx, sy),
      });
      continue;
    }
    const z = f.z ?? 0;
    const [sx, sy] = toScreen(v, f.x, f.y, z);
    const key = standKey(v, { x: 0, y: 0, width: Wd, height: Hd }, f.x, f.y, z);
    items.push({ key, order: 9, draw: () => p.citizen(f.look, f.pose, f.facing, px, sx, sy) });
  }
  items.sort((a, b) => a.key - b.key || a.order - b.order);
  for (const it of items) it.draw();
}

/** Citizens on the open deck, ashore round the city, and on the ramp if it is down. */
function cityFigures(size: CitySize, side: Edge | null): Figure[] {
  const [Wd, Hd] = CITIES[size].hull;
  const out: Figure[] = [
    { kind: "citizen", look: crowd(0), pose: "stand", facing: "SE", x: 2.5, y: 4.5, z: DECK_Z },
    {
      kind: "citizen",
      look: crowd(1),
      pose: "walk-l-passing",
      facing: "E",
      x: 5.5,
      y: 6.5,
      z: DECK_Z,
    },
    { kind: "citizen", look: crowd(2), pose: "stand", facing: "S", x: 9.5, y: 5, z: DECK_Z },
    {
      kind: "citizen",
      look: crowd(3),
      pose: "stand",
      facing: "SW",
      x: Wd - 2.5,
      y: Hd - 1.5,
      z: DECK_Z,
    },
    { kind: "citizen", look: crowd(4), pose: "stand", facing: "N", x: 3.5, y: -0.4 },
    { kind: "citizen", look: crowd(5), pose: "stand", facing: "SE", x: -2.5, y: Hd + 1.5 },
    { kind: "monster", family: "hunter", pose: "stand", facing: "W", x: Wd + 5, y: Hd + 2.5 },
  ];
  if (side && side !== "north") {
    const cx = (Wd >> 1) + 0.5;
    const cy = (Hd >> 1) + 0.5;
    const ramp: Record<"south" | "east" | "west", [number, number, Facing]> = {
      south: [cx, Hd + 1, "S"],
      east: [Wd + 1, cy, "E"],
      west: [-1, cy, "W"],
    };
    const [rx, ry, rf] = ramp[side];
    out.push({
      kind: "citizen",
      look: crowd(6),
      pose: "walk-r-passing",
      facing: rf,
      x: rx,
      y: ry,
      z: DECK_Z * 0.5,
    });
  }
  return out;
}

function cityPage(p: Page): void {
  p.title(
    "City 1 (26 by 8, six legs, ramp south) at 26 px a tile and city 2 (30 by 8, eight legs, ramp east) at 18 px, citizens at 40 px; city 1 at 12 px a tile below",
  );
  cityShot(p, 1, "south", 26, LANDING, 160, 560, cityFigures(1, "south"));
  cityShot(p, 2, "east", 18, LANDING, 1170, 520, cityFigures(2, "east"));
  const sides: (Edge | null)[] = [null, "south", "west", "east"];
  sides.forEach((side, i) => {
    const x = 90 + i * 460;
    p.text(side ? `ramp down, ${side}` : "ramp up", x - 40, 770, 15);
    cityShot(p, 1, side, 12, LANDING, x, 975);
  });
}

function cityDeckPage(p: Page): void {
  p.title(
    "The city at deck scale: 40 px a tile with citizens at 65 px, city 1 with its ramp down to the west",
  );
  cityShot(p, 1, "west", 40, DECK, 470, 640, cityFigures(1, "west"));
}

function cityBeatsPage(p: Page): void {
  p.title(
    "The smoke and the flag, the only things that move while the city is parked: four drawings, one a tick, at 16 px a tile",
  );
  const parts = cityParts(1, 16, null);
  for (let beat = 0; beat < 4; beat++) {
    // Two by two; each drawing is anchored on the hull's north-west corner on the ground.
    const x = 250 + (beat % 2) * 900;
    const y = 490 + (beat >> 1) * 500;
    p.text(`tick ${beat}`, x - 200, y - 400, 15);
    p.piece(citySky(1, 16, beat).drawing, x, y);
    for (const part of parts) p.piece(part.drawing, x, y);
  }
}

function blackPage(ticks: readonly number[], heading: string): PageFn {
  return (p) => {
    const size: CitySize = 1;
    const input = seedOneInput();
    const { landing, plan } = landingOf(size, input);
    p.title(heading);
    const t = 10;
    const pad = 3;
    const left = 20;
    let top = 56;
    const h = Math.round((landing.height + pad * 2) * 0.4668 * t + DECK_Z * t + 40);
    for (const tick of ticks) {
      const v = viewAt(t, -pad, -pad, (landing.height + pad * 2) * 0.1792 * t, DECK_Z * t + 30);
      p.text(`tick ${tick}`, left, top + 14, 15);
      p.image(
        shoot({
          size,
          landing,
          plan,
          view: v,
          width: W - left * 2,
          height: h,
          px: LANDING,
          ramp: landing.rampSide,
          tick,
        }),
        left,
        top + 20,
      );
      top += h + 30;
    }
  };
}

function blackEdgePage(p: Page): void {
  const size: CitySize = 1;
  const { landing, plan } = landingOf(size, seedOneInput());
  p.title(
    "The black's edge at 30 px a tile, citizens at 40 px: gathering at the sighting (left), marching (right), with the bodies from the monster sheet awake and facing the city",
  );
  const cw = 930;
  const ch = 960;
  // Look where the edge is on its way in: a point a third of the way from the rim to the city.
  const cx = landing.city.x + landing.city.width / 2;
  const cy = landing.city.y + landing.city.height / 2;
  for (const [i, tick] of [SIGHTING + 300, MARCH + 400].entries()) {
    const k = i === 0 ? 0.22 : 0.45;
    const fx = cx * k;
    const fy = cy + (landing.height - cy) * (1 - k) * 0.2;
    const v = viewAt(30, fx, fy, cw / 2, ch / 2);
    p.text(`tick ${tick}`, 20 + i * (cw + 20), 72, 15);
    p.image(
      shoot({
        size,
        landing,
        plan,
        view: v,
        width: cw,
        height: ch,
        px: LANDING,
        tick,
        figures: [
          {
            kind: "citizen",
            look: crowd(9),
            pose: "walk-l-passing",
            facing: "E",
            x: fx + 3.5,
            y: fy + 1.5,
          },
          {
            kind: "citizen",
            look: crowd(10),
            pose: "stand",
            facing: "W",
            x: fx + 5.5,
            y: fy + 3.5,
          },
        ],
      }),
      20 + i * (cw + 20),
      80,
    );
  }
}

function dropsPage(p: Page): void {
  p.title(
    "Drop markers: a rare, a unique with its name, an Add and an Acid, at landing scale (citizen 40 px) 1:1 and three times, and at deck scale (citizen 65 px)",
  );
  const name = "Last Call";
  const put = (px: number, s: number, x0: number, y: number): void => {
    let x = x0;
    for (const kind of MARKED) {
      const d = markerDrawing(kind, px, kind === "unique" ? name : "");
      x += -d.box[0] * s + 10;
      p.piece(d, x, y, s);
      p.text(kind, x, y + 22 * Math.max(1, s * 0.6), 13, "center");
      x += d.box[2] * s + 40 * s;
    }
    scale(p, x, y, px, s);
  };
  put(LANDING, 1, 60, 220);
  put(DECK, 1, 900, 220);
  put(LANDING, 3, 60, 900);
}

/**
 * A name tag in each row of #938's state table, with the gauge and cap it shows there: a label,
 * a name, what the plate shows, and whether it is called.
 */
const TAG_ROWS: readonly [string, string, PlateLook, boolean][] = [
  [
    "on the lift-off line: rope a quarter in",
    "brb_snacks",
    { cap: "red-hook", gauge: { px: gaugePx(0.25), red: true } },
    false,
  ],
  [
    "on the winch line: rope half in",
    "quietkoala",
    { cap: "ink-hook", gauge: { px: gaugePx(0.5), red: false } },
    false,
  ],
  [
    "being aided: 10 of 40 ticks",
    "quietkoala",
    { cap: "ink-cross", gauge: { px: gaugePx(10 / 40), red: false } },
    false,
  ],
  [
    "down: 85 of 150 ticks to the winch",
    "Ravenclaw_Rae",
    { cap: "red-cross", gauge: { px: gaugePx(85 / 150), red: true } },
    false,
  ],
  [
    "down, getting up alone: 200 of 300",
    "frogsong_",
    { cap: "red-cross", gauge: { px: gaugePx(200 / 300), red: true } },
    false,
  ],
  [
    "down after the break: empty",
    "dunkmaster3000",
    { cap: "red-cross", gauge: { px: 0, red: true } },
    false,
  ],
  [
    "at risk of missing lift-off: life 70%",
    "tinytoaster",
    { cap: "red-sack", gauge: { px: gaugePx(0.7), red: false } },
    false,
  ],
  [
    "resting aboard: 150 of 200 ticks",
    "quietkoala",
    { cap: "rest", gauge: { px: gaugePx(150 / 200), red: false } },
    false,
  ],
  [
    "away: 60% at any crowd, life 90%",
    "SirNapsAlot",
    { quiet: true, gauge: { px: gaugePx(0.9), red: false } },
    false,
  ],
  [
    "getting up: life three tenths",
    "xXxKittyKatxXx",
    { gauge: { px: gaugePx(0.3), red: true } },
    false,
  ],
  ["low: life a quarter", "joshyboy88", { gauge: { px: gaugePx(0.25), red: true } }, false],
  ["hurt: life 60%", "pixel_pete", { gauge: { px: gaugePx(0.6), red: false } }, false],
  ["healthy: full life", "goofguy", { gauge: { px: gaugePx(1), red: false } }, false],
  [
    "called: 2 drinks, 5 carried, life 80%",
    "zzz_jen",
    { counts: [2, 5], gauge: { px: gaugePx(0.8), red: false } },
    true,
  ],
];

/** A tag's bitmap as the live viewer paints it, its shadow included. */
function tagCanvas(
  name: string,
  called: boolean,
  tabLeft: boolean,
  look: PlateLook,
): HTMLCanvasElement {
  const probe = document.createElement("canvas").getContext("2d") as CanvasRenderingContext2D;
  const { w, h } = paintPlate(probe, name, called, tabLeft, look);
  const c = document.createElement("canvas");
  c.width = w + SHADOW_DX;
  c.height = h + SHADOW_DY;
  paintPlate(c.getContext("2d") as CanvasRenderingContext2D, name, called, tabLeft, look);
  return c;
}

/** Every row of #938's state table at four times, the tab at the near end on the left. */
function tagsPage(p: Page): void {
  p.title(
    "Name tags in every state of #938's table, four times, as paintPlate paints them: gauge at the far end, cap after it",
  );
  TAG_ROWS.forEach(([label, name, look, called], i) => {
    const x = 40 + Math.floor(i / 7) * 940;
    const y = 64 + (i % 7) * 140;
    p.text(label, x, y + 13, 13);
    p.image(tagCanvas(name, called, true, look), x, y + 18, 4);
  });
}

/** A called tag in each state with a cap, and low, at three times with the tab at either end. */
const CALLED_ROWS: readonly [string, string, PlateLook][] = [
  [
    "called, on the winch line: rope half in",
    "lavender_lu",
    { cap: "ink-hook", counts: [3, 0], gauge: { px: gaugePx(0.5), red: false } },
  ],
  [
    "called, being aided: 30 of 40 ticks",
    "quietkoala",
    { cap: "ink-cross", counts: [3, 1], gauge: { px: gaugePx(30 / 40), red: false } },
  ],
  [
    "called, down: 85 of 150 ticks to the winch",
    "fernfox_",
    { cap: "red-cross", counts: [0, 2], gauge: { px: gaugePx(85 / 150), red: true } },
  ],
  [
    "called, at risk: life 70%",
    "tinytoaster",
    { cap: "red-sack", counts: [1, 6], gauge: { px: gaugePx(0.7), red: false } },
  ],
  [
    "called, resting aboard: 150 of 200 ticks",
    "sleepy_sloth_",
    { cap: "rest", counts: [3, 0], gauge: { px: gaugePx(150 / 200), red: false } },
  ],
  [
    "called, low: life a quarter",
    "joshyboy88",
    { counts: [0, 4], gauge: { px: gaugePx(0.25), red: true } },
  ],
  [
    "called, hurt: life 60%",
    "zzz_jen",
    { counts: [2, 5], gauge: { px: gaugePx(0.6), red: false } },
  ],
];

function tagsCalledPage(p: Page): void {
  p.title(
    "Called name tags at three times, the tab on the left and then on the right: gauge filled in the plate's colour, ink caps on a light block, name before the counts",
  );
  CALLED_ROWS.forEach(([label, name, look], i) => {
    const y = 64 + i * 140;
    p.text(label, 40, y + 13, 13);
    p.image(tagCanvas(name, true, true, look), 40, y + 18, 3);
    p.image(tagCanvas(name, true, false, look), 980, y + 18, 3);
  });
}

/** The same at one and two times, at full and 60% ink, with the tab at either end. */
function tagsSizesPage(p: Page): void {
  p.title(
    "Name tags in every state of #938's table at 1:1 and twice: full ink, 60% ink and the tab on the right at 1:1, then full ink twice",
  );
  TAG_ROWS.forEach(([label, name, look, called], i) => {
    const y = 60 + i * 72;
    p.text(label, 24, y + 22, 13);
    p.image(tagCanvas(name, called, true, look), 300, y);
    p.image(tagCanvas(name, called, true, { ...look, quiet: true }), 540, y);
    p.image(tagCanvas(name, called, false, look), 780, y);
    p.image(tagCanvas(name, called, true, look), 1040, y, 2);
  });
}

/** Every set piece at landing scale, packed as #753 will pack them into its texture. */
function atlasPage(p: Page): void {
  const list: Drawing[] = [];
  for (const kind of PLACE_KINDS)
    for (let b = 0; b < BUILDS[kind]; b++) list.push(placeDrawing(kind, b, LANDING));
  for (const kind of MARKED)
    list.push(markerDrawing(kind, LANDING, kind === "unique" ? "Last Call" : ""));
  const { canvas, packed } = bakeAtlas(list, 1860);
  p.title(
    `The set pieces' atlas at landing scale: ${packed.cells.size} drawings in one ${canvas.width} by ${canvas.height} texture, each cell with its ground anchor marked`,
  );
  p.block("#b8a07c", 30, 60, canvas.width, canvas.height);
  p.image(canvas, 30, 60);
  // Each cell's ground anchor as a small dark cross.
  for (const c of packed.cells.values()) {
    p.block("#2e2b26", 30 + c.x + c.ax - 3, 60 + c.y + c.ay, 7, 1);
    p.block("#2e2b26", 30 + c.x + c.ax, 60 + c.y + c.ay - 3, 1, 7);
  }
}

export const PAGES: Readonly<Record<string, PageFn>> = {
  ...Object.fromEntries(BIOMES.map((b) => [`ground-${b.replace("_", "-")}`, groundPage(b)])),
  city: cityPage,
  "city-deck": cityDeckPage,
  "city-beats": cityBeatsPage,
  "dens-rocks": placesPage(
    ["den", "rock"],
    "Dens and rocks at landing scale (citizen 40 px), 1:1 and three times, beside a citizen and a hunter",
  ),
  trees: placesPage(
    ["tree"],
    "Trees (the sim's tree) at landing scale (citizen 40 px), five builds, 1:1 and three times",
  ),
  "dark-trees": placesPage(
    ["dark_tree"],
    "Dark trees (the sim's dark_tree) at landing scale (citizen 40 px), five builds, 1:1 and three times",
  ),
  sites: placesPage(
    ["seam", "heap"],
    "Seams and heaps at landing scale (citizen 40 px), 1:1 and three times",
  ),
  chests: placesPage(
    ["chest", "chest-open"],
    "Chests shut and open at landing scale (citizen 40 px), 1:1 and three times",
  ),
  workers: sitesPage(LANDING, 1),
  "workers-x3": sitesPage(LANDING, 3, SITES.slice(0, 2)),
  "workers-chests-x3": sitesPage(LANDING, 3, SITES.slice(2)),
  scenery: placesPage(
    ["shrine", "wreck", "stone", "tuft"],
    "Shrines and wrecks, drawn as scenery, and a ford's stones and deep grass's tufts, at landing scale (citizen 40 px), 1:1 and three times",
  ),
  "places-deck": placesPage(
    ["den", "rock", "tree", "dark_tree", "seam", "heap", "chest", "chest-open", "shrine", "wreck"],
    "Every place at deck scale (citizen 65 px), three values a material",
    DECK,
    1,
  ),
  "black-sighting": blackPage(
    [SIGHTING, SIGHTING + 450],
    "The black on the seed-1 landing at 10 px a tile: at the sighting, and halfway to the march, gathering along the rim and the gaps",
  ),
  "black-march": blackPage(
    [MARCH, MARCH + 400],
    "The black on the seed-1 landing at 10 px a tile: at the march, and 400 ticks into it, closing on the strip round the yard",
  ),
  "black-edge": blackEdgePage,
  drops: dropsPage,
  tags: tagsPage,
  "tags-sizes": tagsSizesPage,
  "tags-called": tagsCalledPage,
  atlas: atlasPage,
  ...MONSTER_PAGES,
};

declare global {
  interface Window {
    landingSheet?: { pages: string[] };
  }
}

export function runLandingSheet(params: URLSearchParams, host: HTMLElement): void {
  const name = params.get("landing") || "dens-rocks";
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  host.append(canvas);
  window.landingSheet = { pages: Object.keys(PAGES) };
  const page = PAGES[name];
  if (!page) {
    document.body.dataset.error = `no landing page ${name}`;
    return;
  }
  try {
    const p = new Page();
    page(p);
    const out = drawSprites(canvas, GROUND, p.sprites);
    document.body.dataset.renderer = out.renderer;
    document.body.dataset.ready = "1";
  } catch (error) {
    document.body.dataset.error = String(error instanceof Error ? error.stack : error);
  }
}

export { PAD };
