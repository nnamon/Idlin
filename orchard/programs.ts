import { syscall } from "../packages/sim/src/syscalls.ts";
import { compileTactics } from "../packages/sim/src/tactics.ts";
import { MEMORY_SLOTS, type Program, runDecision } from "../packages/sim/src/vm.ts";
import { sites } from "./destinations.ts";
import {
  aimDamage,
  aimLevel,
  braceLevel,
  braceTicks,
  counterDamage,
  counterLevel,
  dashBonus,
  dashExample,
  dashLevel,
  engineeringLevel,
  haulingLevel,
  liftDuration,
  millLevel,
  packLevel,
  parryLevel,
  recallLevel,
  snareLevel,
  snareTicks,
} from "./progression.ts";

export { skillReply } from "./progression.ts";

const choices = {
  pack: ["stash"],
  haul: ["dash"],
  cargo: ["recall"],
  lift: ["brace"],
  work: ["oil", "iron", "still", "forge", "lift"],
  job: ["quay", "scout", "first", "second", "third"],
  defence: ["guard", "press"],
  hunt: ["stay", "leave", "snare"],
  bench: ["fit", "bank"],
  style: ["sword", "bow", "musket", "briar", "match"],
  make: ["glass", "weave"],
  site: sites.map((s) => s.id),
  hurt: ["return", "resume"],
};
type Context = keyof typeof choices;
const styleChecks = ["destination", "friends", "level", "drill", "reaper", "sweep"] as const;
const packChecks = [
  "rare",
  "nova",
  "carts",
  "drones",
  "ward",
  "leech",
  "haste",
  "thorns",
  "brood",
] as const;
const sensors = {
  pack: ["level", "bag", "room"],
  haul: ["ticks", "glass", "level"],
  cargo: ["ticks", "load", "saved", "level"],
  lift: ["glass", "level"],
  work: ["glass", "fuel", "parts"],
  job: ["glass", "fuel", "parts"],
  defence: ["hp", "friends", "phase", "rare"],
  hunt: ["ticks", "friends", "load"],
  bench: ["glass", "held", "fur"],
  style: [...styleChecks, ...packChecks],
  make: ["held", "orders", "iron"],
  site: ["ticks", "saved", "wounds", "stock"],
  hurt: ["hp", "friends", "ticks"],
} as const;
type Inputs<C extends Context> = {
  [K in (typeof sensors)[C][number]]: K extends "stock" ? (id: string) => number : number;
};
type Plan = {
  context: Context;
  rows: string[];
  fallback: string;
  last?: { rule: number; action: string; at: number; applied?: string };
};
export type Actor = { plans?: Plan[] };
const cache = new Map<string, { program: Program; keys: string[] }>();
const maxRows = 4;
const condition = /^([a-z-]+) if ([a-z]+)(<=|>=|==|!=|<|>)(0|[1-9][0-9]{0,3})$/;
function context(value: string): value is Context {
  return typeof value === "string" && Object.hasOwn(choices, value);
}
function allowed(c: Context, a: string) {
  return a === "default" || choices[c].includes(a);
}

// Each row gets one observation and one eligibility flag. Two stock rows can name different goods.
// The fallback has no later row to try, so check its eligibility after selection.
// Only parsed numbers and comparison operators enter compiler source.
function compile(plan: Plan) {
  const { context: c, rows, fallback } = plan;
  if (
    !context(c) ||
    !Array.isArray(rows) ||
    rows.length > maxRows ||
    !allowed(c, fallback) ||
    rows.some((r) => typeof r !== "string" || r.length + 7 + c.length > 48)
  )
    return;
  const key = JSON.stringify([c, rows, fallback]);
  const known = cache.get(key);
  if (known) return known;
  const declarations = [...rows.map((_, i) => "v" + i), ...rows.map((_, i) => "ok" + i)].map(
    (name) => "param " + name + " = 0",
  );
  const keys: string[] = [];
  const lines = [];
  for (const [index, row] of rows.entries()) {
    const m = condition.exec(row);
    if (!m || !allowed(c, m[1]!)) return;
    if (!sensors[c].some((k) => k === m[2]) || (m[2] === "stock" && m[1] === "default")) return;
    keys.push(m[2]!);
    lines.push("when ok" + index + " > 0 and v" + index + " " + m[3] + " " + m[4] + " -> work");
  }
  lines.push("otherwise -> work");
  const built = compileTactics([...declarations, ...lines].join("\n"));
  if (!built.ok || built.program.rules.length !== lines.length) return;
  if (cache.size >= 512) cache.delete(cache.keys().next().value!);
  const compiled = { program: built.program, keys };
  cache.set(key, compiled);
  return compiled;
}
function actions(plan: Plan) {
  return [...plan.rows.map((row) => row.split(" ")[0]!), plan.fallback];
}

