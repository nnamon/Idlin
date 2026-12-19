import { syscall } from "../packages/sim/src/syscalls.ts";
import { compileTactics } from "../packages/sim/src/tactics.ts";
import {
  MEMORY_SLOTS,
  OP,
  operandsOf,
  type Program,
  runDecision,
  validateProgram,
} from "../packages/sim/src/vm.ts";
import { type Actor, applied, decide } from "./programs.ts";
import { huntingLevel, snareLevel } from "./progression.ts";

// A hunt has one quarry and a line of hunters. Target slots are local to
// this decision. Only the resolved citizen goes into the charge snapshot.
const targets = {
  quarry: { x: 1, y: 0 },
  carrier: { x: 2, y: 0 },
  nearest: { x: 3, y: 0 },
  farthest: { x: 4, y: 0 },
};

type Side = "citizen" | "pack" | "scout" | "keeper" | "fitter";
export function compileHunt(source: string, side: Side): Program {
  const result = compileTactics(source, side === "fitter" ? { glass: 1 } : targets);
  if (!result.ok) throw Error(result.errors[0]?.message);
  return checkCalls(result.program, side);
}
function checkCalls(program: Program, side: Side) {
  const allowed =
    side === "fitter"
      ? ["banked", "work", "idle"]
      : side === "keeper"
        ? ["threat_distance", "threat_friends", "attack"]
        : side === "scout"
          ? ["hp", "friends_near", "lift_eta", "attack", "flee"]
          : side === "citizen"
            ? ["lift_eta", "friends_near", "attack", "flee"]
            : ["hp", "threat_friends", "attack"];
  for (let pc = 0; pc < program.code.length; ) {
    const op = program.code[pc++] as number;
    if (op === OP.ACT || op === OP.SENSE) {
      const call = syscall(program.code[pc] as number);
      if (!call || !allowed.includes(call.name))
        throw Error("Unsupported hunt call: " + call?.name);
    }
    if (op === OP.STORE || op === OP.LOAD) throw Error("Hunt decisions are stateless");
    pc += operandsOf(op);
  }
  return program;
}

const margin = "param margin = 150 from 0 to 600\n";
const timed = 'when lift_eta <= margin as "Keep time to return" -> flee(quarry)\n';
const citizens = {
  first: compileHunt("otherwise -> flee(quarry)", "citizen"),
  second: compileHunt("otherwise -> attack(quarry)", "citizen"),
  timed: compileHunt(margin + timed + "otherwise -> attack(quarry)", "citizen"),
  pair: compileHunt(
    margin +
      timed +
      'when friends_near(1) > 0 as "Hunt together" -> attack(quarry)\notherwise -> flee(quarry)',
    "citizen",
  ),
};
const packs = {
  dredger: compileHunt(
    "param counter = 0 from 0 to 1\nwhen threat_friends > 0 and counter == 1 -> attack(nearest)\nwhen threat_friends > 0 -> attack(farthest)\notherwise -> attack(carrier)",
    "pack",
  ),
  guard: compileHunt("otherwise -> attack(carrier)", "pack"),
  lynx: compileHunt(
    'when hp <= 12 and threat_friends > 0 as "Turn on the closest hunter" -> attack(nearest)\notherwise -> attack(carrier)',
    "pack",
  ),
};

// Basin range is the integer stopping distance from the road end. A scout
// at zero range can draw a keeper while another fighter is in the yard.
const keeper = compileHunt(
  'when threat_friends > 0 and threat_distance == 0 as "Drive back the front line" -> attack(nearest)\notherwise -> attack(quarry)',
  "keeper",
);
const reaper = compileHunt(
  "when threat_friends > 0 -> attack(nearest)\notherwise -> attack(quarry)",
  "keeper",
);
const farthest = compileHunt(
  "when threat_friends > 0 -> attack(farthest)\notherwise -> attack(quarry)",
  "keeper",
);

export function keeperTarget<T>(
  group: readonly T[],
  hits: number,
  range: (member: T) => number,
  raw: unknown = keeper,
): T | undefined {
  return basinTarget("keeper", group, hits, range, raw);
}

