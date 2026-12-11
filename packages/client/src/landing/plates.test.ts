import { describe, expect, it } from "vitest";
import {
  type Box,
  BUNCH,
  BUNCH_BREAK,
  bunchGroups,
  type Deck,
  figureOf,
  HOLD,
  LIFT_PX,
  layPlates,
  lineAt,
  MOST_MOVE,
  type Named,
  OVER,
  PLATE_H,
  type Plate,
  placeAt,
  REACH,
  URGENT_HOLD,
} from "./plates.ts";

const overlaps = (a: Box, b: Box): boolean =>
  a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

function rand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** Where a plate is drawn on screen `f` of the way through the tick. */
const drawn = (p: Plate, n: Named, deck: Deck | null, f: 0 | 1): [number, number] =>
  placeAt(
    p,
    f,
    f ? [n.ex ?? n.x, n.ey ?? n.y] : [n.x, n.y],
    deck ? (f ? [deck.ex, deck.ey] : [deck.x, deck.y]) : null,
  );

describe("plates in a standing crowd (#889)", () => {
  it("moves every plate off the figures within OVER layouts, and still names most of them", () => {
    for (const seed of [1, 2, 3]) {
      const r = rand(seed);
      // Forty standing still in 520 by 260 px: figures 18 px wide, so no more than a few plates
      // fit beside their own figures and the rest go in columns or further out. 28 px plates
      // (#908) name 28 or 29 of the forty.
      const named: Named[] = Array.from({ length: 40 }, (_, id) => ({
        id,
        x: 700 + r() * 520,
        y: 400 + r() * 260,
        w: 60 + Math.floor(r() * 90),
      }));
      const heads = named.map((n) => figureOf(n.x, n.y));
      let held = new Map<number, Plate>();
      for (let tick = 0; tick < OVER + 2 * HOLD; tick++) {
        const plates = layPlates(named, heads, held);
        held = new Map(plates.map((p) => [p.id, p]));
        if (tick <= OVER) continue;
        const on = plates.filter((p) => !p.hidden);
        expect(on.length, `seed ${seed} tick ${tick}`).toBeGreaterThanOrEqual(28);
        for (const p of on) {
          const n = named[p.id] as Named;
          const b: Box = [n.x + p.dx, n.y + p.dy, n.x + p.dx + p.w, n.y + p.dy + PLATE_H];
          for (const h of heads)
            expect(overlaps(b, h), `${p.id} over a figure, seed ${seed} tick ${tick}`).toBe(false);
        }
      }
    }
  });
});

