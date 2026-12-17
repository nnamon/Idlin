import { fitted } from "./kiln.ts";
import { type Actor, applied, decide } from "./programs.ts";

type Worker = Actor &
  Parameters<typeof fitted>[0] & {
    embroidery?: { client?: unknown } | null;
  };
type Town<T> = {
  crew: T[];
  tick: number;
  iron: number;
  freight?: { porter?: unknown } | null;
  kiln: { maker: T } | null;
};

export function requested(crew: Actor[]) {
  return crew.some((m) => m.plans?.some((p) => p.context === "make"));
}

// Both lists arrive in the workshop's ordinary tie order. Each refusal
// removes one action for one citizen. A second choice can displace a first
// choice, so keep the tentative winners in contention until nobody moves.
export function choose<T extends Worker>(
  town: Town<T>,
  orders: number,
  glass: T[],
  looms: T[][],
  booked?: T,
) {
  const iron = Math.max(0, town.iron - Number(!!town.freight?.porter));
  const offers = town.crew
    .filter((m) => m !== booked && m.plans?.some((p) => p.context === "make"))
    .map((m) => ({
      m,
      glass: glass.includes(m),
      weave: orders > 0 && looms.some((side) => side.includes(m)),
      choice: "",
    }));
  const requests = new Map(offers.map((o) => [o.m, o]));
  for (;;) {
    for (const o of offers) {
      if (o.choice) continue;
      o.choice = decide(o.m, "make", town.tick, { held: fitted(o.m), iron, orders }, (a) =>
        a === "glass" ? o.glass : o.weave,
      );
    }
    const caster = glass.find((m) => requests.get(m)?.choice === "glass");
    const weavers = looms
      .flatMap((side) => side.filter((m) => requests.get(m)?.choice === "weave").slice(0, 1))
      .slice(0, orders);
    let retry = false;
    for (const o of offers) {
      if (o.choice === "glass" && o.m !== caster) {
        o.glass = false;
        o.choice = "";
        retry = true;
      }
      if (o.choice === "weave" && !weavers.includes(o.m)) {
        o.weave = false;
        o.choice = "";
        retry = true;
      }
    }
    if (!retry) return { caster: caster ?? glass.find((m) => !weavers.includes(m)), weavers };
  }
}

export function record<T extends Worker>(town: Town<T>) {
  for (const m of town.crew) {
    if (!m.plans?.some((p) => p.context === "make")) continue;
    applied(
      m,
      "make",
      town.kiln?.maker === m ? "glass" : m.embroidery?.client ? "weave" : "default",
    );
  }
}