export function basinTarget<T>(
  enemy: string,
  group: readonly T[],
  hits: number,
  range: (member: T) => number,
  raw?: unknown,
): T | undefined {
  if (group.length < 2) return group[0];
  const ordinary = group[hits % group.length];
  let program =
    enemy === "keeper"
      ? keeper
      : enemy === "reaper"
        ? reaper
        : enemy === "drake" || enemy === "reach"
          ? farthest
          : undefined;
  if (!program) return ordinary;
  if (raw !== undefined && raw !== program) {
    try {
      program = checkCalls(validateProgram(raw), "keeper");
    } catch {
      return ordinary;
    }
  }
  const distances = group.map(range);
  const closest = Math.min(...distances);
  const { action, fault } = runDecision(program, Array(MEMORY_SLOTS).fill(0), (id) => {
    switch (syscall(id)?.name) {
      case "threat_distance":
        return closest;
      case "threat_friends":
        return group.length - 1;
      default:
        return 0;
    }
  });
  if (fault !== "none" || !action || syscall(action.id)?.name !== "attack" || action.args[1] !== 0)
    return ordinary;
  const choice = action.args[0];
  if (choice !== targets.nearest.x && choice !== targets.farthest.x) return ordinary;
  const distance = choice === targets.nearest.x ? closest : Math.max(...distances);
  const tied = group.filter((_, i) => distances[i] === distance);
  return tied[hits % tied.length] ?? ordinary;
}

// Compile a single predicate. Never splice chat text into JavaScript or
// allow a second rule, a comment, an action or a declaration in the input.
const predicates = new Map<string, Program>();
function predicate(source: unknown, kind: "stay" | "retreat" | "fit" = "stay") {
  if (
    typeof source !== "string" ||
    source.length > 48 - kind.length - 2 ||
    !source.trim() ||
    /[^a-z0-9_ ()+*/%<>=!,-]/.test(source) ||
    source.includes("->")
  )
    return;
  const key = kind + " " + source;
  const cached = predicates.get(key);
  if (cached) return cached;
  try {
    if (
      kind === "fit" &&
      /[a-z_]/.test(
        source.replace(/\bbanked *\( *glass *\)/g, "").replace(/\b(and|or|not|mod)\b/g, ""),
      )
    )
      return;
    const program = compileHunt(
      kind === "fit"
        ? "when (" + source + ") -> work\notherwise -> idle"
        : kind === "retreat"
          ? "when (" + source + ") -> flee(quarry)\notherwise -> attack(quarry)"
          : "when (" + source + ") -> attack(quarry)\notherwise -> flee(quarry)",
      kind === "fit" ? "fitter" : kind === "retreat" ? "scout" : "citizen",
    );
    if (program.rules.length !== 2 || program.params.length) return;
    if (predicates.size >= 32) predicates.clear();
    predicates.set(key, program);
    return program;
  } catch {
    return;
  }
}

type Fitter = {
  stash: number;
  fitRule?: string;
  fitDecision?: "pending" | "held" | "accepted" | "fault";
};
export function configureFit(member: Fitter, source: string) {
  if (source === "default") {
    delete member.fitRule;
    delete member.fitDecision;
  } else {
    if (!predicate(source, "fit")) return false;
    member.fitRule = source;
    member.fitDecision = "pending";
  }
  return true;
}
export function validFit(member: Fitter, frame: boolean) {
  if (member.fitDecision === undefined) return member.fitRule === undefined;
  return (
    ["pending", "held", "accepted", "fault"].includes(member.fitDecision) &&
    (frame ? member.fitRule === undefined : !!predicate(member.fitRule, "fit"))
  );
}
// Only an eligible appointment reaches this point. A later order cannot
// change the queue or spend a second piece of glass on this crossing.
export function takeFitting(member: Fitter) {
  if (member.fitRule === undefined) return true;
  const program = predicate(member.fitRule, "fit");
  const result =
    program &&
    runDecision(program, Array(MEMORY_SLOTS).fill(0), (id, args) =>
      syscall(id)?.name === "banked" && args[0] === 1 ? member.stash : 0,
    );
  const action = result?.action && syscall(result.action.id)?.name;
  member.fitDecision = action === "work" ? "accepted" : action === "idle" ? "held" : "fault";
  return member.fitDecision === "accepted";
}
type Hunter = Actor & {
  school?: string;
  zone?: string;
  xp?: { hunting?: number };
  load?: number;
  deep: boolean;
  huntPlan?: string;
  huntMargin?: number;
  huntCondition?: string;
};
export function validPlan(member: Hunter, frame = false) {
  if (member.huntPlan === "custom")
    return (
      member.huntMargin === undefined &&
      (frame ? member.huntCondition === undefined : !!predicate(member.huntCondition))
    );
  if (member.huntCondition !== undefined) return false;
  if (member.huntPlan === undefined || member.huntPlan === "first" || member.huntPlan === "second")
    return member.huntMargin === undefined;
  const margin = member.huntMargin;
  return (
    (member.huntPlan === "timed" || member.huntPlan === "pair") &&
    typeof margin === "number" &&
    Number.isInteger(margin) &&
    margin >= 0 &&
    margin <= 600
  );
}

