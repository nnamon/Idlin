import { describe, expect, it } from "vitest";
import { GAIT_SECONDS } from "./city.ts";
import { type Place, placeBox } from "./deck.ts";
import { Draw, FORM } from "./draw.ts";
import { hatTopOf } from "./figure.ts";
import { numberBox } from "./fx.ts";
import {
  armTip,
  BOARDERS,
  bedCrew,
  boarderAt,
  cityFeet,
  HOOK,
  RAID_SECONDS,
  RAID_TILE,
  RAM_HEEL,
  RAM_REACH,
  raidCity,
  raidCorners,
  raidScene,
  raidView,
  railPoint,
  rigBox,
  rigCrewCount,
  rigPlace,
  rolled,
  ropesAt,
  strokePoints,
  WAGONS,
  WIDEN,
} from "./raid.ts";
import { makeScene } from "./scenes.ts";
import {
  BACK,
  cornerBoxes,
  crosses,
  FRAME,
  hatBox,
  leaderOf,
  tagBox,
  tagSeen,
  UP,
} from "./stage.ts";
import type { Face, Surface } from "./surface.ts";
import { footAt, LEGS, lanternAt, STATION, WALK_SPEED } from "./topcity.ts";

const meet = (a: readonly number[], b: readonly number[]): boolean =>
  (a[0] as number) < (b[2] as number) &&
  (a[2] as number) > (b[0] as number) &&
  (a[1] as number) < (b[3] as number) &&
  (a[3] as number) > (b[1] as number);

const slipsAt = (t: number): number[][] => {
  const flat = cornerBoxes(raidCorners(t));
  const out: number[][] = [];
  for (let k = 0; k < flat.length; k += 4) out.push(flat.slice(k, k + 4));
  return out;
};

describe("the raid's camera", () => {
  it("keeps the lantern within 40 px of (975, 75) throughout", () => {
    for (let t = 0; t < RAID_SECONDS; t += 0.1) {
      const [lx, ly] = lanternAt(raidCity(t));
      expect(Math.abs(lx - 975), `at ${t.toFixed(1)} s`).toBeLessThanOrEqual(40);
      expect(Math.abs(ly - 75), `at ${t.toFixed(1)} s`).toBeLessThanOrEqual(40);
    }
  });

  it("widens from 100 to 50 px a tile between 4 and 11 s and never closes in on the way", () => {
    expect(raidView(WIDEN[0]).T).toBe(100);
    expect(raidView(WIDEN[1]).T).toBeCloseTo(RAID_TILE, 6);
    let last = Number.POSITIVE_INFINITY;
    for (let t = WIDEN[0]; t <= WIDEN[1]; t += 0.05) {
      const T = raidView(t).T;
      expect(T).toBeLessThanOrEqual(last + 1e-9);
      last = T;
    }
  });

  it("has every foot of the city inside the rule and clear of the slips from 11 s", () => {
    for (let t = WIDEN[1]; t < RAID_SECONDS; t += 0.1) {
      const r = (13 * raidView(t).T) / 30;
      for (const f of cityFeet(t)) {
        const plate = [f.x - r, f.y - r * 0.4, f.x + r, f.y + r * 0.6];
        expect(plate[0]).toBeGreaterThan(FRAME.x0);
        expect(plate[1]).toBeGreaterThan(FRAME.y0);
        expect(plate[2]).toBeLessThan(FRAME.x1);
        expect(plate[3]).toBeLessThan(FRAME.y1);
        for (const s of slipsAt(t))
          expect(meet(plate, s), `a foot under a slip at ${t}`).toBe(false);
      }
    }
  });
});

