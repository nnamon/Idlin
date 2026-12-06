// Shoots the look-development page (`?lookdev=<scene>`): stills of each scene
// at 1920 and as a 640-wide stream shows them, a burst of twelve frames a
// sixtieth of a second apart, a storyboard across the scene, a short clip,
// and the frame times of the bench scene on both renderers.
//
// The 640 stills are the 1920 frame averaged down three to one, which is what
// a viewer's player does to a stream.

import type { Page } from "playwright";
import {
  crop,
  decodePng,
  encodeGif,
  encodePng,
  enlarge,
  grid,
  half,
  type Image,
  shrink,
} from "./sheet.ts";

interface Plan {
  /** Seconds into the scene of each still. */
  readonly stills: readonly number[];
  /** Where the burst starts. */
  readonly burst: number;
  /** More bursts, saved as `<scene>-<name>-burst.png`. */
  readonly bursts?: Readonly<Record<string, number>>;
  /** A clip from one moment to another, at this many frames a second. */
  readonly clip: readonly [from: number, to: number, fps: number];
  /**
   * Parts of stills blown up so each pixel can be counted, saved as `<scene>-<name>.png`: the
   * still's number (from 1), the rectangle in frame pixels and how many times each pixel.
   */
  readonly crops?: Readonly<
    Record<string, readonly [still: number, x: number, y: number, w: number, h: number, k: number]>
  >;
}

