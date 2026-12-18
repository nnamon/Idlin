import { backLineTarget, basinPace, inPursuit, type Scout, sweepTarget } from "./basinCombat.ts";
import { basinDeadline, type Carrier } from "./basinDelivery.ts";
import { drillGuard, reaperRush } from "./combat.ts";
import { bankGuards, fieldEngines } from "./content.ts";
import { name as jewelName } from "./jewels.ts";
import type { Piece } from "./loot.ts";
import { fastReturn } from "./progression.ts";
import { parries } from "./styles.ts";
import { tendingWard } from "./ward.ts";

type Member = Scout & Carrier & { priorDeck: number; deckPath: { length: number } };
type Field = { tick: number; crew: Member[]; mill: Carrier["site"] };
type Town = { journeys: number; expedition?: unknown; crew: Parameters<typeof parries>[1][] };
type Attack = { charge: number; rootUntil?: number; target?: object | null };
type Pack = Attack & { spent?: boolean };
type Hunter = { role: number; fighting: boolean; stun: number };
const engines: Record<string, { name: string }> = fieldEngines;
const guards: Record<string, { name: string }> = bankGuards;
export function fleeingDrake(member: Member) {
  const site = member.site;
  return site.hp && inPursuit(site, member) && (!site.target || site.target === member);
}

// The last recovery can belong to a previous trip. Only explain a
// wounded return while that trip is still under way.
function retreatReason(member: Member, world: Field) {
  if (
    member.state !== "back" ||
    member.bundle ||
    member.nextSite ||
    !member.wounds ||
    !member.recall
  )
    return;
  const last = member.lastRecovery;
  if (!world || last?.action !== "return") return;
  // A hurt decision belongs to this trip and clears on delivery or rerouting.
  if (last.hurt) return last.reason;
  if (last.hp !== 5 - member.wounds) return;
  // An empty-handed scout walks one pace per tick after the decision.
  // A previous trip can end at the same HP but has an earlier decision tick.
  const walked = member.returnLength == null ? 0 : (member.returnLength - member.run) / basinPace;
  if (world.tick - last.tick === Math.round(walked)) return last.reason;
}

const returnTags: Record<string, string> = {
  rule: "Rule return",
  fault: "Rule fault",
  wounded: "Wound limit",
  ordered: "Recalled",
};

export function fieldActivity(member: Member, world: Field) {
  const site = member.site;
  const resource = site.name.toLowerCase();
  const opponent = site.springDrake
    ? "Spring drake"
    : site.engine
      ? engines[site.engine]?.name
      : guards[site.guard ?? ""]?.name;
  switch (member.state) {
    case "out":
      if (member.unloading) return "Unloading";
      if (world.crew.length > 20 && member.deckAt) {
        if (member.deckAt > member.priorDeck) return "Boarding";
        if (member.deckAt === member.priorDeck) return "Waiting for the stairs";
      }
      if (member.deckAt) return "Going ashore";
      return site === world.mill ? "Taking barley to the mill" : "Going for " + resource;
    case "mill":
      return "Milling barley";
    case "approach":
    case "gather":
      return "Gathering " + resource;
    case "fight":
      return opponent ? "Facing the " + opponent.toLowerCase() : "Fighting";
    case "hurt":
      return "Wounded";
    case "fallen":
      return "Killed by the " + (opponent ?? "guard").toLowerCase();
    case "back":
      if (fleeingDrake(member)) return "Fleeing the spring drake";
      if (member.millOrder && member.bundle) return "To the mill via the quay";
      if (member.bundle) return "Delivering " + basinCargo(member).toLowerCase();
      if (member.nextSite) return "Changing routes";
      return (
        returnTags[retreatReason(member, world) ?? ""] ??
        (member.wounds >= 4 ? "Wound limit" : member.recall ? "Recalled" : "Site empty")
      );
    case "home":
      if (member.deckAt < member.deckPath.length && world.tick < basinDeadline) {
        if (world.crew.length > 20 && member.deckAt < member.priorDeck) return "Going ashore";
        if (member.delay) return member.unloading ? "Unloading" : "At the quay";
        return member.deckAt === member.priorDeck && (member.deckAt > 0 || world.crew.length > 20)
          ? "Waiting for the stairs"
          : "Boarding";
      }
      return tendingWard(member, world.tick) ? "Charging the shield" : "Aboard";
    case "stranded":
      return "Left behind";
  }
}