describe("the raider rig", () => {
  it("is whole inside the rule and clear of the slips from 18 s", () => {
    for (let t = 18; t < RAID_SECONDS; t += 0.25) {
      const box = rigBox(t);
      expect(box[0], `at ${t} s`).toBeGreaterThan(FRAME.x0);
      expect(box[1], `at ${t} s`).toBeGreaterThan(FRAME.y0);
      expect(box[2], `at ${t} s`).toBeLessThan(FRAME.x1);
      expect(box[3], `at ${t} s`).toBeLessThan(FRAME.y1);
      for (const s of slipsAt(t)) expect(meet(box, s), `the rig under a slip at ${t}`).toBe(false);
    }
  });

  it("comes up from 34 astern and 15 across to its station, 4 astern and 11 across, at 24 s", () => {
    expect(rigPlace(4)).toEqual([-34, 15]);
    const [a, c] = rigPlace(HOOK);
    expect(a).toBeCloseTo(-4, 6);
    expect(c).toBeCloseTo(11, 6);
    expect(rigPlace(30)).toEqual(rigPlace(HOOK));
  });

  it("keeps a tile or more between its beds and the city's near feet on station", () => {
    for (let t = HOOK; t < RAID_SECONDS; t += 0.1) {
      const [a, c] = rigPlace(t);
      for (const leg of LEGS) {
        if (leg.side < 0) continue;
        const f = footAt(leg, t / GAIT_SECONDS, 1, 0);
        for (const w of WAGONS) {
          // The bed's far edge, in the city's plan tiles, and how far along it reaches.
          const near = c + w.off - 1.8 - 0.2;
          const dx = Math.max(0, a + w.x - 2.3 - f.x, f.x - (a + w.x + 2.3));
          const dy = Math.max(0, near - f.y);
          expect(Math.hypot(dx, dy), `at ${t.toFixed(1)} s`).toBeGreaterThanOrEqual(1);
        }
      }
    }
  });

  it("turns its wheels by the ground they cover: at the city's pace on station", () => {
    const dt = 0.5;
    for (let t = HOOK; t + dt < RAID_SECONDS; t += 1) {
      expect(rolled(t + dt) - rolled(t)).toBeCloseTo(WALK_SPEED * dt, 6);
    }
    // Faster than the city while it closes.
    expect(rolled(10) - rolled(9)).toBeGreaterThan(WALK_SPEED);
  });
});

describe("the ropes", () => {
  it("are not out before the throw, and from 24 s run from each arm's tip to its place on the rail", () => {
    expect(ropesAt(22)).toEqual([]);
    for (let t = HOOK + 0.01; t < RAID_SECONDS; t += 0.5) {
      const ropes = ropesAt(t);
      expect(ropes.length).toBe(3);
      ropes.forEach((r, i) => {
        expect(r.hooked).toBe(true);
        const [ax, ay] = armTip(t, i);
        const [bx, by] = railPoint(t, i);
        expect(r.pts[0]).toBeCloseTo(ax, 6);
        expect(r.pts[1]).toBeCloseTo(ay, 6);
        expect(r.pts[r.pts.length - 2]).toBeCloseTo(bx, 6);
        expect(r.pts[r.pts.length - 1]).toBeCloseTo(by, 6);
      });
    }
  });

  it("never cross each other", () => {
    for (let t = HOOK; t < RAID_SECONDS; t += 0.5) {
      const ropes = ropesAt(t);
      for (let a = 0; a < ropes.length; a++)
        for (let b = a + 1; b < ropes.length; b++) {
          const p = (ropes[a] as { pts: number[] }).pts;
          const q = (ropes[b] as { pts: number[] }).pts;
          for (let i = 0; i + 3 < p.length; i += 2)
            for (let j = 0; j + 3 < q.length; j += 2)
              expect(
                crosses(
                  p[i] as number,
                  p[i + 1] as number,
                  p[i + 2] as number,
                  p[i + 3] as number,
                  q[j] as number,
                  q[j + 1] as number,
                  q[j + 2] as number,
                  q[j + 3] as number,
                ),
                `ropes ${a} and ${b} cross at ${t} s`,
              ).toBe(false);
        }
    }
  });

  it("carry five boarders at 43 s, with three aboard and nobody over the rail before 27 s", () => {
    let ropes = 0;
    let aboard = 0;
    for (const b of BOARDERS) {
      const w = boarderAt(b, 43);
      if (w?.at === "rope") ropes++;
      if (w?.at === "rail" || w?.at === "deck") aboard++;
      expect(b.start + b.climb).toBeGreaterThanOrEqual(27);
    }
    expect(ropes).toBe(5);
    expect(aboard).toBe(3);
  });
});

