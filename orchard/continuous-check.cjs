const assert = require("node:assert/strict");

const stops = [
  ["landing", 1],
  ["boarding", 1833],
  ["basin", 2225],
  ["siege", 4155],
  ["travel", 4876],
  ["unloading", 5306],
  ["landing", 5496],
  ["boarding", 6137],
  ["travel", 6453],
];

function checkVoyage(record) {
  const { start, end, phases, frames } = record;
  assert.equal(start, stops[0][1]);
  assert.equal(end, stops.at(-1)[1]);
  assert.deepEqual(
    phases.map((p) => [p.phase, p.start]),
    stops,
  );

  assert.equal(
    phases.reduce((n, p) => n + p.frames, 0),
    frames + 1,
  );
  for (const [i, p] of phases.entries()) {
    const next = phases[i + 1]?.start ?? end + 1;

    assert.equal(p.receipts, next - p.start - (i === 0 ? 1 : 0));
    assert.ok(p.frames > 0 && p.slowest.tick >= p.start && p.slowest.tick < next);
    assert.equal(p.longest.after.tick - p.longest.before.tick, p.longest.after.steps);
    assert.ok(Math.abs(p.longest.entry - p.longest.before.total - p.longest.outside) < 0.01);
    assert.ok(p.over50 >= 0 && p.over50 <= p.frames);
    assert.equal(p.longest.entry > 50, p.over50 > 0);
    assert.ok(p.longest.after.tick >= p.start && p.longest.after.tick < next);
  }
}

module.exports = { checkVoyage, lastTick: stops.at(-1)[1] };

if (require.main === module) {
  const end = stops.at(-1)[1];
  const phases = stops.map(([phase, start], i) => {
    const ticks = (stops[i + 1]?.[1] ?? end + 1) - start;
    return {
      phase,
      start,
      frames: ticks * 6,
      receipts: ticks - (i === 0 ? 1 : 0),
      over50: 0,
      slowest: { tick: start },
      longest: {
        entry: 17,
        outside: 10,
        before: { tick: start, total: 7 },
        after: { tick: start, steps: 0 },
      },
    };
  });
  const record = { start: 1, end, frames: end * 6 - 1, phases };
  checkVoyage(record);
  for (const change of [
    (p) => p.receipts--,
    (p) => p.frames++,
    (p) => (p.phase = "landing"),
    (p) => p.over50++,
    (p) => p.longest.outside++,
    (p) => p.longest.after.steps++,
    (p) => p.slowest.tick--,
  ]) {
    const broken = structuredClone(record);
    change(broken.phases[3]);
    assert.throws(() => checkVoyage(broken), assert.AssertionError);
  }
  console.log("Continuous voyage accounting passed");
}