export function fieldDelivery(member: Member) {
  const details = [];
  if (member.bundle) details.push(member.bundle + " carried");
  if (member.nextSite) details.push("Next: " + member.nextSite.name.toLowerCase());
  else if (member.state === "out" && member.unloading)
    details.push("Next: " + member.site.name.toLowerCase());
  else if (member.state === "fight") details.push(member.site.name);
  details.push(member.saved + " banked");
  if (member.lostKit && Object.keys(member.lostKit).length) details.push("Gear lost");
  if (member.pendingHunting) details.push("+" + member.pendingHunting + " Hunting XP pending");
  return details.join(" · ");
}

export function basinCargo(member: Member) {
  if (!member.bundle) return "";
  if (member.site.name === "Watermill") return member.milled ? "Flour" : "Barley";
  return member.site.name;
}
export function fieldTag(m: Member, world: Field, town: Town) {
  if (m.hoisted) return "Hoist torn · #" + m.hoisted;
  switch (m.state) {
    case "fight":
      return "Fighting";
    case "fallen":
      return "Fallen";
    case "hurt":
      return "Wounded";
    case "back":
      if (fleeingDrake(m)) return "Fleeing";
      if (m.millOrder && m.bundle) return "Mill";
      if (m.bundle) return (town.expedition && fastReturn(town.crew[m.index], m)) || "Delivering";
      return m.nextSite ? "Rerouting" : fieldActivity(m, world);
    case "out":
      return m.unloading
        ? "Unloading"
        : m.deckAt
          ? m.deckAt === m.priorDeck
            ? "Queued"
            : m.deckAt > m.priorDeck
              ? "Boarding"
              : "Ashore"
          : "Outbound";
    case "gather":
    case "approach":
      return "Gathering";
    case "mill":
      return "Milling";
    case "home":
      if (tendingWard(m, world.tick)) return "Shield";
      if (m.deckAt >= m.deckPath.length) return "Aboard";
      if (m.delay) return m.unloading ? "Unloading" : "Quay";
      return m.deckAt === m.priorDeck ? "Queued" : m.deckAt > m.priorDeck ? "Boarding" : "Ashore";
    default:
      return "Left behind";
  }
}
function swept(world: Field, member: Member, town: Town) {
  const site = member.site;
  return (
    site?.hp && site.charge > 0 && sweepTarget(town.journeys ?? 0, site, world.crew) === member
  );
}
export function fieldDetail(m: Member, world: Field, town: Town) {
  if (m.state === "fallen")
    return (
      Math.ceil((80 - world.tick + m.fell) / 10) +
      " s" +
      (Object.keys(m.lostKit ?? {}).length ? "  Gear lost" : "")
    );
  if (fleeingDrake(m)) return m.wounds === 4 ? "Fatal hit" : "Pursued";
  if (swept(world, m, town)) return "Sweep · Mix styles";
  if (m.state === "fight" || m.state === "hurt") {
    if (
      m.state === "fight" &&
      m.site.target === m &&
      m.site.charge > 0 &&
      parries(town.journeys, town.crew[m.index], m)
    )
      return "Reaper · Parry ready";
    if (m.wounds === 4)
      return m.push || (m.site.springDrake && m.style === "Sword") ? "Fatal hit" : "Safety limit";
    if (backLineTarget(town.journeys, m, world.crew)) return "Quartz · Back line";
    if (
      m.state === "fight" &&
      m.site.engine === "reaper" &&
      world.tick >= m.site.rootUntil &&
      reaperRush(
        town.journeys ?? 0,
        m.site,
        world.crew.filter((other) => other.site === m.site && other.state === "fight").length,
      )
    )
      return "Reaper · Fast swing";
    const guard = drillGuard(town.journeys ?? 0, m.site, world.crew);
    if (guard && m.state === "fight") return m.site.name + " · Guard −" + guard;
    return m.push ? "Pushing" : m.retreatRule ? "Retreat rule" : m.site.name;
  }
  if (m.nextSite) return "Next  " + m.nextSite.name;
  if (m.bundle) return basinCargo(m) + "  " + m.bundle;
  if (m.state === "out" || m.state === "gather" || m.state === "approach") return m.site.name;
  return m.saved + " banked";
}
export function shortDanger(danger: string) {
  if (danger.startsWith("Hit ·")) return "Hit";
  if (danger.includes("/5 wounds")) return "";
  return danger === "Incoming strike" ? "Incoming" : danger;
}