describe("the rig's crew", () => {
  it("is counted wagon by wagon: 12, 14 and 12 on the beds, two on each ladder, 44 in all", () => {
    for (const t of [0, 20, 43]) {
      const beds = bedCrew(t);
      expect(beds.map((b) => b.bed)).toEqual([12, 14, 12]);
      expect(beds.map((b) => b.ladder)).toEqual([2, 2, 2]);
      for (const b of beds) expect(b.hound + b.brute + b.elite).toBe(b.bed + b.ladder);
      expect(beds.map((b) => [b.brute, b.elite])).toEqual([
        [1, 0],
        [0, 1],
        [1, 0],
      ]);
      expect(beds.reduce((n, b) => n + b.bed + b.ladder, 0)).toBe(rigCrewCount());
    }
    const probe = makeScene("raid").probe?.(43) as unknown as { extra: { beds: unknown } };
    expect(probe.extra.beds).toEqual(bedCrew(43));
  });
});

describe("the raid scene", () => {
  it("slides pixelwitch's tag aside for the 48 px number at full ink, every frame", () => {
    const scene = makeScene("raid");
    let moved = 0;
    let last: number | null = null;
    for (let f = 41 * 60; f <= 44 * 60; f++) {
      const tag = scene.probe?.(f / 60)?.tags.find((q) => q.name === "pixelwitch");
      expect(tag, `at frame ${f}`).toBeDefined();
      expect(tag?.alpha, `at ${(f / 60).toFixed(3)} s`).toBe(1);
      if (last !== null) {
        const step = Math.abs((tag?.cx ?? 0) - last);
        expect(step, `at ${(f / 60).toFixed(3)} s`).toBeLessThan(10);
        moved += step;
      }
      last = tag?.cx ?? null;
    }
    // It does move out of the number's way, and does so by sliding.
    expect(moved).toBeGreaterThan(20);
  });

  it("has fifteen aboard at 120 px before it widens and 79 px once it has", () => {
    const scene = makeScene("raid");
    const before = scene.probe?.(2);
    const after = scene.probe?.(30);
    expect(before?.citizens.length).toBe(15);
    expect(before?.citizens[0]?.size).toBeCloseTo(120, 6);
    expect(after?.citizens[0]?.size).toBeGreaterThan(78);
    expect(after?.citizens[0]?.size).toBeLessThan(80);
  });

  it("keeps the rig's near wheels on ground below the city's near feet", () => {
    const [, c] = rigPlace(HOOK);
    const v = raidView(HOOK);
    const wheels = v.oy + (c + 2.0) * BACK * v.T;
    expect(wheels).toBeLessThan(994);
    for (const f of cityFeet(HOOK)) expect(f.y).toBeLessThan(wheels - 100);
  });
});