export function configure(member: Hunter, order: string) {
  if (order.startsWith("stay ")) {
    const condition = order.slice(5);
    if (!predicate(condition)) return false;
    member.huntPlan = "custom";
    member.huntCondition = condition;
    delete member.huntMargin;
    return true;
  }
  const match = /^hunt (timed|pair)(?: (0|[1-9][0-9]{0,2}))?$/.exec(order);
  if (match) {
    const value = Number(match[2] ?? 150);
    if (value > 600) return false;
    delete member.huntCondition;
    member.huntPlan = match[1] as string;
    member.huntMargin = value;
    return true;
  }
  if (order !== "hunt first" && order !== "hunt second") return false;
  delete member.huntCondition;
  delete member.huntMargin;
  member.huntPlan = order.slice(5);
  return true;
}

export function intention(member: Hunter) {
  if (member.zone === "edge") return "Return before the leader";
  if (member.huntPlan === "custom") return "Stay if " + member.huntCondition;
  if (member.huntPlan === "first") return "Return after one kill";
  if (member.huntPlan === "second") return "Stay for the leader";
  if (!member.huntPlan)
    return member.zone !== "edge" && (member.deep || member.school)
      ? "Stay for the leader"
      : "Return after one kill";
  const seconds = (member.huntMargin ?? 150) / 10;
  return (member.huntPlan === "pair" ? "Stay in pairs" : "Stay") + " · over " + seconds + " s left";
}

export function stay(member: Hunter, ticks: number, companions: number) {
  const key =
    member.huntPlan ??
    (member.zone !== "edge" && (member.deep || member.school) ? "second" : "first");
  if (key !== "custom" && !Object.hasOwn(citizens, key)) return false;
  const program =
    key === "custom" ? predicate(member.huntCondition) : citizens[key as keyof typeof citizens];
  if (!program) return false;
  const choice = runDecision(
    program,
    Array(MEMORY_SLOTS).fill(0),
    (id, args) => (syscall(id)?.name === "lift_eta" ? ticks : (args[0] ?? 0) >= 1 ? companions : 0),
    [member.huntMargin ?? 150],
  );
  return (
    choice.action !== null &&
    syscall(choice.action.id)?.name === "attack" &&
    choice.action.args[0] === targets.quarry.x &&
    choice.action.args[1] === 0
  );
}

// Resolve the group before changing any direction. A hunter who requires
// help cannot count a companion who has already chosen to go home.
export function continuing<T extends Hunter>(hunters: T[], ticks: number, now = 0) {
  let snare: T | undefined;
  const paired = new Set<T>();
  const willing = hunters.filter((m) => {
    if (m.zone === "edge") return false;
    const choice = decide(
      m,
      "hunt",
      now,
      {
        ticks,
        friends: hunters.length - 1,
        load: m.load ?? 0,
      },
      (a) => a !== "snare" || (!snare && huntingLevel(m) >= snareLevel),
    );
    if (choice === "snare") {
      snare = m;
      return true;
    }
    if (choice !== "default") return choice === "stay";
    if (m.huntPlan === "pair") paired.add(m);
    return stay(m, ticks, hunters.length - 1);
  });
  const group = new Set(willing);
  if (willing.length === 1 && paired.has(willing[0]!)) group.clear();
  for (const m of hunters)
    applied(m, "hunt", m === snare ? "snare" : group.has(m) ? "stay" : "leave");
  return { group, snare };
}

