// Tick-stamped contacts belong to the target. A late viewer needs every
// attacker, even when several blows land between consecutive frames.
type Contact = { at: number; name: string; crit?: true; serial?: number; rare?: boolean };
type Target = { contacts?: Contact[] };
export const lifetime = 20;

export function impact(target: Target, at: number, name: string, crit = false) {
  target.contacts ??= [];
  target.contacts.push(crit ? { at, name, crit } : { at, name });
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

export function validate(target: Target, tick: number, crew: { name: string }[], nextLoot = 0) {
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
