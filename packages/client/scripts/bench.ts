// Times the JavaScript that builds a frame, outside a browser: the scene laid
// through Draw into the WebGL surface's vertex arrays, with a stand-in context
// that does nothing. By default it is the same 240 frames from ten seconds into
// `expedition150` that the capture tool's bench draws, with no GPU in the way,
// so it measures what decides whether a frame can be built in time on any
// machine.
//
//   docker compose run --rm dev node packages/client/scripts/bench.ts [scene] [--from <s>] [--frames <n>] [--profile <file>]
//   docker compose run --rm dev node packages/client/scripts/bench.ts --live <tick> [--chat crowd-15] [--frames <n>]
//
// --live draws the live viewer instead: a city of its own with that crowd's
// chatters, run to `tick` and on from there a sixtieth of a second a frame,
// each tick's viewer message read as the page reads it. Only the drawing is
// timed. --profile writes a CPU profile of the timed frames, for Chrome's
// DevTools.

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { Session } from "node:inspector/promises";
import { Chat, parseCrowd } from "@idlin/chat";
import {
  compileBots,
  createCity,
  deckMap,
  MessageReader,
  MessageWriter,
  placeConstants,
  step,
  TICKS_PER_SECOND,
} from "@idlin/sim";
import { Draw } from "../src/lookdev/draw.ts";
import { makeScene } from "../src/lookdev/scenes.ts";
import { GlSurface, measure } from "../src/lookdev/surface.ts";
import { WorldScene } from "../src/lookdev/world.ts";

const args = process.argv.slice(2);
const option = (name: string, fallback: number): number => {
  const at = args.indexOf(name);
  return at >= 0 ? Number(args[at + 1]) : fallback;
};
const name = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
const from = option("--from", 10);
const frames = option("--frames", 240);
const live = args.includes("--live") ? option("--live", 1810) : null;
const crowd = args.includes("--chat") ? (args[args.indexOf("--chat") + 1] as string) : "crowd-15";

// A context that takes every call and does nothing with it, and a 2D context that measures as
// `measure` guesses outside a browser.
const nothing: unknown = new Proxy(() => nothing, {
  get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : nothing),
  apply: () => nothing,
});
const flat = {
  measureText: (s: string) => ({ width: s.length * 24 * 0.46 }),
  getImageData: (_x: number, _y: number, w: number, h: number) => ({
    data: new Uint8ClampedArray(w * h * 4),
  }),
};
const ctx2d = new Proxy(flat, {
  get: (target, key) => (key in target ? target[key as keyof typeof flat] : () => undefined),
  set: () => true,
});
const canvas = (): unknown => ({
  width: 0,
  height: 0,
  getContext: (kind: string) => (kind === "2d" ? ctx2d : nothing),
  addEventListener: () => undefined,
});
(globalThis as { document?: unknown }).document = { createElement: canvas };

const surface = new GlSurface(canvas() as HTMLCanvasElement, canvas() as HTMLCanvasElement);
const d = new Draw(surface);

/** A scene to time: draws the moment `i` frames on from the start, made ready untimed. */
interface Timed {
  ready?(i: number): void;
  draw(i: number): void;
  load(): Record<string, number> | undefined;
}

/** A look-development scene, `from` seconds in. */
function lookdev(): Timed {
  const scene = makeScene(name ?? "expedition150");
  return {
    draw(i) {
      const t = from + i / 60;
      surface.begin();
      d.reset();
      scene.draw(d, t);
      surface.end(scene.cast ? scene.cast(t) : 0xffffff);
    },
    load() {
      const load = scene.probe?.(from) as
        | { out: number; aboard: number; monsters: number; shots?: number; airborne?: number }
        | undefined;
      return (
        load && {
          out: load.out,
          aboard: load.aboard,
          monsters: load.monsters,
          inAir: (load.shots ?? 0) + (load.airborne ?? 0),
        }
      );
    },
  };
}

/** The live viewer on a city of its own, run to `tick` with `crowd`'s chatters. */
function liveViewer(tick: number): Timed {
  const root = new URL("../../../content/", import.meta.url).pathname;
  const files = (dir: string, ext: string): Record<string, string> =>
    Object.fromEntries(
      readdirSync(root + dir)
        .filter((f) => f.endsWith(ext))
        .map((f) => [f.slice(0, -ext.length), readFileSync(`${root}${dir}/${f}`, "utf8")]),
    );
  const programs = compileBots(files("bots", ".tac"), placeConstants(deckMap(1)));
  const world = createCity(1, programs);
  const text = files("chat", ".txt")[crowd];
  if (text === undefined) throw new Error(`no crowd file content/chat/${crowd}.txt`);
  const chat = new Chat({ crowd: parseCrowd(text), start: world.tick });
  const scene = new WorldScene();
  const writer = new MessageWriter();
  const reader = new MessageReader(null, programs);
  const once = (send: boolean): void => {
    const events = step(world, chat.take(world.tick));
    if (!send) return;
    const message = reader.read(
      writer.tick < 0 ? writer.full(world, events) : writer.next(world, events),
    );
    if (message === null) throw new Error("a change that does not go on from the last world");
    scene.take(message);
  };
  while (world.tick < tick) once(world.tick + 200 >= tick);
  let fraction = 0;
  let at = 0;
  return {
    ready(i) {
      // Six frames a tick: the world steps every sixth frame, outside the frame's own timing.
      while (at < i) {
        at++;
        fraction += TICKS_PER_SECOND / 60;
        while (fraction >= 1 - 1e-9) {
          once(true);
          fraction -= 1;
        }
      }
    },
    draw() {
      surface.begin();
      d.reset();
      scene.draw(d, (world.tick + fraction) / TICKS_PER_SECOND);
      surface.end(0xffffff);
    },
    load() {
      const [out, aboard] = scene.feed.counts();
      const shot = scene.shotAt((world.tick + fraction) / TICKS_PER_SECOND);
      return { out, aboard, monsters: world.actors.length - out - aboard, shot: shot.length };
    },
  };
}

const timed = live === null ? lookdev() : liveViewer(live);
measure("roman", 24, "warm");
// The live viewer's world steps between frames, so its warm-up frames are the first five.
const warm = live === null ? 0 : 5;
for (let i = 0; i < 5; i++) {
  timed.ready?.(live === null ? 0 : i);
  timed.draw(live === null ? 0 : i);
}
// With --profile <file>, a CPU profile of the timed frames alone.
const profileTo = args[args.indexOf("--profile") + 1];
const session = args.includes("--profile") ? new Session() : null;
if (session) {
  session.connect();
  await session.post("Profiler.enable");
  await session.post("Profiler.start");
}
const times: number[] = [];
for (let i = 0; i < frames; i++) {
  timed.ready?.(warm + i);
  const start = performance.now();
  timed.draw(warm + i);
  times.push(performance.now() - start);
}
if (session && profileTo) {
  const { profile } = await session.post("Profiler.stop");
  writeFileSync(profileTo, JSON.stringify(profile));
}
times.sort((a, b) => a - b);
const round = (n: number): number => Math.round(n * 100) / 100;
console.log(
  JSON.stringify({
    scene: live === null ? (name ?? "expedition150") : `live ${crowd} from tick ${live}`,
    from: live === null ? from : live,
    frames,
    mean: round(times.reduce((s, n) => s + n, 0) / times.length),
    p95: round(times[Math.floor(times.length * 0.95)] ?? 0),
    max: round(times.at(-1) ?? 0),
    vertices: surface.vertices,
    load: timed.load(),
  }),
);
