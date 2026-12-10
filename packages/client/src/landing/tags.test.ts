// Name tags in the citizens' colours, uncrossed leaders in the deck's column, and the column
// kept off monsters (#908).

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DYE_TONES, lookOf } from "../citizen/look.ts";
import { callsAfter, paintPlate } from "./live.ts";
import {
  columnBoxes,
  type Deck,
  deckLeader,
  deckLines,
  figureOf,
  HOLD,
  layPlates,
  MONSTER_CLEAR,
  MOST_CALLED,
  monsterCover,
  type Named,
  type Plate,
  plateLayout,
  rimLeader,
  type Segment,
  segmentsCross,
} from "./plates.ts";

const CROWD = readFileSync(
  new URL("../../../../content/chat/crowd-15.txt", import.meta.url),
  "utf8",
)
  .split("\n")
  .filter((l) => l.startsWith("names "))
  .flatMap((l) => l.slice(6).trim().split(/\s+/));

function rand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** A 2D context that records each rectangle filled and the colour it was filled in. */
function recorder() {
  const rects: { fill: string; x: number; y: number; w: number; h: number }[] = [];
  let fill = "";
  const g = {
    font: "",
    globalAlpha: 1,
    textBaseline: "",
    get fillStyle() {
      return fill;
    },
    set fillStyle(v: string) {
      fill = v;
    },
    measureText: (s: string) => ({ width: s.length * 10 }),
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    fill() {},
    save() {},
    restore() {},
    clip() {},
    fillText() {},
    fillRect: (x: number, y: number, w: number, h: number) => rects.push({ fill, x, y, w, h }),
  };
  return { g: g as unknown as CanvasRenderingContext2D, rects };
}

describe("a name tag's dye tab (#908)", () => {
  it("carries its owner's first dye over two thirds and the second under it, at the near end", () => {
    expect(CROWD).toHaveLength(15);
    for (const name of CROWD) {
      const look = lookOf(name);
      const first = DYE_TONES[look.first][1];
      const second = DYE_TONES[look.second][1];
      for (const called of [false, true])
        for (const left of [true, false]) {
          const { g, rects } = recorder();
          const { w, h } = paintPlate(g, name, called, left);
          const lay = plateLayout(name.length * 10, called, left);
          expect(w, name).toBe(lay.w);
          const e = called ? 4 : 2;
          const a = rects.filter((r) => r.fill === first);
          const b = rects.filter((r) => r.fill === second);
          expect(a, `${name} first`).toHaveLength(1);
          expect(b, `${name} second`).toHaveLength(1);
          const [top, low] = [a[0], b[0]] as [(typeof rects)[0], (typeof rects)[0]];
          // Full inner height between them, the first over the second, two thirds to one.
          expect(top.y).toBe(e);
          expect(low.y).toBe(top.y + top.h);
          expect(top.h + low.h).toBe(h - 2 * e);
          expect(top.h).toBe(Math.round(((h - 2 * e) * 2) / 3));
          expect(top.w).toBe(called ? 14 : 10);
          expect(low.x).toBe(top.x);
          if (left) expect(top.x, `${name} on the left`).toBe(e);
          else expect(top.x + top.w, `${name} on the right`).toBe(w - e);
        }
    }
  });

  it("is 20 px lettering on a 28 px plate, and 24 px on 32 called, the same width at either end", () => {
    for (const name of CROWD) {
      const { g } = recorder();
      expect(paintPlate(g, name, false, true).h).toBe(28);
      expect(g.font).toContain("20px");
      expect(paintPlate(g, name, true, false).h).toBe(32);
      expect(g.font).toContain("24px");
    }
    expect(plateLayout(100, false, true).w).toBe(136);
    expect(plateLayout(100, false, false).w).toBe(136);
    expect(plateLayout(100, true, true).w).toBe(144);
  });
});