describe("the deck's column (art.md, section 11)", () => {
  // The column stands west of the city, so its plates are flush right on the anchor.
  const deckAt = (t: number): Deck => ({ x: 300 + t, y: 400, ex: 301 + t, ey: 400, side: -1 });
  const lineBox = (deck: Deck, k: number, w: number): Box => {
    const [x, y] = lineAt(deck, k, w);
    return [deck.ex + x, deck.ey + y, deck.ex + x + w, deck.ey + y + PLATE_H];
  };

  it("fills the column's lines from the top, keeping names in order as they come and go", () => {
    const aboard = (ids: number[], first: number[]): Named[] =>
      ids.map((id) => ({
        id,
        x: 700 + id * 40,
        y: 520,
        w: 80 + id,
        deck: true,
        ...(first.includes(id) ? { first: true } : {}),
      }));
    let held = new Map<number, Plate>();
    let t = 0;
    // Lays the same names for a second and a bit, so a name moving up a line gets there and may
    // move again (`deckLines` keeps a name that has just moved on its line for a second).
    const lay = (named: Named[]): Map<number, Plate> => {
      for (let k = 0; k < HOLD + 3; k++, t++) {
        const deck = deckAt(t);
        const plates = layPlates(
          named,
          named.map((n) => figureOf(n.x, n.y)),
          held,
          deck,
        );
        held = new Map(plates.map((p) => [p.id, p]));
        // No line is left empty above a name.
        const slots = plates.map((p) => p.slot as number).sort((a, b) => a - b);
        expect(slots, `at ${t}`).toEqual(plates.map((_, i) => i));
        if (k < HOLD + 2) continue;
        for (const p of plates) {
          const n = named.find((m) => m.id === p.id) as Named;
          const [x, y] = drawn(p, n, deck, 1);
          const line = lineBox(deck, p.slot as number, p.w);
          expect([x, y], `${p.id} at ${t}`).toEqual([line[0], line[1]]);
        }
      }
      return held;
    };
    let got = lay(aboard([1, 2, 3], [3]));
    expect([3, 1, 2].map((id) => got.get(id)?.slot)).toEqual([0, 1, 2]);
    // The called one has its own leader to its head; the rest share the column's one leader.
    expect(got.get(3)?.leader).not.toBeNull();
    expect(got.get(1)?.leader).toBeNull();
    // 1 leaves: 2 moves up into its line.
    got = lay(aboard([2, 3], [3]));
    expect([3, 2].map((id) => got.get(id)?.slot)).toEqual([0, 1]);
    // A new called name joins the called block on top, in the order with the shorter leaders,
    // and the uncalled keep their order under it, a new one after those already there.
    got = lay(aboard([2, 3, 4, 5], [3, 5]));
    expect([5, 3, 2, 4].map((id) => got.get(id)?.slot)).toEqual([0, 1, 2, 3]);
  });

  it("never sets a name on a line another is still leaving", () => {
    // Six in the column; then the top two leave and two new names come, as at a turn of those
    // aboard. The four left glide up two lines, a line a tick, and the new names wait, not
    // drawn, until the lines under them are clear.
    const aboard = (ids: number[]): Named[] =>
      ids.map((id) => ({ id, x: 700 + id * 30, y: 520, w: 90 + id, deck: true }));
    let held = new Map<number, Plate>();
    for (let t = 0; t < 12; t++) {
      const named = aboard(t < 4 ? [1, 2, 3, 4, 5, 6] : [3, 4, 5, 6, 7, 8]);
      const deck = deckAt(t);
      const plates = layPlates(
        named,
        named.map((n) => figureOf(n.x, n.y)),
        held,
        deck,
      );
      held = new Map(plates.map((p) => [p.id, p]));
      // No two names drawn cover each other at the start of the tick or at its end.
      const shown = plates.filter((p) => !p.hidden);
      for (const f of [0, 1] as const) {
        const boxes = shown.map((p): Box => {
          const [x, y] = drawn(p, named.find((m) => m.id === p.id) as Named, deck, f);
          return [x, y, x + p.w, y + PLATE_H];
        });
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++)
            expect(overlaps(boxes[i] as Box, boxes[j] as Box), `at ${t}, f ${f}`).toBe(false);
      }
      if (t === 4) {
        expect(plates.filter((p) => p.lifted).map((p) => p.id)).toEqual([]);
        expect(plates.filter((p) => p.hidden).map((p) => p.id)).toEqual([7, 8]);
      }
      if (t === 11) expect(shown.map((p) => p.slot).sort()).toEqual([0, 1, 2, 3, 4, 5]);
    }
  });

  /**
   * One citizen standing at `x`: beside its figure for 3 ticks, in the column for 40, then out
   * again for 40, while the anchor drifts a pixel a tick as a camera pan moves it. Checks every
   * tick that the plate is drawn on from where it was, or lifted from there, and steps at most
   * MOST_MOVE; returns what it did each tick.
   */
  const trip = (x: number, y: number): string[] => {
    const n0: Named = { id: 7, x, y, w: 120 };
    let held = new Map<number, Plate>();
    let last: [number, number] | null = null;
    const states: string[] = [];
    for (let t = 0; t < 83; t++) {
      const deck = deckAt(t);
      const n: Named = t >= 3 && t < 43 ? { ...n0, deck: true } : n0;
      const plates = layPlates([n], [figureOf(n.x, n.y)], held, deck);
      const p = plates[0] as Plate;
      expect(p.hidden, `at ${t}`).toBeUndefined();
      const start = drawn(p, n, deck, 0);
      const end = drawn(p, n, deck, 1);
      if (last && p.lifted) {
        // Lifted: fading out where it was as the last tick ended, more than LIFT_PX away.
        const base = p.lifted[2] ? [deck.x, deck.y] : [n.x, n.y];
        const from = [(base[0] as number) + p.lifted[0], (base[1] as number) + p.lifted[1]];
        expect(
          Math.hypot((from[0] as number) - last[0], (from[1] as number) - last[1]),
        ).toBeLessThan(1e-6);
        expect(Math.hypot(start[0] - last[0], start[1] - last[1]), `at ${t}`).toBeGreaterThan(
          LIFT_PX,
        );
      } else if (last)
        expect(Math.hypot(start[0] - last[0], start[1] - last[1]), `at ${t}`).toBeLessThan(1e-6);
      // Its step against the frame it moves in: the anchor's in the column, its owner's out of it.
      const [ax, ay] = p.anchored ? [deck.ex - deck.x, deck.ey - deck.y] : [0, 0];
      expect(
        Math.hypot(end[0] - start[0] - ax, end[1] - start[1] - ay),
        `at ${t}`,
      ).toBeLessThanOrEqual(MOST_MOVE + 1e-9);
      states.push(
        p.lifted ? "lifted" : !p.gliding ? (p.anchored ? "line" : "beside") : n.deck ? "in" : "out",
      );
      last = end;
      held = new Map([[p.id, p]]);
    }
    // Back beside its figure, it needs no leader.
    expect(held.get(7)?.leader).toBeNull();
    return states;
  };

  it("glides a plate between its figure and its line when the trip is LIFT_PX or less", () => {
    // Standing just west of the column's first line.
    const states = trip(150, 470);
    expect(states[2]).toBe("beside");
    expect(states.slice(3, 43)).toContain("in");
    expect(states[42]).toBe("line");
    expect(states.slice(43)).toContain("out");
    expect(states[82]).toBe("beside");
    expect(states).not.toContain("lifted");
  });

  it("lifts a plate between its figure and its line when the trip is longer", () => {
    // Standing 600 px east of the column: set on its line at once, and back beside its figure.
    const states = trip(900, 520);
    expect(states.slice(0, 3)).toEqual(["beside", "beside", "beside"]);
    expect(states[3]).toBe("lifted");
    expect(states.slice(4, 43).every((s) => s === "line")).toBe(true);
    expect(states[43]).toBe("lifted");
    expect(states.slice(44).every((s) => s === "beside")).toBe(true);
  });

  it("keeps every other plate off the column's lines", () => {
    // Five aboard in the column, and twelve standing round where it stands, whose plates would
    // otherwise take the spots its lines are on.
    const r = rand(5);
    const crowd: Named[] = Array.from({ length: 12 }, (_, i) => ({
      id: 100 + i,
      x: 160 + r() * 200,
      y: 380 + r() * 160,
      w: 70 + Math.floor(r() * 60),
    }));
    const aboard: Named[] = [1, 2, 3, 4, 5].map((id) => ({
      id,
      x: 700 + id * 30,
      y: 520,
      w: 90,
      deck: true,
    }));
    let held = new Map<number, Plate>();
    for (let t = 0; t < 20; t++) {
      const deck = deckAt(t);
      const named = [...aboard, ...crowd];
      const plates = layPlates(
        named,
        named.map((n) => figureOf(n.x, n.y)),
        held,
        deck,
      );
      held = new Map(plates.map((p) => [p.id, p]));
      const lines = plates
        .filter((p) => p.anchored)
        .map((p) => lineBox(deck, p.slot as number, p.w));
      expect(lines).toHaveLength(5);
      for (const p of plates) {
        if (p.hidden || p.anchored) continue;
        const n = named.find((m) => m.id === p.id) as Named;
        const [x, y] = drawn(p, n, deck, 1);
        const b: Box = [x, y, x + p.w, y + PLATE_H];
        for (const l of lines) expect(overlaps(b, l), `${p.id} on a line at ${t}`).toBe(false);
      }
    }
  });
});

