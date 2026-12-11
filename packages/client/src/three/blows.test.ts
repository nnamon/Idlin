import type * as THREE from "three";
import { describe, expect, it } from "vitest";
import { DEPTH, SHEAR } from "../landing/project.ts";
import { BLOW, blowsOf, HIT, PUSH, pushesOf } from "./blows.ts";
import { type Blow3, KILL_TICKS, type Kill3 } from "./frame.ts";
import { LOOK } from "./look.ts";

const lum = (c: THREE.Color): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const flat = (): number => 0;
const TALL = 1.25;

function blow(over: Partial<Blow3> = {}): Blow3 {
  return {
    from: [10, 10, 0],
    to: [11, 10, 0],
    fromUp: 0.55,
    toUp: 0.3,
    by: 1,
    target: 2,
    citizen: true,
    shot: false,
    weapon: "blade",
    bite: false,
    arc: false,
    crit: false,
    kill: false,
    type: "physical",
    seed: 1,
    ...over,
  };
}

/** The mesh's points on screen, in tiles right and up, with their brightness and colour. */
function onScreen(
  mesh: THREE.Mesh | null,
): { x: number; y: number; lit: number; r: number; g: number; b: number; along: number }[] {
  if (!mesh) return [];
  const p = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
  const c = mesh.geometry.getAttribute("color") as THREE.BufferAttribute;
  const out: ReturnType<typeof onScreen> = [];
  for (let i = 0; i < p.count; i++)
    out.push({
      x: p.getX(i) - SHEAR * p.getZ(i),
      y: p.getY(i) - DEPTH * p.getZ(i),
      lit: c.getX(i) + c.getY(i) + c.getZ(i),
      r: c.getX(i),
      g: c.getY(i),
      b: c.getZ(i),
      along: SHEAR * p.getX(i) + DEPTH * p.getY(i) + p.getZ(i),
    });
  return out;
}

/** A blow's target's chest on screen, for `blow()`'s target at (11, 10). */
const TARGET = [11 - SHEAR * 10, 0.3 * TALL - DEPTH * 10] as const;
const from = (x: number, y: number, p: { x: number; y: number }): number =>
  Math.hypot(p.x - x, p.y - y);

