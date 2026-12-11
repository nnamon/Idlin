import { BIOMES, CYCLE_TICKS, landingFor, SIGHTING } from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { frameOf, loadOf } from "../citizen/figure.ts";
import { type Look, lookOf, NEWCOMER } from "../citizen/look.ts";
import { CLUB, EYE, HIDE, OUTLINE, RED, SAIL, TOOTH } from "../lookdev/c-monster.ts";
import { coverMask } from "../three/frame.ts";
import { Group, type Page } from "./batch.ts";
import { ARRIVE, SWEEP } from "./black.ts";
import { FAR_SEATS, Footholds, SEATS } from "./footholds.ts";
import { type Grid, gridOf } from "./ground.ts";
import {
  aboardBunch,
  blowNumber,
  hordeOn,
  nameTurn,
  restDrawing,
  swarmEdge,
  transitLanding,
  uncovered,
} from "./live.ts";
import { inked } from "./page.ts";
import { HIDES, HORDE_EYES, HORDE_HIDES, HORDE_OUTLINE } from "./palette.ts";
import {
  type Box,
  crosses,
  type Deck,
  drawnAt,
  drawnBoxes,
  figureOf,
  HOLD,
  LIFT_PX,
  layPlates,
  MOST_MOVE,
  type Named,
  OVER,
  PLATE_H,
  type Plate,
  placeAt,
  REACH,
  ROW,
  relocates,
  STRETCH,
  sweptBoxes,
} from "./plates.ts";
import { CROWD } from "./plates-crowd.fixture.ts";
import { FIGHT15, RAMP150 } from "./plates-live.fixture.ts";
import { IDS, MARCH, WIDTHS } from "./plates-march.fixture.ts";
import { TURN, TURN_HELD } from "./plates-turn.fixture.ts";
import { type CitizenTick, citizenPose, facingOf, type MonsterTick, monsterPose } from "./poses.ts";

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