describe("a tag that needs help (#938)", () => {
  it("is laid next after the called, so in a crowd it is not the one left out", () => {
    // Bunches are named in columns (#978), so most crowds leave no one out; those are passed
    // over. Of 24 crowds, 11 leave someone out, 23 citizens in all who would find room alone.
    let crowded = 0;
    let rooms = 0;
    let stills = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const r = rand(seed);
      const named: Named[] = Array.from({ length: 40 }, (_, id) => ({
        id,
        x: 700 + r() * 520,
        y: 400 + r() * 260,
        w: 60 + Math.floor(r() * 90),
      }));
      const heads = named.map((n) => figureOf(n.x, n.y));
      // The crowd's first layout, with one or none of them needing help.
      const hidden = (marked: number | null): Set<number> => {
        const list = named.map((n) => (n.id === marked ? { ...n, urgent: true as const } : n));
        return new Set(
          layPlates(list, heads, new Map())
            .filter((p) => p.hidden)
            .map((p) => p.id),
        );
      };
      const out = hidden(null);
      if (out.size === 0) continue;
      crowded++;
      // Of those left out that would find room with no one else named, marking one alone gets it
      // a spot nearly every time over these seeds, against none without the mark: 19 of 23.
      const room = [...out].filter(
        (id) => !layPlates([named[id] as Named], heads, new Map())[0]?.hidden,
      );
      rooms += room.length;
      stills += room.filter((id) => hidden(id).has(id)).length;
    }
    expect(crowded).toBeGreaterThanOrEqual(8);
    expect(stills * 5, `${stills} of ${rooms}`).toBeLessThanOrEqual(rooms);
  });

  it("is tried again URGENT_HOLD layouts after it was dropped, where another waits HOLD layouts", () => {
    const named: Named[] = [
      { id: 0, x: 900, y: 500, w: 120 },
      { id: 1, x: 905, y: 502, w: 120, urgent: true },
      { id: 2, x: 910, y: 504, w: 120 },
    ];
    const heads = named.map((n) => figureOf(n.x, n.y));
    const left = (p: Named, since: number): Plate => ({
      id: p.id,
      dx: 0,
      dy: 0,
      w: p.w,
      leader: null,
      goal: { id: p.id, dx: 0, dy: 0, w: p.w, leader: null },
      since,
      gliding: false,
      hidden: true,
      fx: p.x,
      fy: p.y,
      tx: p.x,
      ty: p.y,
    });
    // Both were shown and then left out `since` layouts ago (0 is the last layout).
    const lay = (since: number): Plate[] =>
      layPlates(
        named,
        heads,
        new Map([
          [1, left(named[1] as Named, since)],
          [2, left(named[2] as Named, since)],
        ]),
      );
    // Not straight back, so a plate that finds room every other layout doesn't blink.
    for (let since = 0; since + 1 < URGENT_HOLD; since++)
      expect(lay(since).find((p) => p.id === 1)?.hidden, `since ${since}`).toBe(true);
    const plates = lay(URGENT_HOLD - 1);
    expect(plates.find((p) => p.id === 1)?.hidden).toBeUndefined();
    expect(plates.find((p) => p.id === 2)?.hidden).toBe(true);
    expect(URGENT_HOLD).toBeLessThan(HOLD);
  });
});