export function validate(actor: Actor, tick: number, frame: boolean) {
  const list = actor.plans;
  if (list === undefined) return;
  if (frame || !Array.isArray(list) || !list.length || list.length > Object.keys(choices).length)
    throw Error("Invalid Tactics plans");
  const seen = new Set();
  for (const plan of list) {
    if (!plan || seen.has(plan.context) || !compile(plan)) throw Error("Invalid Tactics program");
    seen.add(plan.context);
    const last = plan.last;
    if (
      last !== undefined &&
      (!last ||
        !Number.isSafeInteger(last.at) ||
        last.at < 0 ||
        last.at > tick ||
        !Number.isInteger(last.rule) ||
        last.rule < 0 ||
        last.rule > plan.rows.length + 1 ||
        (last.applied !== undefined && !validResult(plan.context, last.applied)) ||
        last.action !== (last.rule === 0 ? "default" : actions(plan)[last.rule - 1]))
    )
      throw Error("Invalid Tactics trace");
  }
}

export function edit(actor: Actor, order: string) {
  if (order.length > 47) return false;
  if (order === "clear all") {
    delete actor.plans;
    return true;
  }
  const [, op, c, body] =
    /^(rule|else|set|move|remove|clear) ([a-z]+)(?: (.+))?$/.exec(order) ?? [];
  if (!c || !context(c)) return false;
  const prior = actor.plans?.find((p) => p.context === c);
  const rest = actor.plans?.filter((p) => p.context !== c) ?? [];
  if (op === "clear") {
    if (body || !prior) return false;
    if (rest.length) actor.plans = rest;
    else delete actor.plans;
    return true;
  }
  if (!body) return false;
  const next: Plan = {
    context: c,
    rows: prior?.rows.slice() ?? [],
    fallback: prior?.fallback ?? "default",
  };
  if (op === "rule") next.rows.push(body);
  else if (op === "else") next.fallback = body;
  else if (op === "set") {
    if (!/^[1-4] (0|[1-9][0-9]{0,3})$/.test(body)) return false;
    const i = Number(body[0]) - 1;
    if (!next.rows[i]) return false;
    next.rows[i] = next.rows[i].replace(/[0-9]+$/, body.slice(2));
  } else {
    if (!(op === "move" ? /^[1-4] [1-4]$/ : /^[1-4]$/).test(body)) return false;
    const from = Number(body[0]) - 1,
      to = Number(body[2]) - 1;
    if (from >= next.rows.length || to >= next.rows.length) return false;
    const [row] = next.rows.splice(from, 1);
    if (op === "move") next.rows.splice(to, 0, row!);
  }
  if (!compile(next)) return false;
  actor.plans = [...rest, next];
  return true;
}

const examples: Record<Context, string> = {
  pack: "stash if bag>=6",
  haul: dashExample,
  cargo: "recall if ticks<=700",
  lift: "brace if glass>=2",
  job: "third if fuel>=1",
  work: "oil if fuel<2",
  defence: "guard if hp<=35",
  hunt: "leave if ticks<=150",
  bench: "fit if glass>0",
  make: "weave if orders>0",
  style: "match if level>=1",
  site: "reeds if stock<4",
  hurt: "return if hp<5",
};
const decisions = Object.keys(choices).join(", ");
const unknown = "Try !help style. Decisions are " + decisions + ".";
function example(c: Context) {
  return "!rule " + c + " " + examples[c];
}

