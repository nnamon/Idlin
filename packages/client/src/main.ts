import { Chat, crowdJoins, parseCrowd } from "@idlin/chat";
import {
  beat,
  compileBots,
  createCity,
  deckMap,
  type Message,
  MessageReader,
  MessageWriter,
  parseKits,
  placeConstants,
  startDressed,
  step,
  TICKS_PER_SECOND,
} from "@idlin/sim";
import { countCitizens } from "./capture-state.ts";
import { frameSize } from "./fill.ts";
import { FACE, LiveLanding, type LiveStats, NAME_SIZE } from "./landing/live.ts";
import { follow } from "./live.ts";
import { holdSurface } from "./lookdev/hold.ts";
import { citizenCacheStats } from "./lookdev/live-citizen.ts";
import { makePaper } from "./lookdev/paper.ts";
import { CanvasSurface, fontOf, GlSurface, HEIGHT, WIDTH } from "./lookdev/surface.ts";
import { WorldScene } from "./lookdev/world.ts";
import "./style.css";

/** Files by their name without the folder or the extension. */
const byName = <T>(files: Record<string, unknown>): Record<string, T> =>
  Object.fromEntries(
    Object.entries(files).map(([path, value]) => [
      path.slice(path.lastIndexOf("/") + 1, path.lastIndexOf(".")),
      value as T,
    ]),
  );

/**
 * The file of that name, or undefined. Only the files' own names count, so
 * `?kit=constructor` is a missing file, not something every object has.
 */
const fileNamed = (files: Record<string, string>, name: string): string | undefined =>
  Object.hasOwn(files, name) ? files[name] : undefined;

