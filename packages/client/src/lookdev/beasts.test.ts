import { describe, expect, it } from "vitest";
import { COLOURS, HOODS } from "../identity.ts";
import {
  beastPose,
  CREST,
  drawBrute,
  drawElite,
  drawHound,
  drawSwarm,
  inHorde,
  type Mite,
  RED,
  redEyes,
  ringOf,
  wakeState,
} from "./beasts.ts";
import { BLOW, Draw, FORM, INK, PAPER } from "./draw.ts";
import { ALERT, AWAKE, REST } from "./fray.ts";
import { drawPlacedTags, type PlacedTag } from "./stage.ts";
import type { Surface } from "./surface.ts";

/** A surface that keeps the box round everything laid in each colour. */
function boxes(): Surface & { box: Map<number, [number, number, number, number]> } {
  const box = new Map<number, [number, number, number, number]>();
  const take = (xy: ArrayLike<number>, n: number, rgb: number): void => {
    const b = box.get(rgb) ?? [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++) {
      const x = xy[i * 2] as number;
      const y = xy[i * 2 + 1] as number;
      b[0] = Math.min(b[0], x);
      b[1] = Math.min(b[1], y);
      b[2] = Math.max(b[2], x);
      b[3] = Math.max(b[3], y);
    }
    box.set(rgb, b);
  };
  return {
    kind: "canvas",
    box,
    vertices: 0,
    begin() {},
    anchor() {},
    poly(xy, n, rgb) {
      take(xy, n, rgb);
    },
    strip(xy, n, rgb) {
      take(xy, n * 2, rgb);
    },
    brush() {},
    hatch() {},
    text() {},
    layer(_name, _key, paint) {
      paint();
    },
    keep(_name, _key, draw) {
      draw();
    },
    paper() {},
    end() {},
    finish() {},
  };
}

/** Whether a colour laid is the red or the red part-mixed with the ground (an elite's crest is not). */
const reddish = (rgb: number): boolean =>
  rgb !== CREST && ((rgb >> 16) & 255) - ((rgb >> 8) & 255) > 40;

/** Draws each kind of monster at `wake` on its own surface; what was laid, by colour. */
function drawn(wake: number, horde = false) {
  const kinds = [
    (d: Draw) => drawHound(d, 200, 200, 40, beastPose({ wake }), 0, 3),
    (d: Draw) => drawBrute(d, 200, 200, 60, beastPose({ wake }), 5),
    (d: Draw) => drawElite(d, 200, 200, 70, beastPose({ wake }), 7),
    (d: Draw) => {
      const m: Mite = { x: 200, y: 200, face: 1, phase: 0, stretch: 1, flash: false, seed: 1 };
      drawSwarm(d, [{ ...m, wake }], 1, 30);
    },
  ];
  return kinds.map((draw) => {
    const s = boxes();
    const d = new Draw(s);
    if (horde) inHorde(() => draw(d));
    else draw(d);
    return s.box;
  });
}

/** How far the box in `outer` reaches past the one in `inner` on its least side. */
const margin = (
  outer: [number, number, number, number],
  inner: [number, number, number, number],
): number =>
  Math.min(inner[0] - outer[0], inner[1] - outer[1], outer[2] - inner[2], outer[3] - inner[3]);

describe("the state a monster is counted in", () => {
  it("is awake exactly when it is ringed, alert when its eyes are red and it has no ring, and at rest otherwise", () => {
    for (let k = 0; k <= 200; k++) {
      const w = k / 100;
      const want = ringOf(w).weight > 0 ? "awake" : redEyes(w) ? "alert" : "rest";
      expect(wakeState(w), `at wake ${w}`).toBe(want);
    }
    expect([wakeState(REST), wakeState(ALERT), wakeState(AWAKE)]).toEqual([
      "rest",
      "alert",
      "awake",
    ]);
  });

  it("is named by how awake it is in the horde too, where nothing is red", () => {
    let inside: string[] = [];
    inHorde(() => {
      inside = [wakeState(REST), wakeState(ALERT), wakeState(AWAKE)];
    });
    expect(inside).toEqual(["rest", "alert", "awake"]);
  });
});

