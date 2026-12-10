import { describe, expect, it } from "vitest";
import { frameOf, loadOf } from "../citizen/figure.ts";
import { type Look, lookOf, NEWCOMER } from "../citizen/look.ts";
import { CLUB, EYE, HIDE, OUTLINE, RED, SAIL, TOOTH } from "../lookdev/c-monster.ts";
import { Group, type Page } from "./batch.ts";
import { CLOSE, fit, follow, LEAST_TILE, MARGIN, STEP, viewOf } from "./camera.ts";
import { FAR_SEATS, Footholds, SEATS } from "./footholds.ts";
import { blowNumber, restDrawing, swarmEdge } from "./live.ts";
import { inked } from "./page.ts";
import {
  type Box,
  crosses,
  HOLD,
  headOf,
  layPlates,
  MOST_MOVE,
  type Named,
  PLATE_H,
  type Plate,
  REACH,
} from "./plates.ts";
import { CROWD } from "./plates-crowd.fixture.ts";
import { IDS, MARCH, WIDTHS } from "./plates-march.fixture.ts";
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
  family: "blade",
  blowAt: null,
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
      pose: "coil",
      row: "windup",
    });
    expect(
      pose({ ...everything, landedFor: null, struck: false, took: false, windup: 0 }).pose,
    ).toBe("guard");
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
    expect(carry({ windup: 2 })).toBe("coil");
  });

  it("keeps a held wind-up on one side, and cuts the next blow on the other", () => {
    // The sim stops counting a frozen citizen's wind-up down, so for six ticks it stays at 3
    // while the tick goes on. The tick moves, the blow's number doesn't.
    let landedAt: number | null = 90;
    let blows = 4;
    const drawn: string[] = [];
    const windups = [3, 3, 3, 3, 3, 3, 2, 1];
    for (const [i, windup] of windups.entries()) {
      const blowAt = blowNumber(windup, landedAt, blows);
      drawn.push(pose({ tick: 100 + i, windup, blowAt }).pose);
    }
    expect(new Set(drawn)).toEqual(new Set(["back-coil"]));
    // It lands: the blow is counted, and the contact is the same side as its wind-up.
    landedAt = 108;
    blows++;
    expect(pose({ tick: 108, landedFor: 0, blowAt: blowNumber(0, landedAt, blows) }).pose).toBe(
      "back-contact",
    );
    // The next wind-up, held or not, is the forehand, whatever the tick's parity.
    for (const tick of [109, 110, 111, 112])
      expect(pose({ tick, windup: 2, blowAt: blowNumber(2, landedAt, blows) }).pose).toBe("coil");
    // Before its first blow lands there is no last blow to draw.
    expect(blowNumber(0, null, 0)).toBeNull();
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
    expect(pose({ family: "fodder", sentinel: true, id: 2 })?.pose).toBe("rest");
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

  // Lays plates over recorded ticks as a live page does, feeding each layout its last result, and
  // checks how they move: none more than MOST_MOVE px against its owner in a tick, none starting
  // two moves within HOLD ticks, none shown and then dropped while its owner is named, and every
  // leader within REACH, or within REACH and what is left of its glide while it glides. Returns
  // the moves started and the most plates shown at once.
  const replay = (frames: { named: Named[]; heads: Box[] }[]): { moves: number; most: number } => {
    let held = new Map<number, Plate>();
    const started = new Map<number, number>();
    let moves = 0;
    let most = 0;
    frames.forEach(({ named, heads }, t) => {
      const plates = layPlates(named, heads, held);
      most = Math.max(most, plates.length);
      const ids = new Set(plates.map((p) => p.id));
      for (const n of named)
        if (held.has(n.id)) expect(ids.has(n.id), `${n.id} dropped at ${t}`).toBe(true);
      for (const p of plates) {
        const was = held.get(p.id);
        if (was) {
          const step = Math.hypot(p.dx - was.dx, p.dy - was.dy);
          expect(step, `${p.id} at ${t}`).toBeLessThanOrEqual(MOST_MOVE + 1e-9);
          if (p.since === 0) {
            const last = started.get(p.id);
            if (last !== undefined)
              expect(t - last, `${p.id} at ${t}`).toBeGreaterThanOrEqual(HOLD);
            started.set(p.id, t);
            moves++;
          }
        }
        if (p.leader) {
          const [ax, ay, bx, by] = p.leader;
          const left = Math.hypot(p.goal.dx - p.dx, p.goal.dy - p.dy);
          expect(Math.hypot(bx - ax, by - ay), `leader ${p.id}`).toBeLessThanOrEqual(REACH + left);
        }
      }
      held = new Map(plates.map((p) => [p.id, p]));
    });
    return { moves, most };
  };

  it("moves plates on a crowd-15 deck by glides, at most one a second each (#847)", () => {
    // 32 ticks of a real march.
    const frames = MARCH.map((frame) => {
      const named: Named[] = IDS.map((id, i) => ({
        id,
        x: frame.feet[2 * i] as number,
        y: frame.feet[2 * i + 1] as number,
        w: WIDTHS[i] as number,
      }));
      const heads: Box[] = named.map((n) => headOf(n.x, n.y));
      for (let k = 0; k < frame.boxes.length; k += 4)
        heads.push(frame.boxes.slice(k, k + 4) as unknown as Box);
      return { named, heads };
    });
    const { moves, most } = replay(frames);
    expect(most).toBe(15);
    // Fifteen plates over 31 changes of tick; figures on the deck shuffle every tick or two.
    expect(moves).toBeLessThanOrEqual(10);
  });

  it("moves plates on a crowd-150 deck by glides, at most one a second each (#847)", () => {
    // 32 ticks of a real crowd-150 gathering, with the set named changing part way.
    const frames = CROWD.map((frame) => {
      const named: Named[] = [];
      for (let k = 0; k < frame.named.length; k += 4) {
        const [id, x, y, w] = frame.named.slice(k, k + 4) as [number, number, number, number];
        named.push({ id, x, y, w });
      }
      const heads: Box[] = [];
      for (let k = 0; k < frame.feet.length; k += 2)
        heads.push(headOf(frame.feet[k] as number, frame.feet[k + 1] as number));
      for (let k = 0; k < frame.boxes.length; k += 4)
        heads.push(frame.boxes.slice(k, k + 4) as unknown as Box);
      return { named, heads };
    });
    const { most } = replay(frames);
    expect(most).toBeGreaterThanOrEqual(24);
  });

  it("keeps every leader on a crowded deck short and clear of other plates (#844)", () => {
    // Crowd-15 at seed 1, tick 6100 (the march): fifteen named, fourteen of them on the deck.
    // Feet and plate widths as the capture tool's march.plates.json has them, rounded; the
    // heads are every helm, the two corner slips and the den labels.
    const named: Named[] = [
      [1, 981, 538, 108],
      [2, 933, 538, 102],
      [3, 824, 541, 144],
      [4, 804, 560, 79],
      [5, 997, 560, 158],
      [6, 952, 558, 144],
      [7, 980, 554, 110],
      [8, 984, 586, 105],
      [9, 856, 538, 103],
      [10, 881, 550, 147],
      [11, 863, 571, 109],
      [12, 937, 582, 114],
      [13, 912, 556, 97],
      [14, 903, 582, 114],
      [15, 831, 581, 77],
    ].map(([id, x, y, w]) => ({ id, x, y, w }) as Named);
    const heads: Box[] = [
      ...named.map((n) => headOf(n.x, n.y)),
      [1756, 18, 1902, 61],
      [1759, 934, 1902, 1062],
      [-62, 561, 39, 598],
      [-119, 755, -16, 792],
      [1970, 499, 2058, 536],
      [1652, 490, 1741, 527],
      [727, 490, 816, 527],
    ];
    let held = new Map<number, Plate>();
    for (let tick = 0; tick < 3; tick++) {
      const plates = layPlates(named, heads, held);
      expect(plates).toHaveLength(named.length);
      const boxes = plates.map((p) => box(named.find((n) => n.id === p.id) as Named, p));
      plates.forEach((p, i) => {
        if (!p.leader) return;
        const n = named.find((m) => m.id === p.id) as Named;
        const [ax, ay, bx, by] = p.leader;
        expect(Math.hypot(bx - ax, by - ay), `leader ${p.id}`).toBeLessThanOrEqual(REACH);
        const s = [n.x + ax, n.y + ay, n.x + bx, n.y + by] as const;
        boxes.forEach((b, j) => {
          if (j !== i) expect(crosses(s, b), `leader ${p.id} through a plate`).toBe(false);
        });
      });
      held = new Map(plates.map((p) => [p.id, p]));
    }
  });

  it("caps leaders and still names everyone in a wide bunch, by splitting its column", () => {
    // Twelve in a row 360 px wide, too close for plates beside them: one column beside the row
    // would need leaders far over REACH.
    const named: Named[] = Array.from({ length: 12 }, (_, id) => ({
      id,
      x: 700 + id * 30,
      y: 500 + (id % 3) * 6,
      w: 110,
    }));
    const plates = layPlates(
      named,
      named.map((n) => headOf(n.x, n.y)),
      new Map(),
    );
    expect(plates).toHaveLength(12);
    for (const p of plates) {
      if (!p.leader) continue;
      const [ax, ay, bx, by] = p.leader;
      expect(Math.hypot(bx - ax, by - ay), `leader ${p.id}`).toBeLessThanOrEqual(REACH);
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
    const spot = ({ id, dx, dy, leader }: Plate) => ({ id, dx, dy, leader });
    const first = layPlates(named, heads, new Map());
    const held = new Map(first.map((p) => [p.id, p]));
    expect(layPlates(named, heads, held).map(spot)).toEqual(first.map(spot));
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
    // A column's plate is any with a leader that isn't in one of the spots beside its figure.
    const columned = plates.filter((p) => {
      const n = named[p.id] as Named;
      return p.leader !== null && ![9, 23, -9 - n.w, -23 - n.w].includes(p.dx);
    });
    expect(columned.length).toBeGreaterThan(1);
    // Every leader's far end is on its own figure's helm.
    for (const p of columned) {
      const [, , fx, fy] = p.leader as readonly number[];
      expect(Math.abs(fx as number)).toBeLessThanOrEqual(8);
      expect(fy).toBeGreaterThanOrEqual(-42);
      expect(fy).toBeLessThanOrEqual(-26);
    }
    // Top to bottom in each column is top to bottom on the ground.
    const columns = new Map<number, { top: number; feet: number }[]>();
    for (const p of columned) {
      const n = named[p.id] as Named;
      const at = Math.round(n.x + p.dx);
      columns.set(at, [...(columns.get(at) ?? []), { top: n.y + p.dy, feet: n.y }]);
    }
    for (const rows of columns.values()) {
      rows.sort((a, b) => a.top - b.top);
      for (let i = 1; i < rows.length; i++)
        expect((rows[i] as { feet: number }).feet).toBeGreaterThanOrEqual(
          (rows[i - 1] as { feet: number }).feet,
        );
    }
  });
});

describe("the citizens' frames", () => {
  const LOOK: Look = lookOf("jen");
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
    frameOf(LOOK, NEWCOMER, "carry-stand", "N", load)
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
    const a = frameOf(LOOK, NEWCOMER, "carry-stand", "S", 2);
    expect(frameOf(LOOK, NEWCOMER, "carry-stand", "S", 2)).toBe(a);
    expect(frameOf(LOOK, NEWCOMER, "carry-stand", "S", 3)).not.toBe(a);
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

  it("draws a resting swarm's leader on the edge of its heap, not in the middle", () => {
    // The sim lays the leader on the post with its spiders round it.
    const spiders: [number, number][] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      spiders.push([10 + 1.2 * Math.cos(a), 6 + 0.9 * Math.sin(a)]);
    }
    for (const side of [1, -1] as const) {
      const [x, y] = swarmEdge([10, 6], spiders, side);
      const far = Math.hypot(x - 10, y - 6);
      // Out at the farthest spider's distance from the middle, and no further.
      expect(far).toBeCloseTo(1.2, 5);
      // To the side asked for, and a little toward the viewer (south is +y).
      expect(Math.sign(x - 10)).toBe(side);
      expect(y).toBeGreaterThan(6);
    }
    expect(swarmEdge([3, 4], [], 1)).toEqual([3, 4]);
  });

  it("lays packs out in orders of their own", () => {
    const firsts = new Set<string>();
    for (let pack = 1; pack <= 40; pack++) firsts.add(restDrawing(pack, 0, 1).join("/"));
    expect(firsts.size).toBeGreaterThan(4);
  });
});

