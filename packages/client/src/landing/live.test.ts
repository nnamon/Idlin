import { describe, expect, it } from "vitest";
import { frameOf, loadOf } from "../citizen/figure.ts";
import type { Look } from "../citizen/look.ts";
import { EYE, GILL_REDS, OUTLINE } from "../lookdev/c-monster.ts";
import { Group, type Page } from "./batch.ts";
import { CLOSE, fit, follow, LEAST_TILE, MARGIN, STEP, viewOf } from "./camera.ts";
import { FAR_SEATS, Footholds, SEATS } from "./footholds.ts";
import { restDrawing } from "./live.ts";
import { inked } from "./page.ts";
import { type Box, crosses, headOf, layPlates, type Named, PLATE_H, type Plate } from "./plates.ts";
import { type CitizenTick, citizenPose, facingOf, type MonsterTick, monsterPose } from "./poses.ts";
import { toScreen } from "./project.ts";

const IDLE: CitizenTick = {
  id: 1,
  downFor: null,
  upFor: null,
  struck: false,
  landedFor: null,
  landedHeld: false,
  took: false,
  windup: 0,
  recover: 0,
  aiding: false,
  work: null,
  step: null,
  carrying: false,
  tick: 100,
};

const RESTING: MonsterTick = {
  id: 2,
  family: "hunter",
  deadFor: null,
  bit: false,
  struck: false,
  windup: 0,
  step: null,
  wake: 0,
  sentinel: false,
  near: false,
};

/** A small seeded generator, so the sweeps below are the same on every run. */
function rand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe("the citizen's pose table", () => {
  const pose = (over: Partial<CitizenTick>) => citizenPose({ ...IDLE, ...over });

  it("takes the first row that matches, in the brief's order", () => {
    // Each case sets its own row and every row below it, so only the order can choose.
    const everything: Partial<CitizenTick> = {
      landedFor: 0,
      struck: true,
      took: true,
      windup: 3,
      recover: 2,
      aiding: true,
      work: "pile",
      step: { k: 1, n: 4, right: true },
    };
    expect(pose({ ...everything, downFor: 0 })).toEqual({ pose: "hit", row: "downed" });
    expect(pose({ ...everything, upFor: 1 })).toEqual({ pose: "rise", row: "downed" });
    expect(pose(everything).row).toBe("contact");
    expect(pose({ ...everything, landedFor: null }).row).toBe("hit");
    expect(pose({ ...everything, landedFor: null, struck: false }).row).toBe("take");
    expect(pose({ ...everything, landedFor: null, struck: false, took: false })).toEqual({
      pose: "windup",
      row: "windup",
    });
    expect(
      pose({ ...everything, landedFor: null, struck: false, took: false, windup: 0 }).pose,
    ).toBe("recovery");
    const calm = { ...everything, landedFor: null, struck: false, took: false, windup: 0 };
    expect(pose({ ...calm, recover: 0 }).row).toBe("kneel");
    expect(pose({ ...calm, recover: 0, aiding: false }).row).toBe("work");
    expect(pose({ ...calm, recover: 0, aiding: false, work: null }).row).toBe("walk");
    expect(pose({})).toEqual({ pose: "stand", row: "stand" });
  });

  it("falls, then lies, then rises for two ticks", () => {
    expect(pose({ downFor: 1 }).pose).toBe("fall");
    expect(pose({ downFor: 2 }).pose).toBe("down");
    expect(pose({ downFor: 400 }).pose).toBe("down");
    expect(pose({ upFor: 0 }).pose).toBe("rise");
    expect(pose({ upFor: 2 }).pose).toBe("stand");
  });

  it("holds the contact a second tick only for a held blow", () => {
    expect(pose({ landedFor: 1, landedHeld: true }).pose).toBe("contact");
    expect(pose({ landedFor: 1, landedHeld: false }).pose).toBe("stand");
    expect(pose({ landedFor: 2, landedHeld: true }).pose).toBe("stand");
  });

  it("walks the four drawings of a step in order, on the foot the step names", () => {
    const n = 4;
    const drawn = [0, 1, 2, 3].map((k) => pose({ step: { k, n, right: false } }).pose);
    expect(drawn).toEqual(["walk-l-contact", "walk-l-down", "walk-l-passing", "walk-l-up"]);
    expect(pose({ step: { k: 0, n, right: true } }).pose).toBe("walk-r-contact");
  });

  it("works a site on a six-tick beat, three ticks on each drawing, phased by id", () => {
    const at = (tick: number, id = 1) => pose({ work: "seam", tick, id }).pose;
    const beat = [0, 1, 2, 3, 4, 5].map((t) => at(t + 5));
    expect(beat).toEqual(["seam-a", "seam-a", "seam-a", "seam-b", "seam-b", "seam-b"]);
    expect(at(5, 1)).not.toBe(at(5, 4));
  });

  it("carries the bundle on every drawing that has a carrying one, and not on the others", () => {
    const carry = (over: Partial<CitizenTick>) => pose({ ...over, carrying: true }).pose;
    expect(carry({})).toBe("carry-stand");
    expect(carry({ step: { k: 2, n: 4, right: true } })).toBe("carry-r-passing");
    expect(carry({ downFor: 9 })).toBe("carry-down");
    expect(carry({ work: "chest", tick: 0, id: 0 })).toBe("carry-chest-a");
    // The strike's drawings have no carrying version: the bundle is slung.
    expect(carry({ landedFor: 0 })).toBe("contact");
    expect(carry({ windup: 2 })).toBe("windup");
  });
});