describe("the called names' order in the deck's column (#908)", () => {
  const LONG = process.env.IDLIN_LONG === "1";
  /** The leaders as `deckLines` orders them, the rim's leader included. */
  const leadersOf = (order: Named[], deck: Deck): { called: Segment[]; rim: Segment | null } => {
    const called = order.flatMap((n, k) => (n.first ? [deckLeader(deck, k, n)] : []));
    const plainAt = order.map((n, k) => (n.first ? -1 : k)).filter((k) => k >= 0);
    const rim = rimLeader(deck, plainAt[0] ?? 0, plainAt.length);
    return { called, rim };
  };
  const crossings = (l: { called: Segment[]; rim: Segment | null }): number => {
    let c = 0;
    for (let i = 0; i < l.called.length; i++) {
      for (let j = i + 1; j < l.called.length; j++)
        if (segmentsCross(l.called[i] as Segment, l.called[j] as Segment)) c++;
      if (l.rim && segmentsCross(l.rim, l.called[i] as Segment)) c++;
    }
    return c;
  };

  it("crosses no two called leaders, and the rim's leader as few as the other block would", () => {
    const r = rand(908);
    for (let trial = 0; trial < (LONG ? 4000 : 400); trial++) {
      const side: 1 | -1 = r() < 0.5 ? 1 : -1;
      const deck: Deck = { x: 960, y: 200 + r() * 200, ex: 960, ey: 0, side, rim: [0, 0] };
      // Heads on the deck, on the city's side of the column, and the rim between them.
      const head = (): [number, number] => [960 - side * (40 + r() * 500), 300 + r() * 400];
      const [rx, ry] = head();
      const withRim = { ...deck, rim: [rx, ry] as const, ey: deck.y };
      const nc = 1 + Math.floor(r() * MOST_CALLED);
      const np = Math.floor(r() * 7);
      const named: Named[] = Array.from({ length: nc + np }, (_, id) => {
        const [x, y] = head();
        return { id, x, y: y + 34, w: 100, deck: true, ...(id < nc ? { first: true } : {}) };
      });
      const order = deckLines(named, new Map(), withRim);
      expect(order.map((n) => n.id).sort((a, b) => a - b)).toEqual(named.map((n) => n.id));
      const got = leadersOf(order, withRim);
      for (let i = 0; i < got.called.length; i++)
        for (let j = i + 1; j < got.called.length; j++)
          expect(
            segmentsCross(got.called[i] as Segment, got.called[j] as Segment),
            `trial ${trial}`,
          ).toBe(false);
      // The called stand in one block, on top or under the uncalled, whose order is kept.
      const firsts = order.map((n) => !!n.first);
      const top = firsts[0] as boolean;
      const flips = firsts.filter((f, k) => k > 0 && f !== firsts[k - 1]).length;
      expect(flips, `trial ${trial}`).toBeLessThanOrEqual(1);
      expect(order.filter((n) => !n.first).map((n) => n.id)).toEqual(
        named.filter((n) => !n.first).map((n) => n.id),
      );
      // The other block, in its order with the shortest leaders, does no better against the rim.
      if (np === 0) continue;
      const plain = order.filter((n) => !n.first);
      const perms = (xs: Named[]): Named[][] =>
        xs.length <= 1
          ? [xs]
          : xs.flatMap((x, i) =>
              perms([...xs.slice(0, i), ...xs.slice(i + 1)]).map((rest) => [x, ...rest]),
            );
      let shortest = { len: Number.POSITIVE_INFINITY, cross: 0 };
      for (const p of perms(order.filter((n) => n.first))) {
        const l = leadersOf(top ? [...plain, ...p] : [...p, ...plain], withRim);
        const len = l.called.reduce((s, q) => s + Math.hypot(q[2] - q[0], q[3] - q[1]), 0);
        if (len < shortest.len) shortest = { len, cross: crossings(l) };
      }
      expect(crossings(got), `trial ${trial}`).toBeLessThanOrEqual(shortest.cross);
    }
  });

  it("keeps the order on screen while the heads walk, until a called name joins or leaves", () => {
    const deck: Deck = { x: 400, y: 300, ex: 400, ey: 300, side: 1, rim: [300, 420] };
    const at = (id: number, x: number, y: number, first = true): Named => ({
      id,
      x,
      y,
      w: 90,
      deck: true,
      ...(first ? { first: true } : {}),
    });
    // Last tick's column: each called plate `ordered` layouts since its place among the called
    // last changed (a number, or one per id), every plate `since` layouts since it last moved and
    // `still` since it was last lifted.
    const held = (
      order: Named[],
      ordered: number | ((id: number) => number) = 20,
      since = 0,
      still = HOLD,
    ): Map<number, Plate> =>
      new Map(
        order.map((n, k) => {
          const rank = order.filter((m) => m.first).indexOf(n);
          const goal = {
            id: n.id,
            dx: 0,
            dy: 0,
            w: n.w,
            leader: n.first ? ([0, 0, 0, 0] as const) : null,
            slot: k,
          };
          return [
            n.id,
            {
              ...goal,
              goal,
              since,
              still,
              gliding: false,
              anchored: true,
              fx: n.x,
              fy: n.y,
              tx: n.x,
              ty: n.y,
              ...(n.first
                ? { order: [rank, typeof ordered === "number" ? ordered : ordered(n.id)] as const }
                : {}),
            } as Plate,
          ];
        }),
      );
    // Two called, the upper head on the upper line: no crossing.
    const a = [at(1, 200, 340), at(2, 200, 420), at(3, 150, 500, false)];
    const first = deckLines(a, new Map(), deck);
    expect(first.map((n) => n.id)).toEqual([1, 2, 3]);
    // The heads swap height: the held order now crosses, but it was set within a second, so it
    // holds; once it has held for a second it is ordered again, unless a plate was lifted within
    // the last second.
    const b = [at(1, 200, 420), at(2, 200, 340), at(3, 150, 500, false)];
    expect(deckLines(b, held(first, 3, 20), deck).map((n) => n.id)).toEqual([1, 2, 3]);
    expect(deckLines(b, held(first, 20, 20), deck).map((n) => n.id)).toEqual([2, 1, 3]);
    expect(deckLines(b, held(first, 20, 20, HOLD - 1), deck).map((n) => n.id)).toEqual([1, 2, 3]);
    // Three called, the top two crossing. Within the second of the third's last change, the two
    // that have held their places for a second swap; one between them that hasn't holds them.
    const d = [at(1, 200, 420), at(2, 200, 340), at(4, 236, 520), at(3, 150, 560, false)];
    const d0 = [d[0], d[1], d[2], d[3]] as Named[];
    const ripeTwo = (id: number) => (id === 4 ? 3 : 20);
    expect(deckLines(d, held(d0, ripeTwo, 20), deck).map((n) => n.id)).toEqual([2, 1, 4, 3]);
    const d1 = [d[0], d[2], d[1], d[3]] as Named[];
    expect(deckLines(d, held(d1, ripeTwo, 20), deck).map((n) => n.id)).toEqual([1, 4, 2, 3]);
    // Within the second, but the column has moved to a new place since (its plates' offsets are
    // off their lines): redone at once.
    const moved = new Map(
      [...held(first, 3, 20)].map(([id, p]) => {
        const y = (p.slot as number) * 32 + 64;
        return [id, { ...p, draw: [0, y, 0, y] as const }];
      }),
    );
    expect(deckLines(b, moved, deck).map((n) => n.id)).toEqual([2, 1, 3]);
    // Called under the uncalled, and the uncalled all change at a turn: within the second the
    // called stay under; after it the block is worked out against the new rim leader.
    const under = [at(3, 150, 500, false), at(1, 200, 340), at(2, 200, 420)];
    const turned = [at(1, 200, 340), at(2, 200, 420), at(5, 150, 520, false)];
    expect(deckLines(turned, held(under, 3, 20), deck).map((n) => n.id)).toEqual([5, 1, 2]);
    const kept = deckLines(turned, held(under, 20, 20), deck);
    expect(kept.map((n) => n.id)).toEqual(deckLines(turned, new Map(), deck).map((n) => n.id));
    // While it doesn't cross, it holds however the heads walk.
    const b2 = [at(1, 200, 360), at(2, 200, 380), at(3, 150, 500, false)];
    expect(deckLines(b2, held(first), deck).map((n) => n.id)).toEqual([1, 2, 3]);
    const uncrossed = (got: Named[]) => {
      const l = got.flatMap((n, k) => (n.first ? [deckLeader(deck, k, n)] : []));
      for (let i = 0; i < l.length; i++)
        for (let j = i + 1; j < l.length; j++)
          expect(segmentsCross(l[i] as Segment, l[j] as Segment)).toBe(false);
    };
    // A third called joins within the second: the two keep their order, and it takes the place
    // among them that crosses least, here between them.
    const c = [...a.slice(0, 2), at(4, 230, 380), a[2] as Named];
    const joined = deckLines(c, held(first, 3, 20), deck);
    expect(joined.map((n) => n.id)).toEqual([1, 4, 2, 3]);
    uncrossed(joined);
    // Once the second is up, a join is worked out afresh, the held order crossing or not.
    const c2 = [...b, at(4, 230, 360)];
    const fresh = deckLines(c2, held(first, 20, 20), deck);
    expect(fresh.filter((n) => n.first)).toHaveLength(3);
    uncrossed(fresh);
  });
});

