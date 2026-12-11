import {
  BIOMES,
  CITIES,
  type CitySize,
  frontOf,
  type Landing,
  landingFor,
  SIZE_CLASSES,
  SIZES,
} from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { swarmSize } from "../landing/black.ts";
import type { Horde3 } from "./frame.ts";
import { hordeMonsters } from "./horde.ts";
import {
  BREAK_TICKS,
  FLARE,
  type Foot,
  footOf,
  HALF_SECOND,
  hitsOf,
  insideFoot,
  nearestOnFoot,
  REACH,
  riseAt,
  SLAM,
} from "./shield.ts";

function landings(): { what: string; size: CitySize; landing: Landing }[] {
  const out: { what: string; size: CitySize; landing: Landing }[] = [];
  for (const size of [1, 2] as const)
    for (const cls of SIZE_CLASSES) {
      if (!SIZES[size][cls]) continue;
      for (const biome of BIOMES)
        out.push({
          what: `${size} ${cls} ${biome}`,
          size,
          landing: landingFor(size, { seed: 1, size: cls, biome, level: 5 }),
        });
    }
  return out;
}

/** A round foot, `r` tiles across from (cx, cy). */
function roundFoot(cx: number, cy: number, r: number): Foot {
  const pts: [number, number][] = [];
  const out: [number, number][] = [];
  for (let k = 0; k < 120; k++) {
    const a = (k / 120) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    out.push([Math.cos(a), Math.sin(a)]);
  }
  return { pts, out };
}

describe("the shield's foot", () => {
  it("is one ring round the yard and the hull, facing out, on every landing", () => {
    for (const { what, size, landing } of landings()) {
      const foot = footOf(landing);
      expect(foot.pts.length, what).toBeGreaterThan(12);
      // The hull is inside it.
      const [cw, ch] = CITIES[size].hull;
      const { x, y } = landing.city;
      for (const [hx, hy] of [
        [x, y],
        [x + cw, y],
        [x, y + ch],
        [x + cw, y + ch],
      ] as const)
        expect(insideFoot(foot, hx, hy), `${what}: hull corner ${hx},${hy}`).toBe(true);
      // Every tile the black never takes is inside it, or within the rounding of its corners.
      const front = frontOf(landing);
      let outside = 0;
      let yard = 0;
      for (let ty = 0; ty < landing.height; ty++)
        for (let tx = 0; tx < landing.width; tx++) {
          if (front.out[ty * landing.width + tx] !== 0) continue;
          yard++;
          const cx = tx + 0.5;
          const cy = ty + 0.5;
          if (!insideFoot(foot, cx, cy) && nearestOnFoot(foot, cx, cy).d > 0.75) outside++;
        }
      expect(yard, what).toBeGreaterThan(0);
      expect(outside, what).toBe(0);
      // Each point's way out leads out of it.
      let wrong = 0;
      foot.pts.forEach(([px, py], k) => {
        const [ox, oy] = foot.out[k] as [number, number];
        if (insideFoot(foot, px + ox * 0.4, py + oy * 0.4)) wrong++;
        if (!insideFoot(foot, px - ox * 0.4, py - oy * 0.4)) wrong++;
      });
      expect(wrong / foot.pts.length, what).toBeLessThan(0.05);
    }
  });
});

describe("the shield's rise", () => {
  it("comes up at the march, holds, and goes at the break", () => {
    const march = 5700;
    const broke = 6970;
    expect(riseAt(march - 1, march, broke)).toBe(0);
    expect(riseAt(march, march, broke)).toBe(0);
    expect(riseAt(march + HALF_SECOND / 2, march, broke)).toBeCloseTo(0.5);
    expect(riseAt(march + HALF_SECOND, march, broke)).toBe(1);
    expect(riseAt(broke - 0.5, march, broke)).toBe(1);
    expect(riseAt(broke + BREAK_TICKS / 2, march, broke)).toBeCloseTo(0.5);
    expect(riseAt(broke + BREAK_TICKS, march, broke)).toBe(0);
  });
});

describe("the slams on the shield", () => {
  const foot = roundFoot(50, 50, 10);
  const near = { id: 1234, x: 61, y: 50, alpha: 1 };
  const far = { id: 99, x: 50, y: 50 + 10 + REACH + 1, alpha: 1 };
  const faint = { id: 7, x: 39.5, y: 50, alpha: 0.3 };
  const siege = 6450;
  const broke = 6970;

  it("come only from bodies at the foot, every SLAM ticks, from the siege to the break", () => {
    const landedAt: number[] = [];
    for (let t = siege - 60; t < broke + 60; t++) {
      const hits = hitsOf(foot, [near, far, faint], t, siege, broke);
      for (const h of hits) expect(h.by).toBe(near.id);
      if (t < siege || t >= broke) expect(hits).toEqual([]);
      const now = hits.filter((h) => h.now);
      if (now.length) landedAt.push(t);
    }
    expect(landedAt.length).toBe(Math.floor((broke - siege) / SLAM));
    for (let i = 1; i < landedAt.length; i++)
      expect((landedAt[i] as number) - (landedAt[i - 1] as number)).toBe(SLAM);
  });

  it("land on the foot nearest the body and fade over FLARE ticks", () => {
    const hits: { k: number; x: number; y: number }[] = [];
    let first = -1;
    for (let t = siege; t < siege + SLAM; t++) {
      const h = hitsOf(foot, [near], t, siege, broke)[0];
      if (h?.now && first < 0) first = t;
    }
    for (let s = 0; s <= FLARE * 2; s++) {
      const h = hitsOf(foot, [near], first + s / 2, siege, broke)[0];
      hits.push(h ?? { k: 0, x: 0, y: 0 });
    }
    expect(hits[0]?.k).toBe(1);
    for (let i = 1; i < hits.length; i++)
      expect((hits[i] as { k: number }).k).toBeLessThan((hits[i - 1] as { k: number }).k);
    expect(hits[hits.length - 1]?.k).toBe(0);
    expect(hits[0]?.x).toBeCloseTo(60, 0);
    expect(hits[0]?.y).toBeCloseTo(50, 0);
  });
});

describe("the horde as monsters", () => {
  it("lays a swarm as its spiders round its anchor, and strikes on a slam", () => {
    const base = { z: 0, facing: "W", build: 0, alpha: 1 } as const;
    const horde: Horde3[] = [
      { ...base, id: 10, x: 5, y: 5, family: "fodder", pose: "walk1", swarm: 4 },
      { ...base, id: 11, x: 9, y: 5, family: "hunter", pose: "stalk" },
      { ...base, id: 12, x: 12, y: 5, family: "hunter", pose: "stand" },
    ];
    const tall = 2;
    const out = hordeMonsters(horde, tall, new Set([11]));
    const spiders = out.filter((m) => Math.hypot(m.x - 5, m.y - 5) < 1);
    expect(spiders.length).toBe(swarmSize(4));
    for (const s of spiders) {
      expect(s.family).toBe("fodder");
      expect(Math.hypot(s.x - 5, s.y - 5)).toBeLessThanOrEqual(tall * 0.38 + 1e-9);
    }
    expect(new Set(spiders.map((s) => s.id)).size).toBe(spiders.length);
    expect(out.find((m) => m.id === 11)?.pose).toBe("contact");
    expect(out.find((m) => m.id === 12)?.pose).toBe("stand");
  });
});