export function help(c: string) {
  if (c === "packs")
    return {
      accepted: true,
      help: "Briar delays nova and ward. Shoot carts and thorns. Sword avoids brood fire. Stop both casts for an extra rare roll. Use !rule style bow if rare==1 against shockwaves. Basin moths use ward too. Other hazards include drones, leech and haste.",
      example: "!rule style musket if nova==1",
    };
  if (c === "stock")
    return {
      accepted: true,
      help: "Check a material with !stock river-glass or !stock flour. For costs use fletch, reel, bind, hoist or starch. Banked goods can still spoil.",
      example: "!stock starch",
    };
  if (c === "temper")
    return {
      accepted: true,
      help: "Stored gear during travel. Spend 1 glass for +1 or 3 for the next tier. At Engineering 30 add silver to a tier step for its max roll. Costs 4 Silver and 4 Salt extra.",
      example: "!temper 44 1 silver",
    };
  if (c === "recipes")
    return {
      accepted: true,
      help: "For costs and gear requirements try !help reel, fletch, temper, reforge, bind, starch or hoist. Check supplies with !stock.",
      example: "!help temper",
    };
  if (!c)
    return {
      accepted: true,
      help:
        "!hero for skills, !risk for stakes. !risk edge skips trail leaders. !help defence, !bag, !item N, !help recipes, !status, !skills, !help city, !help style. Decisions: " +
        decisions +
        ".",
      example: example("defence"),
    };
  if (!context(c)) return { accepted: false, hint: unknown };
  if (c === "defence")
    return {
      accepted: true,
      help: "Guard or press when an elite or Titan warns. Check hp, friends and phase. Use !rule defence guard if rare==1 for a rare leader’s double ring. Guard stops attacks to reduce the next hit. Default uses !risk.",
      example: example(c),
    };
  if (c === "cargo")
    return {
      accepted: true,
      help:
        "On Basin pickup choose recall or default. Recall delivers the load and ends the route. Full pace at Hauling " +
        recallLevel +
        ". Check ticks left, load, saved this visit and level. !mill goes first. 8 barley yields 12 flour, 16 at Hauling " +
        millLevel +
        ".",
      example: example(c),
    };
  if (c === "pack")
    return {
      accepted: true,
      help:
        "Hauling " +
        packLevel +
        ". Before a hunt, stash the lowest # spare magic drop. Skips crafts and offers. Check level, bag, room.",
      example: example(c),
    };
  return {
    accepted: true,
    help:
      "Choose " +
      choices[c].join(", ") +
      " or default. Check " +
      (c === "style" ? styleChecks : sensors[c]).join(", ") +
      (c === "site" ? " (city plus banked at that site)." : ".") +
      (c === "style"
        ? " !help packs. Drill=1 paired (6+) Sword. Reaper=1 solo (7+) Musket. Hunting " +
          parryLevel +
          " Sword + blade parries swing 3. Sweep=Opal order (8+)."
        : c === "hunt"
          ? " Snare at Hunting " +
            snareLevel +
            " spends 1 glass to delay a charge " +
            snareTicks / 10 +
            " s. Hunting " +
            aimLevel +
            ": Bow +" +
            aimDamage +
            " during Snare. Hunting " +
            counterLevel +
            " gives Musket +" +
            counterDamage +
            " in the last second of a moving trail charge."
          : c === "lift"
            ? " At Engineering " +
              braceLevel +
              ", spend 1 glass for " +
              braceTicks / 10 +
              " s more on the lift."
            : c === "haul"
              ? " At Hauling " +
                dashLevel +
                ", spend 1 banked glass to run " +
                dashBonus +
                "% faster with a hunt drop."
              : ""),
    example: c === "hunt" ? "!rule hunt snare if friends>=1" : example(c),
  };
}