describe("the fight aboard (the look pass on #462)", () => {
  const scene = raidScene();
  // From the first blows to the end, every quarter second, and every frame round 43 s.
  const moments: number[] = [];
  for (let t = 27; t < RAID_SECONDS; t += 0.25) moments.push(t);
  for (let t = 42.5; t < 43.5; t += 1 / 15) moments.push(t);
  const fights = moments.map((t) => ({ t, f: scene.fight(t) }));
  const at = (t: number): string => `at ${t.toFixed(2)} s`;
  /** The head and hat of a citizen aboard, or the whole of it where it lies asleep. */
  const headOf = (p: Place): number[] =>
    p.lie === 0 ? hatBox(p.x, p.y, p.size, hatTopOf(p.look) - 0.02) : placeBox(p);
  const gap = (a: readonly number[], b: readonly number[]): number =>
    Math.hypot(
      Math.max(0, (b[0] as number) - (a[2] as number), (a[0] as number) - (b[2] as number)),
      Math.max(0, (b[1] as number) - (a[3] as number), (a[1] as number) - (b[3] as number)),
    );

  it("lays no stroke over a citizen's head, its owner's included, and starts each at its owner", () => {
    let strokes = 0;
    for (const { t, f } of fights)
      for (const s of f.strokes) {
        strokes++;
        const pts = strokePoints(s, 0.02);
        const owner = (f.crew[s.owner] as (typeof f.crew)[number]).place;
        // The dry end is at the owner's weapon hand, beside its body at shoulder height.
        const [x0, y0] = pts[0] as [number, number, number];
        expect(Math.abs(x0 - owner.x), at(t)).toBeLessThan(owner.size * 0.45);
        expect(Math.abs(y0 - (owner.y - owner.size * 0.62)), at(t)).toBeLessThan(2);
        for (const c of f.crew) {
          const h = headOf(c.place);
          for (const [x, y, hw] of pts.slice(1))
            expect(
              x + hw > (h[0] as number) &&
                x - hw < (h[2] as number) &&
                y + hw > (h[1] as number) &&
                y - hw < (h[3] as number),
              `${c.place.look.name}'s head under a stroke ${at(t)}`,
            ).toBe(false);
        }
      }
    expect(strokes).toBeGreaterThan(30);
  });

  it("draws every burst before the boarder it marks and everyone it meets", () => {
    let bursts = 0;
    for (const { t, f } of fights)
      for (const b of f.bursts) {
        bursts++;
        const r = b.size * 0.7;
        const star = [b.x - r, b.y - r, b.x + r, b.y + r];
        for (const c of f.crew)
          if (!c.nest && meet(star, placeBox(c.place)))
            expect(b.sort, `a burst over ${c.place.look.name} ${at(t)}`).toBeLessThan(c.sort);
        for (const foe of f.foes)
          if (meet(star, foe.box))
            expect(b.sort, `a burst over a boarder ${at(t)}`).toBeLessThan(foe.sort);
      }
    expect(bursts).toBeGreaterThan(20);
  });

  it("keeps every number off the citizens and boarders, 8 px from another, one leading each fight", () => {
    let numbers = 0;
    for (const { t, f } of fights) {
      const all = [...f.numbers, ...(f.big ? [f.big] : [])];
      const boxes = all.map((n) => numberBox(n.x, n.y, n.value, n.size, false));
      numbers += all.length;
      for (const box of boxes) {
        for (const c of f.crew)
          expect(meet(box, placeBox(c.place)), `a number on a citizen ${at(t)}`).toBe(false);
        for (const foe of f.foes)
          expect(meet(box, foe.box), `a number on a boarder ${at(t)}`).toBe(false);
      }
      for (let a = 0; a < boxes.length; a++)
        for (let b = a + 1; b < boxes.length; b++)
          expect(
            gap(boxes[a] as number[], boxes[b] as number[]),
            `two numbers close ${at(t)}`,
          ).toBeGreaterThanOrEqual(8);
      // In each fight one number leads at 24 px or more, and no two are set larger than 20.
      for (const foe of new Set(all.map((n) => n.foe))) {
        const fight = all.filter((n) => n.foe === foe);
        expect(fight.filter((n) => n.size >= 24).length, `fight ${foe} ${at(t)}`).toBe(1);
      }
    }
    expect(numbers).toBeGreaterThan(30);
  });

  it("sets 286 beside the wrecker, 150 px from the lantern, with no tag within 40 px", () => {
    let seenBig = 0;
    for (const { t, f } of fights) {
      if (!f.big) continue;
      seenBig++;
      const box = numberBox(f.big.x, f.big.y, f.big.value, f.big.size, false);
      const wrecker = f.foes.find((q) => q.brute);
      expect(wrecker, at(t)).toBeDefined();
      expect(gap(box, wrecker?.box ?? []), at(t)).toBeLessThanOrEqual(79);
      expect(
        Math.hypot(f.big.x - f.lantern[0], f.big.y - f.lantern[1]),
        at(t),
      ).toBeGreaterThanOrEqual(150);
      for (const tag of f.placed)
        if (tag.alpha > 0.45)
          expect(
            gap(box, tagBox(tag.cx, tag.base, tag.w, tag.size)),
            `${tag.name} by 286 ${at(t)}`,
          ).toBeGreaterThanOrEqual(40);
    }
    expect(seenBig).toBeGreaterThan(5);
  });

  it("puts every tag over or beside its owner once the frame widens, over nobody, pixelwitch's among seven or more at 43 s", () => {
    for (const { t, f } of fights) {
      const shown = f.placed.filter((q) => q.alpha > 0.45);
      for (const tag of shown) {
        expect(
          leaderOf(tag.cx, tag.base, tag.size, tag.x, tag.y, tag.w, tag.feet),
          `${tag.name}'s leader ${at(t)}`,
        ).toBeNull();
        for (const c of f.crew)
          expect(
            meet(tagBox(tag.cx, tag.base, tag.w, tag.size), placeBox(c.place)),
            `${tag.name} on ${c.place.look.name} ${at(t)}`,
          ).toBe(false);
      }
    }
    const t43 = scene.fight(43).placed.filter((q) => q.alpha > 0.5);
    expect(t43.length).toBeGreaterThanOrEqual(7);
    expect(t43.map((q) => q.name)).toContain("pixelwitch");
  });

  it("shows each boarder standing on the deck or at the rail with no citizen over its head", () => {
    for (const { t, f } of fights)
      for (const foe of f.foes.filter((q) => !q.walking))
        for (const c of f.crew)
          if (c.sort > foe.sort && !c.nest)
            expect(
              meet(placeBox(c.place), foe.head),
              `${c.place.look.name} over a boarder's head ${at(t)}`,
            ).toBe(false);
  });
});

