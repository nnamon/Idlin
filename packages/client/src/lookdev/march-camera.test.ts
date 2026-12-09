import { createCity, landingFor, MARCH, MARCH_TICKS, TICKS_PER_SECOND } from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { PAD, shownOf } from "./front.ts";
import type { View } from "./land.ts";
import { MarchCamera } from "./march-camera.ts";
import { siteLanding } from "./sitemap.ts";
import { FRAME } from "./stage.ts";
import { HEIGHT } from "./surface.ts";

const { cycle } = createCity(1);
if (!cycle) throw new Error("the city has no landing");
const sim = landingFor(1, cycle.landing);
const land = siteLanding(sim);
const wide = { T: land.T, ox: land.ox, oy: land.oy };

function blackShare(tick: number, view: View): number {
  const { at, width } = shownOf(sim);
  let held = 0;
  let total = 0;
  for (let py = FRAME.y0 + 4; py < FRAME.y1; py += 8) {
    const y = Math.floor((py - view.oy) / view.T) + PAD;
    for (let px = FRAME.x0 + 4; px < FRAME.x1; px += 8) {
      const x = Math.floor((px - view.ox) / view.T) + PAD;
      if ((at[y * width + x] as number) <= tick) held++;
      total++;
    }
  }
  return held / total;
}

describe("the march camera", () => {
  it("holds the gather and frames the yard with under 70% horde at both march checks", () => {
    const camera = new MarchCamera(sim, wide);
    camera.take(MARCH - 1, []);
    expect(camera.view()).toEqual(wide);
    for (let tick = MARCH; tick < MARCH + MARCH_TICKS; tick++) {
      const out = tick === 5900 ? [{ x: 114.75, y: 36.5 }] : [];
      camera.take(tick, out);
      if (tick === MARCH) expect(camera.view()).toEqual(wide);
      if (tick === 5900 || tick === 6300) expect(blackShare(tick, camera.view())).toBeLessThan(0.7);
    }
    // The wide view is mostly horde by then; the city's yard and lee, which the black never
    // takes, are about a fifth of it.
    expect(blackShare(6300, wide)).toBeGreaterThan(0.75);
    // Closed in from the wide view, with the whole yard still inside the rule.
    const end = camera.view();
    expect(end.T).toBeGreaterThan(wide.T * 1.4);
    expect(end.T).toBeLessThanOrEqual(40);
    const yard = sim.districts[0]?.bounds;
    if (!yard) throw new Error("the landing has no yard");
    expect(end.ox + yard.x * end.T).toBeGreaterThanOrEqual(FRAME.x0);
    expect(end.oy + yard.y * end.T).toBeGreaterThanOrEqual(FRAME.y0);
    expect(end.ox + (yard.x + yard.width) * end.T).toBeLessThanOrEqual(FRAME.x1);
    expect(end.oy + (yard.y + yard.height) * end.T).toBeLessThanOrEqual(FRAME.y1);
  });

  it("eases away from the wide view and limits every sliding second of the close", () => {
    const camera = new MarchCamera(sim, wide);
    const depths: number[] = [];
    for (let i = 0; i <= MARCH_TICKS; i++) {
      camera.take(MARCH + i, i < 500 ? [{ x: 112, y: 38 }] : []);
      const depth = HEIGHT / (2 * camera.view().T);
      depths.push(depth);
      if (i >= TICKS_PER_SECOND)
        expect((depths[i - TICKS_PER_SECOND] as number) - depth).toBeLessThanOrEqual(0.500001);
    }
    expect((depths[0] as number) - (depths[1] as number)).toBeLessThan(0.05);
    expect((depths[0] as number) - (depths[100] as number)).toBeGreaterThan(3);
  });

  it("starts a new viewer at the march framing and limits the first close after a gap", () => {
    const live = new MarchCamera(sim, wide);
    for (let tick = MARCH; tick <= 6100; tick++) live.take(tick, []);

    const reconnecting = new MarchCamera(sim, wide);
    reconnecting.take(6100, []);
    const before = HEIGHT / (2 * reconnecting.view().T);
    expect(before).toBeCloseTo(HEIGHT / (2 * live.view().T), 6);
    reconnecting.take(6150, []);
    const after = HEIGHT / (2 * reconnecting.view().T);
    expect(before - after).toBeGreaterThan(0);
    expect(before - after).toBeLessThanOrEqual(0.5 / TICKS_PER_SECOND + 1e-6);
  });

  it("fits the figure and the five tiles beyond a walker at the north rim", () => {
    const camera = new MarchCamera(sim, wide);
    const x = 11.5;
    const y = 0.5;
    camera.take(6300, []);
    camera.take(6301, [{ x, y }]);
    const { T, oy } = camera.view();
    expect(oy + y * T - 40).toBeGreaterThanOrEqual(FRAME.y0);
    expect(oy + (y - 5) * T).toBeGreaterThanOrEqual(FRAME.y0 - 1e-6);
  });

  it("allows five tiles beyond a citizen caught on any side of the front", () => {
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const camera = new MarchCamera(sim, wide);
      camera.take(6300, []);
      const x = sim.width / 2 + dx * 45;
      const y = sim.height / 2 + dy * 26;
      camera.take(6301, [{ x, y }]);
      const { T, ox, oy } = camera.view();
      const px = ox + (x + dx * 5) * T;
      const py = oy + (y + dy * 5) * T;
      expect(px).toBeGreaterThanOrEqual(FRAME.x0 - 1e-6);
      expect(px).toBeLessThanOrEqual(FRAME.x1 + 1e-6);
      expect(py).toBeGreaterThanOrEqual(FRAME.y0 - 1e-6);
      expect(py).toBeLessThanOrEqual(FRAME.y1 + 1e-6);
    }
  });
});
