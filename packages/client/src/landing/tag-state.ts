// What a name tag says about its citizen (#938, docs/art.md section 11, "Its state"): a gauge at
// the tag's far end and, for a citizen that needs help, a cap after it. `factsOf` reads what the
// sim has on one citizen; `tagRow` picks the first row of the state table that holds and what the
// gauge shows in it; `stepTag` applies the holds that keep a crowd's tags calm. All of it is pure
// so the tests can drive it with hand-made facts.
//
// The four cap icons and the called tag's flask are drawn once here as path data, in the pen's
// weights (section 2): filled shapes, or strokes at contour weight.

import {
  type Actor,
  AID_TICKS,
  AWAY_TICKS,
  aboard,
  kindOf,
  LINE_SCALE,
  liftEta,
  mending,
  NOT_SIGHTED,
  onLine,
  SELF_UP,
  WINCH_REST,
  WINCH_WAIT,
  type World,
  wayHome,
} from "@idlin/sim";

/** The gauge: a channel this wide and the plate's inner height, filled from the bottom. */
export const GAUGE_W = 6;
export const GAUGE_H = 24;
/** A cap is a block this wide and the plate's inner height, past a line as wide as the contour. */
export const CAP_W = 24;
/** The red-brown that means trouble on a tag, as it means a blow and loss elsewhere (section 3). */
export const RED_BROWN = "#9c3b22";

/** Ticks life must stay above a third before a red-brown gauge goes back to ink. */
export const LOW_HOLD = 20;
/** Ticks a cap is shown at least, and the fewest between two changes of its kind. */
export const CAP_HOLD = 10;
/** At risk with this many ticks to spare or fewer on the walk home before lift-off. */
export const RISK_ON = 100;
/** No longer at risk once there have been more than RISK_OFF ticks to spare for RISK_CLEAR ticks. */
export const RISK_OFF = 150;
export const RISK_CLEAR = 30;
/** The rest a down aboard leaves a citizen to (world.ts, `wait = 100`). */
const DOWN_ABOARD_REST = 100;

/** The rows of the state table, top first: the first that holds is the one drawn. */
export const TAG_STATES = [
  "lift-line",
  "line",
  "aided",
  "down",
  "self-up",
  "down-late",
  "risk",
  "rest",
  "away",
  "getting-up",
  "low",
  "up",
] as const;
export type TagState = (typeof TAG_STATES)[number];

/** A cap: its block's colour and its icon. */
export type CapKind = "red-hook" | "ink-hook" | "ink-cross" | "red-cross" | "red-sack" | "rest";

/** The cap each state carries; those with none leave the tag as it is, plus the gauge. */
export const CAP_OF: Readonly<Record<TagState, CapKind | null>> = {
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
};

/** States whose letters are at full ink past 20 out, as a reason of their own (section 11). */
export const LOUD: ReadonlySet<TagState> = new Set([
  "lift-line",
  "aided",
  "down",
  "self-up",
  "down-late",
  "risk",
  "getting-up",
]);

/** What the sim has on one citizen, as its tag reads it. */
export interface TagFacts {
  readonly tick: number;
  readonly hp: number;
  /** Its kind's hitpoints, as `max_hp` reads them. */
  readonly life: number;
  readonly down?: { readonly at: number; readonly beforeBreak: boolean };
  /** Its line; `wound` is the share of rope (of LINE_SCALE) already in when lift-off took it over. */
  readonly winch?: {
    readonly at: number;
    readonly ticks: number;
    readonly loss?: string;
    readonly wound?: number;
  };
  /** When the citizen kneeling beside it started its aid, if one is. */
  readonly aidAt?: number;
  /** No winch comes for it: the landing has none, or it wears the `last_call` charm. */
  readonly selfUp: boolean;
  /** Lying aboard after a down or the winch, and the ticks of rest it has left. */
  readonly resting: boolean;
  readonly wait: number;
  /** Its chatter has gone quiet for AWAY_TICKS, or it was stripped at lift-off while away. */
  readonly away: boolean;
  /** In the three seconds after aid stood it up. */
  readonly safe: boolean;
  /**
   * Ticks to spare on the walk home before lift-off, ashore and up from the sighting; null
   * otherwise. Negative when the black has cut the way home.
   */
  readonly spare: number | null;
}

/** A tag's row of the table: the state, and the gauge's share and colour in it. */
export interface TagRow {
  readonly state: TagState;
  readonly share: number;
  /** "life" for the life gauge, whose colour the low hold decides. */
  readonly colour: "ink" | "red" | "life";
}

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

