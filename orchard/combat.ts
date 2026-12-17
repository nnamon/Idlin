// Tick-stamped contacts belong to the target. A late viewer needs every
// attacker, even when several blows land between consecutive frames.
type Contact = {
  at: number;
  name: string;
  crit?: true;
  damage?: number;
  finish?: true;
  burst?: number;
  serial?: number;
  rare?: boolean;
};
type Target = { contacts?: Contact[]; entry?: number };
export const lifetime = 20;

export function impact(
  target: Target,
  at: number,
  name: string,
  crit: boolean,
  damage: number,
  remaining: number,
) {
  target.contacts ??= [];
  const contact: Contact = { at, name, damage };
  if (crit) contact.crit = true;
  if (remaining <= 0) contact.finish = true;
  target.contacts.push(contact);
  return contact;
}

// Ignore loot awards, including those on the finishing tick. Older
// contacts have no damage breakdown.
export function followedHit(target: Target, name: string, clock: number) {
  const hit = target.contacts?.findLast(
    (c) => c.name === name && c.serial === undefined && c.at <= clock,
  );
  if (!hit?.damage || clock - hit.at >= 9) return;
  return hit;
}

export function award(target: Target, at: number, name: string, serial: number, rare: boolean) {
  target.contacts ??= [];
  target.contacts.push({ at, name, serial, rare });
}

export function expire(target: Target, tick: number) {
  const list = target.contacts;
  if (!list || tick - list[0]!.at < lifetime) return;
  const first = list.findIndex((c) => tick - c.at < lifetime);
  if (first < 0) delete target.contacts;
  else list.splice(0, first);
}

export function validate(
  target: Target,
  tick: number,
  crew: { name: string }[],
  nextLoot = 0,
  secondRank = 0,
) {
  const list = target.contacts;
  if (list === undefined) return;
  if (!Array.isArray(list) || !list.length || list.length > crew.length * lifetime * 2)
    throw Error("Invalid combat history");
  let last = Math.max(0, tick - lifetime + 1);
  const seen = new Set<string>();
  for (const c of list) {
    if (
      !c ||
      !Number.isSafeInteger(c.at) ||
      c.at < last ||
      c.at > tick ||
      !crew.some((m) => m.name === c.name) ||
      (c.damage !== undefined &&
        (!Number.isSafeInteger(c.damage) || c.damage < 1 || c.serial !== undefined)) ||
      (c.finish !== undefined && (c.finish !== true || c.damage === undefined)) ||
      (c.burst !== undefined &&
        (!c.finish ||
          target.entry !== c.at ||
          c.burst !== Math.floor(secondRank / 2) ||
          c.burst < 1)) ||
      (c.crit !== undefined && c.crit !== true) ||
      (c.serial === undefined
        ? c.rare !== undefined
        : c.crit !== undefined ||
          !Number.isSafeInteger(c.serial) ||
          c.serial < 1 ||
          c.serial >= nextLoot ||
          typeof c.rare !== "boolean")
    )
      throw Error("Invalid combat contact");
    const key = c.serial === undefined ? `${c.at}/${c.name}` : String(c.serial);
    if (seen.has(key)) throw Error("Duplicate combat contact");
    seen.add(key);
    last = c.at;
  }
}