describe("the monster's pose table", () => {
  const pose = (over: Partial<MonsterTick>) => monsterPose({ ...RESTING, ...over });

  it("takes the first row that matches", () => {
    const everything: Partial<MonsterTick> = {
      bit: true,
      struck: true,
      windup: 2,
      step: { k: 0, n: 4 },
      wake: 2,
      near: true,
    };
    expect(pose({ ...everything, deadFor: 0 })?.row).toBe("dead");
    expect(pose(everything)?.row).toBe("contact");
    expect(pose({ ...everything, bit: false })?.row).toBe("hit");
    expect(pose({ ...everything, bit: false, struck: false })?.row).toBe("windup");
    expect(pose({ ...everything, bit: false, struck: false, windup: 0 })?.row).toBe("walk");
    expect(pose({ wake: 2, near: true })?.pose).toBe("stalk");
  });

  it("falls for two ticks, lies dead, then is gone", () => {
    expect(pose({ deadFor: 1 })?.pose).toBe("fall");
    expect(pose({ deadFor: 2 })?.pose).toBe("dead");
    expect(pose({ deadFor: 199 })?.pose).toBe("dead");
    expect(pose({ deadFor: 200 })).toBeNull();
  });

  it("walks fodder on two drawings and the rest on four", () => {
    const walk = (family: MonsterTick["family"]) =>
      [0, 1, 2, 3].map((k) => pose({ family, step: { k, n: 4 } })?.pose);
    expect(walk("fodder")).toEqual(["walk0", "walk0", "walk1", "walk1"]);
    expect(walk("hunter")).toEqual(["walk0", "walk1", "walk2", "walk3"]);
  });

  it("stalks only as a hunter or a brute near its quarry, and rests by wake and id", () => {
    expect(pose({ family: "fodder", wake: 2, near: true })?.pose).toBe("stand");
    expect(pose({ family: "brute", wake: 2, near: true })?.pose).toBe("stalk");
    expect(pose({ wake: 2, near: false })?.pose).toBe("stand");
    expect(pose({ wake: 1 })?.pose).toBe("rest-up");
    expect(pose({ sentinel: true })?.pose).toBe("rest-up");
    expect(pose({ id: 2 })?.pose).toBe("rest");
    expect(pose({ id: 3 })?.pose).toBe("rest-low");
  });

  it("faces the way it moves, y running south", () => {
    expect(facingOf(1, 0)).toBe("E");
    expect(facingOf(0, -1)).toBe("N");
    expect(facingOf(0, 1)).toBe("S");
    expect(facingOf(1, 1)).toBe("SE");
    expect(facingOf(-1, -1)).toBe("NW");
    expect(facingOf(0, 0, "W")).toBe("W");
  });
});

