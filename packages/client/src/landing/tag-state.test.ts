// What a name tag says about its citizen (#938): the state table, the gauge, the holds, and the
// plate's width with the gauge, a cap and a called tag's counts.

import { readFileSync } from "node:fs";
import { Chat, parseCrowd } from "@idlin/chat";
import {
  ADVENTURER,
  AID_TICKS,
  createCity,
  LINE_SCALE,
  liftEta,
  SELF_UP,
  step,
  WINCH_REST,
  WINCH_WAIT,
} from "@idlin/sim";
import { describe, expect, it } from "vitest";
import { shippedPrograms } from "../../../sim/src/testing.ts";
import { INK } from "../citizen/look.ts";
import { PLATE, paintPlate, QUIET_INK } from "./live.ts";
import { PLATE_EDGE_W, type Plate, plateLayout, resize } from "./plates.ts";
import {
  aidsOf,
  CAP_HOLD,
  CAP_OF,
  CAP_W,
  FRESH_TAG,
  factsOf,
  GAUGE_W,
  gaugePx,
  LOW_HOLD,
  RED_BROWN,
  RISK_CLEAR,
  stepTag,
  TAG_STATES,
  type TagFacts,
  type TagMem,
  type TagShown,
  tagRow,
} from "./tag-state.ts";

/** A citizen up, at full life, ashore with no lift-off in sight. */
const up = (over: Partial<TagFacts> = {}): TagFacts => ({
  tick: 1000,
  hp: 300,
  life: 300,
  selfUp: false,
  resting: false,
  wait: 0,
  away: false,
  safe: false,
  spare: null,
  ...over,
});

describe("the state table (#938)", () => {
  it("picks the first row that holds, in the brief's order", () => {
    const t = 1000;
    const down = { at: t - 50, beforeBreak: true };
    const cases: [TagFacts, boolean, string, number, string][] = [
      // facts, at risk, state, share, colour
      [
        up({ hp: 0, down, winch: { at: t - 7, ticks: 28, loss: "x" } }),
        false,
        "lift-line",
        0.25,
        "red",
      ],
      [
        up({ hp: 0, down, winch: { at: t - 7, ticks: 28 }, aidAt: t - 1 }),
        false,
        "line",
        0.25,
        "ink",
      ],
      [up({ hp: 0, down, aidAt: t - 10 }), false, "aided", 10 / AID_TICKS, "ink"],
      [up({ hp: 0, down }), false, "down", 100 / WINCH_WAIT, "red"],
      [up({ hp: 0, down, selfUp: true }), false, "self-up", 250 / SELF_UP, "red"],
      [up({ hp: 0, down: { at: t - 50, beforeBreak: false } }), true, "down-late", 0, "red"],
      [up({ hp: 50 }), true, "risk", 50 / 300, "life"],
      [up({ resting: true, wait: 150 }), false, "rest", 150 / WINCH_REST, "ink"],
      [up({ hp: 90, resting: true, wait: 40 }), false, "rest", 40 / 100, "ink"],
      [up({ resting: true, wait: 40 }), false, "rest", 40 / WINCH_REST, "ink"],
      [up({ away: true, safe: true, hp: 90 }), false, "away", 90 / 300, "life"],
      [up({ safe: true, hp: 90 }), false, "getting-up", 90 / 300, "life"],
      [up({ hp: 100 }), false, "low", 100 / 300, "life"],
      [up({ hp: 101 }), false, "up", 101 / 300, "life"],
    ];
    for (const [f, risk, state, share, colour] of cases) {
      const row = tagRow(f, risk);
      expect(row.state, state).toBe(state);
      expect(row.share, state).toBeCloseTo(share, 9);
      expect(row.colour, state).toBe(colour);
    }
    // Every state in the table was reached, in its order.
    expect([...new Set(cases.map((c) => c[2]))]).toEqual([...TAG_STATES]);
  });

  it("gives each state its cap", () => {
    expect(CAP_OF).toEqual({
      "lift-line": "red-hook",
      line: "ink-hook",
      aided: "ink-cross",
      down: "red-cross",
      "self-up": "red-cross",
      "down-late": "red-cross",
      risk: "red-sack",
      rest: "rest",
      away: null,
      "getting-up": null,
      low: null,
      up: null,
    });
  });

  it("drops a line once it is wound in, and counts down from the down", () => {
    const f = up({ hp: 0, down: { at: 900, beforeBreak: true }, winch: { at: 950, ticks: 50 } });
    expect(tagRow(f, false).state).toBe("down");
    expect(tagRow({ ...f, tick: 949 }, false).state).toBe("line");
    // 85 of 150 ticks left, as Ravenclaw_Rae has at 3100: 14 px of red-brown.
    const rae = up({ tick: 3100, hp: 0, down: { at: 3035, beforeBreak: true } });
    const row = tagRow(rae, false);
    expect(gaugePx(row.share)).toBe(14);
    expect(row.colour).toBe("red");
  });

  it("goes on from the rope already wound in when lift-off takes over a rescue line", () => {
    // Two thirds of the rope in when lift-off took over at 1000, for a line of 28 ticks.
    const line = { at: 1000, ticks: 28, loss: "x", wound: (LINE_SCALE * 2) / 3 };
    const at = (tick: number) =>
      tagRow(up({ tick, hp: 0, down: { at: 900, beforeBreak: true }, winch: line }), false);
    expect(at(1000).state).toBe("lift-line");
    expect(gaugePx(at(1000).share)).toBe(16);
    expect(gaugePx(at(1014).share)).toBe(20);
    let last = 0;
    for (let t = 1000; t < 1028; t++) {
      expect(at(t).share, `tick ${t}`).toBeGreaterThanOrEqual(last);
      last = at(t).share;
    }
    // A line with nothing wound in starts from empty.
    const fresh = { at: 1000, ticks: 28, loss: "x" };
    expect(tagRow(up({ tick: 1000, winch: fresh }), false).share).toBe(0);
  });
});