/**
 * The wait a rest started with, from its wait and life now. The sim keeps no record of which
 * rest it was once the line is gone, so a tag remembers it (`TagMem.restFrom`) and guesses only
 * when it first sees the rest. A down aboard gets its citizen up at three tenths of life with
 * DOWN_ABOARD_REST to wait (`getUp`), the winch at full life with WINCH_REST, and nothing heals a
 * citizen while it rests: so below full life with no more than a down aboard's wait it is a down
 * aboard's rest, and otherwise the winch's.
 */
export const restFromWait = (wait: number, full = true): number =>
  !full && wait <= DOWN_ABOARD_REST ? DOWN_ABOARD_REST : Math.max(WINCH_REST, wait);

const restGuess = (f: TagFacts): number => restFromWait(f.wait, f.hp >= f.life);

/**
 * The first row of the state table that holds for `f`, with `risk` from the at-risk hold, and
 * what the gauge shows in it. `restFrom` is the wait the rest started with.
 */
export function tagRow(f: TagFacts, risk: boolean, restFrom = restGuess(f)): TagRow {
  const life = { share: f.life > 0 ? clamp01(f.hp / f.life) : 0, colour: "life" as const };
  const w = f.winch;
  if (w && f.tick < w.at + w.ticks) {
    // A lift-off line that took over a rescue line goes on from the rope already wound in.
    const from = clamp01((w.wound ?? 0) / LINE_SCALE);
    const share = from + (1 - from) * clamp01((f.tick - w.at) / Math.max(1, w.ticks));
    return w.loss !== undefined
      ? { state: "lift-line", share, colour: "red" }
      : { state: "line", share, colour: "ink" };
  }
  const d = f.down;
  if (d) {
    if (f.aidAt !== undefined)
      return { state: "aided", share: clamp01((f.tick - f.aidAt) / AID_TICKS), colour: "ink" };
    if (!d.beforeBreak) return { state: "down-late", share: 0, colour: "red" };
    const wait = f.selfUp ? SELF_UP : WINCH_WAIT;
    return {
      state: f.selfUp ? "self-up" : "down",
      share: clamp01((d.at + wait - f.tick) / wait),
      colour: "red",
    };
  }
  if (risk) return { state: "risk", ...life };
  if (f.resting)
    return { state: "rest", share: clamp01(f.wait / Math.max(1, restFrom)), colour: "ink" };
  if (f.away) return { state: "away", ...life };
  if (f.safe) return { state: "getting-up", ...life };
  if (f.hp * 3 <= f.life) return { state: "low", ...life };
  return { state: "up", ...life };
}

/** The gauge's filled height for a share: rounded up to a whole pixel, at least 2 while above 0. */
export function gaugePx(share: number): number {
  if (!(share > 0)) return 0;
  return Math.min(GAUGE_H, Math.max(2, Math.ceil(share * GAUGE_H - 1e-9)));
}

/** What a tag remembers from tick to tick for its holds. */
export interface TagMem {
  readonly cap: CapKind | null;
  /** The tick the cap shown last came, went or changed kind. */
  readonly capAt: number;
  /** The life gauge is red-brown, and since when life has been above a third while it is. */
  readonly red: boolean;
  readonly above: number | null;
  /** At risk, and since when there have been more than RISK_OFF ticks to spare while it is. */
  readonly risk: boolean;
  readonly clear: number | null;
  /** The wait its rest started with, while it rests. */
  readonly restFrom: number | null;
}

/** A tag as drawn this tick. */
export interface TagShown {
  readonly state: TagState;
  readonly cap: CapKind | null;
  /** The gauge's filled px and its colour. */
  readonly px: number;
  readonly red: boolean;
}

export const FRESH_TAG: TagMem = {
  cap: null,
  capAt: Number.NEGATIVE_INFINITY,
  red: false,
  above: null,
  risk: false,
  clear: null,
  restFrom: null,
};

/**
 * One tick of a tag's holds. At risk comes on the tick there are RISK_ON ticks or fewer to spare
 * and goes once there have been more than RISK_OFF for RISK_CLEAR ticks running. The life gauge
 * turns red-brown the tick life falls to a third and back to ink after LOW_HOLD ticks above it.
 * A cap stays CAP_HOLD ticks at least and changes kind at most once in CAP_HOLD, but goes the
 * tick its owner is up again. The gauge's share always follows the sim's row.
 */