describe("footholds", () => {
  it("gives figures in one tile different seats, and keeps them from tick to tick", () => {
    const f = new Footholds();
    f.begin(1);
    const a = f.seat(10, 5, 5);
    const b = f.seat(11, 5, 5);
    f.end();
    expect(a).not.toEqual(b);
    for (let tick = 2; tick < 20; tick++) {
      f.begin(tick);
      // Seated in the other order each tick: the seats must not follow the order.
      const ids = tick % 2 ? [10, 11] : [11, 10];
      const got = ids.map((id) => f.seat(id, 5, 5));
      f.end();
      expect(f.changed).toBe(0);
      expect(got[ids.indexOf(10)]).toEqual(a);
      expect(got[ids.indexOf(11)]).toEqual(b);
    }
  });

  it("tracks two citizens by id, even when they look the same", () => {
    // Two citizens with one look differ only by id, and that is what the seats are keyed on.
    const f = new Footholds();
    f.begin(1);
    const a = f.seat(1, 0, 0);
    const b = f.seat(2, 0, 0);
    f.end();
    f.begin(2);
    // The first leaves; the second keeps its seat rather than taking the freed one.
    f.seat(2, 0, 0);
    f.end();
    expect(f.at(1)).toBeNull();
    expect(f.at(2)).toEqual(b);
    expect(f.count(0, 0)).toBe(1);
    f.begin(3);
    f.seat(2, 0, 0);
    expect(f.seat(3, 0, 0)).toEqual(a);
    f.end();
  });

  it("fills every seat before doubling up", () => {
    const f = new Footholds();
    f.begin(1);
    const seats = [0, 1, 2, 3, 4, 5].map((id) => f.seat(id, 2, 3));
    f.end();
    expect(new Set(seats.slice(0, SEATS.length).map(String)).size).toBe(SEATS.length);
    expect(seats[5]).toEqual(SEATS[0]);
  });

  it("remembers the seat a step came from, and seats the row behind the rim in the far half", () => {
    const f = new Footholds();
    f.begin(1);
    const first = f.seat(7, 0, 0);
    f.end();
    f.begin(2);
    f.seat(7, 1, 0);
    f.end();
    expect(f.from(7)).toEqual(first);
    f.begin(3);
    for (let id = 0; id < 4; id++) {
      const [, y] = f.seat(id, 9, 9, true);
      expect(y).toBeLessThan(0.5);
      expect(FAR_SEATS.map(String)).toContain(String([f.at(id)?.[0], y]));
    }
    f.end();
  });
});

describe("the landing's camera", () => {
  it("frames every citizen with the margin round its figure, at any spread that fits", () => {
    const r = rand(7);
    for (let n = 0; n < 200; n++) {
      const cx = r() * 200;
      const cy = r() * 200;
      const spreadX = 1 + r() * 120;
      const spreadY = 1 + r() * 120;
      const keep = Array.from({ length: 1 + Math.floor(r() * 40) }, () => {
        const z = r() < 0.3 ? 1.34 : 0;
        return [cx + r() * spreadX, cy + r() * spreadY, z] as const;
      });
      const aim = fit(keep, 1920, 1080);
      if (aim.tile <= LEAST_TILE) continue;
      const v = viewOf(aim, aim, 0, 1920, 1080);
      for (const [x, y, z] of keep) {
        const [sx, sy] = toScreen(v, x, y, z);
        expect(sx).toBeGreaterThanOrEqual(MARGIN - 1e-6);
        expect(sx).toBeLessThanOrEqual(1920 - MARGIN + 1e-6);
        // The feet, and the head 40 px above them.
        expect(sy).toBeLessThanOrEqual(1080 - MARGIN + 1e-6);
        expect(sy - 40).toBeGreaterThanOrEqual(MARGIN - 1e-6);
      }
    }
  });

  it("only widens while it follows, and moves at most a step a tick", () => {
    const from = { tile: 20, x: 10, y: 10 };
    expect(follow(from, { tile: 30, x: 10, y: 10 }).tile).toBe(20);
    expect(follow(from, { tile: 10, x: 10, y: 10 }).tile).toBeCloseTo(19.8);
    const moved = follow(from, { tile: 20, x: 20, y: 30 });
    expect(Math.hypot(moved.x - 10, moved.y - 10)).toBeCloseTo(STEP);
    expect(follow(null, { tile: 25, x: 1, y: 2 })).toEqual({ tile: 25, x: 1, y: 2 });
  });

  it("comes in with the black at most CLOSE a tick, and never past what it wants", () => {
    const from = { tile: 20, x: 10, y: 10 };
    expect(follow(from, { tile: 30, x: 10, y: 10 }, true).tile).toBeCloseTo(20 * CLOSE);
    expect(follow(from, { tile: 20.01, x: 10, y: 10 }, true).tile).toBeCloseTo(20.01);
    expect(follow(from, { tile: 10, x: 10, y: 10 }, true).tile).toBeCloseTo(19.8);
  });
});

