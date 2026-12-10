// Viewer messages as a stream: a full message, then after each tick only what
// changed since the message before it. The world server keeps one writer for
// all its viewers and each viewer keeps a reader. The reader's world after a
// change is the world `readMessage` reads from the full message of the same
// tick, and the writer puts the world's hash in every HASH_TICKS'th change so
// that the reader can check it.
//
// A change is JSON:
//
//   { from, w, a, g?, k?, hash?, blows, knocks, falls, takes, calls?, aidWalks?, boarded? }
//
// `from` is the tick of the world it changes. `w` holds a patch for each field
// of the world's state that changed, other than its actors. `a` holds a row for
// each actor that changed or came into the world, `[id, key, patch, key,
// patch, …]`, where each key is an index into the key table and a negative key
// `-1 - index` removes that field. `g` lists the ids of actors that left. The
// key table is sent whole with a full message (`keys`), and `k` lists the
// names a change adds to its end. The tick's happenings are as `viewerMessage`
// writes them.
//
// A patch of a value is the new value if that is a number, string, boolean or
// null; a list of one item to replace it with that item, an object or list;
// or an object of patches by key or list index, with "-" listing the keys
// removed, "<" how many items a list drops from its front (laid first) and
// "#" the list's new length.

import type { Atlas } from "./atlas.ts";
import { isInt32 } from "./hash.ts";
import type { TileMap } from "./map.ts";
import { FLAG_NONE } from "./orders.ts";
import {
  type Actor,
  ADVENTURER,
  groundOf,
  happenedFields,
  happenedOf,
  hashWorld,
  type Kinds,
  type Message,
  messageOf,
  type Programs,
  parseJson,
  readMessageData,
  SnapshotError,
  unsentOf,
  viewerData,
  type World,
  type WorldEvent,
} from "./world.ts";

/** Every this many ticks a change carries the world's hash. */
export const HASH_TICKS = 100;

/** What a viewer sends the server to be sent a full message next. */
export const RESYNC = "resync";

/** The world's fields that are not part of its state, and its actors, which go by row. */
const NOT_STATE: ReadonlySet<string> = new Set(["atlas", "programs", "kinds", "actors"]);

type Fields = Record<string, unknown>;

const isObject = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** A deep copy of a value as JSON would carry it: fields that are undefined are left out. */
function copy(value: unknown): unknown {
  if (typeof value !== "object" || value === null) return value === undefined ? null : value;
  if (Array.isArray(value)) return value.map(copy);
  const out: Fields = {};
  for (const key of Object.keys(value)) {
    const item = (value as Fields)[key];
    if (item !== undefined) out[key] = copy(item);
  }
  return out;
}

/** Whether two values are the same as JSON would carry them. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false;
    return true;
  }
  if (Array.isArray(b)) return false;
  // The world's objects and their copies are plain, so `in` loops see only their own fields.
  let count = 0;
  for (const key in a) {
    const item = (a as Fields)[key];
    if (item === undefined) continue;
    count++;
    if (!same(item, (b as Fields)[key])) return false;
  }
  for (const key in b) if ((b as Fields)[key] !== undefined) count--;
  return count === 0;
}

/** The patch that sets a value outright. */
const whole = (value: unknown): unknown =>
  typeof value === "object" && value !== null ? [copy(value)] : value;

/**
 * The patch from `prev`, a copy as `copy` makes, to `next`, or undefined if
 * they are the same. An object or list with more than half its entries
 * changed is sent whole.
 */