export function stepTag(mem: TagMem, f: TagFacts): { mem: TagMem; shown: TagShown } {
  const t = f.tick;
  let { risk, clear } = mem;
  if (f.spare === null) {
    risk = false;
    clear = null;
  } else if (f.spare <= RISK_ON) {
    risk = true;
    clear = null;
  } else if (risk && f.spare > RISK_OFF) {
    clear ??= t;
    if (t - clear >= RISK_CLEAR) {
      risk = false;
      clear = null;
    }
  } else clear = null;
  // A rest keeps the wait it started with; a longer wait than that is a new rest.
  const restFrom = !f.resting
    ? null
    : mem.restFrom !== null && f.wait <= mem.restFrom
      ? mem.restFrom
      : restGuess(f);
  const row = tagRow(f, risk, restFrom ?? undefined);

  let { red, above } = mem;
  if (f.hp * 3 <= f.life) {
    red = true;
    above = null;
  } else if (red) {
    above ??= t;
    if (t - above >= LOW_HOLD) {
      red = false;
      above = null;
    }
  }

  const want = CAP_OF[row.state];
  let { cap, capAt } = mem;
  if (want !== cap) {
    const age = t - capAt;
    // Every state with no cap is one whose owner is up, so a cap goes at once.
    if (cap === null || want === null || age >= CAP_HOLD) {
      cap = want;
      capAt = t;
    }
  }
  return {
    mem: { cap, capAt, red, above, risk, clear, restFrom },
    shown: {
      state: row.state,
      cap,
      px: gaugePx(row.share),
      red: row.colour === "life" ? red : row.colour === "red",
    },
  };
}

/** Who is kneeling by whom: each downed citizen's id to the tick its aid started. */
export function aidsOf(world: World): Map<number, number> {
  const out = new Map<number, number>();
  for (const a of world.actors) if (a.aid) out.set(a.aid.target, a.aid.at);
  return out;
}

/**
 * The facts a tag reads for citizen `a`. `aids` is `aidsOf(world)`, and `eta` is `liftEta(world)`,
 * both worked out once a tick. The walk home is only asked of citizens ashore and up once lift-off
 * is in sight.
 */
export function factsOf(
  world: World,
  a: Actor,
  aids: ReadonlyMap<number, number>,
  eta: number = liftEta(world),
): TagFacts {
  const tick = world.tick;
  const down = a.down;
  const line = onLine(a.winch, tick);
  const up = !down && !line && a.hp > 0 && !mending(a);
  const ashore = up && !aboard(world.atlas, a.x, a.y);
  const aidAt = down ? aids.get(a.id) : undefined;
  return {
    tick,
    hp: a.hp,
    life: kindOf(world, a).hp,
    ...(down ? { down } : {}),
    ...(a.winch ? { winch: a.winch } : {}),
    ...(aidAt !== undefined ? { aidAt } : {}),
    selfUp: !!world.cycle?.noWinch || a.equipped.charm?.unique === "last_call",
    resting: !down && mending(a),
    wait: a.wait,
    away: tick - a.heard >= AWAY_TICKS || a.strippedAt !== undefined,
    safe: a.safeUntil !== undefined,
    spare: ashore && eta < NOT_SIGHTED ? eta - wayHome(world, a) : null,
  };
}

// ---------------------------------------------------------------------------
// The icons

/** A step of an icon's outline: move, line, or an arc about (x, y) of radius r between angles. */
export type Seg =
  | readonly ["M", number, number]
  | readonly ["L", number, number]
  | readonly ["A", number, number, number, number, number];

/** One mark of an icon: a filled box, a filled disc, a filled outline, or a stroke at contour weight. */
export type Mark =
  | {
      readonly k: "rect";
      readonly x: number;
      readonly y: number;
      readonly w: number;
      readonly h: number;
    }
  | { readonly k: "disc"; readonly x: number; readonly y: number; readonly r: number }
  | { readonly k: "fill"; readonly d: readonly Seg[] }
  | { readonly k: "stroke"; readonly d: readonly Seg[] };

/** An icon in its own box, w by h px from its top left. */
export interface Icon {
  readonly w: number;
  readonly h: number;
  readonly marks: readonly Mark[];
}

/** The contour's weight, which an icon's strokes are drawn at (section 2). */
export const ICON_STROKE = 3;