describe("the gauge (#938)", () => {
  it("rounds the share up to a whole pixel, at least 2 while there is any, 0 only at 0", () => {
    expect(gaugePx(0)).toBe(0);
    expect(gaugePx(-0.5)).toBe(0);
    expect(gaugePx(1e-6)).toBe(2);
    expect(gaugePx(1 / 24)).toBe(2);
    expect(gaugePx(2 / 24)).toBe(2);
    expect(gaugePx(2.01 / 24)).toBe(3);
    expect(gaugePx(0.5)).toBe(12);
    expect(gaugePx(0.51)).toBe(13);
    expect(gaugePx(1)).toBe(24);
    expect(gaugePx(3)).toBe(24);
    expect(gaugePx(3 / 10)).toBe(8);
  });
});

/** Steps a tag through `facts`, one a tick, and gives what was drawn each tick. */
function run(facts: readonly TagFacts[], from: TagMem = FRESH_TAG): TagShown[] {
  let mem = from;
  return facts.map((f) => {
    const s = stepTag(mem, f);
    mem = s.mem;
    return s.shown;
  });
}

describe("the holds (#938)", () => {
  it("empties a rest's gauge over the wait it started with, past the point a down aboard's starts", () => {
    // After the winch: 200 ticks of rest, then a down aboard's 100 later on.
    const winch = Array.from({ length: WINCH_REST }, (_, i) =>
      up({ tick: i, resting: true, wait: WINCH_REST - i }),
    );
    // A down aboard gets its citizen up at three tenths of life.
    const later = Array.from({ length: 100 }, (_, i) =>
      up({ tick: 500 + i, hp: 90, resting: true, wait: 100 - i }),
    );
    const shown = run([...winch, up({ tick: 300 }), ...later]);
    const px = shown.map((s) => s.px);
    expect(px[0]).toBe(24);
    for (let i = 1; i < WINCH_REST; i++)
      expect(px[i], `tick ${i}`).toBeLessThanOrEqual(px[i - 1] as number);
    expect(px[WINCH_REST / 2]).toBe(12);
    expect(px[WINCH_REST + 1]).toBe(24);
  });

  it("tells a winch rest from a down aboard's when it first sees one in its last 100 ticks", () => {
    // Joined 150 ticks into a winch rest: full life, 50 to wait, so a quarter full.
    const winch = run([up({ tick: 0, resting: true, wait: 50 })]);
    expect(winch[0]?.px).toBe(6);
    // Joined halfway through a down aboard's rest: up at three tenths of life, so half full.
    const down = run([up({ tick: 0, hp: 90, resting: true, wait: 50 })]);
    expect(down[0]?.px).toBe(12);
  });

  it("turns the gauge red-brown at once, and back to ink after two seconds above a third", () => {
    // Full, then a hit to a third, then a drink above it, a hit back under, and up for good.
    const hp = [300, 100, 200, ...Array(10).fill(200), 90, ...Array(LOW_HOLD + 2).fill(200)];
    const shown = run(hp.map((h, i) => up({ tick: i, hp: h })));
    expect(shown[0]?.red).toBe(false);
    expect(shown[1]?.red).toBe(true);
    // Red through the drink and the next hit; the count starts again after it.
    // Above a third from 14: ink once it has been so for LOW_HOLD ticks.
    for (let i = 1; i < 14 + LOW_HOLD; i++) expect(shown[i]?.red, `tick ${i}`).toBe(true);
    expect(shown[14 + LOW_HOLD]?.red).toBe(false);
    // The gauge's height follows life at once all the while.
    expect(shown[2]?.px).toBe(16);
  });

  it("holds a cap a second, changes its kind at most once a second, and drops it when up", () => {
    const down = { at: 0, beforeBreak: true };
    const facts: TagFacts[] = [];
    // Down at 0, aid starts at 3, breaks off at 5, starts again at 20; up at 20 + AID_TICKS.
    for (let t = 0; t < 20 + AID_TICKS + 3; t++) {
      const aided = (t >= 3 && t < 5) || (t >= 20 && t < 20 + AID_TICKS);
      if (t < 20 + AID_TICKS)
        facts.push(up({ tick: t, hp: 0, down, ...(aided ? { aidAt: t >= 20 ? 20 : 3 } : {}) }));
      else facts.push(up({ tick: t, hp: 90, safe: true }));
    }
    const shown = run(facts);
    // The red cross from the first tick; the aid at 3 and its end at 5 come inside the second.
    for (let t = 0; t < CAP_HOLD; t++) expect(shown[t]?.cap, `tick ${t}`).toBe("red-cross");
    // The gauge follows the sim: the aid at 3, the countdown again at 5.
    expect(shown[3]?.state).toBe("aided");
    expect(shown[3]?.red).toBe(false);
    expect(shown[5]?.state).toBe("down");
    expect(shown[5]?.red).toBe(true);
    // The second aid at 20 changes it to the ink cross that tick, a second since the last change.
    expect(shown[19]?.cap).toBe("red-cross");
    expect(shown[20]?.cap).toBe("ink-cross");
    // Up again: no cap from the tick the owner stands.
    expect(shown[20 + AID_TICKS]?.cap).toBe(null);
    expect(shown[20 + AID_TICKS]?.state).toBe("getting-up");
    expect(shown[20 + AID_TICKS]?.red).toBe(true);
    // Never more than one change of cap in any CAP_HOLD ticks while down.
    const changes: number[] = [];
    for (let t = 1; t < 20 + AID_TICKS; t++)
      if (shown[t]?.cap !== shown[t - 1]?.cap) changes.push(t);
    for (let i = 1; i < changes.length; i++)
      expect((changes[i] as number) - (changes[i - 1] as number)).toBeGreaterThanOrEqual(CAP_HOLD);
  });

  it("drops a cap the tick its owner is up, even inside its second", () => {
    const shown = run([
      up({ tick: 0, hp: 0, down: { at: 0, beforeBreak: true }, aidAt: 0 }),
      up({ tick: 1, hp: 90, safe: true }),
    ]);
    expect(shown[0]?.cap).toBe("ink-cross");
    expect(shown[1]?.cap).toBe(null);
  });

  it("changes a cap's kind no sooner than a second after it came", () => {
    // A line wound in leaves the citizen resting aboard: the hook goes to the rest cap, but only
    // a second after the hook came.
    const shown = run([
      up({ tick: 0, hp: 0, down: { at: 0, beforeBreak: true }, winch: { at: 0, ticks: 3 } }),
      up({ tick: 1, hp: 0, down: { at: 0, beforeBreak: true }, winch: { at: 0, ticks: 3 } }),
      up({ tick: 3, resting: true, wait: 200 }),
      up({ tick: 9, resting: true, wait: 194 }),
      up({ tick: 10, resting: true, wait: 193 }),
    ]);
    expect(shown.map((s) => s.cap)).toEqual([
      "ink-hook",
      "ink-hook",
      "ink-hook",
      "ink-hook",
      "rest",
    ]);
  });

  it("holds at risk through a slack that flips every 2 ticks, and lets it go after 3 s clear", () => {
    // tacoTuesday9 from 6055: under ten seconds to spare, then the sim's slack flipping its
    // ten-second test every 2 ticks, then 10.5 to 12.2 seconds, then past 15.
    const spare: number[] = [];
    for (let t = 6055; t < 6126; t++) spare.push(95);
    for (let t = 6126; t < 6134; t++) spare.push(Math.floor((t - 6126) / 2) % 2 ? 98 : 103);
    for (let t = 6134; t < 6254; t++) spare.push(105 + ((t * 7) % 17));
    for (let t = 6254; t < 6300; t++) spare.push(155);
    const facts = spare.map((s, i) => up({ tick: 6055 + i, hp: 200, spare: s }));
    const shown = run(facts);
    const at = (t: number): TagShown => shown[t - 6055] as TagShown;
    expect(at(6055).state).toBe("risk");
    expect(at(6055).cap).toBe("red-sack");
    for (let t = 6055; t < 6254 + RISK_CLEAR; t++) expect(at(t).cap, `tick ${t}`).toBe("red-sack");
    expect(at(6254 + RISK_CLEAR).state).toBe("up");
    expect(at(6254 + RISK_CLEAR).cap).toBe(null);
  });

  it("starts the 3 s again when the spare time dips back under 15 s", () => {
    const spare = [90, ...Array(RISK_CLEAR - 1).fill(160), 140, ...Array(RISK_CLEAR).fill(160)];
    const shown = run([...spare, 160].map((s, i) => up({ tick: i, spare: s })));
    for (let i = 0; i < spare.length; i++) expect(shown[i]?.state, `tick ${i}`).toBe("risk");
    expect(shown[spare.length]?.state).toBe("up");
  });

  it("is not at risk aboard or down, whatever the clock", () => {
    const shown = run([up({ tick: 0, spare: 50 }), up({ tick: 1, spare: null })]);
    expect(shown.map((s) => s.state)).toEqual(["risk", "up"]);
  });
});