describe("the horde's ink", () => {
  it("draws monsters and the horde in the violet hide: no red or wood in the horde, paper eyes, no shadow", () => {
    expect(inked(OUTLINE, 1, "outline", "awake")).toEqual({ rgb: OUTLINE, alpha: 1 });
    expect(inked(HIDE.base, 1, "hide", "awake")).toEqual({ rgb: HIDE.base, alpha: 1 });
    expect(inked(RED, 1, "red", "awake")).toEqual({ rgb: RED, alpha: 1 });
    // The horde's hide is a step lighter, tone for tone.
    expect(inked(HIDE.darkest, 1, "hide", "horde")?.rgb).toBe(HIDE.shade);
    expect(inked(HIDE.base, 1, "hide", "horde")?.rgb).toBe(HIDE.light);
    expect(inked(HIDE.base, 0.4, "shadow", "awake")).toBeNull();
    for (const c of [EYE, RED, TOOTH]) expect(inked(c, 1, "eye", "horde")?.rgb).toBe(0xefe3c6);
    const hide: number[] = Object.values(HIDE);
    for (const wood of Object.values(CLUB))
      expect(hide).toContain((inked(wood, 1, "club", "horde") as { rgb: number }).rgb);
    expect(inked(SAIL, 1, "sail", "horde")?.rgb).toBe(SAIL);
    expect(inked(OUTLINE, 0.4, "shadow", "horde")).toBeNull();
  });
});