describe("name plates", () => {
  const box = (n: Named, p: Plate): Box => [
    n.x + p.dx,
    n.y + p.dy,
    n.x + p.dx + p.w,
    n.y + p.dy + PLATE_H,
  ];
  const overlaps = (a: Box, b: Box): boolean =>
    a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

  it("never covers another plate or any head, crowded or spread out", () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 9]) {
      const r = rand(seed);
      // Every other sweep is crowded into a quarter of the frame, so columns get laid.
      const room = seed % 2 ? [1700, 900] : [500, 300];
      const named: Named[] = Array.from({ length: 10 + seed * 6 }, (_, id) => ({
        id,
        x: 100 + r() * (room[0] as number),
        y: 120 + r() * (room[1] as number),
        w: 60 + Math.floor(r() * 90),
      }));
      const heads = named.map((n) => headOf(n.x, n.y));
      let held = new Map<number, Plate>();
      for (let tick = 0; tick < 3; tick++) {
        const plates = layPlates(named, heads, held);
        expect(plates.length).toBeGreaterThan(0);
        const boxes = plates.map((p) => box(named[p.id] as Named, p));
        boxes.forEach((b, i) => {
          for (const h of heads)
            expect(overlaps(b, h), `plate ${plates[i]?.id} on a head`).toBe(false);
          for (let j = i + 1; j < boxes.length; j++)
            expect(overlaps(b, boxes[j] as Box), `plates ${i} and ${j}`).toBe(false);
        });
        // Spread out, no leader runs through another plate. Crowded into a quarter of the
        // frame, a column may have no way past, and then it's laid anyway.
        plates.forEach((p, i) => {
          if (!p.leader || seed % 2 === 0) return;
          const n = named[p.id] as Named;
          const [ax, ay, bx, by] = p.leader;
          const s = [n.x + ax, n.y + ay, n.x + bx, n.y + by] as const;
          boxes.forEach((b, j) => {
            if (j !== i) expect(crosses(s, b), `leader ${p.id} through a plate`).toBe(false);
          });
        });
        held = new Map(plates.map((p) => [p.id, p]));
      }
    }
  });

  it("tells a leader through a plate from one that passes it or ends on its edge", () => {
    const b: Box = [100, 100, 200, 124];
    expect(crosses([50, 112, 250, 112], b)).toBe(true);
    expect(crosses([150, 50, 150, 150], b)).toBe(true);
    expect(crosses([50, 90, 250, 90], b)).toBe(false);
    expect(crosses([200, 112, 260, 140], b)).toBe(false);
    expect(crosses([40, 40, 90, 160], b)).toBe(false);
  });

  it("brings a plate back beside its owner once the owner leaves a column", () => {
    // Four in a bunch share a column; then one walks 500 px away.
    const bunch: Named[] = [0, 1, 2, 3].map((id) => ({ id, x: 600 + id * 30, y: 500, w: 100 }));
    const heads = (ns: Named[]) => ns.map((n) => headOf(n.x, n.y));
    const columned = layPlates(bunch, heads(bunch), new Map());
    let held = new Map(columned.map((p) => [p.id, p]));
    const away = bunch.map((n) => (n.id === 0 ? { ...n, x: 1300, y: 800 } : n));
    for (let tick = 0; tick < 20; tick++)
      held = new Map(layPlates(away, heads(away), held).map((p) => [p.id, p]));
    const p = held.get(0) as Plate;
    // Beside the figure: its near edge within a few rows of the helm.
    const near = p.dx >= 0 ? p.dx : -(p.dx + p.w);
    expect(near).toBeLessThan(40);
    expect(Math.abs(p.dy + PLATE_H / 2 + 34)).toBeLessThan(100);
  });

  it("keeps each plate where it was while nothing moves", () => {
    const named: Named[] = [
      { id: 1, x: 400, y: 400, w: 90 },
      { id: 2, x: 900, y: 500, w: 120 },
    ];
    const heads = named.map((n) => headOf(n.x, n.y));
    const first = layPlates(named, heads, new Map());
    const held = new Map(first.map((p) => [p.id, p]));
    expect(layPlates(named, heads, held)).toEqual(first);
  });

  it("puts a plate beside its own figure when there's room, so a pair in a bunch needs no column", () => {
    // Three close together: each has a free spot of its own beside it.
    const named: Named[] = [
      { id: 0, x: 600, y: 500, w: 60 },
      { id: 1, x: 640, y: 560, w: 60 },
      { id: 2, x: 560, y: 620, w: 60 },
    ];
    const plates = layPlates(
      named,
      named.map((n) => headOf(n.x, n.y)),
      new Map(),
    );
    expect(plates).toHaveLength(3);
    for (const p of plates) expect(p.leader).toBeNull();
  });

  it("orders a column as its figures stand, each plate leading to its own figure", () => {
    // Sixteen on one spot fill the spots beside one another; the leftovers go in a column.
    const named: Named[] = Array.from({ length: 16 }, (_, id) => ({
      id,
      x: 900 + (id % 2) * 4,
      y: 500 + id * 3,
      w: 120,
    }));
    const plates = layPlates(
      named,
      named.map((n) => headOf(n.x, n.y)),
      new Map(),
    );
    const columned = plates.filter((p) => {
      const n = named[p.id] as Named;
      return p.leader !== null && Math.abs(p.dx) > 30 + n.w;
    });
    expect(columned.length).toBeGreaterThan(1);
    // Every leader's far end is on its own figure's helm.
    for (const p of columned) {
      const [, , fx, fy] = p.leader as readonly number[];
      expect(Math.abs(fx as number)).toBeLessThanOrEqual(8);
      expect(fy).toBeGreaterThanOrEqual(-42);
      expect(fy).toBeLessThanOrEqual(-26);
    }
    // Top to bottom in the column is top to bottom on the ground.
    const rows = columned
      .map((p) => ({ top: (named[p.id] as Named).y + p.dy, feet: (named[p.id] as Named).y }))
      .sort((a, b) => a.top - b.top);
    for (let i = 1; i < rows.length; i++)
      expect((rows[i] as { feet: number }).feet).toBeGreaterThanOrEqual(
        (rows[i - 1] as { feet: number }).feet,
      );
  });
});

