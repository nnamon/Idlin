// Takes pictures of the viewer. Serves the built client from disk, opens it in
// headless Chromium in capture mode (the page draws only when told to), runs
// the city to each requested tick and saves a frame.
//
//   node tools/capture/src/index.ts <out-dir> [--chat <crowd|none>] [--kit <kit>] [--2d] [--size <w>x<h>] [--dpr <n>] [name:tick[:width[:height]]]...
//   node tools/capture/src/index.ts <out-dir> --review [--2d] [--baseline <dir>]
//   node tools/capture/src/index.ts <out-dir> --citizen [--3d] [page]...
//   node tools/capture/src/index.ts <out-dir> --landing [page]...
//
// The first form saves the named frames: `tick` is how far the city is run
// from its first 0:00 before the page draws, and may have a fraction (3001.4)
// to draw part way through a tick. The city uses crowd-15 by
// default. Pass `--chat none` to capture a city without chatters, or
// `--kit mixed` to start the crowd aboard at tick 0 in the Arms and gear
// content/kits/mixed.txt gives them. A page opened at a tick sees only the
// last 20 seconds before it; with `--keep` one page takes every shot in turn,
// run on from the one before, so a lift-off and the transit after it are seen
// as a page left open sees them. The landing is the 3D one, the viewer's
// default; `--2d` draws the old one. The window is 1920 by 1080 unless the
// shot gives its own size or `--size` gives one for every shot; `--dpr` sets
// the screen's pixel ratio.
//
// `--review` writes storyboard.png, a frame from each beat of the first cycle
// and the next legs-plant; storyboard-640.png, the same as a 640-wide window
// shows it; metrics.json; and a `showcase` folder for the README. With
// `--baseline`, also compare.png: that folder's storyboard above this one.
// Everything comes from seed 1 with the 15-chatter crowd, so two runs of the
// same code give the same files. The page draws the last second before each
// frame as a live page would, so the name tags stand where they would.

import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { chromium } from "playwright";
import { parseArgs } from "./args.ts";
import { type Box, brightness } from "./bright.ts";
import { blinks, FLICKER_LIMIT, flickerIndex, throughFlips } from "./flicker.ts";
import { captureLookdev, LOOKDEV_SCENES } from "./lookdev.ts";
import { decodePng, encodePng, grid, half, type Image, stack } from "./sheet.ts";

/** The crowd every review hears, so a player's one citizen is among others. */
const REVIEW_CHAT = "crowd-15";
/**
 * The storyboard's moments, in ticks from the first 0:00: transit, the raid
 * window, legs-plant, the ramp down, the peace, the scouts, the front, the
 * march, the siege, the break, lift-off and the next legs-plant (cycle.ts).
 * The siege breaks the shield when the sim says so: on seed 1 with crowd-15
 * that is tick 6,851, and the city lifts 300 ticks later. A change to the
 * siege can move it, so check these two against a run after one. The next
 * cycle starts at 7,800 and plants at 9,600.
 */
const STORYBOARD = [300, 900, 1800, 2001, 3000, 3900, 4800, 5700, 6450, 6851, 7151, 9600];

const DIST = new URL("../../../packages/client/dist/", import.meta.url).pathname;
const TYPES: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
  ".json": "application/json",
};

const args = parseArgs(process.argv.slice(2));
if (typeof args === "string") {
  console.error(args);
  process.exit(2);
}
const {
  outDir,
  review,
  baseline,
  shots: wanted,
  chat,
  lookdev,
  stills,
  citizen,
  landing,
  names,
  bench,
  seq,
  kit,
  three,
  close,
  keep,
  size: windowSize,
  dpr,
} = args;
/** With `--keep`, the ticks a kept page is run on between the frames it draws, and saves. */
const KEEP_STEP = 10;
const KEEP_STILL = 100;
/** A 3D frame drawn by SwiftShader on the CPU can take longer than Playwright's 30 s to shoot. */
const SHOT_MS = three ? 180_000 : 30_000;
// Read the baseline before anything else, so a wrong folder fails at once and not after the run.
const before = baseline ? decodePng(await readFile(join(baseline, "storyboard.png"))) : null;