/** What to shoot of each scene. Times are seconds into it. */
export const PLANS: Readonly<Record<string, Plan>> = {
  // deck-2 is half a gait (2.8 s) after deck-1.
  deck: { stills: [2.2, 5.0], burst: 3, clip: [0, 5.6, 10] },
  deck150: { stills: [2.2], burst: 3, clip: [0, 2, 10] },
  deckside: { stills: [2.2], burst: 3, clip: [0, 2, 10] },
  // The frame widening as the rig comes up, the rig whole, the ropes hooked, the fight aboard, and
  // two bodies lying in the gap at 34 s. The 34 s still is last so raid-4 stays the one at 43 s.
  // The `land` burst is across the second body's landing in the gap, at 33.3 s.
  raid: { stills: [8, 18, 25, 43, 34], burst: 43, bursts: { land: 33.25 }, clip: [0, 46, 4] },
  // The deck's frame, the far legs planting, the near legs planting, then the landing.
  reveal: { stills: [2, 4.4, 6.5, 11, 16, 28], burst: 6.4, clip: [0, 30, 6] },
  // The burst is round the elite's blow at 14 s.
  // The second burst is the mow at the nest, as the firepot lands at 5 s.
  expedition: { stills: [4, 14, 21, 34], burst: 13.8, bursts: { mow: 4.9 }, clip: [3, 15, 10] },
  "expedition-b": { stills: [14], burst: 13.8, clip: [12, 15, 10] },
  expedition150: { stills: [10, 25], burst: 10, clip: [9, 12, 10] },
  // The shield at full, half and near break, the break and the run, the ramp going up. The
  // bursts are the lamps lighting at the march and the break.
  siege: {
    stills: [13, 28, 40, 44, 57],
    burst: 27.8,
    bursts: { light: 1.95, break: 41.95 },
    clip: [0, 60, 4],
  },
  siege150: { stills: [28, 44], burst: 27.8, clip: [24, 48, 4] },
  "shield-levels": { stills: [0.5], burst: 0.5, clip: [0, 1, 4] },
  beasts: { stills: [1], burst: 1, clip: [0, 1, 10] },
  figures: { stills: [1], burst: 1, clip: [0, 1, 10] },
  scale: { stills: [1], burst: 1, clip: [0, 1, 10] },
  // The citizen's model sheet: idle and walk, the blows, the shots, every pose at landing size,
  // the deck, the carried tools in colour and in black, and six poses from 60 to 120 px. The
  // crops are the landing-size rows at three times, and the deck's sheet citizens and the sizes
  // from 96 px at two.
  "model-sheets": {
    stills: [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5],
    burst: 4.5,
    clip: [0, 8, 2],
    crops: {
      "idle-x3": [1, 580, 740, 720, 330, 3],
      "blows-x3": [2, 540, 740, 800, 330, 3],
      "shots-x3": [3, 1160, 770, 740, 240, 3],
      "aboard-x3": [3, 880, 870, 290, 75, 3],
      "left-a-x3": [4, 60, 70, 920, 150, 3],
      "left-b-x3": [4, 960, 70, 920, 150, 3],
      "washes-x3": [4, 60, 260, 1820, 120, 2],
      "carried-bow-x3": [6, 10, 715, 590, 330, 3],
      "carried-pot-x3": [6, 600, 715, 590, 330, 3],
      "carried-sling-x3": [6, 1190, 715, 610, 330, 3],
      "deck-x2": [5, 600, 560, 720, 260, 2],
      "sizes-a-x2": [8, 270, 480, 720, 460, 2],
      "sizes-b-x2": [8, 1040, 480, 720, 460, 2],
    },
  },
  // The place, tree and rock sheets: dens, piles, seams, the chest and shrines, wrecks, pines,
  // rocks, and everything at landing size. The crops are the landing rows at three times.
  "place-sheets": {
    stills: [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5],
    burst: 7.5,
    clip: [0, 8, 2],
    crops: {
      "dens-x3": [1, 40, 680, 620, 300, 3],
      "dens-washes-x3": [1, 990, 680, 910, 290, 3],
      "piles-x3": [2, 40, 680, 620, 300, 3],
      "piles-washes-x3": [2, 990, 680, 910, 290, 3],
      "seams-x3": [3, 40, 680, 620, 300, 3],
      "seams-washes-x3": [3, 990, 680, 910, 290, 3],
      "shrines-x3": [4, 40, 680, 620, 300, 3],
      "shrines-washes-x3": [4, 990, 680, 910, 290, 3],
      "wrecks-x3": [5, 40, 680, 620, 300, 3],
      "wrecks-washes-x3": [5, 990, 680, 910, 290, 3],
      "pines-x3": [6, 40, 680, 480, 320, 3],
      "pines-wood-x3": [6, 520, 680, 700, 330, 3],
      "rocks-x3": [7, 30, 680, 400, 200, 3],
      "rocks-ridge-x3": [7, 420, 760, 900, 250, 3],
      "landing-a-x3": [8, 40, 80, 920, 460, 2],
      "landing-b-x3": [8, 960, 80, 920, 460, 2],
      "landing-c-x3": [8, 40, 560, 900, 480, 2],
      "landing-d-x3": [8, 980, 560, 900, 480, 2],
    },
  },
  // The country and the city with nobody out (#531), and crops of the medium at full size for its
  // look pass: the upper ford with its path, a ridge with a gap in its hachures, a wood meeting the
  // rim, the city, the lower ford with both its paths, a path's worn end in open ground, and the
  // river's lower end at the rim. The corners are for the scene's seed, COUNTRY_SEED.
  country: {
    stills: [2],
    burst: 2,
    clip: [0, 4, 10],
    crops: {
      ford: [1, 150, 150, 640, 360, 1],
      ridge: [1, 1240, 600, 640, 360, 1],
      rim: [1, 700, 716, 640, 360, 1],
      city: [1, 640, 360, 640, 360, 1],
      "ford-lower": [1, 100, 560, 640, 360, 1],
      "path-end": [1, 30, 266, 640, 360, 1],
      "river-end": [1, 200, 720, 640, 360, 1],
    },
  },
  "country-large": { stills: [2], burst: 2, clip: [0, 4, 10] },
  "country-plan": { stills: [2], burst: 2, clip: [0, 4, 10] },
  // The citizen mockups for #594: ready, action and tiers, the deck, the landing. The crops are the
  // 40 px rows and the landing's four fights at three times.
  ...Object.fromEntries(
    ["a", "b", "c", "d"].map((k) => [
      `mock-${k}`,
      {
        stills: [0.5, 1.5, 2.5, 3.5],
        burst: 0.5,
        clip: [0, 4, 1],
        crops: {
          "small-x3": [1, 40, 700, 960, 380, 2],
          "small-b-x3": [1, 940, 700, 960, 380, 2],
          "fight-ul-x3": [4, 410, 350, 420, 260, 3],
          "fight-ur-x3": [4, 1340, 180, 420, 260, 3],
          "fight-ll-x3": [4, 490, 650, 420, 260, 3],
          "fight-lr-x3": [4, 1270, 680, 420, 260, 3],
        },
      } satisfies Plan,
    ]),
  ),
  // The monsters' model sheets: the hound's poses on two pages, the brute's on two and at
  // landing size on a third, the mite and its heap, the hound's builds with its leader and
  // elite, the brute's elite, the kill's cut points, and every kind on the landing's washes
  // among citizens. The crops are the landing-size rows at three times.
  "monster-sheets": {
    stills: [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5, 9.5],
    burst: 9.5,
    clip: [0, 10, 2],
    crops: {
      "hound-a-x3": [1, 500, 715, 480, 305, 3],
      "hound-b-x3": [2, 500, 715, 480, 305, 3],
      // The brute's legs at 240 px, where its ring's bridge runs: rear and contact, then the
      // walk's four.
      "brute-legs-a-x3": [3, 1080, 270, 820, 180, 3],
      "brute-legs-b-x3": [4, 80, 270, 720, 180, 3],
      "brute-legs-c-x3": [4, 790, 270, 720, 180, 3],
      "brute-a-x3": [5, 90, 60, 820, 670, 3],
      "brute-b-x3": [5, 910, 60, 820, 670, 3],
      "mite-x3": [6, 200, 650, 580, 280, 3],
      "heap-x3": [6, 1050, 690, 620, 240, 3],
      "builds-x3": [7, 30, 640, 960, 420, 3],
      "leader-elite-x3": [7, 1050, 630, 840, 420, 3],
      "brute-elite-a-x3": [8, 20, 425, 940, 655, 3],
      "brute-elite-b-x3": [8, 940, 425, 980, 655, 3],
      "washes-wood-x3": [10, 40, 90, 960, 300, 3],
      "washes-earth-x3": [10, 920, 420, 960, 300, 3],
      // The awake brutes (rear, walk, contact) and the elite's contact on each wash.
      "brutes-wood-x3": [10, 840, 90, 820, 300, 3],
      "brutes-earth-x3": [10, 840, 420, 820, 300, 3],
      "brutes-water-x3": [10, 840, 750, 820, 300, 3],
    },
  },
};