describe("the rig's ram", () => {
  it("is a wedge on the ground, 21 px or less at its heel and running 55 px ahead at 50 px a tile", () => {
    expect(RAM_HEEL * UP * RAID_TILE).toBeLessThanOrEqual(21);
    expect(RAM_REACH * RAID_TILE).toBeCloseTo(55, 6);
  });
});

describe("the boarders' red rings (docs/art.md, sections 4 and 11)", () => {
  const scene = raidScene();
  const frames: number[] = [];
  for (let f = 27 * 60; f < RAID_SECONDS * 60; f++) frames.push(f / 60);
  const overlap = (a: readonly number[], b: readonly number[]): boolean =>
    (a[0] as number) < (b[2] as number) &&
    (a[2] as number) > (b[0] as number) &&
    (a[1] as number) < (b[3] as number) &&
    (a[3] as number) > (b[1] as number);

  it("are boxed round every ringed boarder, its body's box grown by form weight on every side", () => {
    let falling = 0;
    for (let t = 27; t < RAID_SECONDS; t += 0.25) {
      const f = scene.fight(t);
      const at = `at ${t.toFixed(2)} s`;
      // At the rail and on the deck: the body's box grown by the ring.
      for (const foe of f.foes) {
        const [x0, y0, x1, y1] = foe.box as [number, number, number, number];
        const grown = [x0 - FORM, y0 - FORM, x1 + FORM, y1 + FORM];
        expect(
          f.rings.some((r) => r.box.every((v, k) => Math.abs(v - (grown[k] as number)) < 1e-9)),
          `a boarder's ring ${at}`,
        ).toBe(true);
      }
      // On the ropes and falling: one box each, over everyone, and on screen where it is drawn.
      let up = 0;
      for (const b of BOARDERS) {
        const w = boarderAt(b, t);
        if (w?.at === "rope" || w?.at === "falling") up++;
        if (w?.at === "falling") falling++;
      }
      const over = f.rings.filter((r) => r.sort === 99);
      expect(over.length, `boarders on the ropes or falling ${at}`).toBe(up);
      expect(f.rings.length).toBe(f.foes.length + up);
      for (const r of over) {
        expect(r.box[2] as number, at).toBeGreaterThan(FRAME.x0 + 100);
        expect(r.box[3] as number, at).toBeGreaterThan(FRAME.y0 + 100);
      }
    }
    expect(falling).toBeGreaterThan(0);
  });

  it("are handed to the tags, so a tag over one has its halo laid solid and a tag clear of one does not", () => {
    // The first frame where a tag shown sits over a ring.
    let found: { t: number; over: string; clear: string } | null = null;
    for (const t of frames) {
      const f = scene.fight(t);
      const shown = f.placed.filter((q) => q.alpha > 0.5);
      const box = (q: (typeof shown)[number]) => tagBox(q.cx, q.base, q.w, q.size);
      const over = shown.find((q) => f.rings.some((r) => overlap(box(q), r.box)));
      // Not the log's citizen, whose name is lettered in the corner too.
      const clear = shown.find(
        (q) => q.name !== raidCorners(t).log?.who && !f.rings.some((r) => overlap(box(q), r.box)),
      );
      if (over && clear) {
        found = { t, over: over.name, clear: clear.name };
        break;
      }
    }
    expect(found).not.toBeNull();
    if (!found) return;
    const calls = new Map<string, [number, number][]>();
    const surface: Surface = {
      kind: "canvas",
      vertices: 0,
      begin() {},
      anchor() {},
      poly() {},
      strip() {},
      brush() {},
      hatch() {},
      layer(_name: string, _key: string, paint: () => void) {
        paint();
      },
      keep(_name: string, _key: readonly number[], draw: () => void) {
        draw();
      },
      text(_face: Face, _size: number, s: string, x: number, y: number) {
        const list = calls.get(s) ?? [];
        list.push([x, y]);
        calls.set(s, list);
      },
      paper() {},
      end() {},
      finish() {},
    };
    scene.draw(new Draw(surface), found.t);
    /**
     * How near to the letters a name's halo is pressed, and how far it reaches, in px. The name
     * may be lettered elsewhere too (pixelwitch's in the log line), so only stamps within 50 px.
     */
    const halo = (name: string): [number, number] => {
      const list = calls.get(name) ?? [];
      const letters = list[list.length - 1] as [number, number];
      const d = list
        .slice(0, -1)
        .map(([x, y]) => Math.hypot(x - letters[0], y - letters[1]))
        .filter((v) => v < 50);
      return [Math.min(...d), Math.max(...d)];
    };
    const [near, far] = halo(found.over);
    expect(near, `${found.over} at ${found.t.toFixed(3)} s`).toBeCloseTo((3 + FORM) / 3, 6);
    expect(far).toBeCloseTo(3 + FORM, 6);
    const [cnear, cfar] = halo(found.clear);
    expect(cnear, `${found.clear} at ${found.t.toFixed(3)} s`).toBeCloseTo(3, 6);
    expect(cfar).toBeCloseTo(3, 6);
  });
});