describe("the deck's column moves no name twice in a second (#908)", () => {
  it("changes no called name's place among the called, and lifts no name, twice in a second", () => {
    const deck: Deck = { x: 400, y: 300, ex: 400, ey: 300, side: 1, rim: [330, 420] };
    for (let seed = 1; seed <= 3; seed++) {
      let s = seed * 9973;
      const rnd = (): number => {
        s = (s * 16807) % 2147483647;
        return s / 2147483647;
      };
      const heads = new Map<number, [number, number]>();
      const place = (id: number) => heads.set(id, [150 + rnd() * 200, 250 + rnd() * 200]);
      let called = [1, 2, 3, 4, 5, 6];
      let plain = [7, 8, 9, 10, 11, 12, 13, 14];
      for (const id of [...called, ...plain]) place(id);
      let next = 15;
      let held = new Map<number, Plate>();
      const turned = new Map<number, number>();
      const lifted = new Map<number, number>();
      const calledAt = new Map<number, number>();
      let early = 0;
      let lifts = 0;
      let turns = 0;
      for (let t = 0; t < 600; t++) {
        // Every head walks 8 px a tick, kept on the deck.
        for (const [id, [x, y]] of heads) {
          const a = rnd() * 2 * Math.PI;
          heads.set(id, [
            Math.min(350, Math.max(150, x + 8 * Math.cos(a))),
            Math.min(450, Math.max(250, y + 8 * Math.sin(a))),
          ]);
        }
        // A new uncalled name every tick, the one longest in the column going.
        const gone = plain.shift() as number;
        heads.delete(gone);
        place(next);
        plain.push(next++);
        // Every 7 ticks a call ends and an uncalled name is called.
        if (t % 7 === 3) {
          const k = Math.floor(rnd() * called.length);
          const j = Math.floor(rnd() * plain.length);
          const end = called[k] as number;
          const begun = plain[j] as number;
          called = [...called.slice(0, k), ...called.slice(k + 1), begun];
          plain = [...plain.slice(0, j), ...plain.slice(j + 1), end];
          calledAt.set(end, t);
          calledAt.set(begun, t);
        }
        const named: Named[] = [...called, ...plain].map((id) => {
          const [x, y] = heads.get(id) as [number, number];
          const first = called.includes(id);
          return { id, x, y, w: first ? 110 : 90, deck: true, ...(first ? { first: true } : {}) };
        });
        const plates = layPlates(
          named,
          named.map((n) => figureOf(n.x, n.y)),
          held,
          deck,
        );
        // The called in the column last tick and now, those in both: one whose place among the
        // others changed has turned.
        const wasCalled = [...held.values()].filter(
          (p) => p.leader && p.slot !== undefined && !p.hidden,
        );
        const nowSlot = new Map(plates.map((p) => [p.id, p.slot]));
        const both = wasCalled.filter(
          (p) => called.includes(p.id) && nowSlot.get(p.id) !== undefined,
        );
        for (const p of both) {
          const k = nowSlot.get(p.id) as number;
          const moved = both.some(
            (q) =>
              q !== p &&
              (q.slot as number) < (p.slot as number) !== (nowSlot.get(q.id) as number) < k,
          );
          if (!moved) continue;
          turns++;
          const last = turned.get(p.id);
          if (last !== undefined && t - last < HOLD) early++;
          turned.set(p.id, t);
        }
        // A name lifted twice in a second, unless its call began or ended in between.
        for (const p of plates) {
          if (!p.lifted || p.slot === undefined) continue;
          lifts++;
          const last = lifted.get(p.id);
          const call = calledAt.get(p.id) ?? -1;
          if (last !== undefined && t - last < HOLD && call <= last) early++;
          lifted.set(p.id, t);
        }
        held = new Map(plates.map((p) => [p.id, p]));
      }
      expect(turns, `seed ${seed}`).toBeGreaterThan(20);
      expect(lifts, `seed ${seed}`).toBeGreaterThan(100);
      expect(early, `seed ${seed}`).toBe(0);
    }
  });
});