describe("a plate's width with its gauge, cap and counts (#938)", () => {
  it("follows the brief's formula", () => {
    // 2 + 10 + 2 + 6 + text + 6 + 2 + 6 + 2.
    for (const t of [40, 97, 180]) {
      expect(plateLayout(t, false, true).w).toBe(36 + t);
      expect(plateLayout(t, false, false).w).toBe(36 + t);
      // A cap: a line and the block, 26 px more.
      expect(plateLayout(t, false, true, true).w).toBe(36 + t + PLATE_EDGE_W + CAP_W);
      // Called: a keyline each end and a tab of 14; its counts add 10 + 12 + 4 + n + 10 + 14 + 4 + m.
      expect(plateLayout(t, true, true).w).toBe(44 + t);
      expect(plateLayout(t, true, true, false, [11, 22]).w).toBe(44 + t + 54 + 33);
      expect(plateLayout(t, true, false, true, [11, 22]).w).toBe(44 + t + 54 + 33 + 26);
    }
  });

  it("puts the gauge and cap at the far end, the counts between the letters and the gauge", () => {
    const l = plateLayout(100, false, true, true);
    expect(l.tab).toBe(2);
    expect(l.text).toBe(20);
    expect(l.line).toBe(126);
    expect(l.gauge).toBe(128);
    expect(l.capLine).toBe(134);
    expect(l.cap).toBe(136);
    expect((l.cap as number) + CAP_W + PLATE_EDGE_W).toBe(l.w);
    const r = plateLayout(100, false, false, true);
    expect(r.cap).toBe(2);
    expect(r.capLine).toBe(26);
    expect(r.gauge).toBe(28);
    expect(r.line).toBe(34);
    expect(r.text).toBe(42);
    expect(r.tab + r.tabW + PLATE_EDGE_W).toBe(r.w);
    const c = plateLayout(100, true, true, false, [11, 22]);
    const k = c.counts as NonNullable<typeof c.counts>;
    expect(k.flask).toBe(c.text + 100 + 10);
    expect(k.flaskNum).toBe(k.flask + 12 + 4);
    expect(k.sack).toBe(k.flaskNum + 11 + 10);
    expect(k.sackNum + 22 + 6).toBe(c.line);
    // With the tab on the right the counts still follow the letters, so the name reads first.
    const m = plateLayout(100, true, false, false, [11, 22]);
    const n = m.counts as NonNullable<typeof m.counts>;
    expect(m.text).toBe(m.line + PLATE_EDGE_W + 6);
    expect(n.flask).toBe(m.text + 100 + 10);
    expect(n.sackNum + 22 + 6).toBe(m.rule);
    expect(m.w).toBe(c.w);
  });

  it("grows a held plate at its far end, keeping its near end and tab where they were", () => {
    const base: Plate = {
      id: 1,
      dx: -150,
      dy: -40,
      w: 136,
      leader: null,
      goal: { id: 1, dx: -150, dy: -40, w: 136, leader: null },
      since: 5,
      gliding: false,
      fx: 0,
      fy: 0,
      tx: 0,
      ty: 0,
    };
    // Left of its owner, tab at its right end: it grows to the left.
    const left = resize(base, 162, null);
    expect(left.dx + left.w).toBe(base.dx + base.w);
    expect(left.goal.dx + left.goal.w).toBe(base.goal.dx + base.goal.w);
    // Right of its owner, tab at its left end: it grows to the right.
    const right = resize({ ...base, dx: 9, goal: { ...base.goal, dx: 9 } }, 162, null);
    expect(right.dx).toBe(9);
    expect(right.w).toBe(162);
    // Back again when the cap goes.
    expect(resize(left, 136, null).dx).toBe(base.dx);
  });
});

