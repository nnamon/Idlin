// The flicker index: how much of the screen changes brightness sharply from
// one rendered frame to the next. Works on grids of mean brightness, one value
// per block of the frame, so it can be tested without a browser.

export const FLICKER_LIMIT = 0.05;
/** A block has changed sharply when its mean brightness (0 to 255) moves by more than this. */
export const SHARP_CHANGE = 24;

/**
 * The largest share of blocks that changed sharply between any two consecutive
 * frames. Movement changes a few blocks a little; a flash changes many a lot.
 */
export function flickerIndex(frames: readonly (readonly number[])[]): number {
  let worst = 0;
  for (let i = 1; i < frames.length; i++) {
    const before = frames[i - 1] as readonly number[];
    const after = frames[i] as readonly number[];
    if (after.length === 0 || after.length !== before.length)
      throw new RangeError("frames must be grids of one size");
    let changed = 0;
    for (let k = 0; k < after.length; k++) {
      if (Math.abs((after[k] as number) - (before[k] as number)) > SHARP_CHANGE) changed++;
    }
    worst = Math.max(worst, changed / after.length);
  }
  return worst;
}

/** Mean brightness per block of an RGBA image, row by row. `block` is the block's side in pixels. */
export function brightnessGrid(
  rgba: ArrayLike<number>,
  width: number,
  height: number,
  block: number,
): number[] {
  const columns = Math.ceil(width / block);
  const rows = Math.ceil(height / block);
  const sums = new Array<number>(columns * rows).fill(0);
  const counts = new Array<number>(columns * rows).fill(0);
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / block) * columns;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const cell = row + Math.floor(x / block);
      sums[cell] =
        (sums[cell] as number) +
        ((rgba[i] as number) * 299 +
          (rgba[i + 1] as number) * 587 +
          (rgba[i + 2] as number) * 114) /
          1000;
      counts[cell] = (counts[cell] as number) + 1;
    }
  }
  return sums.map((sum, cell) => sum / (counts[cell] as number));
}

/** Frames a tick, as the capture's sequence draws them. */
const FRAMES_A_TICK = 6;

/**
 * How many times a citizen came on or went off between consecutive frames, given the ids seen
 * through a monster in each frame (#979).
 */
export function throughFlips(frames: readonly (readonly number[])[]): number {
  let flips = 0;
  for (let i = 1; i < frames.length; i++) {
    const a = new Set(frames[i - 1]);
    const b = new Set(frames[i]);
    for (const id of a) if (!b.has(id)) flips++;
    for (const id of b) if (!a.has(id)) flips++;
  }
  return flips;
}

/**
 * The blinks: a citizen on for under a tick between two frames it was off, or off for under a
 * tick between two it was on. A monster stepping past should never make one.
 */
export function blinks(frames: readonly (readonly number[])[]): number {
  const ids = new Set(frames.flat());
  let count = 0;
  for (const id of ids) {
    const on = frames.map((f) => f.includes(id));
    let start = 0;
    for (let i = 1; i <= on.length; i++) {
      if (i < on.length && on[i] === on[start]) continue;
      // A run from `start` to `i`, bounded on both sides by the other state.
      if (start > 0 && i < on.length && i - start < FRAMES_A_TICK) count++;
      start = i;
    }
  }
  return count;
}