describe("the citizens' frames", () => {
  const LOOK: Look = { helm: "dome", cut: "cape", dye: "amber" };
  const area = (pts: readonly number[]): number => {
    let s = 0;
    for (let i = 0; i < pts.length; i += 2) {
      const j = (i + 2) % pts.length;
      s +=
        (pts[i] as number) * (pts[j + 1] as number) - (pts[j] as number) * (pts[i + 1] as number);
    }
    return Math.abs(s) / 2;
  };
  const bundle = (load: 1 | 2 | 3): number =>
    frameOf(LOOK, "carry-stand", "N", load)
      .parts.filter((p) => p.id === "bundle")
      .flatMap((p) => p.polys)
      .reduce((s, p) => s + area(p.pts), 0);

  it("steps the bundle's size up with the slots the bag holds", () => {
    expect([0, 1, 2, 3, 4, 9, -1].map(loadOf)).toEqual([0, 1, 2, 3, 3, 3, 0]);
    const sizes = ([1, 2, 3] as const).map(bundle);
    expect(sizes[0]).toBeGreaterThan(0);
    expect(sizes[0]).toBeLessThan(sizes[1] as number);
    expect(sizes[1]).toBeLessThan(sizes[2] as number);
  });

  it("keeps a frame while it is asked for, and tells loads apart", () => {
    const a = frameOf(LOOK, "carry-stand", "S", 2);
    expect(frameOf(LOOK, "carry-stand", "S", 2)).toBe(a);
    expect(frameOf(LOOK, "carry-stand", "S", 3)).not.toBe(a);
  });
});

