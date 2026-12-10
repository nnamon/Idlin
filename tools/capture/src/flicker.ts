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

/** How many pixels of two RGBA images of one size differ in any colour channel. */
export function changedPixels(before: ArrayLike<number>, after: ArrayLike<number>): number {
  if (before.length !== after.length) throw new RangeError("images must be one size");
  let changed = 0;
  for (let i = 0; i < after.length; i += 4) {
    if (before[i] !== after[i] || before[i + 1] !== after[i + 1] || before[i + 2] !== after[i + 2])
      changed++;
  }
  return changed;
}

/** A frame that changes this many times the median of the frames round it counts as a cut. */
export const CUT_RATIO = 3;

/**
 * The frame whose change stands out most from the twelve round it (six each side, fewer at the
 * ends): its change over their median, or over 1 where that median is 0. `changes[i]` is how
 * much frame i + 1 differs from frame i.
 */
export function worstCut(changes: readonly number[]): { ratio: number; at: number } {
  let worst = { ratio: 0, at: -1 };
  changes.forEach((change, i) => {
    const round = [...changes.slice(Math.max(0, i - 6), i), ...changes.slice(i + 1, i + 7)].sort(
      (a, b) => a - b,
    );
    if (round.length === 0) return;
    const mid = round.length >> 1;
    const median =
      round.length % 2 === 1
        ? (round[mid] as number)
        : ((round[mid - 1] as number) + (round[mid] as number)) / 2;
    const ratio = change / Math.max(1, median);
    if (ratio > worst.ratio) worst = { ratio, at: i };
  });
  return worst;
}