// Only known decision names, validated row numbers and fixed examples can reach a reply.
export function hint(message: string, rows: number) {
  const [op, c, action, keyword, test] = message.split(" ");
  if (op === "!retreat") return "In the Basin, try !retreat hp <= 3";
  if (!c || !context(c) || op === "!rules") return unknown;
  if (op === "!clear") return rows ? "Use !clear " + c + "." : "Check !rules " + c + " first.";
  if (op === "!set" || op === "!move" || op === "!remove") {
    if (!rows) return "Add a row first. Try " + example(c);
    if (op === "!set" && action && /^[1-4]$/.test(action) && Number(action) <= rows)
      return "Use a whole number from 0 to 9999. Try !set " + c + " " + Number(action) + " 150";
    return "Use " + (rows === 1 ? "row 1" : "rows 1 to " + rows) + ". Check !rules " + c;
  }
  if (op === "!rule" && rows >= maxRows)
    return "All " + maxRows + " rows are full. Check !rules " + c + " before removing one.";
  if (!action || !allowed(c, action) || op === "!else")
    return (
      "Choose " +
      choices[c].join(", ") +
      " or default. Try " +
      (op === "!else" ? "!else " + c + " " + choices[c][0] : example(c))
    );
  const sensor = test?.match(/^[a-z]+/)?.[0];
  if (c === "site" && action === "default" && sensor === "stock")
    return "Stock needs a named site. Try " + example(c);
  if (keyword === "if" && sensor && !sensors[c].some((k) => k === sensor))
    return "Check " + sensors[c].join(", ") + ". Try " + example(c);
  return "Use <, <=, ==, !=, >= or > with 0 to 9999 and no spaces. Try " + example(c);
}

export function inspect(actor: Actor, c: string) {
  if (!context(c)) return;
  const p = actor.plans?.find((p) => p.context === c);
  return p
    ? { ...p, rows: p.rows.slice(), last: p.last && { ...p.last } }
    : { context: c, rows: [], fallback: "default" };
}

export function checksPack(actor: Actor) {
  const plan = actor.plans?.find((p) => p.context === "style");
  return plan && compile(plan)?.keys.some((key) => packChecks.some((sensor) => sensor === key));
}

export function decide<C extends Context>(
  actor: Actor,
  c: C,
  tick: number,
  values: Inputs<C>,
  legal: (action: string) => boolean = () => true,
) {
  const plan = actor.plans?.find((p) => p.context === c);
  if (!plan) return "default";
  const compiled = compile(plan);
  if (!compiled) return "default";
  const options = actions(plan);
  const params = compiled.keys.map((key, i) => {
    const value: number | ((id: string) => number) = values[key as keyof Inputs<C>];
    return typeof value === "function" ? value(options[i]!) : value;
  });
  for (const a of options) params.push(Number(a === "default" || legal(a)));
  const fallbackAllowed = params.pop();
  const result = runDecision(compiled.program, Array(MEMORY_SLOTS).fill(0), () => 0, params);
  const matched = result.action && syscall(result.action.id)?.name === "work";
  const rule = matched && (result.rule < plan.rows.length || fallbackAllowed) ? result.rule + 1 : 0;
  const action = options[rule - 1] ?? "default";
  plan.last = { rule, action, at: tick };
  return action;
}

function validResult(c: Context, value: string) {
  if (c === "pack")
    return (
      value === "default" ||
      (typeof value === "string" &&
        /^stash #[1-9][0-9]*$/.test(value) &&
        Number.isSafeInteger(Number(value.slice(7))))
    );
  return (
    (choices[c].includes(value) && value !== "match") ||
    ((c === "make" || c === "lift" || c === "haul" || c === "cargo") && value === "default") ||
    (c === "job" && ["oil", "iron", "still", "forge", "lift"].includes(value)) ||
    (c === "site" && value === "home")
  );
}
export function applied(actor: Actor, c: Context, action: string) {
  const last = actor.plans?.find((p) => p.context === c)?.last;
  if (last) last.applied = action;
}

