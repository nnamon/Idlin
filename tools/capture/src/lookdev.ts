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
  // The crops are a loaded citizen with a rare's pennant and the ground round a kill, at three times.
  expedition: {
    stills: [4, 14, 21, 34],
    burst: 13.8,
    bursts: { mow: 4.9 },
    clip: [3, 15, 10],
    crops: {
      "pennant-x3": [2, 1180, 180, 420, 260, 3],
      "south-x3": [2, 620, 680, 520, 260, 3],
    },
  },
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
  // The citizen's model sheet (docs/art.md, section 5): the four families ready, each growing
  // from hour 1 to 100, the crests and the head aboard, every family at every step at 40 px
  // beside the monsters, idle, walk and limp, each family's blow, one citizen at each size, the
  // deck with fifteen named, fifteen fighting on a Medium landing, a hundred and fifty out, the
  // haul bundle, a pole raised on its taker at 240 px and at 40 px, then twelve pages of each
  // family's blows, walk and limp, and hurt drawings with `take`, followed by eight pages
  // comparing the limp and stoop with the healthy drawings. The crops are the 40 px rows, the fights,
  // the bundles and the raised poles at three times, and the sizes, the deck and the crowd at
  // two.
  "model-sheets": {
    stills: Array.from({ length: 34 }, (_, i) => i + 0.5),
    burst: 8.5,
    clip: [0, 34, 2],
    crops: {
      "growth-a-x3": [2, 80, 860, 900, 75, 3],
      "growth-b1-x3": [3, 50, 860, 920, 75, 3],
      "growth-b2-x3": [3, 970, 860, 920, 75, 3],
      "crests-a-x3": [4, 60, 745, 920, 75, 3],
      "crests-b-x3": [4, 980, 745, 920, 75, 3],
      "aboard-a-x3": [4, 80, 895, 920, 170, 3],
      "aboard-b-x3": [4, 980, 895, 920, 170, 3],
      "rows-a-x3": [5, 30, 90, 920, 400, 3],
      "rows-b-x3": [5, 950, 90, 950, 400, 3],
      "dull-a-x3": [5, 30, 590, 920, 300, 3],
      "dull-b-x3": [5, 950, 590, 950, 300, 3],
      "blows-blade-x3": [7, 50, 350, 900, 75, 3],
      "blows-maul-x3": [7, 1010, 350, 900, 75, 3],
      "blows-spear-x3": [7, 50, 810, 900, 75, 3],
      "blows-bow-x3": [7, 1010, 810, 900, 75, 3],
      "sizes-x2": [8, 60, 160, 1180, 420, 2],
      "deck-x2": [9, 560, 470, 800, 350, 2],
      "fight-left-x3": [10, 480, 370, 340, 520, 3],
      "fight-right-x3": [10, 1280, 180, 380, 740, 3],
      "crowd-x2": [11, 160, 140, 800, 460, 2],
      "haul-a-x3": [12, 60, 470, 900, 600, 3],
      "haul-b-x3": [12, 960, 470, 900, 600, 3],
      "raise-a-x3": [14, 140, 130, 820, 460, 3],
      "raise-b-x3": [14, 940, 130, 840, 460, 3],
      "raise-c-x3": [14, 140, 590, 820, 470, 3],
      "raise-d-x3": [14, 940, 590, 840, 470, 3],
      // The 40 px row of each family page, in two halves, tall enough for the spear upright.
      ...Object.fromEntries(
        ["blows", "moving", "hurt"].flatMap((page, p) =>
          ["blade", "maul", "spear", "bow"].flatMap((fam, f) => [
            [`${page}-${fam}-a-x3`, [15 + p * 4 + f, 20, 920, 940, 95, 3] as const],
            [`${page}-${fam}-b-x3`, [15 + p * 4 + f, 960, 920, 940, 95, 3] as const],
          ]),
        ),
      ),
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
  "country-large-plan": { stills: [2], burst: 2, clip: [0, 4, 10] },
  "country-crowns": { stills: [2], burst: 2, clip: [0, 4, 10] },
  "country-large-crowns": { stills: [2], burst: 2, clip: [0, 4, 10] },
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
  // The C monster sheet (#752): thirty pages, close stands, turnarounds, the blow, every frame
  // at landing scale, shut and open gills, the groups at rest, silhouettes, death, and stand and
  // hit at half close scale. The crops are the elite's four rest frames at landing scale and the
  // 12 px silhouettes, at four times, the brute's and the elite's contact and hit rows at
  // deck and landing scale, the brute's landing-scale contact row and its stand, stalk and walk
  // beside the elite in colour and flat, and the swarm's heap at landing scale.
  "c-monsters": {
    stills: Array.from({ length: 30 }, (_, i) => i + 0.5),
    burst: 0.5,
    clip: [0, 30, 2],
    crops: {
      "elite-rest-x4": [18, 1480, 770, 360, 220, 4],
      "hunter-rests-x4": [16, 1240, 130, 400, 280, 4],
      "hunter-gills-x4": [16, 260, 130, 730, 85, 4],
      "elite-gills-x4": [18, 260, 125, 740, 100, 4],
      "brute-windup-x4": [17, 420, 695, 490, 125, 4],
      "elite-windup-x4": [18, 420, 600, 490, 130, 4],
      "brute-blow-deck-x2": [14, 270, 285, 1540, 250, 2],
      "elite-blow-deck-x2": [14, 270, 725, 1540, 270, 2],
      "brute-blow-x3": [17, 260, 830, 740, 175, 3],
      "elite-blow-x3": [18, 260, 730, 740, 185, 3],
      "silhouettes-a-x4": [21, 105, 570, 660, 60, 4],
      "silhouettes-b-x4": [21, 765, 570, 1100, 60, 4],
      "silhouettes-unlabelled-x4": [21, 105, 850, 1320, 95, 4],
      "fodder-landing-x4": [27, 60, 175, 420, 60, 4],
      "brute-contact-landing-x4": [17, 260, 830, 740, 80, 4],
      "brute-landing-x3": [25, 680, 740, 700, 300, 3],
      "swarm-x4": [20, 60, 250, 230, 80, 4],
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
