// Seats inside a tile for the figures standing in it (the art brief on #753,
// "Footholds"). A figure takes a seat when it enters a tile and keeps it until
// it leaves; it takes the free seat that overlaps least with those already
// taken. Seats are given out only when a tick's message is read, so between
// ticks no foothold inside a shared tile changes. On the ground row behind the
// parked deck's far rim, seats are in the tile's far half (#764), so the rim
// covers no one above the hip. Everything is keyed on the actor's id.

/** Seats as offsets from the tile's north-west corner, in tiles, in the order they are taken. */
export const SEATS: readonly (readonly [number, number])[] = [
  [0.5, 0.56],
  [0.24, 0.32],
  [0.76, 0.8],
  [0.76, 0.32],
  [0.24, 0.8],
];
/** Seats on the row behind the far rim: all in the north half. */
export const FAR_SEATS: readonly (readonly [number, number])[] = [
  [0.5, 0.3],
  [0.2, 0.22],
  [0.8, 0.22],
];

interface Held {
  tx: number;
  ty: number;
  seat: number;
  far: boolean;
  /** The seat it had in the tile before, kept so a step slides from one seat to the other. */
  from: readonly [number, number] | null;
  seen: number;
}

export class Footholds {
  private readonly held = new Map<number, Held>();
  private readonly byTile = new Map<number, number[]>();
  private tick = 0;
  /** Seats given out or moved since the last `begin`, for the clip's counter. */
  changed = 0;

  /** Starts a tick: ids not seated again by `end` give their seats up. */
  begin(tick: number): void {
    this.tick = tick;
    this.changed = 0;
  }

  private key(tx: number, ty: number): number {
    return (ty + 4096) * 8192 + (tx + 4096);
  }

  /** Seats `id` in tile (tx, ty); `far` is the row behind the far rim. Returns its offset in the tile. */
  seat(id: number, tx: number, ty: number, far = false): readonly [number, number] {
    const had = this.held.get(id);
    if (had && had.tx === tx && had.ty === ty && had.far === far) {
      had.seen = this.tick;
      return this.offset(had);
    }
    let from: readonly [number, number] | null = null;
    if (had) {
      from = this.offset(had);
      this.leave(id, had);
    }
    const seats = far ? FAR_SEATS : SEATS;
    const k = this.key(tx, ty);
    const there = this.byTile.get(k) ?? [];
    const taken = new Map<number, number>();
    for (const other of there) {
      const h = this.held.get(other);
      if (h) taken.set(h.seat, (taken.get(h.seat) ?? 0) + 1);
    }
    // The first seat no one holds, or else the one held by fewest, nearest the start of the list.
    let best = 0;
    let fewest = Number.POSITIVE_INFINITY;
    for (let s = 0; s < seats.length; s++) {
      const n = taken.get(s) ?? 0;
      if (n < fewest) {
        fewest = n;
        best = s;
      }
    }
    const h: Held = { tx, ty, seat: best, far, from, seen: this.tick };
    this.held.set(id, h);
    there.push(id);
    this.byTile.set(k, there);
    this.changed++;
    return this.offset(h);
  }

  /** The seat `id` held in the tile it stepped from, if it has stepped since taking this one. */
  from(id: number): readonly [number, number] | null {
    return this.held.get(id)?.from ?? null;
  }

  /** Where `id` sits now, as an offset in its tile, or null if it has no seat. */
  at(id: number): readonly [number, number] | null {
    const h = this.held.get(id);
    return h ? this.offset(h) : null;
  }

  private offset(h: Held): readonly [number, number] {
    return (h.far ? FAR_SEATS : SEATS)[h.seat] as readonly [number, number];
  }

  private leave(id: number, h: Held): void {
    const k = this.key(h.tx, h.ty);
    const there = this.byTile.get(k);
    if (!there) return;
    const i = there.indexOf(id);
    if (i >= 0) there.splice(i, 1);
    if (there.length === 0) this.byTile.delete(k);
  }

  /** Ends a tick: anyone not seated on it gives its seat up. */
  end(): void {
    for (const [id, h] of this.held) {
      if (h.seen === this.tick) continue;
      this.leave(id, h);
      this.held.delete(id);
    }
  }

  /** How many figures hold a seat in tile (tx, ty). */
  count(tx: number, ty: number): number {
    return this.byTile.get(this.key(tx, ty))?.length ?? 0;
  }
}
