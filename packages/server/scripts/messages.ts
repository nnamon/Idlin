// Times the viewer messages the server sends and the page reads, outside a
// browser, and prints their sizes: the full message every tick (`tickMessage`
// and `readMessage`), and the change after each tick (`MessageWriter.next` and
// `MessageReader.read`). A city of its own with a crowd's chatters is run
// through four windows of its first cycle, 100 ticks each after 10 untimed
// ones: transit, the raid, the landing at peace, and the march with the horde
// in. The reader checks the world's hash every 100 ticks, so each window has
// one tick with a check in it.
//
//   docker compose run --rm dev node packages/server/scripts/messages.ts [--chat crowd-150]

import { Chat } from "@idlin/chat";
import {
  beat,
  createCity,
  MessageReader,
  MessageWriter,
  readMessage,
  step,
  tickMessage,
  type World,
} from "@idlin/sim";
import { loadContent, loadCrowd } from "../src/content.ts";

const args = process.argv.slice(2);
const crowd = args.includes("--chat") ? (args[args.indexOf("--chat") + 1] as string) : "crowd-15";
const WINDOWS: readonly [string, number][] = [
  ["transit", 300],
  ["raid", 1000],
  ["landing", 2600],
  ["march", 5800],
];
const TICKS = 100;
const WARM = 10;

const content = loadContent();
const world: World = createCity(1, content.programs, content.kinds);
const chat = new Chat({ crowd: loadCrowd(crowd), start: world.tick });

const row = (cells: readonly (string | number)[]): string =>
  cells.map((c, i) => String(c).padStart(i === 0 ? 8 : 9)).join(" ");
const mean = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
const most = (xs: readonly number[]): number => Math.max(...xs);
const timed = <T>(f: () => T, into: number[]): T => {
  const t = performance.now();
  const out = f();
  into.push(performance.now() - t);
  return out;
};

console.log(`${crowd}, ${TICKS} ticks a window, mean (max) per tick`);
console.log(
  row(["window", "beat", "actors", "path", "kB", "write ms", "(max)", "read ms", "(max)"]),
);
for (const [name, from] of WINDOWS) {
  while (world.tick < from - WARM) step(world, chat.take(world.tick));
  const writer = new MessageWriter();
  const reader = new MessageReader(null, content.programs, content.kinds);
  reader.read(writer.full(world));
  const full = { bytes: [] as number[], write: [] as number[], read: [] as number[] };
  const delta = { bytes: [] as number[], write: [] as number[], read: [] as number[] };
  for (let i = -WARM; i < TICKS; i++) {
    if (i === 0)
      for (const list of [full, delta]) for (const xs of Object.values(list)) xs.length = 0;
    const events = step(world, chat.take(world.tick));
    const text = timed(() => tickMessage(world, events), full.write);
    timed(() => readMessage(text, null, content.programs, content.kinds), full.read);
    full.bytes.push(Buffer.byteLength(text));
    const change = timed(() => writer.next(world, events), delta.write);
    if (timed(() => reader.read(change), delta.read) === null) throw new Error("reader fell out");
    delta.bytes.push(Buffer.byteLength(change));
  }
  for (const [path, m] of [
    ["full", full],
    ["change", delta],
  ] as const)
    console.log(
      row([
        name,
        beat(world)?.beat ?? "",
        world.actors.length,
        path,
        (mean(m.bytes) / 1000).toFixed(1),
        mean(m.write).toFixed(2),
        most(m.write).toFixed(1),
        mean(m.read).toFixed(2),
        most(m.read).toFixed(1),
      ]),
    );
}
