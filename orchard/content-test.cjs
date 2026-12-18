const assert = require("node:assert/strict");
const fs = require("node:fs");
const { stairHeight, checkGap } = require("./stair-check.cjs");
const { names } = require("./crew.cjs").readCrew();
const { valley, stepTown, packGraph, packWorld, unpackWorld, newPacks } = require("./runtime.cjs");
const content = require("./content.ts");
const browser = Function(
  fs.readFileSync("orchard/dist/rules.js", "utf8") + "\nreturn orchardRules",
)();
const bundled = browser.content;
for (const { routes, deck, formations } of [require("./rules.ts"), browser]) {
  const paths = routes.createRoutes();
  const another = routes.createRoutes();
  assert.notEqual(paths.roads[0], another.roads[0]);
  assert.equal(paths.fixedPaths.get("orchard/press"), paths.roads[0]);
  assert.throws(
    () =>
      paths.namedRoute("orchard/press", [
        [0, 0],
        [1, 1],
      ]),
    /Duplicate route/,
  );
  for (let i = 0; i < 3; i++) {
    assert.equal(paths.farTrails[2].points[i], paths.roads[7].points[i]);
    assert.equal(paths.regionalPaths.get("mere/east").points[i], paths.winterTrails[2].points[i]);
    assert.equal(paths.sunTrails[0].points[i], paths.sunTrails[2].points[i]);
  }
  const [ridge, mill, glade] = paths.eastRidge.map((p) => routes.position(p, 180));
  assert(glade[1] - ridge[1] > 100 && mill[1] - glade[1] > 100);
  for (const [i, p] of paths.eastRidge.entries()) {
    assert.equal(p.length, paths.winterTrails[i].length);
    assert.deepEqual(routes.position(p, p.length), paths.winterTrails[i].points.at(-1));
  }
  const den = paths.ridgeTrails[2];
  assert.equal(paths.regionalPaths.get("ridge/lynx"), paths.eastRidge[2]);
  assert.equal(paths.regionalPaths.get("ridge/den"), den);
  assert.equal(den.length, paths.winterTrails[2].length);
  assert.deepEqual(routes.position(den, den.length), [216, 772]);
  assert(den.points.every(([x], i) => !i || x < den.points[i - 1][0]));
  assert(routes.position(den, 180)[0] < 850 && ridge[0] > 985 && mill[0] > 985);
  const last = { road: den, quaySlot: 81, partySize: 29, wave: 28, lane: -33, flank: 7 };
  const [start] = formations.denPoint(last, 0);
  assert.equal(start, deck.quayPlace(last.quaySlot)[0]);
  assert(formations.denPoint(last, 300)[0] < start - 90, "back row stalled on the quay");
  const [herd, bell, widow] = paths.mereTrails;
  for (const trail of paths.mereTrails) {
    const measured = routes.route(trail.points).length;
    assert(Math.abs(trail.length - measured) < 0.5);
    assert.deepEqual(routes.position(trail, trail.length), trail.points.at(-1));
  }
  assert.equal(paths.farTrails[3], paths.lakeTrails[2]);
  for (const [i, path] of paths.lakeTrails.entries()) {
    assert.equal(path.length, paths.mereTrails[i].length);
    assert(path.points.at(-1)[0] + routes.mereBerth < 600);
    assert(path.points.every(([x], j) => !j || x < path.points[j - 1][0]));
    assert.deepEqual(routes.position(path, path.length), path.points.at(-1));
  }
  assert.equal(paths.regionalPaths.get("mere/lake/east"), widow);
  assert.notEqual(paths.regionalPaths.get("mere/east"), widow);
  const [x, y] = herd.points[0];
  assert.ok(routes.position(herd, 120)[1] < y - 90);
  assert.ok(routes.position(bell, 120)[0] > x + 100);
  assert.ok(routes.position(widow, 120)[0] < x - 60);
  assert.ok(widow.points.at(-1)[1] > 900);
  for (const extra of [0, 0.000001]) {
    let at = 26.000000000000007 + extra;
    for (let tick = 0; tick < 5; tick++) at = routes.advanceRoute(at, -5.2, 100);
    assert.equal(at, extra);
    assert.equal(routes.advanceRoute(at, -5.2, 100), 0);
  }
  const stop = Math.hypot(31, 17);
  assert.equal(routes.advanceRoute(stop - 5.2, 5.2, stop), stop);
  assert.equal(routes.advanceRoute(stop, 4.4, stop), stop);
  const layout = deck.createDeck();
  const separate = deck.createDeck();
  assert.notEqual(layout.stairs[0], separate.stairs[0]);
  assert.notEqual(layout.berths[0], separate.berths[0]);
  const west = (index) => layout.approachBerth({ index }, [241, 402], 241);
  assert.deepEqual(west(0).points, [[241, 402], layout.berths[0]]);
  assert.equal(west(2).points[1], layout.stairs[1]);
  assert.equal(west(2).points[2], layout.stairs[0]);
  assert.deepEqual(west(18).points[1], [785, 402]);
  assert.deepEqual(layout.approachBerth({ index: 0 }, [786, 444], 786).points[1], [785, 402]);
  // A winter worker starts west of the road's origin but still crosses the gangway.
  const winter = layout.approachBerth({ index: 0 }, [823, 580], paths.snowRoads[0].points[0][0]);
  assert.deepEqual(winter.points.slice(1, 4), [
    [844, 521],
    [827, 447],
    [785, 402],
  ]);
  const workers = [0, 2, 3].map((index) => ({
    transfer: { path: west(index), at: 0, previous: 0 },
  }));
  deck.scheduleDeck(workers, 1);
  assert.deepEqual(
    workers.map((m) => m.transfer.wait),
    [0, 0, 6],
  );

  // Equal arrival times must leave exactly six ticks between walkers.
  for (const x of [763, 836]) {
    const pair = [0, 1].map((index) => ({
      transfer: { path: layout.approachBerth({ index }, [x, 402], x), at: 0, previous: 0 },
    }));
    deck.scheduleDeck(pair, 1);
    assert.deepEqual(
      pair.map((m) => m.transfer.wait),
      [0, 6],
    );
  }

  for (const sign of [1, -1]) {
    const crossing = (before, after, walked = 0) => {
      const points = [
        [785 - before, 402],
        [785, 402],
        [785 + after, 402],
      ];
      const path = routes.route(sign > 0 ? points : points.reverse());
      const at = sign > 0 ? walked : path.length - walked;
      return { transfer: { path, at, previous: at } };
    };
    const walker = (index, after) => ({ index, face: 1, walk: 0, ...crossing(22, after) });
    for (const [extra, ticks] of [
      [0.0000004, 10],
      [0.000001, 11],
    ]) {
      const member = walker(0, 24 + extra);
      const trip = member.transfer;
      const finish = sign > 0 ? trip.path.length : 0;
      for (let i = 0; i < ticks; i++) {
        assert.notEqual(trip.at, finish);
        layout.transfer(member, sign, [member]);
      }
      assert.equal(trip.at, finish);
    }

    const interrupted = walker(0, 24.0000004);
    const origin = interrupted.transfer.at;
    for (let i = 0; i < 7; i++) layout.transfer(interrupted, sign, [interrupted]);
    const returning = JSON.parse(JSON.stringify(interrupted));
    for (let i = 0; i < 7; i++) layout.transfer(returning, -sign, [returning]);
    assert.equal(returning.transfer.at, origin);

    // A late arrival takes the earlier slot after two ticks of waiting.
    const queue = [walker(0, 160), walker(1, 24)];
    deck.scheduleDeck(queue, sign);
    assert.equal(queue[1].transfer.wait, 6);
    for (let i = 0; i < 2; i++) {
      for (const member of queue) layout.transfer(member, sign, queue);
    }
    assert.equal(queue[1].transfer.wait, 4);
    const moving = structuredClone(queue[0]);
    queue.push(walker(6, 90));
    for (const group of [queue, JSON.parse(JSON.stringify(queue))]) {
      for (let i = 0; i < 2; i++) {
        deck.scheduleDeck(group, sign);
        assert.deepEqual(
          group.map((m) => m.transfer.wait),
          [0, 10, 4],
        );
        assert.deepEqual(group[0], moving);
      }
    }

    // Give the second walker exactly enough slack for each spacing policy.
    for (const slack of [3, 4, 5, 6]) {
      const pair = [crossing(22, 24 + 4.6 * slack), crossing(22, 24)];
      deck.scheduleDeck(pair, sign);
      assert.deepEqual(
        pair.map((m) => m.transfer.wait),
        [0, slack < 4 ? 0 : slack],
      );
    }
    // A late joiner can cross exactly six ticks after someone who has
    // passed the head. One distance unit inside that gap costs a tick.
    for (const [distance, wait] of [
      [23, 0],
      [22.999999, 1],
    ]) {
      const leader = crossing(22, 160, 26.6);
      const joiner = crossing(distance, 25);
      const restored = JSON.parse(JSON.stringify([joiner, leader]));
      deck.scheduleDeck(restored, sign);
      assert.deepEqual(restored[1], leader);
      assert.equal(restored[0].transfer.wait, wait);
    }
  }

  // The two approaches have different fractional distances to the stair.
  const pair = [985, 850].map((x, i) => {
    const index = i + 2;
    const path = layout.approachBerth({ index }, [x, 602], x);
    const foot = Math.round(path.stops.at(-3) * 1_000_000) / 1_000_000;
    const at = foot + (i === 0 ? 33 : 10);
    return { index, walk: 0, face: 1, transfer: { path, at, previous: at } };
  });
  for (const member of pair) layout.transfer(member, 1, pair);
  const leader = pair[0].transfer;
  const follower = pair[1].transfer;
  const ahead = stairHeight(leader.path, leader.previous);
  const behind = stairHeight(follower.path, follower.at);
  assert.equal(ahead, 33_000_000);
  assert.equal(behind, 11_000_000);
  checkGap(ahead, behind, 1);
  const tooClose = stairHeight(follower.path, follower.at + 0.000001);
  assert.equal(tooClose, 11_000_001);
  assert.throws(() => checkGap(ahead, tooClose, 1), /Crowded stair/);

  // Send everyone through one gangway, then reverse the same paths.
  const crew = layout.berths.map((seat, index) => {
    const path = layout.approachBerth({ index }, [985, 602], 985);
    assert.equal(path.points.at(-1), seat);
    return { index, walk: 0, face: 1, transfer: { path, at: 0, previous: 0 } };
  });
  for (const [sign, expected] of [
    [
      1,
      [
        208, 190, 207, 198, 205, 204, 212, 191, 202, 201, 206, 203, 212, 206, 191, 208, 202, 205,
        186, 189,
      ],
    ],
    [
      -1,
      [
        135, 86, 196, 145, 164, 191, 207, 102, 185, 172, 201, 152, 212, 129, 108, 157, 179, 140, 79,
        94,
      ],
    ],
  ]) {
    deck.scheduleDeck(crew, sign);
    const arrival = [];
    for (let tick = 1; tick <= Math.max(...expected); tick++) {
      for (const member of crew) {
        layout.transfer(member, sign, crew);
        const { path, at } = member.transfer;
        if (at === (sign === 1 ? path.length : 0)) arrival[member.index] ??= tick;
      }
    }
    assert.deepEqual(arrival, expected);
  }
}
assert.deepEqual(content.circuit, bundled.circuit);
for (const [index, stop] of content.circuit.entries()) {
  const packs = newPacks(index);
  assert.equal(packs[0].engine, stop.engine);
  assert.equal(packs[2].guard, stop.guard);
}
for (const rules of [content, bundled]) {
  const stop = { ...rules.circuit[2], id: "test-valley" };
  assert.throws(() => rules.defineCircuit([]), /Empty circuit/);
  for (const patch of [{ pace: 1 }, { at: Infinity }, { radius: Infinity }])
    assert.throws(
      () => rules.defineCircuit([{ ...stop, hazard: { ...stop.hazard, ...patch } }]),
      /Invalid hazard/,
    );
  for (const packs of [
    [null, {}, {}],
    [{}, {}, 1],
    [{}, [], {}],
  ])
    assert.throws(() => rules.validateEvents(stop, packs, 1, names), /Invalid encounter/);
  const extended = rules.defineCircuit([stop, ...rules.circuit]);
  rules.validateEvents(extended[0], [{}, {}, { valve: { by: names[0], started: 1 } }], 2, names);
  assert.throws(
    () => rules.validateEvents(extended[1], [{}, {}, { valve: { by: names[0] } }], 2, names),
    /Invalid discharge/,
  );
  assert.throws(() => rules.defineCircuit([stop, stop]), /Invalid stop/);
  assert.throws(() => rules.defineCircuit([{ ...stop, guard: "missing" }]), /Invalid stop/);
  assert.throws(
    () => rules.defineCircuit([{ ...stop, hazard: { ...stop.hazard, pace: 0 } }]),
    /Invalid hazard/,
  );
}
// A legacy graph with two shared routes, a shared point and a back reference.
// The first dynamic record was at index 132 in the original format.
const fixture = [
  {
    tick: 1,
    journeys: 0,
    crew: [133],
    packs: [134],
    path: [0],
    other: [13],
    start: [14],
    self: [132],
  },
  [],
  [[135], [136], [137]],
  {},
  {},
  {},
];
for (let id = 0; id < 132; id++) fixture[0]["slot" + id] = [id];
assert.throws(() =>
  unpackWorld(
    JSON.stringify([{ ...fixture[0], path: ["orchard/press"] }, ...fixture.slice(1)]),
    [],
  ),
);
const migrated = unpackWorld(JSON.stringify(fixture), []);
assert.equal(migrated.self, migrated);
assert.equal(migrated.start, migrated.path.points[0]);
const records = JSON.parse(packGraph(migrated));
const ids = Array.from({ length: 132 }, (_, i) => records[0]["slot" + i][0]);
assert.ok(ids.every((id) => typeof id === "string"));
assert.equal(new Set(ids).size, 132);
assert.deepEqual(records[0].path, ["orchard/press"]);
assert.deepEqual(records[0].other, ["winter/shelf"]);
assert.deepEqual(records[0].self, [0]);
assert.equal(records[0].$schema, 3);
for (const patch of [
  { $schema: 4 },
  { $stop: "mere" },
  { path: ["missing"] },
  { path: [-1] },
  { path: [1, 2] },
  { path: [99999] },
  { path: [false] },
]) {
  assert.throws(
    () => unpackWorld(JSON.stringify([{ ...records[0], ...patch }, ...records.slice(1)]), []),
    /schema|circuit|reference/,
  );
}
const source = (name) => fs.readFileSync("orchard/" + name + ".js", "utf8");
const makeReader = Function(
  "orchardRules",
  source("world") +
    '\nnamedRoute("extra", [[5,6],[7,8]]);\nconst entries = [...fixedPaths].reverse(); fixedPaths.clear(); for (const [id,path] of entries) fixedPaths.set(id,path);\n' +
    source("save") +
    "\nreturn {packWorld,unpackWorld,roads}",
);
const reordered = makeReader(require("./rules.ts"));
const again = reordered.unpackWorld(JSON.stringify(fixture), []);
assert.equal(again.path, reordered.roads[0]);
const world = valley(names, true);
for (let i = 0; i < 610; i++) stepTown(world);
const text = packWorld(world);
assert.equal(reordered.packWorld(reordered.unpackWorld(text, names)), text);
console.log("Legacy routes, reordered landmarks, stop definitions and invalid references passed");