describe("atlas page groups", () => {
  // Pages are canvases; outside a browser a stand-in that only takes the calls is enough.
  const fakeCanvas = () => ({
    width: 0,
    height: 0,
    getContext: () => ({ clearRect() {}, fillRect() {}, drawImage() {}, fillStyle: "" }),
  });
  const img = (w: number, h: number) => ({ width: w, height: h }) as unknown as HTMLCanvasElement;

  it("holds no more pages than its cap, and reuses the one drawn from longest ago", () => {
    const was = (globalThis as { document?: unknown }).document;
    (globalThis as { document?: unknown }).document = { createElement: fakeCanvas };
    try {
      const g = new Group(64, 2);
      const dropped: Page[] = [];
      g.onDrop = (p) => dropped.push(p);
      // Three 30 px bitmaps fit on a 64 px page; six fill both pages.
      const regions = Array.from({ length: 6 }, (_, i) => g.add(img(30, 30), i));
      expect(g.pages.length).toBe(2);
      expect(new Set(regions.map((r) => r.page)).size).toBe(2);
      const [first, second] = g.pages as [Page, Page];
      // The first page was drawn from more recently than the second.
      first.used = 50;
      second.used = 40;
      const gen = second.generation;
      const r = g.add(img(30, 30), 60);
      expect(g.pages.length).toBe(2);
      expect(dropped).toEqual([second]);
      expect(r.page).toBe(second);
      expect(second.generation).toBe(gen + 1);
      expect(g.pages[1]).toBe(second);
      expect(() => g.add(img(80, 10), 61)).toThrow();
    } finally {
      (globalThis as { document?: unknown }).document = was;
    }
  });

  it("never clears a page drawn from this frame, going one over its cap instead", () => {
    const was = (globalThis as { document?: unknown }).document;
    (globalThis as { document?: unknown }).document = { createElement: fakeCanvas };
    try {
      const g = new Group(64, 2);
      const dropped: Page[] = [];
      g.onDrop = (p) => dropped.push(p);
      for (let i = 0; i < 6; i++) g.add(img(30, 30), 7);
      const [first, second] = g.pages as [Page, Page];
      const gens = [first.generation, second.generation];
      // Both pages were drawn from on frame 7, so a seventh bitmap on frame 7 clears neither.
      const r = g.add(img(30, 30), 7);
      expect(dropped).toEqual([]);
      expect([first.generation, second.generation]).toEqual(gens);
      expect(g.pages.length).toBe(3);
      expect(r.page).not.toBe(first);
      expect(r.page).not.toBe(second);
    } finally {
      (globalThis as { document?: unknown }).document = was;
    }
  });
});

describe("monsters at rest", () => {
  it("gives every member of a pack of up to eight its own lying drawing", () => {
    for (let pack = 1; pack <= 200; pack++) {
      const seen = new Set<string>();
      for (let i = 0; i < 8; i++) seen.add(restDrawing(pack, i, 1000 + i).join("/"));
      expect(seen.size).toBe(8);
    }
  });

  it("lays packs out in orders of their own", () => {
    const firsts = new Set<string>();
    for (let pack = 1; pack <= 40; pack++) firsts.add(restDrawing(pack, 0, 1).join("/"));
    expect(firsts.size).toBeGreaterThan(4);
  });
});

describe("the horde's ink", () => {
  it("draws the horde in spot black: no red, paper eyes, no shadow", () => {
    expect(inked(OUTLINE, 1, "outline", "awake")).toEqual({ rgb: OUTLINE, alpha: 1 });
    for (const red of GILL_REDS) {
      const r = (inked(red, 1, "", "horde") as { rgb: number }).rgb;
      expect(luma(r)).toBeLessThan(70);
    }
    expect(inked(EYE, 1, "", "horde")?.rgb).toBe(0xefe3c6);
    expect(inked(OUTLINE, 0.4, "shadow", "horde")).toBeNull();
  });
});

function luma(c: number): number {
  return 0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255);
}