export const LOOKDEV_SCENES = Object.keys(PLANS);
/** The scene the renderers are timed on. */
export const BENCH = "expedition150";

type Lookdev = {
  duration: number;
  draw(seconds: number): void;
  bench(frames: number, from: number): unknown;
  counts(seconds: number): unknown;
};

export async function captureLookdev(
  page: Page,
  origin: string,
  scenes: readonly string[],
  stillsOnly: boolean,
  save: (name: string, bytes: Uint8Array) => Promise<void>,
): Promise<void> {
  const open = async (scene: string, extra = ""): Promise<void> => {
    await page.goto(`${origin}/?lookdev=${scene}&capture${extra}`);
    await page.waitForSelector("body[data-ready], body[data-error]", { timeout: 60_000 });
    const failure = await page.evaluate(() => document.body.dataset.error ?? null);
    if (failure !== null) throw new Error(`the look-development page failed to start: ${failure}`);
  };
  const shot = async (seconds: number): Promise<Image> => {
    await page.evaluate(
      (t) => (window as unknown as { lookdev: Lookdev }).lookdev.draw(t),
      seconds,
    );
    return decodePng(await page.screenshot());
  };

  await page.setViewportSize({ width: 1920, height: 1080 });
  for (const scene of scenes) {
    const plan = PLANS[scene];
    if (!plan) throw new Error(`no look-development scene called ${scene}`);
    await open(scene);
    const counts: Record<string, unknown> = {};
    for (const [i, at] of plan.stills.entries()) {
      const frame = await shot(at);
      await save(`${scene}-${i + 1}.png`, encodePng(frame));
      await save(`${scene}-${i + 1}-640.png`, encodePng(shrink(frame, 3)));
      for (const [name, [still, x, y, w, h, k]] of Object.entries(plan.crops ?? {}))
        if (still === i + 1)
          await save(`${scene}-${name}.png`, encodePng(enlarge(crop(frame, x, y, w, h), k)));
      counts[`${scene}-${i + 1}`] = {
        t: at,
        ...((await page.evaluate(
          (s) => (window as unknown as { lookdev: Lookdev }).lookdev.counts(s),
          at,
        )) as object),
      };
    }
    // What the scene says it has in each still: who is out and aboard, and how many monsters are alive.
    await save(`${scene}.json`, new TextEncoder().encode(`${JSON.stringify(counts, null, 2)}\n`));
    if (stillsOnly) continue;
    for (const [name, at] of [["", plan.burst] as const, ...Object.entries(plan.bursts ?? {})]) {
      const burst: Image[] = [];
      for (let i = 0; i < 12; i++) burst.push(half(await shot(at + i / 60)));
      await save(`${scene}${name ? `-${name}` : ""}-burst.png`, encodePng(grid(burst, 4)));
    }
    const [from, to, fps] = plan.clip;
    const board: Image[] = [];
    for (let i = 0; i < 12; i++) board.push(shrink(await shot(from + ((to - from) * i) / 11), 3));
    await save(`${scene}-board.png`, encodePng(grid(board, 4)));
    const clip: Image[] = [];
    for (let t = from; t < to; t += 1 / fps) clip.push(shrink(await shot(t), 3));
    await save(`${scene}.gif`, encodeGif(clip, Math.round(1000 / fps)));
  }
  // The bench is `expedition150` on both renderers: 150 citizens, about 590
  // monsters and what is in the air, 240 frames from ten seconds in. It runs
  // only when that scene was asked for.
  if (stillsOnly || !scenes.includes(BENCH)) return;
  const results: unknown[] = [];
  for (const renderer of ["webgl", "canvas"]) {
    await open(BENCH, `&renderer=${renderer}`);
    results.push(
      await page.evaluate(() => (window as unknown as { lookdev: Lookdev }).lookdev.bench(240, 10)),
    );
    await save(`bench-${renderer}.png`, encodePng(await shot(10)));
  }
  console.log(JSON.stringify(results, null, 2));
  await save("bench.json", new TextEncoder().encode(`${JSON.stringify(results, null, 2)}\n`));
}