describe("a tag read from the sim (#938)", () => {
  it("reads quietkoala on the winch line and Ravenclaw_Rae down at 3100, seed 1, crowd-15", () => {
    const programs = shippedPrograms();
    const crowd = readFileSync(
      new URL("../../../../content/chat/crowd-15.txt", import.meta.url),
      "utf8",
    );
    const world = createCity(1, programs);
    const chat = new Chat({ crowd: parseCrowd(crowd), start: world.tick });
    let mem = new Map<number, TagMem>();
    let shown = new Map<number, TagShown>();
    while (world.tick < 3100) {
      step(world, chat.take(world.tick));
      if (world.tick < 2990) continue;
      const aids = aidsOf(world);
      const eta = liftEta(world);
      const next = new Map<number, TagMem>();
      shown = new Map();
      for (const a of world.actors) {
        if (a.kind !== ADVENTURER) continue;
        const s = stepTag(mem.get(a.id) ?? FRESH_TAG, factsOf(world, a, aids, eta));
        next.set(a.id, s.mem);
        shown.set(a.id, s.shown);
      }
      mem = next;
    }
    const byName = (name: string): TagShown => {
      const a = world.actors.find((x) => x.name === name);
      expect(a, name).toBeDefined();
      return shown.get(a?.id ?? -1) as TagShown;
    };
    const koala = byName("quietkoala");
    expect(koala.state).toBe("line");
    expect(koala.cap).toBe("ink-hook");
    const rae = byName("Ravenclaw_Rae");
    expect(rae.state).toBe("down");
    expect(rae.cap).toBe("red-cross");
    expect(rae.red).toBe(true);
    expect(rae.px).toBe(14);
  }, 60_000);
});