export function target<T extends { load: number }>(
  lynx: boolean,
  hp: number,
  hunters: T[],
  reach: (hunter: T) => number,
  core?: { rush?: number },
): T {
  const choice = runDecision(
    core ? packs.dredger : lynx ? packs.lynx : packs.guard,
    Array(MEMORY_SLOTS).fill(0),
    (id) => (syscall(id)?.name === "hp" ? hp : hunters.length - 1),
    core ? [Number(core.rush != null)] : [],
  );
  const slot = choice.action?.args[0];
  return hunters.reduce((a, b) => {
    if ((slot === targets.nearest.x || slot === targets.farthest.x) && reach(a) !== reach(b))
      return (slot === targets.nearest.x ? reach(a) < reach(b) : reach(a) > reach(b)) ? a : b;
    return a.load > b.load ? a : b;
  });
}

type Scout = {
  retreatRule?: string;
  lastRecovery?: {
    tick: number;
    hp: number;
    allies: number;
    action: string;
    reason: string;
    hurt?: true;
  };
  wounds: number;
  push: boolean;
  returnLength: number | null;
  recall: boolean;
  nextSite: unknown;
};

export function configureRetreat(member: Scout, source: string) {
  if (source === "default") delete member.retreatRule;
  else if (predicate(source, "retreat")) member.retreatRule = source;
  else return false;
  delete member.lastRecovery;
  return true;
}

export function validRetreat(member: Scout, tick: number, crewSize: number, frame = false) {
  const last = member.lastRecovery;
  const source: unknown = member.retreatRule;
  if (
    source !== undefined &&
    !(frame && source === true) &&
    (typeof source !== "string" || !predicate(source, "retreat"))
  )
    return false;
  if (last?.hurt !== undefined) {
    if (last.hurt !== true || last.action !== "return" || last.reason !== "rule") return false;
  } else if (source === undefined) return last === undefined;
  return (
    last === undefined ||
    (!!last &&
      Number.isInteger(last.tick) &&
      last.tick > 0 &&
      last.tick <= tick &&
      Number.isInteger(last.hp) &&
      last.hp >= 1 &&
      last.hp <= 4 &&
      Number.isInteger(last.allies) &&
      last.allies >= 0 &&
      last.allies < crewSize &&
      (last.action === "return"
        ? ["ordered", "wounded", "rule", "fault"].includes(last.reason)
        : last.action === "resume" && last.reason === "continue"))
  );
}

// Resolve once at stagger recovery. Chat can shorten a fight, but only
// the explicit push order can extend it past the normal wound limit.
export function retreat(
  member: Scout,
  tick: number,
  remaining: number,
  allies: number,
  owner?: Actor,
  now = tick,
) {
  const hp = 5 - member.wounds;
  const ordered = member.returnLength != null || member.recall || !!member.nextSite;
  const wounded = hp <= 1 && !member.push;
  const choice = owner
    ? decide(
        owner,
        "hurt",
        now,
        { hp, friends: allies, ticks: remaining },
        (a) => a === "return" || (!ordered && !wounded),
      )
    : "default";
  // Preserve the decision that started this trip through a pursuit hit.
  if (member.returnLength != null && member.lastRecovery?.hurt) {
    if (owner) applied(owner, "hurt", "return");
    return true;
  }
  // A losing private row must leave the same public record as no row.
  if (member.retreatRule === undefined || (choice !== "default" && !ordered && !wounded)) {
    const leave = ordered || wounded || choice === "return";
    if (owner) applied(owner, "hurt", leave ? "return" : "resume");
    if (choice === "return" && !ordered && !wounded)
      member.lastRecovery = {
        tick,
        hp,
        allies,
        action: "return",
        reason: "rule",
        hurt: true,
      };
    else if (choice !== "default" || member.lastRecovery?.hurt) delete member.lastRecovery;
    return leave;
  }
  let reason = ordered ? "ordered" : wounded ? "wounded" : "continue";
  if (reason === "continue") {
    const program = predicate(member.retreatRule, "retreat");
    const decision =
      program &&
      runDecision(program, Array(MEMORY_SLOTS).fill(0), (id, args) => {
        switch (syscall(id)?.name) {
          case "hp":
            return hp;
          case "lift_eta":
            return remaining;
          case "friends_near":
            return (args[0] ?? 0) >= 1 ? allies : 0;
          default:
            return 0;
        }
      });
    if (!decision?.action) reason = "fault";
    else if (syscall(decision.action.id)?.name === "flee") reason = "rule";
  }
  const leave = reason !== "continue";
  if (owner) applied(owner, "hurt", leave ? "return" : "resume");
  member.lastRecovery = { tick, hp, allies, action: leave ? "return" : "resume", reason };
  return leave;
}