describe("names and heads aboard once the frame widens (docs/art.md, sections 4, 11 and 12)", () => {
  const scene = raidScene();
  const frames: number[] = [];
  for (let f = 0; f < RAID_SECONDS * 60; f++) frames.push(f / 60);

  it("names every citizen at least once in any two turns and a half second (10.5 s) from 11 s to the end", () => {
    const since = new Map<string, number>();
    const worst = new Map<string, { gap: number; from: number }>();
    for (const t of frames) {
      if (t < WIDEN[1]) continue;
      const f = scene.fight(t);
      const shown = new Set(f.placed.filter((q) => tagSeen(q) > 0).map((q) => q.name));
      for (const c of f.crew) {
        const name = c.place.look.name;
        if (shown.has(name)) {
          since.delete(name);
          continue;
        }
        const from = since.get(name) ?? t;
        since.set(name, from);
        // The spell's length, this frame included.
        const gap = t - from + 1 / 60;
        if (gap > (worst.get(name)?.gap ?? -1)) worst.set(name, { gap, from });
      }
    }
    for (const [name, w] of worst)
      expect(w.gap, `${name} unnamed from ${w.from.toFixed(2)} s`).toBeLessThanOrEqual(10.5);
  });

  it("keeps every standing citizen's head and hat clear of the others standing aboard", () => {
    // Two walking past each other may cross for a moment; nobody stands over another's head, or
    // on another's spot. A figure's drawing is about the middle three fifths of its box across.
    const body = (p: Place): number[] => {
      const b = placeBox(p);
      return [p.x - 0.3 * p.size, b[1], p.x + 0.3 * p.size, p.y];
    };
    // A sleeper's head as all of it: a figure swinging leans past its box, so one standing in
    // front of any part of the hammock's sleeper can cover its face.
    const head = (p: Place): number[] =>
      p.lie === 0 ? hatBox(p.x, p.y, p.size, hatTopOf(p.look) - 0.02) : placeBox(p);
    let last = new Map<string, Place>();
    for (const t of frames) {
      const crew = scene.fight(t).crew;
      const was = last;
      last = new Map(crew.map((c) => [c.place.look.name, c.place]));
      if (t < WIDEN[1]) continue;
      // Standing still on the deck, which rides up and down with the walk: measured against the
      // aft gunner, who never leaves the gun.
      const gun = crew[STATION.aftGun]?.place as Place;
      const gunWas = was.get(gun.look.name);
      const still = (p: Place): boolean => {
        const q = was.get(p.look.name);
        if (!q || !gunWas) return false;
        const dx = p.x - q.x - (gun.x - gunWas.x);
        const dy = p.y - q.y - (gun.y - gunWas.y);
        return Math.abs(dx) < 0.1 && Math.abs(dy) < 0.1;
      };
      for (const c of crew)
        for (const o of crew) {
          if (o === c || o.nest || c.nest || o.sort < c.sort) continue;
          if (!still(o.place) || !still(c.place)) continue;
          const on =
            o.place.lie === 0 &&
            c.place.lie === 0 &&
            Math.abs(o.place.x - c.place.x) < 0.5 * o.place.size &&
            Math.abs(o.place.y - c.place.y) < 0.15 * o.place.size;
          expect(
            on || meet(body(o.place), head(c.place)),
            `${o.place.look.name} over ${c.place.look.name}'s head at ${t.toFixed(2)} s`,
          ).toBe(false);
        }
    }
  });
});