function patchOf(prev: unknown, next: unknown): unknown {
  if (prev === next) return undefined;
  if (typeof next !== "object" || next === null) return next === undefined ? null : next;
  if (typeof prev !== "object" || prev === null || Array.isArray(prev) !== Array.isArray(next))
    return [copy(next)];
  let out: Fields | undefined;
  let changed = 0;
  if (Array.isArray(next)) {
    const before = prev as unknown[];
    // A walker's path loses the tiles it has stepped onto from its front.
    const dropped = before.length - next.length;
    if (dropped > 0 && next.every((item, i) => same(before[i + dropped], item)))
      return { "<": dropped };
    const shared = Math.min(before.length, next.length);
    for (let i = 0; i < shared; i++) {
      if (same(before[i], next[i])) continue;
      const patch = patchOf(before[i], next[i]);
      if (patch === undefined) continue;
      out ??= {};
      out[i] = patch;
      changed++;
    }
    if (before.length !== next.length) {
      out ??= {};
      out["#"] = next.length;
      for (let i = shared; i < next.length; i++) out[i] = whole(next[i]);
    }
    if (out === undefined) return undefined;
    return changed * 2 > shared ? [copy(next)] : out;
  }
  // A copy holds no undefined fields, so every field of `prev` counts.
  const before = prev as Fields;
  const after = next as Fields;
  let entries = 0;
  let kept = 0;
  for (const key in after) {
    const item = after[key];
    if (item === undefined) continue;
    entries++;
    const had = before[key];
    if (had !== undefined) kept++;
    const patch = had === undefined ? whole(item) : patchOf(had, item);
    if (patch === undefined) continue;
    out ??= {};
    out[key] = patch;
    changed++;
  }
  let fields = 0;
  for (const _ in before) fields++;
  if (kept < fields) {
    out ??= {};
    out["-"] = Object.keys(before).filter((key) => after[key] === undefined);
  }
  if (out === undefined) return undefined;
  return changed * 2 > entries ? [copy(next)] : out;
}

const bad = (what: string): SnapshotError => new SnapshotError(`viewer change: ${what}`);

/** `prev` with `patch` laid on it. Nothing in `prev` is changed; what the patch touches is new. */
function applied(prev: unknown, patch: unknown): unknown {
  if (typeof patch !== "object" || patch === null) return patch;
  if (Array.isArray(patch)) {
    if (patch.length !== 1) throw bad("a replacement is not one item");
    return patch[0];
  }
  const changes = patch as Fields;
  if (Array.isArray(prev)) {
    const front = changes["<"];
    if (front !== undefined && (!isInt32(front) || front < 1 || front > prev.length))
      throw bad("a list's front is out of range");
    const out = prev.slice(front ?? 0);
    const length = changes["#"];
    if (length !== undefined) {
      if (!isInt32(length) || length < 0 || length > out.length + Object.keys(changes).length)
        throw bad("a list's length is out of range");
      out.length = length;
    }
    for (const key of Object.keys(changes)) {
      if (key === "#" || key === "<") continue;
      const i = Number(key);
      if (!Number.isInteger(i) || i < 0 || i >= out.length)
        throw bad("a list index is out of range");
      out[i] = applied(out[i], changes[key]);
    }
    for (let i = 0; i < out.length; i++) if (!(i in out)) throw bad("a list is left with a gap");
    return out;
  }
  if (!isObject(prev)) throw bad("a patch is for an object that is not there");
  const out: Fields = { ...prev };
  for (const key of Object.keys(changes)) {
    if (key === "-") {
      const removed = changes[key];
      if (!Array.isArray(removed)) throw bad("removed keys are not a list");
      for (const name of removed) if (typeof name === "string") delete out[name];
      continue;
    }
    if (key === "__proto__") throw bad("a key is not allowed");
    out[key] = applied(prev[key], changes[key]);
  }
  return out;
}

/** The fields `unsentOf` gives for one kind of actor, and the names of those it sets. */
interface Unsent {
  readonly values: Fields;
  readonly named: ReadonlySet<string>;
}

/** An actor as the viewers last read it, with the unsent fields it was read with and its field count. */
interface Row {
  readonly fields: Fields;
  unsent: Unsent | null;
  /** What the unsent fields were chosen by (`unsentFor`): the actor's kind, program and pack, and whether it had a flag. */
  kind: string;
  program: string;
  pack: number;
  flagged: boolean;
  size: number;
  /**
   * The actor's field names when the row was last brought up to it, those of
   * them it is sent, and their values in `fields` in the same order.
   */
  names: readonly string[];
  live: readonly string[];
  kept: unknown[];
}

const newRow = (): Row => ({
  fields: {},
  unsent: null,
  kind: "",
  program: "",
  pack: 0,
  flagged: false,
  size: 0,
  names: [],
  live: [],
  kept: [],
});