describe("the frame plates are laid in (#977)", () => {
  const boxOf = (p: Plate, n: Named): Box => [
    n.x + p.dx,
    n.y + p.dy,
    n.x + p.dx + p.w,
    n.y + p.dy + PLATE_H,
  ];

  it("names a citizen right of x 1920 in a 2560-wide frame", () => {
    const n: Named = { id: 0, x: 2300, y: 500, w: 90 };
    const [p] = layPlates([n], [figureOf(n.x, n.y)], new Map(), null, [], [2560, 1080]);
    expect(p?.hidden).toBeUndefined();
    const b = boxOf(p as Plate, n);
    expect(b[0]).toBeGreaterThanOrEqual(0);
    expect(b[2]).toBeLessThanOrEqual(2560);
  });

  it("places no plate below the bottom edge of a 950-high frame", () => {
    // Everything above the citizen's feet is wall, so the only spots left are below them.
    const n: Named = { id: 0, x: 960, y: 930, w: 90 };
    const wall: Box = [0, 0, 1920, 935];
    const heads = [figureOf(n.x, n.y), wall];
    const [p] = layPlates([n], heads, new Map(), null, [wall], [1920, 950]);
    if (!p?.hidden) expect(boxOf(p as Plate, n)[3]).toBeLessThanOrEqual(950);
  });
});