describe("the deck's column keeps off monsters (#908)", () => {
  it("counts a place covered when a monster's box meets a plate grown by MONSTER_CLEAR, its shadow in", () => {
    // East of the city: flush left on the anchor. The plate is 80 by 28 at (100, 100), its
    // shadow out to (183, 130), and MONSTER_CLEAR round that.
    const east = columnBoxes(100, 100, 1, [80, 60]);
    expect(east[0]).toEqual([100 - MONSTER_CLEAR, 94, 183 + MONSTER_CLEAR, 130 + MONSTER_CLEAR]);
    expect(monsterCover(east, [[188, 120, 200, 140]])).toBeGreaterThan(0);
    expect(monsterCover(east, [[189, 120, 200, 140]])).toBe(0);
    // Under the second line, which is 60 wide: clear past its own end, not the first plate's.
    expect(monsterCover(east, [[170, 150, 190, 160]])).toBe(0);
    expect(monsterCover(east, [[160, 150, 190, 160]])).toBeGreaterThan(0);
    // West of the city: flush right on the anchor.
    const west = columnBoxes(500, 100, -1, [80]);
    expect(west[0]).toEqual([420 - MONSTER_CLEAR, 94, 503 + MONSTER_CLEAR, 130 + MONSTER_CLEAR]);
    expect(monsterCover(west, [[400, 100, 413, 120]])).toBe(0);
    expect(monsterCover(west, [[400, 100, 415, 120]])).toBe(20 * 1);
  });
});