/** The cap icons, each within 16 by 16 but the lying figure, and the called tag's flask and sack. */
export const ICONS = {
  /** A Greek cross, arms 5 px thick. */
  cross: {
    w: 15,
    h: 15,
    marks: [
      { k: "rect", x: 5, y: 0, w: 5, h: 15 },
      { k: "rect", x: 0, y: 5, w: 15, h: 5 },
    ],
  },
  /** A J under a ring: the winch's hook. */
  hook: {
    w: 12,
    h: 17,
    marks: [
      { k: "stroke", d: [["A", 8, 4, 2.5, 0, 2 * Math.PI]] },
      {
        k: "stroke",
        d: [
          ["M", 8, 7.5],
          ["L", 8, 12],
          ["A", 5, 12, 3, 0, Math.PI],
          ["L", 2, 10],
        ],
      },
    ],
  },
  /**
   * A bag tied at the neck: its two ears flared above the tie, and a body wider than the
   * flask's, flat at the bottom, so the two don't read alike side by side on a called tag.
   */
  sack: {
    w: 14,
    h: 16,
    marks: [
      {
        k: "fill",
        d: [
          ["M", 2.5, 0],
          ["L", 7, 2],
          ["L", 11.5, 0],
          ["L", 9.5, 4],
          ["L", 4.5, 4],
        ],
      },
      {
        k: "fill",
        d: [
          ["M", 4.5, 5.5],
          ["L", 9.5, 5.5],
          ["L", 13, 9],
          ["L", 14, 13],
          ["L", 12, 16],
          ["L", 2, 16],
          ["L", 0, 13],
          ["L", 1, 9],
        ],
      },
    ],
  },
  /**
   * A figure lying on its back on a bed: the head, the body, and the legs drawn up at the knee,
   * all over a bed line its full length. The knee and the bed are what tell it from a minus sign.
   */
  rest: {
    w: 20,
    h: 14,
    marks: [
      { k: "disc", x: 3, y: 8, r: 3 },
      { k: "rect", x: 7, y: 6, w: 6, h: 5 },
      {
        k: "stroke",
        d: [
          ["M", 12, 8.5],
          ["L", 15.5, 3],
          ["L", 18.5, 9.5],
        ],
      },
      { k: "rect", x: 0, y: 12, w: 20, h: 2 },
    ],
  },
  /** A round-bodied bottle with a neck, 12 by 18. */
  flask: {
    w: 12,
    h: 18,
    marks: [
      { k: "rect", x: 3, y: 0, w: 6, h: 2 },
      { k: "rect", x: 4, y: 2, w: 4, h: 5 },
      { k: "disc", x: 6, y: 12, r: 6 },
    ],
  },
} as const satisfies Record<string, Icon>;

/** A cap's block colour, its icon, and whether the icon is in ink rather than the plate colour. */
export const CAP_LOOK: Readonly<
  Record<CapKind, { block: "red" | "ink" | "plate"; icon: keyof typeof ICONS }>
> = {
  "red-hook": { block: "red", icon: "hook" },
  "ink-hook": { block: "ink", icon: "hook" },
  "ink-cross": { block: "ink", icon: "cross" },
  "red-cross": { block: "red", icon: "cross" },
  "red-sack": { block: "red", icon: "sack" },
  rest: { block: "plate", icon: "rest" },
};

/** Draws `icon` with its box's top left at (x, y) in the current fill colour. */
export function drawIcon(g: CanvasRenderingContext2D, icon: Icon, x: number, y: number): void {
  const trace = (d: readonly Seg[]): void => {
    g.beginPath();
    for (const s of d) {
      if (s[0] === "M") g.moveTo(x + s[1], y + s[2]);
      else if (s[0] === "L") g.lineTo(x + s[1], y + s[2]);
      else g.arc(x + s[1], y + s[2], s[3], s[4], s[5]);
    }
  };
  for (const m of icon.marks) {
    if (m.k === "rect") g.fillRect(x + m.x, y + m.y, m.w, m.h);
    else if (m.k === "disc") {
      g.beginPath();
      g.arc(x + m.x, y + m.y, m.r, 0, 2 * Math.PI);
      g.fill();
    } else if (m.k === "fill") {
      trace(m.d);
      g.closePath();
      g.fill();
    } else {
      trace(m.d);
      g.strokeStyle = g.fillStyle;
      g.lineWidth = ICON_STROKE;
      g.lineCap = "round";
      g.lineJoin = "round";
      g.stroke();
    }
  }
}