describe("the monsters' red ring", () => {
  it("is none at rest or alert, and form weight at full strength awake", () => {
    for (const w of [0, 0.2, 0.6, 1, 1.15]) expect(ringOf(w)).toEqual({ weight: 0, strength: 0 });
    expect(ringOf(2)).toEqual({ weight: FORM, strength: 1 });
  });

  it("is none for a sentinel whose pack has seen nobody, and none in the horde", () => {
    // A pack at rest keeps its sentinel alert (fray.ts).
    expect(ringOf(ALERT).weight).toBe(0);
    let inside = ringOf(AWAKE);
    inHorde(() => {
      inside = ringOf(2);
    });
    expect(inside).toEqual({ weight: 0, strength: 0 });
  });

  it("is at form weight from the first frame of the wake, and comes up in strength with it", () => {
    const mid = ringOf(1.45);
    expect(mid.weight).toBe(FORM);
    expect(mid.strength).toBeGreaterThan(0);
    expect(mid.strength).toBeLessThan(1);
    let last = 0;
    for (let w = 1.25; w <= 2.0001; w += 0.05) {
      const r = ringOf(w);
      expect(r.weight).toBe(FORM);
      expect(r.strength).toBeGreaterThanOrEqual(last);
      last = r.strength;
    }
  });

  it("is laid outside every kind of awake monster at form weight, in full red", () => {
    for (const box of drawn(2)) {
      const red = box.get(RED);
      const ink = box.get(INK);
      expect(red).toBeDefined();
      expect(ink).toBeDefined();
      // The ring reaches its weight past the ink's furthest stroke on every side.
      expect(margin(red as never, ink as never)).toBeGreaterThan(FORM - 0.5);
      expect(margin(red as never, ink as never)).toBeLessThan(FORM + 0.5);
    }
  });

  it("is laid part-way into the red at form weight while the monster wakes", () => {
    for (const box of drawn(1.45)) {
      const tones = [...box.keys()].filter((c) => reddish(c) && c !== RED);
      expect(tones).toHaveLength(1);
      const ring = box.get(tones[0] as number);
      const ink = box.get(INK);
      expect(margin(ring as never, ink as never)).toBeGreaterThan(FORM - 0.5);
      expect(margin(ring as never, ink as never)).toBeLessThan(FORM + 0.5);
    }
  });

  it("gives an alert monster, a sentinel among them, red eyes inside the body and no ring", () => {
    for (const box of [...drawn(0.6), ...drawn(ALERT)]) {
      expect([...box.keys()].filter(reddish)).toEqual([RED]);
      const eyes = box.get(RED) ?? [0, 0, 0, 0];
      const body = box.get(INK) ?? box.get(PAPER);
      expect(margin(body as never, eyes as never)).toBeGreaterThan(0);
      // An eye is at least 3 px across.
      expect(eyes[2] - eyes[0]).toBeGreaterThanOrEqual(2.9);
    }
  });

  it("lays nothing red on a body lying dead, awake when it fell, for a hound, a brute and an elite", () => {
    const dead = { wake: 2, dead: true, ink: 0.3 };
    const kinds = [
      (d: Draw) => drawHound(d, 200, 200, 40, beastPose({ ...dead, rest: 1 }), 0, 3),
      (d: Draw) => drawHound(d, 200, 200, 40, beastPose(dead), 1, 3),
      (d: Draw) => drawBrute(d, 200, 200, 60, beastPose(dead), 5),
      (d: Draw) => drawElite(d, 200, 200, 70, beastPose(dead), 7),
    ];
    for (const draw of kinds) {
      const s = boxes();
      draw(new Draw(s));
      expect([...s.box.keys()].filter(reddish)).toEqual([]);
      expect(s.box.get(INK)).toBeDefined();
    }
  });

  it("lays nothing red on one at rest or in the horde", () => {
    for (const box of [...drawn(REST), ...drawn(AWAKE, true)])
      expect([...box.keys()].filter(reddish)).toEqual([]);
  });
});

/** CIE L*a*b* of an sRGB colour, under D65. */
function lab(rgb: number): [number, number, number] {
  const lin = (c: number): number => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const r = lin((rgb >> 16) & 255);
  const g = lin((rgb >> 8) & 255);
  const b = lin(rgb & 255);
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number): number =>
    t > 216 / 24389 ? Math.cbrt(t) : (t * 24389) / 27 / 116 + 16 / 116;
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** CIE76 colour difference. */
const deltaE = (a: number, b: number): number => {
  const [l0, a0, b0] = lab(a);
  const [l1, a1, b1] = lab(b);
  return Math.hypot(l0 - l1, a0 - a1, b0 - b1);
};

describe("the monsters' red", () => {
  it("is at least 18 apart in ΔE from every cloak and hood colour, the blow hatch and the crest", () => {
    for (const c of [...COLOURS, ...HOODS, BLOW, CREST])
      expect(deltaE(RED, c), `against #${c.toString(16)}`).toBeGreaterThanOrEqual(18);
    // Brick is the nearest, at about 20.
    expect(deltaE(RED, 0xc8442f)).toBeLessThan(22);
  });

  it("does not show through a tag laid over a ring", () => {
    const tag: PlacedTag = {
      ...{ key: 1, name: "NotABot_", rgb: 0x6a4c93, x: 300, y: 330, cx: 300, base: 300 },
      ...{ w: 80, alpha: 1, ink: 1, size: 20, called: false, feet: null },
    };
    /** How near to the letters the halo is pressed, and how far from them, in px. */
    const halo = (rings: number[]): [number, number] => {
      const s = boxes();
      const at: number[] = [];
      let letters: [number, number] = [0, 0];
      const copies: [number, number][] = [];
      s.text = (_face, _size, _s, x, y, _rot, rgb) => {
        if (rgb === PAPER) copies.push([x, y]);
        else letters = [x, y];
      };
      drawPlacedTags(new Draw(s), [tag], 1, rings);
      for (const [x, y] of copies) at.push(Math.hypot(x - letters[0], y - letters[1]));
      return [Math.min(...at), Math.max(...at)];
    };
    // Its halo is pressed round the letters at its 3 px reach alone. Over a ring it is laid all
    // the way in, and reaches the ring's weight further.
    for (const rings of [[], [0, 0, 100, 100]]) {
      const [near, far] = halo(rings);
      expect(near).toBeCloseTo(3, 6);
      expect(far).toBeCloseTo(3, 6);
    }
    const [near, far] = halo([280, 290, 320, 320]);
    expect(near).toBeCloseTo((3 + FORM) / 3, 6);
    expect(far).toBeCloseTo(3 + FORM, 6);
  });
});