describe("called citizens (#908)", () => {
  it("calls at most six at once, and a seventh waits for one of them to end", () => {
    const queue: number[] = [];
    let calls = callsAfter(new Map(), queue, [1, 2, 3, 4, 5, 6, 7], 100);
    expect([...calls.keys()]).toEqual([1, 2, 3, 4, 5, 6]);
    expect(queue).toEqual([7]);
    // A repeat of a standing call starts it again; another new one waits behind 7.
    calls = callsAfter(calls, queue, [3, 8], 130);
    expect(calls.get(3)).toBe(130);
    expect(queue).toEqual([7, 8]);
    // Six seconds on, the five from tick 100 end: 7 and 8 start.
    calls = callsAfter(calls, queue, [], 160);
    expect([...calls.keys()].sort((a, b) => a - b)).toEqual([3, 7, 8]);
    expect(calls.get(7)).toBe(160);
    expect(queue).toEqual([]);
  });

  it("neither starts nor ends a call on a name just lifted, and holds an end at most HOLD", () => {
    const queue: number[] = [];
    const lifted = new Set([2, 3]);
    const hold = (id: number) => lifted.has(id);
    // 3's call waits at the head of the queue while its name is held; 1 starts.
    let calls = callsAfter(new Map([[2, 100]]), queue, [1, 3], 120, hold);
    expect([...calls.keys()].sort()).toEqual([1, 2]);
    expect(queue).toEqual([3]);
    // 2's call is due to end at 160 but stands while its name is held, and 3 still waits.
    calls = callsAfter(calls, queue, [], 160, hold);
    expect([...calls.keys()].sort()).toEqual([1, 2]);
    expect(queue).toEqual([3]);
    // Past HOLD more, the end comes anyway.
    calls = callsAfter(calls, queue, [], 160 + HOLD, hold);
    expect([...calls.keys()]).toEqual([1]);
    // Released, 3 starts.
    lifted.clear();
    calls = callsAfter(calls, queue, [], 161 + HOLD, hold);
    expect([...calls.keys()].sort()).toEqual([1, 3]);
    expect(calls.get(3)).toBe(161 + HOLD);
    expect(queue).toEqual([]);
  });
});
