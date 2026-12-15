import { syscall } from "../packages/sim/src/syscalls.ts";
import { compileTactics } from "../packages/sim/src/tactics.ts";
import { MEMORY_SLOTS, OP, operandsOf, type Program, runDecision } from "../packages/sim/src/vm.ts";

// A hunt has one quarry and a line of hunters. Target slots are local to
// this decision. Only the resolved citizen goes into the charge snapshot.
const targets = {
  quarry: { x: 1, y: 0 },
  carrier: { x: 2, y: 0 },
  nearest: { x: 3, y: 0 },
};

export function compileHunt(source: string, side: "citizen" | "pack"): Program {
  const result = compileTactics(source, targets);
  if (!result.ok) throw Error(result.errors[0]?.message);
  const program = result.program;
  const allowed =
    side === "citizen"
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
  guard: compileHunt("otherwise -> attack(carrier)", "pack"),
  lynx: compileHunt(
    'when hp <= 12 and threat_friends > 0 as "Turn on the closest hunter" -> attack(nearest)\notherwise -> attack(carrier)',
    "pack",
  ),
};

// Compile a single predicate. Never splice chat text into JavaScript or
// allow a second rule, a comment, an action or a declaration in the input.
const predicates = new Map<string, Program>();
function predicate(source: unknown) {
  if (
    typeof source !== "string" ||
    source.length > 42 ||
    !source.trim() ||
    /[^a-z0-9_ ()+*/%<>=!,-]/.test(source) ||
    source.includes("->")
  )
    return;
  const cached = predicates.get(source);
  if (cached) return cached;
  try {
    const program = compileHunt(
      "when (" + source + ") -> attack(quarry)\notherwise -> flee(quarry)",
      "citizen",
    );
    if (program.rules.length !== 2 || program.params.length) return;
    if (predicates.size >= 32) predicates.clear();
    predicates.set(source, program);
    return program;
  } catch {
    return;
  }
}

type Hunter = { deep: boolean; huntPlan?: string; huntMargin?: number; huntCondition?: string };
export function validPlan(member: Hunter) {
  if (member.huntPlan === "custom")
    return member.huntMargin === undefined && !!predicate(member.huntCondition);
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
  if (member.huntPlan === "custom") return "Stay if " + member.huntCondition;
  if (member.huntPlan === "first") return "Return after one kill";
  if (member.huntPlan === "second") return "Stay for the leader";
  if (!member.huntPlan) return member.deep ? "Stay for the leader" : "Return after one kill";
  const seconds = (member.huntMargin ?? 150) / 10;
  return (member.huntPlan === "pair" ? "Stay in pairs" : "Stay") + " · over " + seconds + " s left";
}

export function stay(member: Hunter, ticks: number, companions: number) {
  const key = member.huntPlan ?? (member.deep ? "second" : "first");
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
export function continuing<T extends Hunter>(hunters: T[], ticks: number) {
  const willing = hunters.filter((member) => stay(member, ticks, hunters.length - 1));
  return new Set(willing.length === 1 && willing[0]?.huntPlan === "pair" ? [] : willing);
}

export function target<T extends { load: number }>(
  lynx: boolean,
  hp: number,
  hunters: T[],
  reach: (hunter: T) => number,
): T {
  const choice = runDecision(lynx ? packs.lynx : packs.guard, Array(MEMORY_SLOTS).fill(0), (id) =>
    syscall(id)?.name === "hp" ? hp : hunters.length - 1,
  );
  const nearest = choice.action?.args[0] === targets.nearest.x;
  return hunters.reduce((a, b) => {
    if (nearest && reach(a) !== reach(b)) return reach(a) < reach(b) ? a : b;
    return a.load > b.load ? a : b;
  });
}