/** Whether two lists of field names are the same, in the same order. */
function sameNames(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/**
 * The server's side: writes the full message a viewer starts from, and the
 * change after each tick, against a copy of the world as the viewers last
 * read it.
 */
export class MessageWriter {
  private readonly keys: string[] = [];
  private readonly index = new Map<string, number>();
  private ids: number[] = [];
  private rows: Row[] = [];
  private state: Fields = {};
  private at = -1;
  /** `unsentOf` by what it depends on, for `programs`; the values are never changed. */
  private unsent = new Map<string, Unsent>();
  private programs: Programs | null = null;

  /** The tick of the world the next change goes on from, or -1 before a full message. */
  get tick(): number {
    return this.at;
  }

  /** Forgets the world, so that the next message must be a full one. */
  reset(): void {
    this.at = -1;
    this.ids = [];
    this.rows = [];
    this.state = {};
  }

  /**
   * `viewerMessage` of the world with the key table beside it. The changes
   * that follow go on from this world.
   */
  full(world: World, events: readonly WorldEvent[] = []): string {
    this.ids = world.actors.map((a) => a.id);
    this.rows = world.actors.map((a) => {
      const row = newRow();
      this.diff(a, world.programs, row, null, () => 0);
      return row;
    });
    this.state = {};
    for (const [name, value] of Object.entries(world))
      if (!NOT_STATE.has(name) && value !== undefined) this.state[name] = copy(value);
    this.at = world.tick;
    return JSON.stringify({ ...viewerData(world, happenedOf(events)), keys: this.keys });
  }

  /** The change from the world of the last message to `world`, with the tick's happenings. */
  next(world: World, events: readonly WorldEvent[]): string {
    if (this.at < 0) throw new Error("a change needs a full message to go on from");
    const added: string[] = [];
    const key = (name: string): number => {
      let i = this.index.get(name);
      if (i === undefined) {
        i = this.keys.length;
        this.keys.push(name);
        this.index.set(name, i);
        added.push(name);
      }
      return i;
    };

    const w: Fields = {};
    const fields = world as unknown as Fields;
    for (const name of Object.keys(world)) {
      if (NOT_STATE.has(name)) continue;
      const value = fields[name];
      const prev = this.state[name];
      if (value === undefined) continue;
      const patch = prev === undefined ? whole(value) : patchOf(prev, value);
      if (patch === undefined) continue;
      w[name] = patch;
      this.state[name] = copy(value);
    }
    const dropped = Object.keys(this.state).filter((name) => fields[name] === undefined);
    for (const name of dropped) delete this.state[name];
    if (dropped.length > 0) w["-"] = dropped;

    const rows: unknown[][] = [];
    const gone: number[] = [];
    const ids: number[] = [];
    const kept: Row[] = [];
    let j = 0;
    for (const actor of world.actors) {
      while (j < this.ids.length && (this.ids[j] as number) < actor.id)
        gone.push(this.ids[j++] as number);
      const known = this.ids[j] === actor.id;
      const row: Row = known ? (this.rows[j++] as Row) : newRow();
      const ops: unknown[] = [actor.id];
      this.diff(actor, world.programs, row, ops, key);
      if (ops.length > 1) rows.push(ops);
      ids.push(actor.id);
      kept.push(row);
    }
    while (j < this.ids.length) gone.push(this.ids[j++] as number);
    this.ids = ids;
    this.rows = kept;
    const from = this.at;
    this.at = world.tick;

    const hash =
      world.tick % HASH_TICKS === 0
        ? hashWorld({
            ...world,
            actors: world.actors.map((a) => ({ ...a, ...unsentOf(a, world.programs) })),
          })
        : undefined;
    return JSON.stringify({
      from,
      w,
      a: rows,
      ...(gone.length === 0 ? {} : { g: gone }),
      ...(added.length === 0 ? {} : { k: added }),
      ...(hash === undefined ? {} : { hash }),
      ...happenedFields(happenedOf(events)),
    });
  }

  /** The fields a viewer is not sent for `actor`, at the values `readMessage` puts back. */
  private unsentFor(actor: Actor, programs: Programs): Unsent {
    if (programs !== this.programs) {
      this.programs = programs;
      this.unsent = new Map();
    }
    const adventurer = actor.kind === ADVENTURER;
    const flagged = adventurer && actor.flag !== FLAG_NONE;
    const by = `${adventurer ? (flagged ? "f" : "a") : "m"}${actor.pack > 0 ? actor.kind : ""}\n${actor.program}`;
    let unsent = this.unsent.get(by);
    if (unsent === undefined) {
      const values = unsentOf(actor, programs) as Fields;
      const named = new Set(Object.keys(values).filter((name) => values[name] !== undefined));
      unsent = { values, named };
      this.unsent.set(by, unsent);
    }
    return unsent;
  }

  /**
   * Brings `row` up to `actor` as a viewer sees it, pushing the changes onto
   * `ops` unless it is null. A field the viewer is not sent holds the shared
   * value it is read back as, which never changes, so while the actor's
   * unsent fields are those the row was last brought up to with, they are
   * skipped. The rest are copied, since the world changes them in place.
   */
  private diff(
    actor: Actor,
    programs: Programs,
    row: Row,
    ops: unknown[] | null,
    key: (name: string) => number,
  ): void {
    const flagged = actor.kind === ADVENTURER && actor.flag !== FLAG_NONE;
    const chosen =
      row.unsent !== null &&
      programs === this.programs &&
      row.kind === actor.kind &&
      row.program === actor.program &&
      row.pack === actor.pack &&
      row.flagged === flagged;
    const unsent = chosen ? (row.unsent as Unsent) : this.unsentFor(actor, programs);
    const { values, named } = unsent;
    const same = row.unsent === unsent;
    const fields = actor as unknown as Fields;
    const names = Object.keys(actor);
    if (same && sameNames(row.names, names) && this.live(row, fields, ops, key)) return;
    // The row's fields after this, and how many of them are new to it.
    let size = same ? named.size : 0;
    let fresh = 0;
    for (const name of names) {
      const fixed = named.has(name);
      if (fixed && same) continue;
      const value = fixed ? values[name] : fields[name];
      if (value === undefined) continue;
      size++;
      if (this.field(row.fields, name, value, fixed, ops, key)) fresh++;
    }
    if (!same)
      for (const name of named) {
        if (Object.hasOwn(actor, name)) continue;
        size++;
        if (this.field(row.fields, name, values[name], true, ops, key)) fresh++;
      }
    row.unsent = unsent;
    row.kind = actor.kind;
    row.program = actor.program;
    row.pack = actor.pack;
    row.flagged = flagged;
    row.names = names;
    row.live = names.filter((name) => !named.has(name));
    row.kept = row.live.map((name) => row.fields[name]);
    if (size - fresh < row.size && ops !== null) {
      // A field the actor no longer has, such as a down once it is over.
      for (const name of Object.keys(row.fields)) {
        const value = named.has(name) ? values[name] : fields[name];
        if (value !== undefined) continue;
        ops.push(-1 - key(name));
        delete row.fields[name];
      }
    }
    row.size = size;
  }

  /**
   * Brings the row's live fields up to the actor's, for an actor with the
   * same field names and unsent fields as when the row was last brought up to
   * it. Says false, having done only part, if one of them is undefined.
   */
  private live(
    row: Row,
    fields: Fields,
    ops: unknown[] | null,
    key: (name: string) => number,
  ): boolean {
    const { live, kept, fields: out } = row;
    for (let i = 0; i < live.length; i++) {
      const name = live[i] as string;
      const value = fields[name];
      const prev = kept[i];
      if (prev === value) continue;
      if (value === undefined || prev === undefined) return false;
      let patch: unknown = value;
      let next: unknown = value;
      if (typeof value === "object" && value !== null) {
        patch = patchOf(prev, value);
        if (patch === undefined) continue;
        next = copy(value);
      }
      ops?.push(key(name), patch);
      kept[i] = next;
      out[name] = next;
    }
    return true;
  }

  /** Brings one field of a row up to `value`, and says whether the row did not have it. */
  private field(
    out: Fields,
    name: string,
    value: unknown,
    fixed: boolean,
    ops: unknown[] | null,
    key: (name: string) => number,
  ): boolean {
    const prev = out[name];
    if (prev === undefined) {
      ops?.push(key(name), whole(value));
      out[name] = fixed ? value : copy(value);
      return true;
    }
    if (prev === value) return false;
    const patch = patchOf(prev, value);
    if (patch === undefined) return false;
    ops?.push(key(name), patch);
    out[name] = fixed ? value : copy(value);
    return false;
  }
}

/**
 * The viewer's side: reads full messages as `readMessage` does, and lays each
 * change on the world it read last.
 */
export class MessageReader {
  private last: World | null = null;
  private keys: string[] = [];
  private readonly ground: TileMap | Atlas | null;
  private readonly programs: Programs;
  private readonly kinds: Kinds;

  constructor(ground: TileMap | Atlas | null, programs: Programs = {}, kinds: Kinds = {}) {
    this.ground = ground;
    this.programs = programs;
    this.kinds = kinds;
  }

  /** The world read last, or null if the next message must be a full one. */
  get world(): World | null {
    return this.last;
  }

  /** Forgets the world, as on a new connection. */
  reset(): void {
    this.last = null;
  }

  /**
   * The message, or null for a change that does not go on from the world read
   * last (or there is none), or whose world does not match the hash it
   * carries. After null the reader waits for a full message. Throws a
   * SnapshotError for a full message `readMessage` refuses or a change it
   * cannot read.
   */
  read(text: string): Message | null {
    const last = this.last;
    this.last = null;
    const data = parseJson(text);
    if (!isObject(data) || !Object.hasOwn(data, "from")) {
      const message = readMessageData(data, this.ground, this.programs, this.kinds);
      const keys = isObject(data) ? data.keys : undefined;
      this.keys = Array.isArray(keys) ? keys.map((name) => this.name(name)) : [];
      this.last = message.world;
      return message;
    }
    if (!last || data.from !== last.tick) return null;
    const world = this.apply(last, data);
    if (data.hash !== undefined && hashWorld(world) !== data.hash) return null;
    this.last = world;
    return messageOf(world, data);
  }

  private name(raw: unknown): string {
    if (typeof raw !== "string" || raw === "__proto__") throw bad("a key is not a field name");
    return raw;
  }

  private apply(last: World, data: Fields): World {
    const { w, a, g, k } = data;
    if (!isObject(w) || !Array.isArray(a)) throw bad("it has no state or actors");
    if (k !== undefined) {
      if (!Array.isArray(k)) throw bad("new keys are not a list");
      for (const name of k) this.keys.push(this.name(name));
    }
    const prior = last as unknown as Fields;
    const state: Fields = { ...prior };
    for (const name of Object.keys(w)) {
      if (name === "-") {
        const removed = w[name];
        if (!Array.isArray(removed)) throw bad("removed fields are not a list");
        for (const each of removed)
          if (typeof each === "string" && !NOT_STATE.has(each)) delete state[each];
        continue;
      }
      if (NOT_STATE.has(name) || name === "__proto__") throw bad(`"${name}" is not a state field`);
      state[name] = applied(prior[name], w[name]);
    }

    const changes = new Map<number, unknown[]>();
    for (const row of a) {
      if (!Array.isArray(row) || !isInt32(row[0]) || row[0] < 1)
        throw bad("an actor row has no id");
      if (changes.has(row[0])) throw bad("an actor has two rows");
      changes.set(row[0], row);
    }
    const left = new Set<unknown>(Array.isArray(g) ? g : []);
    const actors: Actor[] = [];
    for (const actor of last.actors) {
      if (left.has(actor.id)) continue;
      const row = changes.get(actor.id);
      if (row === undefined) {
        actors.push(actor);
        continue;
      }
      changes.delete(actor.id);
      actors.push(this.row(actor as unknown as Fields, row));
    }
    let lastId = actors.length > 0 ? (actors[actors.length - 1] as Actor).id : 0;
    for (const [id, row] of changes) {
      if (id <= lastId) throw bad("a new actor's id is not above the others");
      lastId = id;
      actors.push(this.row({}, row));
    }

    const world = { ...state, actors } as unknown as World;
    world.atlas = world.cycle ? groundOf(world.cycle, world.tick) : last.atlas;
    return world;
  }

  private row(actor: Fields, row: unknown[]): Actor {
    const out: Fields = { ...actor };
    let i = 1;
    while (i < row.length) {
      const k = row[i];
      if (!isInt32(k)) throw bad("an actor's key is not a number");
      const name = this.keys[k < 0 ? -1 - k : k];
      if (name === undefined) throw bad("an actor's key is not in the table");
      if (k < 0) {
        delete out[name];
        i++;
      } else {
        if (i + 1 >= row.length) throw bad("an actor's key has no value");
        out[name] = applied(actor[name], row[i + 1]);
        i += 2;
      }
    }
    return out as unknown as Actor;
  }
}