/** The shipped programs' source, by file name without the extension. */
const botSources = (): Record<string, string> =>
  byName(
    import.meta.glob("../../../content/bots/*.tac", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  );

/** The shipped crowd files' text, by file name without the extension. */
const crowdFiles = (): Record<string, string> =>
  byName(
    import.meta.glob("../../../content/chat/*.txt", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  );

/** The shipped starting kits' text (content/kits/), by file name without the extension. */
const kitFiles = (): Record<string, string> =>
  byName(
    import.meta.glob("../../../content/kits/*.txt", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  );

/** Milliseconds a frame: the mean, the 95th percentile and the worst. */
export interface Timing {
  mean: number;
  p95: number;
  max: number;
}

/** What the page offers a capture tool in capture mode. */
export interface CaptureApi {
  /** Moves time on by this many ticks (fractions allowed, for frames between ticks) and draws. */
  advance(ticks: number): void;
  /** Mean brightness of the frame, one value per block of 40 by 40 pixels. */
  brightness(): number[];
  /** The frame scaled by `scale` (1 is its layout size, the window's), as base64 RGBA, with its size. */
  pixels(scale: number): { width: number; height: number; rgba: string };
  /** The world's tick, the beat it is in, the shot the frame shows, and who is in it. */
  state(): {
    tick: number;
    beat: string;
    shot: string;
    citizens: number;
    actors: { id: number; name: string }[];
  };
  /** The live landing's last name-plate layout and the inputs of the ones before it, or null. */
  plates():
    | (NonNullable<LiveLanding["lastPlates"]> & { history: LiveLanding["plateHistory"] })
    | null;
  /**
   * The boxes on screen, `[x0, y0, x1, y1]`, round each blow and kill ring the 3D landing drew
   * last (#949), or null when the 3D landing isn't drawing.
   */
  blows(): (readonly [number, number, number, number])[] | null;
  /**
   * The ids of the citizens the 3D landing showed through a monster in its last frame (#979), or
   * null when it isn't drawing.
   */
  through(): number[] | null;
  /**
   * Draws `frames` frames a sixtieth of a second apart from here, the world running on under
   * them, and times them: building each, building it plus the wait for it to be drawn, the
   * world's step before it (the sim's ticks and the page reading their messages), and the
   * page's work for the frame, step and build, with the ten slowest and the tick each was at.
   * The wait for the frame to be drawn is left out of that: in the capture container it is
   * SwiftShader drawing on the CPU, a hundred milliseconds and more for any frame.
   */
  bench(frames: number): {
    renderer: string;
    frames: number;
    build: Timing;
    whole: Timing;
    step: Timing;
    frame: Timing;
    slowest: { tick: number; ms: number; step: number }[];
    citizens: ReturnType<typeof citizenCacheStats>;
    /** Under `?3d`: building the lit figures, over the timed frames and since the page loaded. */
    figures3d?: { during: Record<string, number>; total: Record<string, number> };
    /** The live landing's counters, when the frames were on a landing. */
    landing: Omit<LiveStats, "plateMs" | "takeMs" | "standMs"> & {
      plates: Timing;
      ticks: Timing;
      stand: Timing;
    };
  };
}

declare global {
  interface Window {
    /** Present in capture mode (`?capture`): the page draws only when told to. */
    idlin?: CaptureApi;
  }
}

const must = (id: string): HTMLElement => {
  const node = document.getElementById(id);
  if (!node) throw new Error(`missing #${id}`);
  return node;
};

const summary = (samples: number[]): Timing => {
  const sorted = [...samples].sort((a, b) => a - b);
  const round = (n: number): number => Math.round(n * 100) / 100;
  return {
    mean: round(sorted.reduce((sum, n) => sum + n, 0) / Math.max(1, sorted.length)),
    p95: round(sorted[Math.floor(sorted.length * 0.95)] ?? 0),
    max: round(sorted[sorted.length - 1] ?? 0),
  };
};

async function main(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const seed = Number.parseInt(params.get("seed") ?? "1", 10) | 0;
  const frame = must("frame");

  // `?lookdev=<scene>`: the look-development scenes, which have no world behind them.
  if (params.has("lookdev")) {
    const { runLookdev } = await import("./lookdev/index.ts");
    await runLookdev(params, frame);
    return;
  }
  // `?citizen=<page>`: the direction-C citizen sheet (#751), drawn once.
  if (params.has("citizen")) {
    const { runCitizenSheet } = await import("./citizen/sheet.ts");
    runCitizenSheet(params, frame);
    return;
  }
  // `?citizen3d=<page>`: the lit citizen of the 3D landing (#947), drawn once.
  if (params.has("citizen3d")) {
    const { runCitizen3dSheet } = await import("./three/citizen-sheet.ts");
    runCitizen3dSheet(params, frame);
    return;
  }
  // `?landing=<page>`: the direction-C landing set (#806), drawn once.
  if (params.has("landing")) {
    // The name tags' pages letter in the face the live viewer uses.
    await Promise.all(
      [NAME_SIZE, 24].map((size) => document.fonts.load(`500 ${size}px ${FACE}`, "Idlin")),
    );
    const { runLandingSheet } = await import("./landing/sheet.ts");
    runLandingSheet(params, frame);
    return;
  }

  const programs = compileBots(botSources(), placeConstants(deckMap(1)));
  await Promise.all([
    ...(["roman", "italic", "sc"] as const).map((face) =>
      document.fonts.load(fontOf(face, 24), "Idlin"),
    ),
    document.fonts.load(`500 ${NAME_SIZE}px ${FACE}`, "Idlin"),
  ]);
  // The frame fills the window (#977): the landing is laid out at the window's size in CSS
  // pixels (fill.ts). The old deck scene's canvas is drawn at 1920 by 1080 and stretched over it
  // (style.css); it shows only until the landing renderer has a landing.
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  canvas.className = "world";
  frame.append(canvas);
  let size = frameSize(innerWidth, innerHeight, devicePixelRatio);
  const notice = document.createElement("p");
  notice.id = "notice";
  document.body.append(notice);

  // WebGL 2, or Canvas 2D without it or with `?renderer=canvas`; `body[data-renderer]` says which.
  const paper = makePaper();
  const held = holdSurface(canvas, params.get("renderer"), {
    gl: (c) => new GlSurface(c, paper),
    flat: (c) => new CanvasSurface(c, paper),
    fresh: (c) => {
      const next = document.createElement("canvas");
      next.width = WIDTH;
      next.height = HEIGHT;
      next.className = "world";
      c.replaceWith(next);
      return next;
    },
  });
  document.body.dataset.renderer = held.surface.kind;
  // The landing in direction C (#753), on a canvas of its own over the old one. `?nonames`
  // leaves the lettering off: names, numbers and the corners.
  const live = new LiveLanding(frame, params.get("renderer"), !params.has("nonames"));
  const fit = (): void => {
    size = frameSize(innerWidth, innerHeight, devicePixelRatio);
    frame.style.width = `${size.w}px`;
    frame.style.height = `${size.h}px`;
    live.resize(size);
  };
  fit();
  addEventListener("resize", fit);
  /**
   * The landing drawn by the 3D renderer (#946), the default view, loaded only then. `?2d` draws
   * it with the 2D renderer; `?3d` is the default by its old name, and `?3d=close` its close view.
   */
  live.moves = !params.has("2d");
  const attach3d = async (): Promise<void> => {
    if (params.has("2d")) return;
    const { Landing3D } = await import("./three/landing.ts");
    try {
      live.three = new Landing3D(params.get("3d") === "close");
      live.resize(size);
    } catch (error) {
      console.warn("no WebGL for the 3D landing, drawing it 2D", error);
    }
  };

  let scene = new WorldScene();
  let lastTick = -1;
  /** A message for a tick, handed to the scene; a world that has gone back in time starts it again. */
  const take = (message: Message): void => {
    if (message.world.tick <= lastTick) scene = new WorldScene();
    lastTick = message.world.tick;
    scene.take(message);
    live.take(message);
  };
  /** Whether the frame at `t` is drawn by the landing renderer: transit and the landing both. */
  const onLanding = (t: number): boolean => scene.shotAt(t) !== "none" && live.ready;
  /** Draws the scene `fraction` of a tick after the last world it took. */
  const draw = (fraction: number): void => {
    const world = scene.feed.latest;
    const t = world ? (world.tick + fraction) / TICKS_PER_SECOND : 0;
    const landing = onLanding(t);
    live.show(landing);
    if (landing) {
      document.body.dataset.landing = live.stats.renderer;
      live.draw(t, scene.corners(t));
      return;
    }
    delete document.body.dataset.landing;
    // Between losing the WebGL context and getting it back there is nothing to draw on.
    if (held.lost) return;
    const { surface, d } = held;
    document.body.dataset.renderer = surface.kind;
    surface.begin();
    d.reset();
    scene.draw(d, t);
    surface.end(0xffffff);
  };

  // By default the page follows the world server (`?server=ws://host:port` for another
  // address). It runs a city of its own for captures, or when the URL asks for one with
  // `?local` or any of the settings only a city of its own can take.
  if (!["capture", "local", "seed", "tick", "chat", "kit"].some((name) => params.has(name))) {
    const server = params.get("server") || `ws://${location.hostname}:4311`;
    const view = {
      get notice() {
        return notice.textContent ?? "";
      },
      set notice(note: string) {
        notice.textContent = note;
        notice.hidden = note === "";
      },
      take,
      draw,
    };
    await attach3d();
    follow(view, { programs }, server);
    return;
  }

  // `?chat=crowd-15` reads that crowd file from content/chat/ as the city's
  // chat, and its chatters are the citizens; with none, nobody is aboard.
  notice.hidden = true;
  const world = createCity(seed, programs);
  const chatName = params.get("chat");
  const crowdText = chatName === null ? undefined : fileNamed(crowdFiles(), chatName);
  if (chatName !== null && crowdText === undefined)
    throw new Error(`no crowd file content/chat/${chatName}.txt`);
  const crowd = crowdText === undefined ? null : parseCrowd(crowdText);
  const chat = crowd === null ? null : new Chat({ crowd, start: world.tick });
  // `?kit=mixed` starts the crowd's chatters aboard at tick 0, dressed as content/kits/mixed.txt
  // says. Without it the world starts as it always has.
  const kitName = params.get("kit");
  if (kitName !== null) {
    const kitText = fileNamed(kitFiles(), kitName);
    if (kitText === undefined) throw new Error(`no kit file content/kits/${kitName}.txt`);
    if (crowd === null) throw new Error("a kit dresses a crowd, so it needs ?chat=");
    startDressed(world, crowdJoins(crowd), parseKits(kitText));
  }
  // What the server would send, read as the page reads it: the whole world first, then what
  // changed after each tick.
  const writer = new MessageWriter();
  const reader = new MessageReader(null, programs);
  const send = (text: string): void => {
    const message = reader.read(text);
    if (message === null) throw new Error("the city's own messages fell out of step");
    take(message);
  };
  /** One tick of the city, and the viewer message the server would send for it. */
  const tick = (sent = true): void => {
    const events = step(world, chat?.take(world.tick) ?? []);
    if (!sent) return;
    send(writer.tick < 0 ? writer.full(world, events) : writer.next(world, events));
  };
  // `?tick=1800` runs the city on to that tick before the first frame. The scene is handed the
  // last few seconds of it, which is as far back as anything it draws remembers.
  const skip = Number.parseInt(params.get("tick") ?? "0", 10);
  const told = Math.max(0, skip - 20 * TICKS_PER_SECOND);
  // The last second is drawn as a page would draw it, three frames a tick, so that what is laid
  // out frame by frame (the name tags) stands as it would on a page that had been open.
  const drawn = Math.max(0, skip - TICKS_PER_SECOND);
  while (world.tick < skip) {
    tick(world.tick + 1 >= told);
    if (world.tick > drawn && world.tick < skip && params.has("capture"))
      for (const fraction of [0, 1 / 3, 2 / 3]) draw(fraction);
  }
  if (lastTick < 0) send(writer.full(world));

  if (params.has("capture")) {
    let fraction = 0;
    const advance = (ticks: number): void => {
      const total = fraction + Math.max(0, ticks);
      const whole = Math.floor(total + 1e-9);
      for (let i = 0; i < whole; i++) tick();
      fraction = Math.max(0, total - whole);
    };
    /** The frame as shown, at its layout size. */
    const shown = (): CanvasRenderingContext2D => {
      draw(fraction);
      const copy = document.createElement("canvas");
      copy.width = size.w;
      copy.height = size.h;
      const ctx = copy.getContext("2d") as CanvasRenderingContext2D;
      if (live.canvas.hidden) {
        // The deck scene's 1920 by 1080, covering the frame as `object-fit: cover` shows it.
        const world = frame.querySelector("canvas") as HTMLCanvasElement;
        const k = Math.max(size.w / WIDTH, size.h / HEIGHT);
        ctx.drawImage(
          world,
          (size.w - WIDTH * k) / 2,
          (size.h - HEIGHT * k) / 2,
          WIDTH * k,
          HEIGHT * k,
        );
      } else ctx.drawImage(live.canvas, 0, 0, size.w, size.h);
      return ctx;
    };
    window.idlin = {
      advance(ticks) {
        advance(ticks);
        draw(fraction);
      },
      brightness() {
        const { data } = shown().getImageData(0, 0, size.w, size.h);
        return blockBrightness(data, size.w, size.h);
      },
      pixels(scale) {
        const source = shown().canvas;
        const width = Math.max(1, Math.round(size.w * scale));
        const height = Math.max(1, Math.round(size.h * scale));
        const out = document.createElement("canvas");
        out.width = width;
        out.height = height;
        const ctx = out.getContext("2d") as CanvasRenderingContext2D;
        ctx.drawImage(source, 0, 0, width, height);
        const data = ctx.getImageData(0, 0, width, height).data;
        let binary = "";
        for (let i = 0; i < data.length; i += 0x8000) {
          binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
        }
        return { width, height, rgba: btoa(binary) };
      },
      state: () => ({
        tick: world.tick,
        beat: beat(world)?.beat ?? "",
        shot: scene.shotAt((world.tick + fraction) / TICKS_PER_SECOND),
        citizens: countCitizens(world.actors),
        actors: world.actors.map(({ id, name }) => ({ id, name })),
      }),
      plates: () =>
        live.canvas.hidden || !live.lastPlates
          ? null
          : { ...live.lastPlates, history: live.plateHistory },
      blows: () =>
        live.canvas.hidden || !live.three || live.three.close ? null : [...live.blowsShown],
      through: () =>
        live.canvas.hidden || !live.three ? null : (live.three.throughShowing?.() ?? null),
      bench(frames) {
        const build: number[] = [];
        const whole: number[] = [];
        const before = citizenCacheStats();
        const before3 = live.three?.stats?.();
        // The counters cover the timed frames only, which are 60 a second.
        live.stats.mostMove = 0;
        live.stats.offScreen = 0;
        live.stats.seatShifts = 0;
        live.stats.plateMoves = 0;
        live.stats.fights = 0;
        live.stats.hidden = 0;
        live.stats.hiddenUnmoved = 0;
        live.stats.shared = 0;
        live.stats.standing = 0;
        live.stats.crowded = 0;
        live.stats.plateMs.length = 0;
        live.stats.takeMs.length = 0;
        live.stats.standMs.length = 0;
        const step: number[] = [];
        const frame: { tick: number; ms: number; step: number }[] = [];
        for (let i = 0; i < frames; i++) {
          // A sixtieth of a second of the world first: the sim's ticks, and the page reading
          // their messages. It is timed apart from the drawing, and with it in `frame`.
          const stepStart = performance.now();
          advance(TICKS_PER_SECOND / 60);
          const start = performance.now();
          draw(fraction);
          const built = performance.now();
          if (live.canvas.hidden) held.surface.finish();
          else live.finish();
          const done = performance.now();
          build.push(built - start);
          whole.push(done - start);
          step.push(start - stepStart);
          frame.push({ tick: world.tick, ms: built - stepStart, step: start - stepStart });
        }
        const stats = citizenCacheStats();
        const after3 = live.three?.stats?.();
        const round = (n: number): number => Math.round(n * 10) / 10;
        return {
          renderer: live.canvas.hidden ? held.surface.kind : live.stats.renderer,
          frames,
          build: summary(build),
          whole: summary(whole),
          step: summary(step),
          frame: summary(frame.map((f) => f.ms)),
          slowest: [...frame]
            .sort((p, q) => q.ms - p.ms)
            .slice(0, 10)
            .map((f) => ({ tick: f.tick, ms: round(f.ms), step: round(f.step) })),
          landing: (({ plateMs, takeMs, standMs, ...rest }) => ({
            ...rest,
            plates: summary(plateMs),
            ticks: summary(takeMs),
            stand: summary(standMs),
          }))(live.stats),
          citizens: {
            ...stats,
            hits: stats.hits - before.hits,
            lookups: stats.lookups - before.lookups,
          },
          ...(after3
            ? {
                figures3d: {
                  // Over the timed frames, then since the page loaded.
                  during: Object.fromEntries(
                    Object.entries(after3).map(([k, n]) => [k, round(n - (before3?.[k] ?? 0))]),
                  ),
                  total: after3,
                },
              }
            : {}),
        };
      },
    };
    // The frames run on to the shot above are drawn 2D, which lays the name tags out the same;
    // only the shot itself waits on the 3D renderer.
    await attach3d();
    draw(fraction);
    document.body.dataset.ready = "1";
    return;
  }

  const tickMs = 1000 / TICKS_PER_SECOND;
  let last: number | null = null;
  let owed = 0;
  const loop = (now: number): void => {
    requestAnimationFrame(loop);
    // Time since the last frame, never negative. After a long pause (a hidden
    // tab) the world does not race to catch up: at most three ticks are owed.
    owed = Math.min(owed + Math.max(0, now - (last ?? now)), tickMs * 3);
    last = now;
    while (owed >= tickMs) {
      tick();
      owed -= tickMs;
    }
    draw(owed / tickMs);
  };
  await attach3d();
  requestAnimationFrame(loop);
}

/** Mean brightness, 0 to 255, of each block of 40 by 40 pixels of a frame `w` by `h`, row by row. */
function blockBrightness(data: Uint8ClampedArray, w: number, h: number): number[] {
  const block = 40;
  const out: number[] = [];
  for (let by = 0; by < h; by += block)
    for (let bx = 0; bx < w; bx += block) {
      let sum = 0;
      let n = 0;
      for (let y = by; y < Math.min(h, by + block); y += 4)
        for (let x = bx; x < Math.min(w, bx + block); x += 4) {
          const i = (y * w + x) * 4;
          sum +=
            0.299 * (data[i] as number) +
            0.587 * (data[i + 1] as number) +
            0.114 * (data[i + 2] as number);
          n++;
        }
      out.push(sum / n);
    }
  return out;
}

main().catch((error) => {
  document.body.dataset.error = String(error);
  throw error;
});
