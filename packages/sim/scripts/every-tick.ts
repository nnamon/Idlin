/**
 * Cuts a count taken every tick into minutes of `ticks` ticks, the first
 * starting at the first count, and gives each minute's mean and lowest. The
 * last minute holds what is left over and may be short.
 */
export function byMinute(
  counts: readonly number[],
  ticks = 600,
): { mean: number; least: number }[] {
  const minutes: { mean: number; least: number }[] = [];
  for (let at = 0; at < counts.length; at += ticks) {
    const these = counts.slice(at, at + ticks);
    minutes.push({
      mean: these.reduce((s, n) => s + n, 0) / these.length,
      least: Math.min(...these),
    });
  }
  return minutes;
}