describe("a bunch at a den (#978, art.md section 11)", () => {
  // Three standing within a few px of each other at a den's mouth, with the den's lettering
  // under them and a brute behind on their left, as at the sighting on the first landing.
  const named: Named[] = [
    { id: 0, x: 960, y: 520, w: 150 },
    { id: 1, x: 966, y: 524, w: 110 },
    { id: 2, x: 955, y: 528, w: 120 },
  ];
  const den: Box = [925, 532, 1005, 554];
  const brute: Box = [880, 410, 950, 470];
  const heads = [...named.map((n) => figureOf(n.x, n.y)), den, brute];
  const box = (p: Plate, n: Named): Box => [
    n.x + p.dx,
    n.y + p.dy,
    n.x + p.dx + p.w,
    n.y + p.dy + PLATE_H,
  ];

  it("names them in one column 12 px from their outline, with one leader to their middle", () => {
    const plates = layPlates(named, heads, new Map(), null, [den]);
    expect(plates.filter((p) => !p.hidden)).toHaveLength(3);
    const leaders = plates.filter((p) => p.leader);
    expect(leaders).toHaveLength(1);
    const [ax, ay, bx, by] = (leaders[0] as Plate).leader as readonly number[];
    expect(
      Math.hypot((bx as number) - (ax as number), (by as number) - (ay as number)),
    ).toBeLessThan(REACH);
    const boxes = plates.map((p) => box(p, named[p.id] as Named));
    // Flush on the edge toward them, right of their outline by 12 px, in the order they stand.
    const right = Math.max(...named.map((n) => figureOf(n.x, n.y)[2]));
    for (const b of boxes) expect(b[0]).toBeCloseTo(right + 12, 6);
    const order = [...plates].sort(
      (a, b) => a.dy + (named[a.id] as Named).y - (b.dy + (named[b.id] as Named).y),
    );
    expect(order.map((p) => p.id)).toEqual([0, 1, 2]);
    for (const b of boxes) for (const h of heads) expect(overlaps(b, h)).toBe(false);
  });

  const at = (ns: Named[]) => [...ns.map((n) => figureOf(n.x, n.y)), den, brute];
  const inColumn = (ns: Named[], held: Map<number, Plate>): [boolean, Map<number, Plate>] => {
    const plates = layPlates(ns, at(ns), held, null, [den]);
    return [
      !!plates.find((p) => p.id === 2)?.goal.col?.bunch,
      new Map(plates.map((p) => [p.id, p])),
    ];
  };

  it("keeps one who steps off in the column until it is BUNCH_BREAK away", () => {
    let held = new Map(layPlates(named, heads, new Map(), null, [den]).map((p) => [p.id, p]));
    // Past BUNCH, short of BUNCH_BREAK: still in the bunch, however long it stands there.
    const stepped = named.map((n) => (n.id === 2 ? { ...n, x: n.x - 75 } : n));
    expect(bunchGroups(stepped).length).toBe(2);
    for (let t = 0; t < 2 * HOLD; t++) {
      const [kept, next] = inColumn(stepped, held);
      expect(kept, `layout ${t}`).toBe(true);
      held = next;
    }
    // Past BUNCH_BREAK, once the column has held a second, it goes back beside its figure.
    const gone = named.map((n) => (n.id === 2 ? { ...n, x: n.x - 120 } : n));
    expect(inColumn(gone, held)[0]).toBe(false);
  });

  it("changes who is in the column at most once a second", () => {
    let held = new Map(layPlates(named, heads, new Map(), null, [den]).map((p) => [p.id, p]));
    // Walked well off straight after the column formed: it stays in it until the column has
    // held its names for HOLD layouts, then leaves.
    const gone = named.map((n) => (n.id === 2 ? { ...n, x: n.x - 120 } : n));
    const kept: boolean[] = [];
    for (let t = 0; t < 2 * HOLD; t++) {
      const [k, next] = inColumn(gone, held);
      kept.push(k);
      held = next;
    }
    expect(kept.indexOf(false)).toBe(HOLD - 1);
    expect(kept.slice(HOLD - 1).every((k) => !k)).toBe(true);
  });

  it("forms at BUNCH px, and a pair already in one stays linked out to BUNCH_BREAK", () => {
    const pair = (d: number): Named[] => [
      { id: 0, x: 500, y: 500, w: 100 },
      { id: 1, x: 500 + d, y: 500, w: 100 },
    ];
    expect(bunchGroups(pair(BUNCH))).toHaveLength(1);
    expect(bunchGroups(pair(BUNCH + 1))).toHaveLength(2);
    const prev = new Map([
      [0, "0,1"],
      [1, "0,1"],
    ]);
    expect(bunchGroups(pair(BUNCH_BREAK), prev)).toHaveLength(1);
    expect(bunchGroups(pair(BUNCH_BREAK + 1), prev)).toHaveLength(2);
  });
});