describe("name plates", () => {
  const box = (n: Named, p: Plate): Box => [
    n.x + p.dx,
    n.y + p.dy,
    n.x + p.dx + p.w,
    n.y + p.dy + PLATE_H,
  ];
  const overlaps = (a: Box, b: Box): boolean =>
    a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  const shown = (plates: Plate[]): Plate[] => plates.filter((p) => !p.hidden);
  // What the replays below allow, a little over what the layout does on them now (#874): moves
  // started, moves within HOLD ticks of the plate's last, and ticks a glide spends passing under a
  // plate at rest at any point of its slide over the tick. On the ramp some of those are plates of
  // citizens stepping down, which give way to the plates already at the foot. None of the replays
  // may draw a plate apart across a tick's end, but for a lift. Since plates keep off every figure
  // (#889) rather than every helm, more of them move, and a trip of more than LIFT_PX is lifted
  // rather than glided, which keeps those off the names they would pass under. On a deck crowded
  // with figures fewer can be shown. On the crowd-150 ramp, plates of citizens stepping down that
  // find no clear spot keep a rough one rather than blink out, and move off it once one opens,
  // which is most of the moves there past main's. The fixtures' widths are those of the 18 px
  // tags they were recorded with; laid as 28 px plates (#908) they leave less room. On the deck
  // two of the fifteen find none, and on the crowd-150 ramp and gathering one plate each blinks
  // out (one stepping down the ramp, one in a far spot over a figure). A plate that hides a
  // quarter of a figure moves off after BURIED layouts rather than OVER: in the crowd-15 fight
  // that makes 20 moves, 6 of them within a second of the plate's last (but at least half a
  // second after it), and in the gathering one fewer name shown at most.
  // Bunches of three or more are named in one column each (#978): in the crowd-15 fight plates
  // moving into and out of a bunch's column make 23 moves, and in the crowd-150 gathering the
  // columns take room that leaves three plates shown one tick with none the next. On the
  // crowd-150 ramp seven columns form or change as citizens step down, 29 moves of 55, and the
  // other plates make 26 moves where main's make 35.
  const LIMITS = {
    fight15: { moves: 24, under: 8, quick: 6 },
    ramp150: { most: 20, dropped: 1, moves: 58, under: 18 },
    march15: { most: 13, moves: 6, under: 4, out: 64 },
    gathered150: { most: 20, dropped: 3 },
  };

  /**
   * Checks one layout: no plate at rest covers a citizen's figure (#889), and no two plates at
   * rest cover each other at any point in the tick, each checked over the box it sweeps as its
   * owner walks to its feet at the end of the tick. A gliding plate is drawn under those at rest,
   * so it covers no name; the spot it glides to is clear of every plate at rest and every other
   * glide's goal. A plate that a citizen has come to stand under moves off within OVER layouts.
   */
  const check = (
    named: readonly Named[],
    heads: readonly Box[],
    plates: Plate[],
    at: string,
    deck: Deck | null = null,
  ) => {
    const byId = new Map(named.map((n) => [n.id, n]));
    const on = shown(plates);
    // A plate lifted this tick fades out where it was over the first half of the tick, unless it
    // is taken away there at once (`gone`); no plate drawn then covers any of a fading plate, even
    // from under it (#917). Plates lifted to a new spot aren't drawn there until the half.
    for (const p of on) {
      const l = p.lifted;
      if (!l || p.gone) continue;
      const n = byId.get(p.id) as Named;
      for (const f of [0, 0.2, 0.45]) {
        const feet: [number, number] = [
          n.x + ((n.ex ?? n.x) - n.x) * f,
          n.y + ((n.ey ?? n.y) - n.y) * f,
        ];
        const anchor: [number, number] | null = deck
          ? [deck.x + (deck.ex - deck.x) * f, deck.y + (deck.ey - deck.y) * f]
          : null;
        const base = l[2] ? anchor : relocates(n) ? [n.x, n.y] : feet;
        if (!base) continue;
        const fading: Box = [
          (base[0] as number) + l[0],
          (base[1] as number) + l[1],
          (base[0] as number) + l[0] + p.w,
          (base[1] as number) + l[1] + PLATE_H,
        ];
        for (const q of on) {
          if (q === p || q.lifted) continue;
          const m = byId.get(q.id) as Named;
          const mf: [number, number] = [
            m.x + ((m.ex ?? m.x) - m.x) * f,
            m.y + ((m.ey ?? m.y) - m.y) * f,
          ];
          const [x, y] = placeAt(q, f, mf, anchor);
          expect(
            overlaps(fading, [x, y, x + q.w, y + PLATE_H]),
            `${q.id} over ${p.id} fading out, f ${f} ${at}`,
          ).toBe(false);
        }
      }
    }
    // Where each plate rests, or will rest when its glide is done: one gliding into a column moves
    // with the column, by the middle step of its members, rather than with its owner.
    const middle = (xs: number[]): number => {
      const s = [...xs].sort((a, b) => a - b);
      const h = s.length >> 1;
      return s.length % 2 ? (s[h] as number) : ((s[h - 1] as number) + (s[h] as number)) / 2;
    };
    const ends = on.map((p) => {
      const n = byId.get(p.id) as Named;
      if (!p.gliding) return drawnBoxes(n, p);
      const col = p.goal.col;
      if (!col) return sweptBoxes(n, p.goal.dx, p.goal.dy, p.w);
      const ms = col.members.flatMap((id) => {
        const m = byId.get(id);
        return m ? [m] : [];
      });
      const mx = middle(ms.map((m) => (m.ex ?? m.x) - m.x));
      const my = middle(ms.map((m) => (m.ey ?? m.y) - m.y));
      const [x, y] = [n.x + p.goal.dx, n.y + p.goal.dy];
      return [
        [
          x + Math.min(0, mx),
          y + Math.min(0, my),
          x + p.w + Math.max(0, mx),
          y + PLATE_H + Math.max(0, my),
        ] as Box,
      ];
    });
    on.forEach((p, i) => {
      const n = byId.get(p.id) as Named;
      // A plate that jumps with its figure is at its spot once the feet have landed.
      const b = p.cut ? box({ ...n, x: n.ex ?? n.x, y: n.ey ?? n.y }, p) : box(n, p);
      expect(p.over ?? 0, `${p.id} over a citizen ${at}`).toBeLessThan(OVER);
      if (!p.gliding && !p.over)
        for (const h of heads)
          expect(overlaps(b, h), `${p.id} over a citizen or a box ${at}`).toBe(false);
      for (let j = i + 1; j < on.length; j++) {
        const [mine, theirs] = [ends[i] as Box[], ends[j] as Box[]];
        // When both owners jump at the hull's edge, each plate is drawn by its feet before the
        // jump and by them after, so only the two befores and the two afters can meet.
        const q = on[j] as Plate;
        const m = byId.get(q.id) as Named;
        const both = relocates(n) && relocates(m);
        // Two plates of one bunch's column, at rest in it or gliding to their lines, end the tick
        // moved with it by the same step (#978), so their places in it are compared, unswept.
        const mates =
          !!p.goal.col?.bunch &&
          p.goal.col.members.join() === q.goal.col?.members.join() &&
          p.goal.col.ax === q.goal.col?.ax &&
          p.goal.col.ay === q.goal.col?.ay;
        const inColumn = (r: Plate, o: Named): Box => [
          o.x + r.goal.dx,
          o.y + r.goal.dy,
          o.x + r.goal.dx + r.w,
          o.y + r.goal.dy + PLATE_H,
        ];
        const hit = mates
          ? overlaps(inColumn(p, n), inColumn(q, m))
          : both
            ? mine.some((a, k) => theirs[k] !== undefined && overlaps(a, theirs[k] as Box))
            : mine.some((a) => theirs.some((b) => overlaps(a, b)));
        expect(hit, `${p.id} and ${on[j]?.id} ${at}`).toBe(false);
      }
    });
  };

  it("never covers another plate or any head at any point in a tick, crowded or spread out", () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 9]) {
      const r = rand(seed);
      // Every other sweep is crowded into a quarter of the frame, so columns get laid.
      const room = seed % 2 ? [1700, 900] : [500, 300];
      let named: Named[] = Array.from({ length: 10 + seed * 6 }, (_, id) => ({
        id,
        x: 100 + r() * (room[0] as number),
        y: 120 + r() * (room[1] as number),
        w: 60 + Math.floor(r() * 90),
      }));
      let held = new Map<number, Plate>();
      for (let tick = 0; tick < 12; tick++) {
        // Everyone walks up to 12 px a tick in a direction of their own.
        named = named.map((n) => ({
          ...n,
          x: n.ex ?? n.x,
          y: n.ey ?? n.y,
          ex: (n.ex ?? n.x) + (r() - 0.5) * 24,
          ey: (n.ey ?? n.y) + (r() - 0.5) * 24,
        }));
        const heads = named.map((n) => figureOf(n.x, n.y));
        const plates = layPlates(named, heads, held);
        expect(plates).toHaveLength(named.length);
        if (seed % 2) expect(shown(plates)).toHaveLength(named.length);
        check(named, heads, plates, `seed ${seed} tick ${tick}`);
        // Spread out and laid fresh, no leader runs through another plate. Crowded into a quarter
        // of the frame, a column may have no way past, and then it's laid anyway; and a plate
        // already laid isn't moved for a leader, which is drawn under the plates.
        const on = shown(plates);
        const boxes = on.map((p) => box(named[p.id] as Named, p));
        on.forEach((p, i) => {
          if (!p.leader || seed % 2 === 0 || tick > 0) return;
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

  // Lays plates over recorded ticks as a live page does, feeding each layout its last result, with
  // each citizen's feet at the end of a tick taken from the next. Every tick it checks the layout
  // as above; that no plate moves more than MOST_MOVE px against its owner in a tick, but for one
  // that jumps with its owner at the hull's edge or is lifted on a trip past LIFT_PX; and that
  // every leader is within REACH, stretched by up to STRETCH as its owner walks, and by what is
  // left of its glide while it glides.
  // Returns the moves started, the moves started by a plate within HOLD ticks of its last, the
  // ticks a gliding plate spent passing under a plate at rest, the most plates shown at once, the
  // ticks a plate named was left out, and the plates shown one tick and left out the next.
  interface Played {
    moves: number;
    quick: number;
    under: number;
    most: number;
    out: number;
    dropped: number;
    /** Moves lifted rather than glided, trips longer than LIFT_PX. */
    lifts: number;
    /** The furthest a plate was drawn apart across a tick's end, and how often by over a px. */
    snap: number;
    snaps: number;
  }
  const replay = (
    frames: { named: Named[]; heads: Box[]; walls?: Box[]; deck?: Deck | null }[],
    start: ReadonlyMap<number, Plate> = new Map(),
  ): Played => {
    let held = new Map(start);
    // The deck's column as the last tick ended: where it starts the first.
    const first = frames[0]?.deck;
    let lastDeck: Deck | null = first ? { ...first, ex: first.x, ey: first.y } : null;
    const started = new Map<number, number>();
    const tally: Played = {
      moves: 0,
      quick: 0,
      under: 0,
      most: 0,
      out: 0,
      dropped: 0,
      lifts: 0,
      snap: 0,
      snaps: 0,
    };
    frames.forEach(({ named: at, heads, walls = [], deck = null }, t) => {
      const next = new Map((frames[t + 1]?.named ?? []).map((n) => [n.id, n]));
      // Feet at the end of the tick from the next tick, unless the recording has them.
      const named = at.map((n): Named => {
        const e = next.get(n.id);
        return e && n.ex === undefined ? { ...n, ex: e.x, ey: e.y } : n;
      });
      const byId = new Map(named.map((n) => [n.id, n]));
      const plates = layPlates(named, heads, held, deck, walls);
      check(named, heads, plates, `at ${t}`, deck);
      const on = shown(plates);
      tally.most = Math.max(tally.most, on.length);
      const resting = on
        .filter((p) => !p.gliding)
        .flatMap((p) => drawnBoxes(byId.get(p.id) as Named, p));
      for (const p of plates) {
        const was = held.get(p.id);
        if (p.hidden) {
          tally.out++;
          if (was && !was.hidden) tally.dropped++;
          continue;
        }
        if (p.gliding) {
          const bs = drawnBoxes(byId.get(p.id) as Named, p);
          if (resting.some((r) => bs.some((b) => overlaps(b, r)))) tally.under++;
        }
        if (was && !was.hidden) {
          // Where it is drawn as the tick starts against where it was drawn as the last one
          // ended, in the frame it is drawn in: a plate never jumps between ticks. A lifted plate
          // fades out from where it was drawn then, which is a trip of more than LIFT_PX. A plate
          // in the deck's column is drawn from the column's anchor, any other from its owner's
          // feet; one going between the two is compared on screen.
          const n = byId.get(p.id) as Named;
          const onAnchor = (q: Plate, f: number): boolean => !!q.anchored && !(q.arrives && f >= 1);
          const screen = (
            q: Plate,
            f: number,
            feet: [number, number],
            d: [number, number],
          ): [number, number] => {
            const [x, y] = drawnAt(q, f);
            return onAnchor(q, f) ? [d[0] + x, d[1] + y] : [feet[0] + x, feet[1] + y];
          };
          const lastAnchor: [number, number] = lastDeck ? [lastDeck.ex, lastDeck.ey] : [0, 0];
          const anchorNow: [number, number] = deck ? [deck.x, deck.y] : [0, 0];
          const same = (b: boolean): boolean => onAnchor(was, 1) === b;
          const [ax, ay] = same(onAnchor(p, 0))
            ? drawnAt(was, 1)
            : screen(was, 1, [was.tx, was.ty], lastAnchor);
          const [bx, by] = same(onAnchor(p, 0))
            ? drawnAt(p, 0)
            : screen(p, 0, [n.x, n.y], anchorNow);
          if (p.lifted) {
            tally.lifts++;
            const [lx, ly, l2] = p.lifted;
            const [fx, fy] = same(l2 === 1)
              ? drawnAt(was, 1)
              : screen(was, 1, [was.tx, was.ty], lastAnchor);
            const base = same(l2 === 1) ? [0, 0] : l2 ? anchorNow : [n.x, n.y];
            const off = Math.hypot((base[0] as number) + lx - fx, (base[1] as number) + ly - fy);
            expect(off, `${p.id} lifted from where it was at ${t}`).toBeLessThanOrEqual(1);
            // In the deck's column every name changing line is lifted when one must be.
            if (!p.anchored)
              expect(Math.hypot(bx - ax, by - ay), `${p.id} at ${t}`).toBeGreaterThan(LIFT_PX);
          } else {
            const snap = Math.hypot(bx - ax, by - ay);
            tally.snap = Math.max(tally.snap, snap);
            if (snap > 1) tally.snaps++;
          }
          // A plate whose owner relocates jumps with its figure (`Plate.cut`). The step is
          // measured from where it is drawn as the tick starts, which the check above ties to
          // where it ended the last: a plate in a column has moved with the column since. One in
          // the deck's column steps against the column's anchor.
          const [sx, sy] = drawnAt(p, 0);
          const step =
            p.anchored && p.draw
              ? Math.hypot(p.draw[2] - p.draw[0], p.draw[3] - p.draw[1])
              : Math.hypot(p.dx - sx, p.dy - sy);
          if (!p.cut && !p.lifted)
            expect(step, `${p.id} at ${t}`).toBeLessThanOrEqual(MOST_MOVE + 1e-9);
          if (p.since === 0) {
            const last = started.get(p.id);
            if (last !== undefined && t - last < HOLD) tally.quick++;
            started.set(p.id, t);
            tally.moves++;
          }
        }
        // A called citizen's line in the deck's column leads to its head on the deck, however far.
        if (p.leader && p.slot === undefined) {
          const [ax, ay, bx, by] = p.leader;
          const left = Math.hypot(p.goal.dx - p.dx, p.goal.dy - p.dy);
          expect(Math.hypot(bx - ax, by - ay), `leader ${p.id}`).toBeLessThanOrEqual(
            REACH + STRETCH + left,
          );
        }
      }
      held = new Map(plates.map((p) => [p.id, p]));
      lastDeck = deck;
    });
    expect(tally.snaps, `drawn apart across a tick's end, by up to ${tally.snap} px`).toBe(0);
    return tally;
  };

  /** A recorded fixture's ticks as layout inputs. */
  const live = (
    ticks: readonly { named: number[]; feet: number[]; boxes: number[] }[],
  ): { named: Named[]; heads: Box[] }[] =>
    ticks.map((frame) => {
      const named: Named[] = [];
      for (let k = 0; k < frame.named.length; k += 4) {
        const [id, x, y, w] = frame.named.slice(k, k + 4) as [number, number, number, number];
        named.push({ id, x, y, w });
      }
      const heads: Box[] = [];
      for (let k = 0; k < frame.feet.length; k += 2)
        heads.push(figureOf(frame.feet[k] as number, frame.feet[k + 1] as number));
      for (let k = 0; k < frame.boxes.length; k += 4)
        heads.push(frame.boxes.slice(k, k + 4) as unknown as Box);
      return { named, heads };
    });

  it("keeps a live crowd-15 fight's plates apart and still, naming everyone (#874)", () => {
    // 32 ticks round the fight east of the city, where main's plates covered each other 110 times
    // in 64 ticks.
    const got = replay(live(FIGHT15));
    expect(got.most).toBe(15);
    expect(got.out).toBe(0);
    expect(got.moves).toBeLessThanOrEqual(LIMITS.fight15.moves);
    expect(got.under).toBeLessThanOrEqual(LIMITS.fight15.under);
    expect(got.quick).toBeLessThanOrEqual(LIMITS.fight15.quick);
  });

  it("keeps a live crowd-150 ramp's plates apart and still, and none blinks out (#874)", () => {
    const got = replay(live(RAMP150));
    expect(got.most).toBeGreaterThanOrEqual(LIMITS.ramp150.most);
    expect(got.dropped).toBeLessThanOrEqual(LIMITS.ramp150.dropped);
    expect(got.moves).toBeLessThanOrEqual(LIMITS.ramp150.moves);
    expect(got.under).toBeLessThanOrEqual(LIMITS.ramp150.under);
  });

  it("shows no name over one lifted out of its line in the deck's column (#917)", () => {
    // Seven ticks of a real march with the column up. At the last, the column's turn changes:
    // Ravenclaw_Rae (6) is lifted from line 5 to line 1, and OatmilkOtis (14) comes into the
    // column on line 5. On main Otis was drawn there at once while Rae, 30 px wider, faded out
    // under it, and "Ra" showed past the start of Otis's name.
    const got = replay(
      TURN.map((t) => ({ ...t, named: [...t.named], heads: [...t.heads], walls: [...t.walls] })),
      new Map(TURN_HELD.map((p) => [p.id, p])),
    );
    expect(got.lifts).toBeGreaterThan(0);
  });

  it("moves plates on a crowd-15 deck by glides, keeping them apart (#847)", () => {
    // 32 ticks of a real march.
    const frames = MARCH.map((frame) => {
      const named: Named[] = IDS.map((id, i) => ({
        id,
        x: frame.feet[2 * i] as number,
        y: frame.feet[2 * i + 1] as number,
        w: WIDTHS[i] as number,
      }));
      const heads: Box[] = named.map((n) => figureOf(n.x, n.y));
      for (let k = 0; k < frame.boxes.length; k += 4)
        heads.push(frame.boxes.slice(k, k + 4) as unknown as Box);
      return { named, heads };
    });
    const got = replay(frames);
    expect(got.most).toBeGreaterThanOrEqual(LIMITS.march15.most);
    // With every figure kept clear, two of the fifteen have no room throughout the 32 ticks.
    // The fixture was recorded during the march, when live those aboard are named in the deck's
    // column; it is laid here with no column, as the deck is named once the siege starts.
    expect(got.out).toBeLessThanOrEqual(LIMITS.march15.out);
    // Fifteen plates over 31 changes of tick; figures on the deck shuffle every tick or two.
    expect(got.moves).toBeLessThanOrEqual(LIMITS.march15.moves);
    expect(got.under).toBeLessThanOrEqual(LIMITS.march15.under);
  });

  it("keeps plates on a crowd-150 deck apart as the named set changes (#847)", () => {
    // 32 ticks of a real crowd-150 gathering, with the set named changing part way.
    const frames = CROWD.map((frame) => {
      const named: Named[] = [];
      for (let k = 0; k < frame.named.length; k += 4) {
        const [id, x, y, w] = frame.named.slice(k, k + 4) as [number, number, number, number];
        named.push({ id, x, y, w });
      }
      const heads: Box[] = [];
      for (let k = 0; k < frame.feet.length; k += 2)
        heads.push(figureOf(frame.feet[k] as number, frame.feet[k + 1] as number));
      for (let k = 0; k < frame.boxes.length; k += 4)
        heads.push(frame.boxes.slice(k, k + 4) as unknown as Box);
      return { named, heads };
    });
    const got = replay(frames);
    expect(got.most).toBeGreaterThanOrEqual(LIMITS.gathered150.most);
    expect(got.dropped).toBeLessThanOrEqual(LIMITS.gathered150.dropped);
  });

  it("holds every plate still while figures shuffle a pixel either way", () => {
    // Twelve standing close, each swaying up to a pixel from where it stands from tick to tick,
    // as a crowd's shift and a footing do, so two of them shift against each other by up to 4 px.
    // Laid tight with no room to spare, the plates would knock each other off; with MARGIN round
    // each new spot, none moves.
    const r = rand(11);
    const base: Named[] = Array.from({ length: 12 }, (_, id) => ({
      id,
      x: 800 + (id % 4) * 70,
      y: 500 + Math.floor(id / 4) * 38,
      w: 70 + ((id * 37) % 60),
    }));
    let held = new Map<number, Plate>();
    let first: Map<number, Plate> | null = null;
    let at = base;
    for (let tick = 0; tick < 60; tick++) {
      const sway = base.map((n) => ({ ...n, x: n.x + (r() - 0.5) * 2, y: n.y + (r() - 0.5) * 2 }));
      const named = at.map(
        (n, i): Named => ({ ...n, ex: (sway[i] as Named).x, ey: (sway[i] as Named).y }),
      );
      const heads = named.map((n) => figureOf(n.x, n.y));
      const plates = layPlates(named, heads, held);
      check(named, heads, plates, `at ${tick}`);
      held = new Map(plates.map((p) => [p.id, p]));
      first ??= held;
      for (const p of plates) {
        expect(p.hidden, `${p.id} at ${tick}`).toBeUndefined();
        const was = first.get(p.id) as Plate;
        if (!p.column) expect([p.dx, p.dy], `${p.id} at ${tick}`).toEqual([was.dx, was.dy]);
      }
      at = sway;
    }
  });

  it("glides a plate that must give way by steps, to a spot clear of every plate", () => {
    // Two walk past each other on one line, 4 px a tick, with a third standing between: each
    // plate that must give way glides at most MOST_MOVE a tick to a spot no other plate holds.
    let held = new Map<number, Plate>();
    let moved = 0;
    for (let tick = 0; tick < 60; tick++) {
      const walk = (t: number): Named[] => [
        { id: 0, x: 700 + t * 4, y: 500, w: 120 },
        { id: 1, x: 1000 - t * 4, y: 500, w: 120 },
        { id: 2, x: 850, y: 470, w: 90 },
      ];
      const now = walk(tick);
      const end = walk(tick + 1);
      const named = now.map(
        (n, i): Named => ({ ...n, ex: (end[i] as Named).x, ey: (end[i] as Named).y }),
      );
      const heads = named.map((n) => figureOf(n.x, n.y));
      const plates = layPlates(named, heads, held);
      check(named, heads, plates, `at ${tick}`);
      for (const p of plates) {
        expect(p.hidden).toBeUndefined();
        const was = held.get(p.id);
        if (!was) continue;
        if (p.since === 0) moved++;
        if (!p.lifted)
          expect(Math.hypot(p.dx - was.dx, p.dy - was.dy)).toBeLessThanOrEqual(MOST_MOVE + 1e-9);
      }
      held = new Map(plates.map((p) => [p.id, p]));
    }
    expect(moved).toBeGreaterThan(0);
  });

  it("lands a plate whose owner steps down the ramp clear of the plates already there", () => {
    // Two stand at the ramp's foot with their plates settled; a third steps down to them, its
    // feet jumping 120 px on screen at the hull's edge within one tick. Its plate's spot would sit
    // on one of theirs where it lands: it gives way, clear of every plate both before and after
    // the jump (check covers both boxes), and theirs don't move. It lands beside the first of
    // them, clear of that one's plate, so its figure doesn't send that plate off (#889).
    const at = (t: number): Named[] => [
      t < 20
        ? { id: 0, x: 900, y: 300, w: 120 }
        : t === 20
          ? { id: 0, x: 900, y: 300, ex: 845, ey: 420, w: 120 }
          : { id: 0, x: 845, y: 420, w: 120 },
      { id: 1, x: 870, y: 432, w: 120 },
      { id: 2, x: 1060, y: 440, w: 90 },
    ];
    let held = new Map<number, Plate>();
    for (let t = 0; t < 30; t++) {
      const named = at(t);
      const heads = named.map((n) => figureOf(n.x, n.y));
      const plates = layPlates(named, heads, held);
      check(named, heads, plates, `at ${t}`);
      const by = new Map(plates.map((p) => [p.id, p]));
      if (t === 20) {
        const was = held.get(0) as Plate;
        const one = by.get(1) as Plate;
        const landed = at(21)[0] as Named;
        // Where it lands, its old spot would cover the plate of the citizen it stepped down to.
        const old = sweptBoxes(landed, was.dx, was.dy);
        const theirs = sweptBoxes(at(21)[1] as Named, one.dx, one.dy);
        expect(old.some((a) => theirs.some((b) => overlaps(a, b)))).toBe(true);
        expect(by.get(0)?.since).toBe(0);
        // It jumps with its figure, to its new spot, rather than sliding there from under theirs.
        const p = by.get(0) as Plate;
        expect(drawnAt(p, 0, false)).toEqual(drawnAt(was, 1));
        expect(drawnAt(p, 1, true)).toEqual([p.goal.dx, p.goal.dy]);
      }
      if (t === 21) expect(by.get(0)?.gliding).toBe(false);
      if (t >= 20)
        for (const id of [1, 2]) {
          const p = by.get(id) as Plate;
          const was = held.get(id) as Plate;
          expect([p.dx, p.dy, p.since]).toEqual([was.dx, was.dy, was.since + 1]);
        }
      held = by;
    }
  });

  it("keeps every leader on a crowded deck short, and few under other plates (#844)", () => {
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
      ...named.map((n) => figureOf(n.x, n.y)),
      [1756, 18, 1902, 61],
      [1759, 934, 1902, 1062],
      [-62, 561, 39, 598],
      [-119, 755, -16, 792],
      [1970, 499, 2058, 536],
      [1652, 490, 1741, 527],
      [727, 490, 816, 527],
    ];
    // With every figure kept clear (#889) there is less room round the deck, and up to three
    // leaders run under a plate; the layout lays its columns all the same rather than leave names
    // out, and draws the plates over the leaders.
    // On a landing, live, those aboard are named in the deck's column instead.
    let held = new Map<number, Plate>();
    for (let tick = 0; tick < 3; tick++) {
      const plates = layPlates(named, heads, held);
      expect(plates).toHaveLength(named.length);
      const on = shown(plates);
      const boxes = on.map((p) => box(named.find((n) => n.id === p.id) as Named, p));
      let through = 0;
      on.forEach((p, i) => {
        if (!p.leader) return;
        const n = named.find((m) => m.id === p.id) as Named;
        const [ax, ay, bx, by] = p.leader;
        expect(Math.hypot(bx - ax, by - ay), `leader ${p.id}`).toBeLessThanOrEqual(REACH);
        const s = [n.x + ax, n.y + ay, n.x + bx, n.y + by] as const;
        boxes.forEach((b, j) => {
          if (j !== i && crosses(s, b)) through++;
        });
      });
      expect(through, `leaders through a plate at ${tick}`).toBeLessThanOrEqual(3);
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
      named.map((n) => figureOf(n.x, n.y)),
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
    const heads = (ns: Named[]) => ns.map((n) => figureOf(n.x, n.y));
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
    const heads = named.map((n) => figureOf(n.x, n.y));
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
      named.map((n) => figureOf(n.x, n.y)),
      new Map(),
    );
    expect(plates).toHaveLength(3);
    for (const p of plates) expect(p.leader).toBeNull();
  });

  it("names a bunch in one column as its figures stand, with one leader to its middle (#978)", () => {
    // Sixteen on one spot are one bunch (art.md, section 11): one column, not a tag each.
    const named: Named[] = Array.from({ length: 16 }, (_, id) => ({
      id,
      x: 900 + (id % 2) * 4,
      y: 500 + id * 3,
      w: 120,
    }));
    const heads = named.map((n) => figureOf(n.x, n.y));
    const plates = shown(layPlates(named, heads, new Map()));
    expect(plates).toHaveLength(16);
    for (const p of plates) expect(p.goal.col?.bunch, `${p.id}`).toBe(true);
    // One leader, from the column's edge to the middle of the bunch's outline.
    const leaders = plates.filter((p) => p.leader);
    expect(leaders).toHaveLength(1);
    const lead = leaders[0] as Plate;
    const n = named[lead.id] as Named;
    const [ax, ay, bx, by] = lead.leader as readonly [number, number, number, number];
    const outline = [
      Math.min(...heads.map((h) => h[0])),
      Math.min(...heads.map((h) => h[1])),
      Math.max(...heads.map((h) => h[2])),
      Math.max(...heads.map((h) => h[3])),
    ] as const;
    expect(n.x + bx).toBeCloseTo((outline[0] + outline[2]) / 2, 6);
    expect(n.y + by).toBeCloseTo((outline[1] + outline[3]) / 2, 6);
    expect(Math.hypot(bx - ax, by - ay)).toBeLessThanOrEqual(REACH);
    // Lines 32 px apart, flush on one edge, top to bottom as the figures stand, and clear of
    // every figure.
    const rows = plates
      .map((p) => {
        const m = named[p.id] as Named;
        return { p, x: m.x + p.dx, top: m.y + p.dy, feet: m.y };
      })
      .sort((a, b) => a.top - b.top);
    for (let i = 1; i < rows.length; i++) {
      const [a, b] = [rows[i - 1], rows[i]] as [(typeof rows)[0], (typeof rows)[0]];
      expect(b.top - a.top).toBeCloseTo(ROW, 6);
      expect(b.x).toBeCloseTo(a.x, 6);
      expect(b.feet).toBeGreaterThanOrEqual(a.feet);
    }
    for (const r of rows)
      for (const h of heads)
        expect(overlaps([r.x, r.top, r.x + r.p.w, r.top + PLATE_H], h)).toBe(false);
  });
});

describe("those aboard from the siege, and in transit (#978)", () => {
  type C = { id: number };
  const crowd = (n: number): C[] => Array.from({ length: n }, (_, id) => ({ id }));
  // Who layNames names over a run of turns with everyone on the deck: the column when
  // `aboardBunch` gives one, else the turns, each turn naming those named longest ago first.
  const turns = (n: number, called: number, transit: boolean, rounds: number): number[][] => {
    const all = crowd(n);
    const calls = new Map([[called, 0]]);
    const at = new Map<number, number>();
    const out: number[][] = [];
    for (let k = 1; k <= rounds; k++) {
      const column = aboardBunch(all, calls);
      const inColumn = new Set((column ?? []).map((a) => a.id));
      const candidates = all.filter((a) => !inColumn.has(a.id));
      const picked = nameTurn(
        candidates,
        (a) => (calls.has(a.id) ? 0 : 3),
        (a) => at.get(a.id) ?? 0,
        () => true,
        calls,
        transit,
      );
      for (const id of picked) at.set(id, k);
      out.push([...inColumn, ...picked]);
    }
    return out;
  };

  it("names a called citizen past the 24th of 150 aboard at the siege, and takes turns", () => {
    const named = turns(150, 140, false, 3);
    for (const set of named) expect(set).toContain(140);
    // No column for 149: four aboard at a time, the called besides, and a new four each turn.
    expect(named.map((s) => s.length)).toEqual([5, 5, 5]);
    expect(new Set(named.flat()).size).toBe(1 + 3 * 4);
  });

  it("names every one of 150 aboard in transit within seven turns, the called in each", () => {
    const named = turns(150, 140, true, 7);
    for (const set of named) {
      expect(set).toContain(140);
      expect(set.length).toBe(24);
    }
    expect(new Set(named.flat()).size).toBe(150);
  });

  it("names up to 24 uncalled aboard in the column, and the called at their own figures", () => {
    const fifteen = crowd(15);
    const column = aboardBunch(fifteen, new Set([3]));
    expect(column?.map((a) => a.id)).toEqual(fifteen.map((a) => a.id).filter((id) => id !== 3));
    expect(aboardBunch(crowd(25), new Set([3]))?.length).toBe(24);
    expect(aboardBunch(crowd(26), new Set([3]))).toBeNull();
    expect(aboardBunch(crowd(3), new Set([0]))).toBeNull();
  });
});

describe("a den's lettering under citizens (#978)", () => {
  const area = (bs: readonly Box[]): number =>
    bs.reduce((s, b) => s + (b[2] - b[0]) * (b[3] - b[1]), 0);
  const meets = (a: Box, b: Box): boolean =>
    a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

  it("leaves out only the pixels a figure is drawn on, keeping the letters round it", () => {
    const label: Box = [900, 500, 980, 522];
    const w = 80;
    const mask = new Uint8Array(w * 22);
    // A figure 6 px wide standing on the label, legs apart: two 2 px legs over the bottom rows,
    // and its body over the top rows. Its box (`figureOf`) is 18 px wide.
    const drawn = (x: number, y: number): boolean =>
      y < 8 ? x >= 30 && x < 36 : (x >= 30 && x < 32) || (x >= 34 && x < 36);
    for (let y = 0; y < 22; y++) for (let x = 0; x < w; x++) if (drawn(x, y)) mask[y * w + x] = 1;
    const parts = uncovered(label, mask);
    const on = (x: number, y: number): number =>
      parts.filter((p) => x >= p[0] && x < p[2] && y >= p[1] && y < p[3]).length;
    for (let y = 0; y < 22; y++)
      for (let x = 0; x < w; x++)
        expect(on(label[0] + x, label[1] + y), `${x}, ${y}`).toBe(drawn(x, y) ? 0 : 1);
    // Drawn as a handful of boxes, not one per row.
    expect(parts.length).toBe(5);
    // Of the 18 px the figure's box would cut across the label, 12 still show between the legs
    // and either side of the body.
    const box = figureOf(label[0] + 33, label[1] + 30);
    expect(area(parts)).toBe(area([label]) - 6 * 8 - 4 * 14);
    expect(area(parts)).toBeGreaterThan(area([label]) - (box[2] - box[0]) * 22);
    for (const p of parts) expect(meets(p, label)).toBe(true);
  });

  it("leaves a label no figure is drawn on whole", () => {
    expect(uncovered([10, 10, 50, 30], new Uint8Array(40 * 20))).toEqual([[10, 10, 50, 30]]);
  });

  it("reads the citizens' pass back the right way up, at any buffer ratio", () => {
    // A 2x buffer, 40 by 20 layout pixels; one citizen pixel at layout (13, 4) of a box at (10, 2).
    const box = [10, 2, 20, 8] as const;
    const kx = 2;
    const ky = 2;
    const [bx, by, rw, rh] = [20, 4, 20, 12];
    const px = new Uint8Array(rw * rh * 4);
    // Buffer pixel (27, 9) from the top: row 9 - 4 = 5 from the top of the read, so row
    // rh - 1 - 5 = 6 from its bottom.
    px[(6 * rw + (27 - bx)) * 4] = 255;
    const m = coverMask(box, px, rw, rh, bx, by, kx, ky);
    expect([...m.keys()].filter((i) => m[i] === 1)).toEqual([2 * 10 + 3]);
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
  const num = (hex: string): number => Number.parseInt(hex.slice(1), 16);
  it("draws packs at rest in their family's hide, with their red eyes, and no violet", () => {
    for (const family of ["fodder", "hunter", "brute"] as const) {
      expect(inked(HIDE.base, 1, "hide", "awake", family)).toEqual({
        rgb: num(HIDES[family][2]),
        alpha: 1,
      });
      expect(inked(HIDE.darkest, 1, "hide", "awake", family)?.rgb).toBe(num(HIDES[family][0]));
      expect(inked(RED, 1, "red", "awake", family)).toEqual({ rgb: RED, alpha: 1 });
      expect(inked(EYE, 1, "eye", "awake", family)?.rgb).toBe(EYE);
      expect(inked(OUTLINE, 1, "outline", "awake", family)?.rgb).toBe(num(HORDE_OUTLINE));
      // Nothing of the sheet's violet is left.
      for (const tone of Object.values(HIDE))
        expect(inked(tone, 1, "hide", "awake", family)?.rgb).not.toBe(tone);
    }
    expect(inked(HIDE.base, 0.4, "shadow", "awake")).toBeNull();
  });

  it("draws the horde near-black in its family's tint, red-orange eyes, no paper or wood", () => {
    for (const family of ["fodder", "hunter", "brute"] as const) {
      const hide = HORDE_HIDES[family].map(num);
      expect(inked(HIDE.base, 1, "hide", "horde", family)?.rgb).toBe(hide[2]);
      if (family === "fodder") {
        // A spider's one big eye: its pale rim goes to the hide, so only the middle is lit, and
        // that a step below the others' orange.
        expect(inked(EYE, 1, "eye", "horde", family)?.rgb).toBe(hide[4]);
        const red = inked(RED, 1, "red", "horde", family)?.rgb as number;
        expect(red >> 16).toBeGreaterThan(0xc0);
        expect(red >> 16).toBeLessThan(num(HORDE_EYES[1]) >> 16);
      } else {
        expect(inked(EYE, 1, "eye", "horde", family)?.rgb).toBe(num(HORDE_EYES[0]));
        expect(inked(RED, 1, "red", "horde", family)?.rgb).toBe(num(HORDE_EYES[1]));
      }
      expect(inked(TOOTH, 1, "tooth", "horde", family)?.rgb).not.toBe(TOOTH);
      for (const wood of Object.values(CLUB))
        expect(hide).toContain((inked(wood, 1, "club", "horde", family) as { rgb: number }).rgb);
    }
    // The three families differ in tint.
    expect(
      new Set(["fodder", "hunter", "brute"].map((f) => HORDE_HIDES[f as "fodder"][2])).size,
    ).toBe(3);
    expect(inked(SAIL, 1, "sail", "horde", "elite")?.rgb).toBe(SAIL);
    expect(inked(OUTLINE, 0.4, "shadow", "horde")).toBeNull();
  });
});

describe("the horde on the stand", () => {
  it("draws none on the transit stand past the sighting, as the deck walks off (#941)", () => {
    const grid = { w: 0, h: 0, at: [], inside: new Uint8Array(0) } as unknown as Grid;
    for (const size of [1, 2] as const) {
      const stand = { landing: transitLanding(size), plan: { grid } };
      for (let ct = SIGHTING; ct < CYCLE_TICKS; ct += 25)
        expect(hordeOn(stand, true, ct + 0.5, 14)).toEqual([]);
    }
  });

  it("draws it on a landing from the sighting on, and none before", () => {
    const landing = landingFor(1, { seed: 1, size: "small", biome: BIOMES[0], level: 5 });
    const stand = { landing, plan: { grid: gridOf(landing) } };
    expect(hordeOn(stand, false, SIGHTING - 1, 14)).toEqual([]);
    expect(hordeOn(stand, false, SIGHTING + SWEEP + ARRIVE, 14).length).toBeGreaterThan(0);
  });
});