describe("the blows' numbers once the frame widens (docs/art.md, section 10)", () => {
  // Every blow numbered with the staging before #528 (raid.ts at c216732), by who struck it and
  // when, and how many frames it had there. Not listed: the four blows that had no number there
  // (the bellows' and the navigator's at 45.70, the eater's at 41.10, and the bellows' 286 at
  // 42.90, which has its own number), and the bench's at 29.44. That one the bench struck at the
  // boarder inboard at rope 2 from where it stood on the sleeper's head; from astern of rope 1
  // no boarder is in its reach at 29.44, so it strikes no blow then.
  const NUMBERED: readonly (readonly [number, number, number])[] = [
    [STATION.bench, 28.09, 42],
    [STATION.bench, 32.14, 42],
    [STATION.bench, 36.19, 42],
    [STATION.bench, 42.94, 42],
    [STATION.bench, 44.29, 42],
    [STATION.bench, 45.64, 21],
    [STATION.bench2, 28.5, 43],
    [STATION.bench2, 29.7, 31],
    [STATION.bench2, 38.1, 23],
    [STATION.bench2, 39.3, 37],
    [STATION.bench2, 40.5, 42],
    [STATION.bench2, 41.7, 42],
    [STATION.bench2, 42.9, 42],
    [STATION.bench2, 44.1, 42],
    [STATION.bench2, 45.3, 41],
    [STATION.carrier, 28.5, 43],
    [STATION.carrier, 29.95, 43],
    [STATION.carrier, 37.2, 27],
    [STATION.carrier, 38.65, 32],
    [STATION.carrier, 40.1, 43],
    [STATION.carrier, 41.55, 33],
    [STATION.carrier, 43.0, 29],
    [STATION.carrier, 44.45, 43],
    [STATION.carrier, 45.9, 3],
    [STATION.eater, 29.1, 43],
    [STATION.eater, 30.6, 43],
    [STATION.eater, 38.1, 32],
    [STATION.eater, 39.6, 43],
    [STATION.eater, 42.6, 18],
    [STATION.eater, 44.1, 10],
    [STATION.eater, 45.6, 18],
    [STATION.smith, 40.15, 32],
    [STATION.smith, 41.45, 43],
    [STATION.smith, 42.75, 9],
    [STATION.smith, 44.05, 41],
    [STATION.smith, 45.35, 39],
    [STATION.bellows, 40.1, 43],
    [STATION.bellows, 41.5, 18],
    [STATION.bellows, 44.3, 26],
    [STATION.navigator, 40.7, 18],
    [STATION.navigator, 41.95, 3],
    [STATION.navigator, 43.2, 19],
    [STATION.navigator, 44.45, 25],
  ];

  it("still numbers, for some frames, every blow that was numbered before the restaging", () => {
    const scene = raidScene();
    const shown = new Map<string, number>();
    const struck = new Set<string>();
    const key = (who: number, at: number): string => `${who}@${at.toFixed(2)}`;
    for (let fr = 0; fr < RAID_SECONDS * 60; fr++) {
      const f = scene.fight(fr / 60);
      for (const b of f.blows) {
        const k = key(b.who, b.at);
        struck.add(k);
        if (f.numbers.some((n) => Math.abs(n.at - b.at) < 1e-6 && n.foe === b.foe))
          shown.set(k, (shown.get(k) ?? 0) + 1);
      }
    }
    for (const [who, at] of NUMBERED) {
      const k = key(who, at);
      expect(struck.has(k), `blow ${k} struck`).toBe(true);
      expect(shown.get(k) ?? 0, `blow ${k} numbered`).toBeGreaterThan(0);
    }
  });
});