describe("the 3D landing's blows", () => {
  it("draws every blow in the message, two from one striker as two", () => {
    const two = blowsOf(
      [blow(), blow({ to: [10, 13, 0], target: 3, seed: 2 })],
      [],
      TALL,
      100,
      HIT,
      flat,
    );
    expect(two.drawn).toBe(2);
    const one = blowsOf([blow()], [], TALL, 100, HIT, flat);
    const n = (m: THREE.Mesh | null): number => m?.geometry.getAttribute("position").count ?? 0;
    expect(n(two.mesh)).toBeGreaterThan(n(one.mesh) * 1.8);
    expect(two.lights.length).toBe(2);
    expect(blowsOf([], [], TALL, 100, 0, flat).mesh).toBeNull();
  });

  it("sweeps a crescent from the striker and lands it on the target a third into the tick", () => {
    const nearTarget = (f: number): number =>
      onScreen(blowsOf([blow()], [], TALL, 1, f, flat).mesh).filter(
        (p) => p.lit > 1 && from(TARGET[0], TARGET[1], p) < 0.15 * TALL,
      ).length;
    expect(nearTarget(0.05)).toBe(0);
    expect(nearTarget(HIT)).toBeGreaterThan(0);
    // No burst and no light before it lands.
    expect(blowsOf([blow()], [], TALL, 1, 0.1, flat).lights.length).toBe(0);
    expect(blowsOf([blow()], [], TALL, 1, HIT, flat).lights.length).toBe(1);
  });

  it("draws an arc from the monster it jumps from to the one it strikes", () => {
    const arc = blow({ from: [20, 10, 0], to: [23, 10, 0], citizen: true, arc: true, toUp: 0.3 });
    const pts = onScreen(blowsOf([arc], [], TALL, 7, HIT, flat).mesh).filter((p) => p.lit > 1);
    // Lit from the source's chest (x 20 less the shear of y 10) to the target's.
    const xs = pts.map((p) => p.x);
    expect(Math.min(...xs)).toBeLessThan(20 - SHEAR * 10 + 0.05);
    expect(Math.max(...xs)).toBeGreaterThan(23 - SHEAR * 10 - 0.05);
  });

  it("lays the blow in front of both bodies without moving it on screen", () => {
    const b = blow();
    const mesh = blowsOf([b], [], TALL, 1, HIT, flat).mesh as THREE.Mesh;
    const p = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    // Nearer the viewer along the projection than either chest.
    const along = (x: number, y: number, z: number): number => SHEAR * x + DEPTH * y + z;
    const near = Math.max(along(10, 0.55 * TALL, 10), along(11, 0.3 * TALL, 10));
    // All but the pool of light lying on the ground.
    let n = 0;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) < 0.1) continue;
      expect(along(p.getX(i), p.getY(i), p.getZ(i))).toBeGreaterThan(near + 0.5 * TALL);
      n++;
    }
    expect(n).toBeGreaterThan(100);
  });

  it("is brightest as it lands and dimmer by the end of its tick, never gone", () => {
    const most = (f: number): number =>
      Math.max(...onScreen(blowsOf([blow()], [], TALL, 1, f, flat).mesh).map((p) => p.lit));
    expect(most(0.95)).toBeLessThan(most(HIT) * 0.6);
    expect(most(0.95)).toBeGreaterThan(most(HIT) * 0.25);
  });

  it("keeps a struck citizen in sight: the burst on the striker's side, red, with a small core", () => {
    // A monster at (8, 10) bites the citizen at (11, 10).
    const bite = blow({ from: [8, 10, 0], citizen: false, weapon: null, bite: true });
    const pts = onScreen(blowsOf([bite], [], TALL, 1, HIT, flat).mesh);
    const top = pts.reduce((a, p) => (p.lit > a.lit ? p : a));
    // The white core sits 0.3 citizen heights from the chest toward the monster's.
    const [sx, sy] = [8 - SHEAR * 10, 0.55 * TALL - DEPTH * 10];
    const k = (0.3 * TALL) / Math.hypot(TARGET[0] - sx, TARGET[1] - sy);
    expect(top.x).toBeCloseTo(TARGET[0] + (sx - TARGET[0]) * k, 2);
    expect(top.y).toBeCloseTo(TARGET[1] + (sy - TARGET[1]) * k, 2);
    // Nothing white over the citizen's chest: what lies on it is red-orange.
    const white = pts.filter((p) => p.lit > 1 && p.b > 0.5 * p.r && p.g > 0.5 * p.r);
    expect(white.length).toBeGreaterThan(0);
    for (const p of white) expect(from(TARGET[0], TARGET[1], p)).toBeGreaterThan(0.15 * TALL);
    // The burst's red spikes stand round the core.
    const red = pts.filter((p) => p.lit > 1 && p.g < 0.3 * p.r && p.b < 0.3 * p.r);
    expect(red.some((p) => from(top.x, top.y, p) < 0.05 * TALL)).toBe(true);
    // And the monster's blow doesn't reach back across the gap to it.
    expect(Math.min(...pts.filter((p) => p.lit > 0.5).map((p) => p.x))).toBeGreaterThan(
      TARGET[0] - 1.2,
    );
  });

  it("draws a kill larger than a blow, and a crit between", () => {
    const reach = (b: Blow3): number => {
      const pts = onScreen(blowsOf([b], [], TALL, 1, HIT, flat).mesh);
      // How far the burst's spikes reach round the target, the side away from the striker.
      return Math.max(
        ...pts.filter((p) => p.x > TARGET[0]).map((p) => from(TARGET[0], TARGET[1], p)),
      );
    };
    const shot = { shot: true, weapon: "bow" } as const;
    const plain = reach(blow(shot));
    expect(reach(blow({ ...shot, crit: true }))).toBeGreaterThan(plain);
    expect(reach(blow({ ...shot, kill: true }))).toBeGreaterThan(
      reach(blow({ ...shot, crit: true })),
    );
  });

  it("throws a kill's spikes outward over the tick, in the kill colour, where a hit's stay put", () => {
    const shot = { shot: true, weapon: "bow" } as const;
    // How near the target's chest the burst's bright points of one colour come.
    const nearest = (
      b: Blow3,
      f: number,
      ofColour: (p: { r: number; g: number; b: number }) => boolean,
    ) =>
      Math.min(
        ...onScreen(blowsOf([b], [], TALL, 1, f, flat).mesh)
          .filter((p) => p.lit > 1 && ofColour(p))
          .map((p) => from(TARGET[0], TARGET[1], p)),
      );
    // The kill colour is gold, the bow's magenta, the core white.
    const gold = (p: { r: number; g: number; b: number }): boolean =>
      p.b < 0.2 * p.r && p.g > 0.3 * p.r;
    const magenta = (p: { r: number; g: number; b: number }): boolean =>
      p.g < 0.3 * p.r && p.b > 0.3 * p.r;
    const kill = blow({ ...shot, kill: true });
    expect(nearest(kill, HIT, gold)).toBeLessThan(0.1 * TALL);
    expect(nearest(kill, 0.95, gold)).toBeGreaterThan(0.4 * TALL);
    expect(nearest(blow(shot), 0.95, magenta)).toBeLessThan(0.1 * TALL);
    // A hit's burst is in the blow's colour, with no gold in it.
    expect(nearest(blow(shot), HIT, gold)).toBe(Number.POSITIVE_INFINITY);
  });

  it("shares the glow of bursts close together, so six kills in one spot light like one", () => {
    const lightOf = (bs: Blow3[]): number =>
      blowsOf(bs, [], TALL, 1, HIT, flat).lights.reduce((a, l) => a + l.strength, 0);
    const one = lightOf([blow({ kill: true })]);
    const six = lightOf(
      [0, 1, 2, 3, 4, 5].map((k) =>
        blow({ kill: true, target: 10 + k, to: [11 + 0.05 * k, 10 + 0.05 * k, 0] }),
      ),
    );
    expect(six).toBeCloseTo(one, 5);
    // Far apart, each keeps its own.
    const apart = lightOf([blow(), blow({ target: 3, to: [11, 16, 0] })]);
    expect(apart).toBeCloseTo(2 * lightOf([blow()]), 5);
  });

  it("lays a kill's ring over the body, holds it through the kill's tick, then widens it", () => {
    const k = (age: number): Kill3 => ({ x: 5, y: 5, age, citizen: false });
    // The ring's points, which lie in front of the body; the pool under it stays on the ground.
    const body = SHEAR * 5 + 5;
    const ring = (kill: Kill3, f: number) => {
      const pts = onScreen(blowsOf([], [kill], TALL, 1, f, flat).mesh).filter(
        (p) => p.lit > 0 && p.along > body + 0.5 * TALL,
      );
      return {
        n: pts.length,
        radius: pts.length ? Math.max(...pts.map((p) => Math.abs(p.x - (5 - SHEAR * 5)))) : 0,
        lit: pts.length ? Math.max(...pts.map((p) => p.lit)) : 0,
      };
    };
    // Not before the blow lands, then the same from landing to the end of the tick.
    expect(blowsOf([], [k(0)], TALL, 1, 0.1, flat).rings).toBe(0);
    expect(ring(k(0), HIT).n).toBeGreaterThan(100);
    expect(ring(k(0), HIT)).toEqual(ring(k(0), 0.95));
    expect(ring(k(2), 0).radius).toBeGreaterThan(ring(k(1), 0).radius);
    expect(ring(k(KILL_TICKS - 1), 0.5).lit).toBeLessThan(ring(k(0), 0.5).lit);
    expect(blowsOf([], [k(KILL_TICKS)], TALL, 1, 0, flat).rings).toBe(0);
    expect(blowsOf([], [k(1), k(2)], TALL, 1, 0, flat).rings).toBe(2);
  });

  it("pushes a struck body away from its striker as the blow lands, and back by the tick's end", () => {
    expect(pushesOf([blow()], TALL, 0.1).size).toBe(0);
    const start = pushesOf([blow()], TALL, HIT).get(2);
    expect(start?.[0]).toBeCloseTo(PUSH * TALL);
    expect(start?.[1]).toBeCloseTo(0);
    expect(pushesOf([blow()], TALL, 0.999).get(2)?.[0] ?? 0).toBeLessThan(0.001);
    // A killed body is laid knocked back already.
    expect(pushesOf([blow({ kill: true })], TALL, HIT).size).toBe(0);
  });

  it("puts every blow over the bloom threshold and the lamps, windows and eyes under it", () => {
    const over = LOOK.bloom.threshold;
    for (const [name, c] of Object.entries(BLOW)) expect(lum(c), name).toBeGreaterThan(over);
    for (const c of [LOOK.window, LOOK.lamp, LOOK.eye, LOOK.furnace])
      expect(lum(c)).toBeLessThan(over);
  });
});
