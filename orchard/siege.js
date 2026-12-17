const wardCapacity = 25;
const { wheelSlots, wardStart } = orchardRules.ward;
function showWardCharge(world) {
  return world.tick >= wardStart && world.tick < 2620;
}
const lensCost = { Amber: 1, Silver: 2 };
function lensAvailable(world) {
  return (
    world.tick < wardStart &&
    Object.entries(lensCost).every(([name, count]) =>
      world.sites.some((site) => site.name === name && site.banked >= count),
    )
  );
}
function wardStock(world) {
  return world.banked - world.siege.spent - world.siege.spoiled;
}
const wardCycle = 24;
const deckPace = 2.65;
const wardStations = [
  [660, 432],
  [720, 425],
  [780, 426],
  [851, 430],
  [920, 427],
  [690, 429],
  [750, 429],
  [812, 429],
  [756, 458],
  [796, 458],
  [724, 384],
  [748, 377],
  [772, 374],
  [796, 377],
  [820, 383],
  [726, 450],
  [826, 450],
  [886, 428],
  [948, 422],
  [974, 411],
];

// Fill gaps in the painted rails, leaving the ramp mouth at (922, 436) clear.
// The original twenty keep their stations and paths as the roster grows.
const wardRails = [
  [636, 878, 405],
  [641, 866, 447],
  [697, 855, 469],
  [638, 846, 384],
  [942, 988, 395],
  [636, 845, 365],
];
const railStations = wardStations.slice();
for (const [start, end, y] of wardRails) {
  for (let x = start; x <= end; x++) {
    if (railStations.every(([u, v]) => (x - u) ** 2 + (y - v) ** 2 >= 18 ** 2))
      railStations.push([x, y]);
  }
}
function wardStation(index) {
  if (index < railStations.length) return railStations[index];
  // Simulation probes can exceed the seats approved for the viewer.
  const offset = index - railStations.length;
  return [
    665 + (offset % 16) * 20,
    400 + 16 * orchardRules.deck.rankOffset(Math.floor(offset / 16)),
  ];
}
function upperWard(index) {
  const [left, base] = wardStation(index);
  return base < 400 && left < 850;
}

function wardRoute(index, count) {
  const [left, base] = wardStation(index);
  const project = ([across, level]) => [
    basinGate[0] + (across - 847) * basinScale,
    basinGate[1] + (level - 526) * basinScale,
  ];
  const deck = [basinGate, project([827, 447]), project([785, 402])];
  // On a busy deck, walk the side of the flight between the two rail workers.
  const upper = upperWard(index);
  if (upper) {
    for (const step of [stairs[1], stairs[0]]) {
      const [x, y] = project(step);
      deck.push(count > 20 ? (step === stairs[1] ? [x - 5, y + 4] : [x - 3, y]) : [x, y]);
    }
  }
  if (count > 20) deck.push(...orchardRules.ward.aisle(left, base, upper));
  else if (!upper && base > 450) deck.push([871, 438], [829, 440], [806, 452]);
  else if (!upper && left < 850) deck.push([871, 438], [830, 438]);
  deck.push([left, base]);
  return route(deck);
}

// The upper winches share one narrow flight. Derive occupancy from travel
// so reversing an order or reloading needs no separate reservation record.
function wardStep(world, member, previousDeck, turn) {
  if (world.crew.length > 20)
    return orchardRules.ward.advance(world.crew, member, previousDeck, deckPace, upperWard, turn);
  const path = member.deckPath;
  const up = member.state === "home";
  const next = up
    ? Math.min(path.length, member.deckAt + deckPace)
    : Math.max(0, member.deckAt - deckPace);
  if (next === member.deckAt) return next;
  const landing = path.stops[2];
  let limit = next;
  if (!upperWard(member.index)) return limit;
  for (const other of world.crew) {
    if (other === member || !upperWard(other.index)) continue;
    const at = other.deckAt;
    if (at > landing && at < other.deckPath.length) {
      if (!up && member.deckAt === path.length) return member.deckAt;
      if (up && member.deckAt <= landing) limit = Math.min(limit, landing);
    }
    // Space the inbound queue along the approach to the flight.
    if (up && other.state === "home" && at > 0 && at < other.deckPath.length && at > member.deckAt)
      limit = Math.min(limit, at - 13);
  }
  return up ? Math.max(member.deckAt, limit) : limit;
}

function basinSiege() {
  const flight = [];
  for (const [wave, first] of [2120, 2310, 2500].entries()) {
    for (let index = 0; index < 60; index++) {
      const size = index % 7 === 0 ? 2 : 1;
      const contact = first + Math.floor(index * 1.72) + ((index * 23) % 11);
      const span = 325 + ((index * 19) % 96);
      flight.push({ wave, index, size, contact, span, start: contact - span });
    }
  }
  return {
    flight,
    charge: 0,
    turned: 0,
    breaches: 0,
    spoiled: 0,
    workers: 0,
    capacity: wardCapacity,
    lens: false,
    spent: 0,
  };
}

function tendingWard(member, tick) {
  return (
    tick >= wardStart &&
    tick < 2620 &&
    member.state === "home" &&
    !member.delay &&
    member.deckAt === member.deckPath.length
  );
}

function wardStroke(member, tick) {
  return (tick + member.index * 7) % wardCycle;
}

function stepSiege(world, town) {
  const { siege, tick } = world;
  if (tick < wardStart) return;
  if (tick === wardStart && siege.lens) {
    siege.spent = Object.values(lensCost).reduce((total, count) => total + count, 0);
    siege.capacity += 4;
  }
  siege.workers = 0;
  for (const member of world.crew) {
    if (!tendingWard(member, tick)) continue;
    siege.workers++;
    if (wardStroke(member, tick) !== 12) continue;
    if (town?.flywheel)
      progression.award(town.crew[member.index], "engineering", progression.strokeXP);
    if (siege.charge < siege.capacity) siege.charge++;
    else if (siege.reserve != null && siege.reserve < wheelSlots(town)) siege.reserve++;
  }
  if (siege.reserve != null) {
    // Milliturns keep rotation continuous as hands arrive or leave.
    const speed = Math.min(28, siege.workers * 2);
    const prior = siege.speed ?? 0;
    siege.speed = prior + Math.sign(speed - prior);
    siege.angle = ((siege.angle ?? 0) + siege.speed) % 1000;
  }
  for (const moth of siege.flight) {
    if (moth.contact !== tick) continue;
    // The clutch only releases enough stored energy to stop this impact.
    if (siege.reserve && siege.charge < moth.size && siege.reserve + siege.charge >= moth.size) {
      const draw = Math.min(siege.reserve, moth.size - siege.charge);
      siege.reserve -= draw;
      siege.charge += draw;
      siege.released = tick;
    }
    moth.turned = siege.charge >= moth.size;
    siege.charge = Math.max(0, siege.charge - moth.size);
    if (moth.turned) siege.turned++;
    else {
      siege.breaches++;
      siege.spoiled += Math.min(moth.size, wardStock(world));
    }
  }
}