const server = createServer(async (request, response) => {
  // The URL parser resolves any ".." before this point, so the path stays inside the build folder.
  const path = new URL(request.url ?? "/", "http://x").pathname;
  const file = join(DIST, path === "/" ? "index.html" : path);
  try {
    const body = await readFile(file);
    response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const address = server.address();
if (address === null || typeof address === "string") throw new Error("no port");
const origin = `http://127.0.0.1:${address.port}`;

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch({
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: dpr,
});
const problems: string[] = [];
page.on("console", (message) => {
  if (message.type() === "error") problems.push(message.text());
});
page.on("pageerror", (error) => problems.push(String(error)));

type Idlin = {
  advance(ticks: number): void;
  brightness(): number[];
  pixels(scale: number): { width: number; height: number; rgba: string };
  state(): { tick: number; beat: string; citizens: number };
};

/** Opens the viewer in capture mode with the city run on to `tick`, and waits for its first frame. */
async function open(
  tick: number,
  crowd: string | null = chat,
): Promise<ReturnType<Idlin["state"]>> {
  const people = crowd === null ? "" : `&chat=${crowd}${kit === null ? "" : `&kit=${kit}`}`;
  const lettering = names ? "" : "&nonames";
  const renderer = close ? "&3d=close" : three ? "" : "&2d";
  await page.goto(`${origin}/?capture&seed=1&tick=${tick}${people}${lettering}${renderer}`);
  // The 3D frame is drawn by SwiftShader on the CPU here, which takes a while.
  await page.waitForSelector("body[data-ready], body[data-error]", {
    timeout: three ? 300_000 : 60_000,
  });
  const failure = await page.evaluate(() => document.body.dataset.error ?? null);
  if (failure !== null) throw new Error(`the viewer failed to start: ${failure}`);
  const state = await page.evaluate(() => (window as unknown as { idlin: Idlin }).idlin.state());
  if (crowd !== null && state.citizens === 0) {
    throw new Error(`crowd ${crowd} has zero citizens at tick ${state.tick}`);
  }
  // A canvas the page has hidden but the stylesheet still shows covers the frame in the
  // screenshots, while idlin.pixels() reads the canvas under it and looks fine (#906).
  const covering = await page.evaluate(
    () =>
      [...document.querySelectorAll("canvas")].filter(
        (c) => c.hidden && getComputedStyle(c).display !== "none",
      ).length,
  );
  if (covering > 0) throw new Error(`${covering} hidden canvas still shown at tick ${state.tick}`);
  return state;
}

// The look-development scenes have no world behind them, so they are a run of their own.
if (lookdev !== null) {
  const scenes = lookdev.includes("all") ? LOOKDEV_SCENES : lookdev;
  await captureLookdev(page, origin, scenes, stills, async (name, bytes) => {
    await writeFile(join(outDir, name), bytes);
    console.log(`saved ${join(outDir, name)}`);
  });
  await browser.close();
  server.close();
  if (problems.length > 0) console.error(`page errors:\n${problems.join("\n")}`);
  process.exit(problems.length > 0 ? 1 : 0);
}

// The citizen sheet's pages (#751), each saved as citizen-<page>.png, or the landing set's
// (#806) as landing-<page>.png; all of them unless named.
if (citizen || landing) {
  // With `--3d`, the lit citizen's sheet (#947) as citizen3d-<page>.png.
  const sheet = citizen ? (three ? "citizen3d" : "citizen") : "landing";
  const first = { citizen: "turnaround", citizen3d: "close", landing: "dens-rocks" }[sheet];
  await page.goto(`${origin}/?${sheet}=${first}`);
  await page.waitForSelector("body[data-ready], body[data-error]", { timeout: 120_000 });
  const pages =
    wanted.length > 0
      ? wanted
      : await page.evaluate((key) => {
          const listed = (window as unknown as Record<string, { pages: string[] } | undefined>)[
            key
          ];
          return listed?.pages ?? [];
        }, `${sheet}Sheet`);
  if (pages.length === 0) problems.push(`the ${sheet} sheet listed no pages`);
  for (const name of pages) {
    await page.goto(`${origin}/?${sheet}=${encodeURIComponent(name)}`);
    await page.waitForSelector("body[data-ready], body[data-error]", { timeout: 120_000 });
    const failure = await page.evaluate(() => document.body.dataset.error ?? null);
    if (failure !== null) problems.push(failure);
    else {
      await page.screenshot({ path: join(outDir, `${sheet}-${name}.png`) });
      console.log(`saved ${join(outDir, `${sheet}-${name}.png`)}`);
    }
  }
  await browser.close();
  server.close();
  if (problems.length > 0) console.error(`page errors:\n${problems.join("\n")}`);
  process.exit(problems.length > 0 ? 1 : 0);
}

/** Whether a page is open that `--keep` runs on. */
let kept = false;

/**
 * Runs the open page on to `tick`, drawing every KEEP_STEP ticks as a page left open would, and
 * returns the tick it reached. Fails for a tick the page has already passed.
 */
async function runOn(tick: number): Promise<number> {
  let now = (await page.evaluate(() => (window as unknown as { idlin: Idlin }).idlin.state())).tick;
  if (tick < now) throw new Error(`--keep needs shots in order: tick ${tick} is before ${now}`);
  while (now < tick) {
    const n = Math.min(KEEP_STEP, tick - now);
    await page.evaluate((k) => (window as unknown as { idlin: Idlin }).idlin.advance(k), n);
    const was = now;
    now += n;
    // A frame each time the run passes a multiple of KEEP_STILL ticks, as `keep/<tick>.png`.
    if (Math.floor(now / KEEP_STILL) > Math.floor(was / KEEP_STILL)) {
      await mkdir(join(outDir, "keep"), { recursive: true });
      await page.screenshot({ path: join(outDir, "keep", `${now}.png`), timeout: SHOT_MS });
    }
  }
  return now;
}

for (const shot of wanted) {
  // name:tick[:width[:height]]. A width other than 1920 shows the frame as a smaller
  // window would; a height that is not 9/16 of it shows how the frame fills another shape.
  // Without a width, the window is `--size`'s, or 1920 by 1080.
  const [name = "shot", tick = "0", width, height] = shot.split(":");
  const size =
    width === undefined
      ? (windowSize ?? { width: 1920, height: 1080 })
      : {
          width: Number(width),
          height: height === undefined ? Math.round((Number(width) * 9) / 16) : Number(height),
        };
  const whole = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= 8000;
  // A tick may have a fraction, such as 3001.4: the frame is drawn that far into the tick.
  const at = Number(tick);
  // A kept page runs on whole ticks, so its shots take whole ticks only.
  const tickOk = keep ? Number.isInteger(at) : Number.isFinite(at);
  if (!whole(size.width) || !whole(size.height) || !(tickOk && at >= 0)) {
    console.error(`"${shot}" is not name:tick[:width[:height]] with sizes from 1 to 8000`);
    await browser.close();
    server.close();
    process.exit(2);
  }
  const ran = keep && kept ? await runOn(at) : null;
  if (ran === null) {
    await page.setViewportSize(size);
    await open(Math.floor(at));
    kept = true;
  }
  if (at > Math.floor(at))
    await page.evaluate(
      (k) => (window as unknown as { idlin: Idlin }).idlin.advance(k),
      at - Math.floor(at),
    );
  await page.screenshot({ path: join(outDir, `${name}.png`), timeout: SHOT_MS });
  console.log(`saved ${join(outDir, `${name}.png`)}`);
  // Under --3d, whose the frame's brightest pixels are: the blows' or something else's.
  const blowBoxes = await page.evaluate(
    () => (window as unknown as { idlin: { blows?: () => Box[] | null } }).idlin.blows?.() ?? null,
  );
  if (blowBoxes) {
    const shot = decodePng(await readFile(join(outDir, `${name}.png`)));
    // The boxes are in the page's CSS pixels; the screenshot has `--dpr` of them to each.
    const b = brightness(
      shot,
      blowBoxes.map((box) => box.map((n) => n * dpr) as unknown as Box),
    );
    await writeFile(join(outDir, `${name}.bright.json`), `${JSON.stringify(b)}\n`);
    console.log(
      `brightest ${b.top} pixels: ${b.topInside} on blows; brightest on a blow ${b.maxInside}, elsewhere ${b.maxOutside} at ${b.maxOutsideAt.join(",")}`,
    );
  }
  // Under --3d, who the frame shows through a monster (#979), and where each citizen stands.
  const shown = await page.evaluate(
    () =>
      (window as unknown as { idlin: { through?: () => number[] | null } }).idlin.through?.() ??
      null,
  );
  if (shown) {
    await writeFile(join(outDir, `${name}.through.json`), `${JSON.stringify(shown)}\n`);
    console.log(`seen through a monster: ${shown.length ? shown.join(", ") : "nobody"}`);
  }
  // The name plates' layout beside the frame, so leaders can be measured rather than eyed.
  const plates = await page.evaluate(() =>
    (window as unknown as { idlin: { plates?: () => unknown } }).idlin.plates?.(),
  );
  if (plates) {
    await writeFile(join(outDir, `${name}.plates.json`), `${JSON.stringify(plates)}\n`);
    console.log(`saved ${join(outDir, `${name}.plates.json`)}`);
  }
  if (seq > 0) {
    // The frames from here on at the full rate, a sixth of a tick apart, as `<name>-seq/NN.png`.
    await mkdir(join(outDir, `${name}-seq`), { recursive: true });
    const lit: number[][] = [];
    // Under --3d, who shows through a monster in each frame (#979).
    const through: (number[] | null)[] = [];
    for (let i = 0; i < seq; i++) {
      if (i > 0)
        await page.evaluate(() => (window as unknown as { idlin: Idlin }).idlin.advance(1 / 6));
      const path = join(outDir, `${name}-seq`, `${String(i).padStart(3, "0")}.png`);
      await page.screenshot({ path, timeout: SHOT_MS });
      lit.push(
        await page.evaluate(() => (window as unknown as { idlin: Idlin }).idlin.brightness()),
      );
      through.push(
        await page.evaluate(
          () =>
            (
              window as unknown as { idlin: { through?: () => number[] | null } }
            ).idlin.through?.() ?? null,
        ),
      );
    }
    console.log(`saved ${seq} frames in ${join(outDir, `${name}-seq`)}`);
    if (through.every((t) => t !== null)) {
      const shown = through as number[][];
      const flips = throughFlips(shown);
      await writeFile(
        join(outDir, `${name}-seq.through.json`),
        `${JSON.stringify({ flips, blinks: blinks(shown), frames: shown })}\n`,
      );
      console.log(
        `seen through a monster: ${flips} switches on or off over ${seq} frames, ${blinks(shown)} on for under a tick`,
      );
    }
    // The flicker index of each step, frame i-1 to frame i, and the worst of them.
    const steps = lit.slice(1).map((after, i) => flickerIndex([lit[i] as number[], after]));
    const index = Math.max(0, ...steps);
    const at = steps.indexOf(index) + 1;
    await writeFile(
      join(outDir, `${name}-seq.flicker.json`),
      `${JSON.stringify({ index, worstFrame: at, limit: FLICKER_LIMIT, steps })}\n`,
    );
    console.log(
      `flicker index over the sequence: ${(index * 100).toFixed(2)}% of the frame at worst (frame ${at})`,
    );
    // The plate layouts over those frames, one a tick, as with --bench.
    const seen = await page.evaluate(
      () =>
        (
          window as unknown as { idlin: { plates?: () => { history: unknown } | null } }
        ).idlin.plates?.()?.history,
    );
    if (seen)
      await writeFile(join(outDir, `${name}-seq.history.json`), `${JSON.stringify(seen)}\n`);
  }
  if (bench > 0) {
    // The frames from here on, a sixtieth of a second apart, timed by the page.
    const timed = await page.evaluate(
      (n) => (window as unknown as { idlin: { bench(n: number): unknown } }).idlin.bench(n),
      bench,
    );
    await writeFile(join(outDir, `${name}.bench.json`), `${JSON.stringify(timed, null, 2)}\n`);
    console.log(`saved ${join(outDir, `${name}.bench.json`)}`);
    // The plate layouts' inputs and results over the timed frames, one a tick.
    const after = await page.evaluate(
      () =>
        (
          window as unknown as { idlin: { plates?: () => { history: unknown } | null } }
        ).idlin.plates?.()?.history,
    );
    if (after) {
      await writeFile(join(outDir, `${name}.history.json`), `${JSON.stringify(after)}\n`);
      console.log(`saved ${join(outDir, `${name}.history.json`)}`);
    }
  }
}

/** The frame as the page has just drawn it, scaled. */
async function frame(scale: number): Promise<Image> {
  const { width, height, rgba } = await page.evaluate(
    (k) => (window as unknown as { idlin: Idlin }).idlin.pixels(k),
    scale,
  );
  return { width, height, data: new Uint8Array(Buffer.from(rgba, "base64")) };
}

/** Brightness grids of thirteen frames a sixth of a tick apart, from where the page is now. */
const grids = (): Promise<number[][]> =>
  page.evaluate(() => {
    const api = (window as unknown as { idlin: Idlin }).idlin;
    const seen = [api.brightness()];
    for (let i = 0; i < 12; i++) {
      api.advance(1 / 6);
      seen.push(api.brightness());
    }
    return seen;
  });

const hashes: Record<string, string> = {};
async function save(name: string, bytes: Uint8Array): Promise<void> {
  await mkdir(join(outDir, name, ".."), { recursive: true });
  await writeFile(join(outDir, name), bytes);
  hashes[name] = createHash("sha256").update(bytes).digest("hex");
  console.log(`saved ${join(outDir, name)}`);
}

if (review) {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const frames: Image[] = [];
  const beats: { tick: number; beat: string; citizens: number }[] = [];
  let worst = { index: 0, tick: 0 };
  for (const tick of STORYBOARD) {
    const state = await open(tick, REVIEW_CHAT);
    beats.push({ tick: state.tick, beat: state.beat, citizens: state.citizens });
    frames.push(await frame(1));
    // How much of the frame changes brightness sharply between frames a sixth of a tick apart.
    const index = flickerIndex(await grids());
    if (index > worst.index) worst = { index, tick };
  }
  const storyboard = grid(
    frames.map((f) => half(f)),
    4,
  );
  await save("storyboard.png", encodePng(storyboard));
  await page.setViewportSize({ width: 640, height: 360 });
  const small: Image[] = [];
  for (const tick of STORYBOARD) {
    await open(tick, REVIEW_CHAT);
    small.push(decodePng(await page.screenshot()));
  }
  await save("storyboard-640.png", encodePng(grid(small, 4)));
  await page.setViewportSize({ width: 1920, height: 1080 });
  for (const [name, index] of [
    ["transit", 0],
    ["landing", 4],
    ["siege", 8],
  ] as const)
    await save(`showcase/${name}.png`, encodePng(frames[index] as Image));
  await save("showcase/storyboard.png", encodePng(half(storyboard)));
  if (before) await save("compare.png", encodePng(stack([before, storyboard])));

  console.log(
    `flicker index: ${(worst.index * 100).toFixed(2)}% of the frame at worst (tick ${worst.tick})`,
  );
  const hardFails = [
    ...(worst.index > FLICKER_LIMIT
      ? [`flicker index ${worst.index} is over ${FLICKER_LIMIT} of the frame`]
      : []),
    ...problems.map((problem) => `page error: ${problem}`),
  ];
  const metrics = {
    seed: 1,
    chat: REVIEW_CHAT,
    view: three ? "the 3D landing, the viewer's default" : "the 2D landing (--2d)",
    beats,
    flicker: { index: worst.index, worstAt: worst.tick, limit: FLICKER_LIMIT },
    consoleErrors: problems,
    hardFails,
    images: hashes,
  };
  await writeFile(join(outDir, "metrics.json"), `${JSON.stringify(metrics, null, 2)}\n`);
  console.log(`saved ${join(outDir, "metrics.json")}`);
  for (const fail of hardFails) console.log(`hard fail: ${fail}`);
}

await browser.close();
server.close();
if (problems.length > 0) console.error(`page errors:\n${problems.join("\n")}`);
if (problems.length > 0) process.exit(1);
