const wardCapacity = 25;
const wheelSlots = 6;
const wardStart = 1930;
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

function wardStation(index) {
  if (index < wardStations.length) return wardStations[index];
  const offset = index - wardStations.length;
  const rank = Math.floor(offset / 16);
  return [665 + (offset % 16) * 20, 400 + 16 * orchardRules.deck.rankOffset(rank)];
}

function wardRoute(index) {
  const [left, base] = wardStation(index);
  const project = ([across, level]) => [
    basinGate[0] + (across - 847) * basinScale,
    basinGate[1] + (level - 526) * basinScale,
  ];
  const deck = [basinGate, project([827, 447]), project([785, 402])];
  if (base < 400) deck.push(project(stairs[1]), project(stairs[0]));
  else if (base > 450) deck.push([871, 438], [829, 440], [806, 452]);
  else if (left < 850) deck.push([871, 438], [830, 438]);
  deck.push([left, base]);
  return route(deck);
}

// The upper winches share one narrow flight. Derive occupancy from travel
// so reversing an order or reloading needs no separate reservation record.
function wardStep(world, member) {
  const path = member.deckPath;
  const up = member.state === "home";
  const next = up
    ? Math.min(path.length, member.deckAt + deckPace)
    : Math.max(0, member.deckAt - deckPace);
  if (wardStation(member.index)[1] >= 400 || next === member.deckAt) return next;
  const landing = path.stops[2];
  let limit = next;
  for (const other of world.crew) {
    if (other === member || wardStation(other.index)[1] >= 400) continue;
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

function stepSiege(world) {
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
    if (siege.charge < siege.capacity) siege.charge++;
    else if (siege.reserve != null && siege.reserve < wheelSlots) siege.reserve++;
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
