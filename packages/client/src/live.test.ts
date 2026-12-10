// The live client with the browser's WebSocket, page and frame callback
// replaced by stand-ins, so what it gives the view can be checked.
import {
  createCity,
  type Message,
  MessageWriter,
  RESYNC,
  snapshot,
  step,
  TERRAINS,
  viewerMessage,
  type World,
} from "@idlin/sim";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { campMonsters, shippedPrograms } from "../../sim/src/testing.ts";
import { follow } from "./live.ts";

class FakeSocket {
  static made: FakeSocket[] = [];
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  readonly sent: string[] = [];
  constructor(url: string) {
    // As the browser does for an address it cannot parse.
    if (url === "ws://[") throw new SyntaxError(`The URL '${url}' is invalid.`);
    FakeSocket.made.push(this);
  }
  send(text: string): void {
    this.sent.push(text);
  }
  close(): void {
    this.onclose?.();
  }
}

const programs = shippedPrograms();

beforeEach(() => {
  FakeSocket.made = [];
  vi.useFakeTimers();
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.stubGlobal("document", { body: { dataset: {} } });
  vi.stubGlobal("requestAnimationFrame", () => 0);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A view that keeps the world it was last given each time it is asked to draw. */
const recorder = () => {
  const drawn: (World | null)[] = [];
  let world: World | null = null;
  return {
    notice: "",
    drawn,
    take: (message: Message) => {
      world = message.world;
    },
    draw: () => {
      drawn.push(world);
    },
  };
};

it("says it is waiting until a world arrives, and again when the connection drops", () => {
  const frames: ((now: number) => void)[] = [];
  vi.stubGlobal("requestAnimationFrame", (frame: (now: number) => void) => frames.push(frame));
  const view = recorder();
  vi.spyOn(console, "error").mockImplementation(() => {});
  follow(view, { programs }, "ws://server");
  expect(view.notice).toBe("waiting for the world");
  frames.shift()?.(0);
  expect(view.drawn).toEqual([null]);

  const world = createCity(1, programs);
  step(world, [{ type: "join", account: "7", name: "goofguy", role: "viewer" }]);
  const socket = FakeSocket.made[0] as FakeSocket;
  socket.onmessage?.({ data: viewerMessage(world, []) });
  expect(view.notice).toBe("");
  frames.shift()?.(0);
  expect(view.drawn.at(-1)?.actors.map((a) => a.name)).toEqual(["goofguy"]);
  expect(view.drawn.at(-1)?.cycle).toEqual(world.cycle);

  socket.close();
  expect(view.notice).toBe("waiting for the world");

  // A world this page cannot read: it says so, and keeps that note through the close.
  vi.advanceTimersByTime(2000);
  const again = FakeSocket.made[1] as FakeSocket;
  again.onmessage?.({ data: "{ not a world" });
  expect(view.notice).toBe("this page cannot read the world");
});

it("shows why when the server address cannot be opened, and still draws the frame", () => {
  const frames: ((now: number) => void)[] = [];
  vi.stubGlobal("requestAnimationFrame", (frame: (now: number) => void) => frames.push(frame));
  const view = recorder();
  follow(view, { programs }, "ws://[");
  expect(view.notice).toBe("cannot connect to ws://[: The URL 'ws://[' is invalid.");
  frames[0]?.(0);
  expect(view.drawn).toHaveLength(1);
  // Not retried: the same address would fail the same way.
  vi.advanceTimersByTime(10_000);
  expect(FakeSocket.made).toHaveLength(0);
});

it("reads a city with monsters when given their kinds, and refuses it without them", () => {
  const monsters = campMonsters();
  const content = { programs: { ...programs, ...monsters.programs }, kinds: monsters.kinds };
  const world = createCity(1, content.programs, content.kinds);
  while (world.tick < 2100) step(world);
  // On the landing's grass.
  const { atlas } = world;
  const grass = TERRAINS.indexOf("grass");
  const taken = new Set(
    world.actors.map((a) => (a.y - atlas.top) * atlas.width + a.x - atlas.left),
  );
  const tile = atlas.terrain.findIndex((t, i) => t === grass && !taken.has(i));
  const at = {
    x: atlas.left + (tile % atlas.width),
    y: atlas.top + Math.floor(tile / atlas.width),
  };
  step(world, [{ type: "spawn", name: "Wolf", program: "wolf", kind: "wolf", ...at }]);
  expect(world.actors.filter((a) => a.kind === "wolf")).toHaveLength(1);
  vi.spyOn(console, "error").mockImplementation(() => {});

  const frames: ((now: number) => void)[] = [];
  vi.stubGlobal("requestAnimationFrame", (frame: (now: number) => void) => frames.push(frame));
  const view = recorder();
  follow(view, content, "ws://server");
  (FakeSocket.made[0] as FakeSocket).onmessage?.({ data: snapshot(world) });
  expect(view.notice).toBe("");
  frames[0]?.(0);
  expect(view.drawn[0]?.atlas).toBe(world.atlas);

  const blind = recorder();
  follow(blind, { programs }, "ws://server");
  (FakeSocket.made[1] as FakeSocket).onmessage?.({ data: snapshot(world) });
  expect(blind.notice).toBe("this page cannot read the world");
});

it("lays each change on the world it has, and asks once for the whole world when a change does not fit", () => {
  const view = recorder();
  const taken: number[] = [];
  view.take = (message: Message) => {
    taken.push(message.world.tick);
  };
  follow(view, { programs }, "ws://server");
  const socket = FakeSocket.made[0] as FakeSocket;
  const world = createCity(1, programs);
  step(world, [{ type: "join", account: "7", name: "goofguy", role: "viewer" }]);
  const writer = new MessageWriter();
  socket.onmessage?.({ data: writer.full(world) });
  socket.onmessage?.({ data: writer.next(world, step(world)) });
  expect(taken).toEqual([1, 2]);
  // A change it never got, then two that do not go on from its world.
  writer.next(world, step(world));
  socket.onmessage?.({ data: writer.next(world, step(world)) });
  socket.onmessage?.({ data: writer.next(world, step(world)) });
  expect(socket.sent).toEqual([RESYNC]);
  expect(taken).toEqual([1, 2]);
  expect(view.notice).toBe("");
  // The server's answer, and the changes after it.
  socket.onmessage?.({ data: writer.full(world, step(world)) });
  socket.onmessage?.({ data: writer.next(world, step(world)) });
  expect(taken).toEqual([1, 2, 6, 7]);
  // A new connection starts from the whole world it is sent, whatever the old one had.
  socket.close();
  vi.advanceTimersByTime(2000);
  const again = FakeSocket.made[1] as FakeSocket;
  again.onmessage?.({ data: writer.next(world, step(world)) });
  expect(again.sent).toEqual([RESYNC]);
  again.onmessage?.({ data: writer.full(world) });
  expect(taken).toEqual([1, 2, 6, 7, 8]);
});