describe("a plate painted with its state (#938)", () => {
  /** A 2D context that records each box filled, its colour, and the colour of each text. */
  const recorder = () => {
    const rects: { fill: string; x: number; y: number; w: number; h: number }[] = [];
    const texts: { fill: string; s: string }[] = [];
    let fill = "";
    const g = {
      font: "",
      globalAlpha: 1,
      textBaseline: "",
      lineWidth: 1,
      lineCap: "",
      lineJoin: "",
      strokeStyle: "",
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
      arc() {},
      closePath() {},
      fill() {},
      stroke() {},
      save() {},
      restore() {},
      clip() {},
      fillText: (s: string) => texts.push({ fill, s }),
      fillRect: (x: number, y: number, w: number, h: number) => rects.push({ fill, x, y, w, h }),
    };
    return { g: g as unknown as CanvasRenderingContext2D, rects, texts };
  };

  it("paints the empty channel, the cap's block and its icon at the far end, 28 px tall", () => {
    for (const left of [true, false]) {
      const { g, rects } = recorder();
      const { w, h } = paintPlate(g, "quietkoala", false, left, { cap: "red-cross" });
      const lay = plateLayout(100, false, left, true);
      expect(w).toBe(lay.w);
      expect(h).toBe(28);
      expect(rects).toContainEqual({ fill: PLATE, x: lay.gauge, y: 2, w: GAUGE_W, h: 24 });
      expect(rects).toContainEqual({ fill: RED_BROWN, x: lay.cap, y: 2, w: CAP_W, h: 24 });
      // The cross in the plate colour, inside the block.
      const cross = rects.filter((r) => r.fill === PLATE && r.w === 5 && r.h === 15);
      expect(cross).toHaveLength(1);
      const c = cross[0] as (typeof rects)[number];
      expect(c.x).toBeGreaterThan(lay.cap as number);
      expect(c.x + c.w).toBeLessThan((lay.cap as number) + CAP_W);
    }
  });

  it("sets a quiet tag's letters at 60% ink, and a called tag's counts in the plate colour", () => {
    const quiet = recorder();
    paintPlate(quiet.g, "pixel_pete", false, true, { quiet: true });
    expect(quiet.texts).toEqual([{ fill: QUIET_INK, s: "pixel_pete" }]);
    const called = recorder();
    paintPlate(called.g, "zzz_jen", true, true, { counts: [2, 0] });
    expect(called.texts).toEqual([
      { fill: PLATE, s: "2" },
      { fill: PLATE, s: "0" },
      { fill: PLATE, s: "zzz_jen" },
    ]);
  });

  it("paints the gauge's fill into the bitmap, inverted on a called tag", () => {
    // Plain: a channel of the plate's colour, filled in ink from the bottom.
    const plain = recorder();
    paintPlate(plain.g, "pixel_pete", false, true, { gauge: { px: 10, red: false } });
    const p = plateLayout(100, false, true);
    expect(plain.rects).toContainEqual({ fill: PLATE, x: p.gauge, y: 2, w: GAUGE_W, h: 24 });
    expect(plain.rects).toContainEqual({ fill: INK, x: p.gauge, y: 16, w: GAUGE_W, h: 10 });
    // Called: an ink channel filled in the plate's colour, inside the keyline.
    const called = recorder();
    paintPlate(called.g, "zzz_jen", true, true, { gauge: { px: 10, red: false } });
    const c = plateLayout(70, true, true);
    expect(called.rects).toContainEqual({ fill: INK, x: c.gauge, y: 4, w: GAUGE_W, h: 24 });
    expect(called.rects).toContainEqual({ fill: PLATE, x: c.gauge, y: 18, w: GAUGE_W, h: 10 });
    // Red-brown stays red-brown.
    const low = recorder();
    paintPlate(low.g, "zzz_jen", true, true, { gauge: { px: 4, red: true } });
    expect(low.rects).toContainEqual({ fill: RED_BROWN, x: c.gauge, y: 24, w: GAUGE_W, h: 4 });
  });

  it("gives an ink cap on a called tag a block of the plate's colour, so it has an edge", () => {
    for (const cap of ["ink-cross", "ink-hook"] as const) {
      const called = recorder();
      paintPlate(called.g, "lavender_lu", true, true, { cap });
      const c = plateLayout(110, true, true, true);
      expect(called.rects, cap).toContainEqual({ fill: PLATE, x: c.cap, y: 4, w: CAP_W, h: 24 });
      const plain = recorder();
      paintPlate(plain.g, "lavender_lu", false, true, { cap });
      const p = plateLayout(110, false, true, true);
      expect(plain.rects, cap).toContainEqual({ fill: INK, x: p.cap, y: 2, w: CAP_W, h: 24 });
    }
    // A red cap is red-brown on either.
    const red = recorder();
    paintPlate(red.g, "lavender_lu", true, true, { cap: "red-cross" });
    const c = plateLayout(110, true, true, true);
    expect(red.rects).toContainEqual({ fill: RED_BROWN, x: c.cap, y: 4, w: CAP_W, h: 24 });
  });
});