type Deposit = { id: string; name: string; stock: number; banked: number };
export function stockTotal(
  stores: Record<string, number> | undefined,
  name: string,
  banked: number,
) {
  return (stores?.[name] ?? 0) + banked;
}
export function chooseSite<S extends Deposit>(
  owner: Actor | undefined,
  tick: number,
  stores: Record<string, number> | undefined,
  member: { site: S; saved: number; wounds: number },
  sites: S[],
  ticks: number,
  reachable: (site: S) => boolean,
) {
  if (!owner?.plans?.some((p) => p.context === "site")) return;
  const siteFor = (id: string) => sites.find((s) => s.id === id);
  const choice = decide(
    owner,
    "site",
    tick,
    {
      ticks,
      saved: member.saved,
      wounds: member.wounds,
      stock(id) {
        const site = siteFor(id);
        // Rule thresholds stop at 9999. Keep larger stores inside the VM integer range.
        return site ? Math.min(10000, stockTotal(stores, site.name, site.banked)) : 0;
      },
    },
    (id) => {
      const site = siteFor(id);
      return !!site?.stock && reachable(site);
    },
  );
  if (choice !== "default") member.site = siteFor(choice)!;
  applied(owner, "site", member.site.stock && reachable(member.site) ? member.site.id : "home");
}

export function carryHome(
  town: { tick: number; crew: (Actor & { xp?: { hauling?: number } })[] } | undefined,
  runner: {
    index: number;
    state: string;
    recall: boolean;
    nextSite: unknown;
    millOrder: boolean;
    bundle: number;
    saved: number;
  },
  ticks: number,
) {
  runner.state = "back";
  if (!town || !runner.bundle || runner.recall || runner.nextSite || runner.millOrder) return;
  const owner = town.crew[runner.index];
  if (!owner?.plans?.some((p) => p.context === "cargo")) return;
  const action = decide(owner, "cargo", town.tick, {
    ticks,
    load: runner.bundle,
    saved: runner.saved,
    level: haulingLevel(owner),
  });
  applied(owner, "cargo", action);
  if (action === "recall") runner.recall = true;
}

export function openLift(
  town: { tick: number; glass: number; setGlass: number; brace?: { by: number; at: number } },
  operator: Actor & { index: number; stash: number; xp?: { engineering?: number } },
  solo: boolean,
) {
  const level = engineeringLevel(operator);
  const glass = operator.stash;
  const duration = liftDuration(operator, solo, town.glass);
  const action = decide(
    operator,
    "lift",
    town.tick,
    { glass, level },
    () => level >= braceLevel && glass > 0,
  );
  applied(operator, "lift", action);
  if (action !== "brace") return duration;
  operator.stash--;
  town.setGlass++;
  town.brace = { at: town.tick, by: operator.index };
  return duration + braceTicks;
}

type Runner = Actor & { stash: number; xp?: { hauling?: number }; dash?: number };

export function haulDrop(
  town: { tick: number; open: number; setGlass: number },
  runner: Runner,
  id: number,
) {
  const level = haulingLevel(runner);
  const glass = runner.stash;
  const action = decide(
    runner,
    "haul",
    town.tick,
    { ticks: town.open || 9999, level, glass },
    () => level >= dashLevel && glass > 0,
  );
  applied(runner, "haul", action);
  if (action !== "dash") return;
  runner.stash--;
  town.setGlass++;
  runner.dash = id;
}

export function validateDash(
  runner: Runner & {
    role: number;
    direction: number;
    progress: number;
    rescue?: unknown;
    loot?: { id: number; state: string }[];
  },
) {
  if (runner.dash === undefined) return;
  if (
    haulingLevel(runner) < dashLevel ||
    ![5, 7].includes(runner.role) ||
    runner.direction !== -1 ||
    !runner.progress ||
    runner.rescue ||
    !runner.loot?.some((piece) => piece.id === runner.dash && piece.state === "carried")
  )
    throw Error("Invalid dash");
}