function warning(foe: Attack, tick: number) {
  if (foe.charge > 0 && tick >= (foe.rootUntil ?? 0))
    return foe.charge <= 10 ? "Incoming strike" : "Targeted";
  return "";
}
export function trailDanger(world: { tick: number; packs: Pack[] }, member: Hunter) {
  if (!member.fighting) return "";
  if (member.stun > 0) return "Staggered";
  const pack = world.packs[member.role - 5];
  return pack && !pack.spent && pack.target === member ? warning(pack, world.tick) : "";
}
export function fieldDanger(world: Field, member: Member, town: Town) {
  if (member.state === "fallen") return "Fallen";
  if (member.state === "hurt") return "Hit · " + member.wounds + "/5";
  const site = member.site;
  if (
    site?.hp &&
    (member.state === "fight" || inPursuit(site, member)) &&
    (site.target === member || swept(world, member, town))
  ) {
    const danger = warning(site, world.tick);
    if (danger) return danger;
  }
  return member.wounds && member.run > 0 ? member.wounds + "/5 wounds" : "";
}

type Worker = Hunter & { index: number; action: string; load?: number };
type Voyage = Town & { tick: number; packs: Pack[]; expedition?: Field | null };

export function status(town: Voyage, worker: Worker, cargo: string[]) {
  const field = town.expedition;
  if (!field) {
    const danger = trailDanger(town, worker);
    const load = worker.load && cargo[worker.role] ? worker.load + " " + cargo[worker.role] : "";
    if (load && worker.action.startsWith("Carrying "))
      return ["Carrying " + load, danger].filter(Boolean).join(" · ");
    return [worker.action, danger, load].filter(Boolean).join(" · ");
  }
  const scout = field.crew[worker.index];
  if (!scout) return "Waiting to board";
  const parts = ["Basin", fieldActivity(scout, field)];
  const danger = fieldDanger(field, scout, town);
  if (danger === "Incoming strike" || danger === "Targeted") parts.push(danger);
  if (scout.state === "fight" || scout.state === "hurt") {
    parts.push(scout.style);
    const detail = fieldDetail(scout, field, town);
    if (detail !== scout.site.name) parts.push(detail);
  }
  parts.push(scout.wounds + "/5 wounds", fieldDelivery(scout));
  return parts.join(" · ");
}

type Entry = [label: string, count: number, item?: Piece["item"]];
type Group = [heading: string, entries: Entry[]];
export function fieldInventory(
  field: Field,
  member: Member,
  bag: Piece[] | undefined,
  kit: Record<string, number>,
): Group[] {
  const plan: string[] = [];
  if (member.state === "fallen") plan.push("Recover aboard");
  else if (member.state === "stranded") plan.push("Left behind");
  else if (member.state === "home") plan.push("Stay aboard");
  else if (member.recall) plan.push("Return to the city");
  else if (member.nextSite) plan.push("Next · " + member.nextSite.name);
  else if (member.site === field.mill) plan.push(member.milled ? "Deliver flour" : "Mill barley");
  else if (member.millOrder) plan.push("Mill the barley");
  else if (member.state === "back") plan.push("Return to the quay");
  else plan.push("Gather " + member.site.name.toLowerCase());
  if (member.site.hp && ["out", "hurt", "fight"].includes(member.state))
    plan.push(member.push ? "Stay at four wounds" : "Retreat at four wounds");
  return [
    ["Plan", plan.map((line) => [line, 1])],
    ["Carried", member.bundle ? [[basinCargo(member), member.bundle]] : []],
    [
      "Banked",
      Object.entries(member.deliveries ?? (member.saved ? { "Earlier cargo": member.saved } : {})),
    ],
    [
      "Lost gear",
      Object.entries(member.lostKit ?? {}).map(([label, count]) => {
        // The expedition keeps the town bag until the scouts return.
        const piece = bag?.find((p) => label.startsWith("#" + p.id + " "));
        if (piece?.item.rarity === "guard") return [label, count, piece.item];
        return [piece?.item.level ? label + " · Level " + piece.item.level : label, count];
      }),
    ],
    [
      "Worn",
      Object.entries(kit).map(([name, count]) =>
        member.jewel && name.endsWith(" " + jewelName(member.jewel))
          ? [name, count, member.jewel]
          : [name, count],
      ),
    ],
    ["Style", [[member.style, 1]]],
  ];
}
