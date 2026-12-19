const { shifts, content, loot, progression, recipes, tactics, programs } = orchardRules;
const { route, position, distance, advanceRoute, createRoutes } = orchardRules.routes;
const {
  fixedPaths,
  regionalPaths,
  namedRoute,
  roads,
  snowRoads,
  workplace,
  winterTrails,
  ridgeTrails,
  eastRidge,
  sunTrails,
  hillTrails,
  hillFlights,
  sunFlights,
  farTrails,
  worksTrails,
  slagTrails,
  mereTrails,
  lakeTrails,
  lakeShelf,
  liftTrails,
  shelf,
} = createRoutes();
const { deckPoint, scheduleDeck, createDeck, liftTicks } = orchardRules.deck;
const layout = createDeck();
const { berths, stairs, deckFlights, berth, deckAccess, transfer, approachBerth } = layout;
const { fieldEngines, bankGuards, circuit } = content;
const regionNames = circuit.map((stop) => stop.name);
const { ridgeRise, calderBerth, mereBerth, mereStations, stepsBerth } = orchardRules.routes;
const valveDistance = 250;
const valveTicks = 18;
const coolingTicks = 9;
function canCloseValve(town, member) {
  return (
    stopAt(town).event === "valve" &&
    town.phase === "landing" &&
    member.role === 5 &&
    !member.transfer &&
    !member.rescue &&
    !member.recall &&
    !member.returnRoad &&
    member.direction === 1 &&
    !town.packs[0].spent &&
    (!town.open || town.open > valveTicks + 1) &&
    member.road.length - member.progress > valveDistance
  );
}
function cooledRunoff(town) {
  const valve = town.packs[2].valve;
  return valve?.started != null && town.tick - valve.started >= valveTicks + coolingTicks;
}
const treadTicks = 6;
const treadRemaining = Math.round(sunTrails[2].length - sunTrails[2].stairStart);
function stopAt(town) {
  return circuit[regionIndex(town)];
}
function trailHazard(town, member, remaining) {
  if (member.role !== 7 || member.road.refuge || member.returnRoad) return null;
  const hazard = stopAt(town).hazard;
  return hazard && Math.abs(remaining - hazard.at) <= hazard.radius ? hazard : null;
}
function trailPace(town, member, remaining) {
  const hazard = trailHazard(town, member, remaining);
  if (!hazard) return 1;
  if (stopAt(town).event === "valve" && cooledRunoff(town)) return 1;
  if (stopAt(town).event === "bell" && bellPath(town)) return 1;
  if (stopAt(town).event === "clearance" && town.tick - town.packs[2].clearedAt >= treadTicks)
    return 1;
  return member.grip ? (1 + hazard.pace) / orchardRules.glass.iceRelief : hazard.pace;
}
function footingNote(town, member) {
  if (
    town.phase !== "landing" ||
    member.transfer ||
    member.rescue ||
    member.work ||
    member.progress === member.prior
  )
    return null;
  const remaining = (member.road.trail ?? member.road).length - member.progress;
  const hazard = trailHazard(town, member, remaining);
  if (!hazard) return null;
  if (stopAt(town).event === "valve" && cooledRunoff(town))
    return "Runoff cooled by " + town.packs[2].valve.by;
  if (stopAt(town).event === "bell" && bellPath(town))
    return "Fog lifted · Bell rung by " + town.packs[1].operator;
  if (trailPace(town, member, remaining) === 1)
    return "Steps cleared by " + town.packs[2].clearedBy;
  return hazard.name + (member.grip ? " · cleats fitted" : " · slowed");
}
function regionTrails(region) {
  return {
    works: slagTrails,
    mere: lakeTrails,
    steps: hillTrails,
    winter: ridgeTrails,
    orchard: roads.slice(5),
  }[circuit[region].trails];
}
function trails(town) {
  const paths = regionTrails(regionIndex(town));
  // Keep an eastern hunt and its projectiles together until the crew sails.
  if (
    paths === ridgeTrails &&
    (town.ridgeBerth === true ||
      town.crew.some(
        (m) => m.role === 7 && (m.returnRoad ?? m.road)?.points.includes(eastRidge[2].points[0]),
      ))
  )
    return eastRidge;
  if (
    paths === ridgeTrails &&
    ((town.crew.length < 6 && town.phase === "landing" && !town.ridgeBerth) ||
      town.crew.some(
        (m) =>
          m.role >= 5 &&
          winterTrails.some((p) => (m.returnRoad ?? m.road)?.points.includes(p.points[0])),
      ))
  )
    return winterTrails;
  if (
    paths === hillTrails &&
    ((town.crew.length < 6 && town.phase === "landing" && !town.hillBerth) ||
      town.crew.some(
        (m) =>
          m.role >= 5 &&
          sunTrails.some((p) => (m.returnRoad ?? m.road)?.points.includes(p.points.at(-1))),
      ))
  )
    return sunTrails;
  if (
    paths === slagTrails &&
    town.crew.some(
      (m) =>
        m.role >= 5 &&
        worksTrails.some((p) => (m.returnRoad ?? m.road)?.points.includes(p.points.at(-1))),
    )
  )
    return worksTrails;
  // Keep an old crew and its guard together through the current landing.
  if (
    paths === lakeTrails &&
    town.crew.some(
      (m) =>
        m.role >= 5 &&
        liftTrails.some((p) => (m.returnRoad ?? m.road)?.points.includes(p.points[0])),
    )
  )
    return liftTrails;
  if (
    paths === lakeTrails &&
    ((town.crew.length < 6 && town.phase === "landing" && !town.lakeBerth) ||
      town.crew.some(
        (m) =>
          m.role >= 5 &&
          mereTrails.some((p) => (m.returnRoad ?? m.road)?.points.includes(p.points[0])),
      ))
  )
    return mereTrails;
  return paths;
}
function onLake(path) {
  return (
    path.points.includes(lakeShelf.points[0]) ||
    lakeTrails.some((p) => path.points.includes(p.points[0]))
  );
}
function chasePath(path, herd) {
  if (!herd?.stand) return path;
  const [left, level] = path.points.at(-1);
  const dx = onLake(path) ? -herd.stand : herd.stand;
  const extended = route([...path.points, [left + dx, level + herd.stand * 0.075]]);
  if (dx < 0 || ridgeTrails.some((p) => path.points.includes(p.points[0]))) {
    extended.length = path.length + Math.hypot(dx, herd.stand * 0.075);
    extended.stops = [...path.stops, extended.length];
  }
  extended.trail = path;
  return extended;
}
function rangeHerd(town, herd) {
  const winter = town.journeys % 2;
  const speed = winter ? 1.55 : 1.26;
  herd.range ??= winter ? 226 : 119;
  herd.before = herd.range;
  if (!herd.range || herd.brake === 0) return;
  if (herd.brake == null) {
    const sighted = town.crew.some(
      (member) =>
        member.role === 5 &&
        member.direction === 1 &&
        !member.transfer &&
        !member.rescue &&
        member.road.length - member.progress <= 105,
    );
    if (sighted || herd.range <= speed * 6.5) {
      herd.stand = sighted ? Math.max(0, herd.range - speed * 6.5) : 0;
      herd.brake = 12;
      herd.alert = town.tick;
      herd.pace = (herd.range - herd.stand) / 6.5;
      for (const member of town.crew)
        if (member.role === 5) {
          member.road = chasePath(member.road, herd);
          if (member.returnRoad) member.returnRoad = chasePath(member.returnRoad, herd);
        }
    }
  }
  if (herd.brake) {
    herd.range -= (herd.pace * herd.brake--) / 12;
    if (!herd.brake) herd.range = herd.stand;
  } else herd.range -= speed;
}
const bellDelay = 14;
function bellPath(town) {
  const started = town.packs[1]?.started;
  return stopAt(town).event === "bell" && started != null && town.tick - started >= bellDelay;
}
// Keep both ends of the route unchanged when a slab breaks off the southern lip.
function winterShelf(town, home, member) {
  if (trails(town) === lakeTrails)
    return chasePath(home ? deckApproach([home], lakeShelf) : lakeShelf, town.packs[0]);
  const split = town.packs[0].splitAt != null;
  if (!split && !home && !member?.partySize) return chasePath(shelf, town.packs[0]);
  const points = [...shelf.points];
  if (member?.partySize) {
    // Step out between the waiting files before heading for the ice.
    points[0] = orchardRules.deck.quayPlace(member.quaySlot);
    points[1] = [points[0][0], 490];
  }
  if (split) points.splice(5, 2, [1140, 374], [1198, 355], [1238, 351], [1274, 364]);
  if (home) points.unshift(home);
  const path = route(points);
  if (split) path.split = true;
  return chasePath(path, town.packs[0]);
}
function breakShelf(town) {
  const pack = town.packs[0];
  if (pack.engine !== "dredger" || pack.entry == null || pack.splitAt != null) return;
  const crossing = town.crew.filter(
    (member) => member.role === 5 && member.returnRoad && !member.rescue,
  );
  // A passing hunter must clear the slab before we replace the path under it.
  if (
    crossing.some((member) => {
      const [x] = position(member.road, member.progress);
      return x > 1088 && x < 1302;
    })
  )
    return;
  pack.splitAt = town.tick;
  for (const member of crossing) {
    const old = member.road;
    const [x] = position(old, member.progress);
    member.road = winterShelf(town, old.points[0] === member.home ? member.home : null, member);
    if (x >= 1302) member.progress = member.road.length - (old.length - member.progress);
  }
}
function skirtingIce(member) {
  const road = member.road;
  return (road.trail ?? road).split && Math.abs(position(road, member.progress)[0] - 1220) < 56;
}
function iceReturn(town, member) {
  if (
    member.role !== 5 ||
    !(town.journeys % 2) ||
    member.direction !== -1 ||
    (!member.grip && !bellPath(town)) ||
    member.load > 1 ||
    member.progress !== huntEnd(member)
  )
    return;
  const path = winterShelf(town, member.home, member);
  const safeTime =
    Math.ceil((path.length - 348) / 5.2) +
    Math.ceil(348 / 7) +
    2 +
    ((path.trail ?? path).split ? 12 : 0);
  if (town.open <= safeTime) return;
  member.returnRoad = member.road;
  member.road = path;
  member.progress = huntEnd(member);
  member.action = member.grip ? "Taking the ice shelf" : "Following the lights across the ice";
  town.notice = [member.name, member.grip ? "Cleats · taking the ice shelf" : member.action];
}
function firstIce(town, member) {
  if (
    !town.earlyIce ||
    town.open ||
    member.role !== 5 ||
    member.progress ||
    member.direction !== 1 ||
    member.hold ||
    member.delay ||
    (member.huntPlan ? member.huntPlan === "second" : member.deep) ||
    !member.grip ||
    member.triedIce === town.journeys
  )
    return;
  if (
    town.tick < town.earlyIce + orchardRules.formations.iceRelease(member, town.dispatchGap) ||
    town.packs[0].spent
  )
    return;
  member.triedIce = town.journeys;
  member.returnRoad = member.road;
  member.road = winterShelf(town, null, member);
  member.action = "Crossing before the lift";
  town.notice = [member.name, "First tracks on the ice"];
}
const cargo = ["lamp oil", "iron", "fuel", "fittings", "bridge parts", "glass", "glass", "glass"];
const { foundingCast, clothDyes, hairstyles, garments, startingLook, assignLikenesses } =
  orchardRules.population;

function newCitizen(name, index) {
  const identity = Array.from(name).reduce(
    (hash, letter) => (Math.imul(hash, 31) + letter.charCodeAt(0)) >>> 0,
    0,
  );
  return {
    name,
    index,
    identity,
    look: startingLook(name, identity),
    preference: 0,
    expeditions: 0,
    stash: 0,
    inlay: 0,
    grip: false,
    bootsFirst: !!(identity & 2),
    progress: 0,
    prior: 0,
    direction: 1,
    face: 1,
    lane: 0,
    delay: 0,
    hold: 0,
    load: 0,
    walk: 0,
    delivered: 0,
    losses: 0,
    xp: {},
    deep: !!(identity & 1),
    action: "Waiting",
    recall: false,
  };
}
function valley(names, standing = false, lockCircuit = false, heroes = false) {
  const town = {
    lockCircuit,
    tick: 0,
    oil: 0,
    iron: 0,
    fuel: 0,
    parts: 0,
    open: 0,
    raises: 0,
    glass: 0,
    lost: 0,
    shipments: 0,
    drive: 0,
    notice: ["Iron Quay", "Waiting for iron and lamp oil"],
    crew: [],
  };
  town.packs = waitingPacks(0);
  town.journeys = 0;
  town.phase = "landing";
  town.travel = 0;
  town.setGlass = 0;
  for (const name of [...names].sort()) town.crew.push(newCitizen(name, town.crew.length));
  assignLikenesses(town.crew);
  town.standing = standing;
  if (heroes) orchardRules.breach.prepare(town.crew);
  assignments(town);
  // Six scouts work the post. Leave six free per trail on a balanced crew.
  if (names.length && (names.length < 6 || town.crew.filter((m) => m.role >= 5).length >= 24)) {
    town.parts = town.fuel = 1;
    town.notice = ["Iron Quay", "First lift supplied"];
  }
  return town;
}
function assignments(town) {
  // Small crews can start a landing without a trail assigned. Preserve their route on reload.
  if (town.crew.length < 6 && regionTrails(regionIndex(town)) === ridgeTrails)
    town.ridgeBerth = "den";
  else delete town.ridgeBerth;
  if (town.crew.length < 6 && regionIndex(town) === 4) town.hillBerth = true;
  else delete town.hillBerth;
  if (town.crew.length < 6 && regionIndex(town) === 3) town.lakeBerth = true;
  else delete town.lakeBerth;
  const { ordered, scouts, parties } = orchardRules.occupations.allocate(town);
  if (regionIndex(town) === 0 && town.packs[0].waiting) {
    const front = town.packs[0];
    front.flankers = orchardRules.frost.herd(parties[0].length);
    front.health = packCapacity(front, 0, town.journeys);
    if (!town.lockCircuit) {
      const reeds = town.packs[2];
      reeds.flankers = orchardRules.frost.brood(0);
      reeds.health = packCapacity(reeds, 2, town.journeys);
    }
  }
  const front = town.packs[0];
  if (front.waiting && front.engine === "reaper" && front.flankers) {
    front.flankers = orchardRules.frost.drones(parties[0].length);
    front.health = packCapacity(front, 0, town.journeys);
  }
  const garden = town.packs[2];
  if (front.waiting && (front.nova || garden.leech) && garden.flankers) {
    garden.flankers = orchardRules.frost.lynxes(parties[2].length, garden.leech);
    garden.health = packCapacity(garden, 2, town.journeys);
  }
  if (front.waiting && garden.guard === "keeper" && garden.spirits) {
    garden.spirits = orchardRules.frost.gardenFlight(parties[2].length);
    garden.health = packCapacity(garden, 2, town.journeys);
  }
  const used = [0, 0];
  for (const [rank, member] of ordered.entries()) {
    delete member.life;
    delete member.fallenAt;
    delete member.woundedAt;
    delete member.blockAt;
    const role = member.role;
    member.road = workplace(town, role);
    member.lane = 0;
    member.delay = 0;
    member.home =
      ordered.length < 6
        ? [
            junction[0] + (member.index - (ordered.length - 1) / 2) * 24,
            junction[1] + (member.index % 2) * 21,
          ]
        : null;
    delete member.sidestep;
    delete member.partySize;
    delete member.quaySlot;
    member.wave = 0;
    member.flank = 0;
    if (role >= 5) {
      const party = parties[role - 5],
        place = party.indexOf(member),
        row = place % 4;
      if (role === 5 || role === 7) {
        loot.packSpare(member, town.tick);
        orchardRules.styles.trail(member, town.tick, role - 4, party.length, town.packs[role - 5]);
      }
      member.road = regionTrails(regionIndex(town))[role - 5];
      member.expeditions++;
      if (ordered.length > 20) member.partySize = party.length;
      member.wave = member.partySize ? place : rank;
      member.lane =
        (row - (Math.min(4, party.length) - 1) / 2) *
        Math.min(
          28,
          66 / Math.max(1, (member.partySize ? Math.min(4, party.length) : party.length) - 1),
        );
      member.flank = Math.floor(place / 4);
    }
    if (role < 2) {
      member.delay = used[role] * 49;
      member.unload = used[role];
      member.lane = used[role]++;
    }
  }
  for (const member of ordered)
    if (member.role < 2) {
      const middle = (used[member.role] - 1) / 2;
      member.lane = (member.lane - middle) * Math.min(34, 78 / Math.max(1, middle));
      if (member.home) member.road = smallRoute(town, member, 0);
    }
  if (ordered.length > 20) orchardRules.formations.arrange(ordered);
  if (town.standing) {
    const hunters = parties[0].filter((member) => member.deep);
    const winter = town.journeys % 2;
    const needRoad = hunters.some((member) => !member.harness && !member.seal);
    const needTow = hunters.some((member) => !member.grip && !member.rosin);
    for (const member of town.crew) {
      member.offer =
        member.role === 6 && !member.deep && (winter ? needTow : needRoad && !member.seal);
      member.send = member.role === 7 && member.deep && !member.seal;
    }
  }
  if (!town.tick && !town.crew.some((m) => m.school)) preparePost(town, ordered.slice(0, scouts));
}
function regionIndex(town, ahead = 0) {
  return (town.journeys + ahead) % (town.lockCircuit ? 2 : circuit.length);
}
function opalBenefit(piece) {
  return "−" + piece.rank + " Basin stagger";
}
function amberBenefit({ kind, rank }) {
  if (kind === "drake") return "+" + rank + " elite damage";
  if (kind === "keeper") return "+" + rank + " glass per elite";
  return "−" + rank + " extra stagger";
}
function settingPower(member, kind) {
  return orchardRules.jewels.amber(member.jewel, kind);
}
function ownedJewel(owner, kind, rank) {
  if (!Object.hasOwn(bankGuards, kind) || ![1, 2].includes(rank)) throw Error("Invalid jewel");
  return { id: JSON.stringify([owner, kind]), owner, kind, rank };
}
function bankJewel(town, member) {
  return orchardRules.jewels.bank(town, member);
}
function packCapacity(pack, place, age) {
  const engine = fieldEngines[pack.engine];
  const base = pack.rank
    ? (engine?.core ?? [22, 17, 25][place])
    : (engine?.shell ?? (pack.guard ? 22 : [16, 14, 18][place]));
  const ward =
    pack.rank || pack.spirits?.length > 2
      ? 0
      : (pack.spirits?.reduce((sum, s) => sum + s.max, 0) ?? 0);
  return (
    base +
    (pack.hunters ?? 0) * (pack.rank ? 36 : 18) +
    2 * loot.huntTier(age) -
    ward -
    (pack.rank ? 0 : orchardRules.frost.sharedHealth(pack))
  );
}
const beastCapacity = 112;
function newPacks(journeys = 0, age = journeys, hunters, southHunters = 0, lockCircuit = false) {
  const packs = Array.from({ length: 3 }, () => ({
    rank: 0,
    lastHit: -100,
    charge: 0,
    target: null,
    spent: false,
  }));
  const { engine, guard } = circuit[journeys % circuit.length];
  if (!journeys && hunters !== undefined) {
    packs[0].flankers = orchardRules.frost.herd(hunters);
    if (!lockCircuit) packs[2].flankers = orchardRules.frost.brood(0);
  }
  if (circuit[journeys % circuit.length].id === "rimewater") {
    packs[0].nova = true;
    packs[2].flankers = orchardRules.frost.lynxes(southHunters);
    packs[0].flankers = orchardRules.frost.brood(0);
  }
  if (circuit[journeys % circuit.length].id === "mere") {
    packs[0].thorns = true;
    packs[0].flankers = orchardRules.frost.brood(0);
  }
  if (circuit[journeys % circuit.length].id === "rimewater-shelf") {
    packs[2].leech = true;
    packs[2].flankers = orchardRules.frost.lynxes(southHunters, true);
  }
  if (engine) packs[0].engine = engine;
  if (engine === "reaper") packs[0].flankers = orchardRules.frost.drones(hunters ?? 0);
  if (engine === "sower" || engine === "dredger") packs[0].flankers = orchardRules.frost.brood(0);
  if (guard) packs[2].guard = guard;
  if (guard === "keeper") packs[2].spirits = orchardRules.frost.gardenFlight(southHunters);
  if (guard === "drake") packs[2].spirits = orchardRules.frost.brood(0);
  if (guard === "veil") packs[2].spirits = orchardRules.frost.brood(loot.huntTier(age));
  for (const [i, pack] of packs.entries()) pack.health = packCapacity(pack, i, age);
  return packs;
}
function waitingPacks(journeys, age = journeys) {
  const packs = newPacks(journeys, age);
  packs[0].before = packs[0].range = journeys % 2 ? 226 : 119;
  packs[0].waiting = true;
  return packs;
}
function atSluice(town, member) {
  return member.role === 6 && town.journeys % 2 === 0;
}
const abbeyWay = [
  [951, 517],
  [965, 458],
  [1005, 413],
  [1056, 399],
  [1122, 385],
  [1198, 378],
  [1274, 381],
  [1345, 392],
  [1410, 399],
];
function shortcutName(town) {
  return trails(town) === slagTrails
    ? "rail gate"
    : stopAt(town).id === "calder"
      ? "lift bridge"
      : "abbey road";
}
function springAge(town) {
  const gate = town.packs[1];
  if (stopAt(town).id !== "steps" || !town.open || !gate.donor) return -1;
  return town.tick - gate.raised;
}
const springFillTicks = 42;
function abbeyReturn(town, member) {
  const gate = town.packs[1];
  if (
    !gate.donor ||
    !town.open ||
    town.tick - gate.raised < 42 ||
    member.role !== 5 ||
    member.direction !== -1 ||
    !member.load ||
    member.progress !== huntEnd(member)
  )
    return;
  const exit = shorePoint(member, 0),
    hunt = trailPoint(member, member.progress);
  const spacing = stopAt(town).id === "calder" ? 0.17 : 0.4;
  const cut = trails(town) === slagTrails;
  const uphill = trails(town) === hillTrails;
  const way = uphill
    ? [
        [1000, 455],
        [1004, 301],
        [1004, 113],
        [990, 10],
        [964, -34],
      ]
    : cut
      ? [
          [1012, 529],
          [1021, 469],
          [1023, 394],
          [1032, 347],
          [1080, 321],
        ]
      : abbeyWay;
  const stones = way.map(([left, base]) => [left, base + member.lane * spacing]);
  if (member.partySize && uphill) stones.unshift([985, 548]);
  else if (member.partySize && !cut) stones[0] = [exit[0], 490];
  const path = route([exit, ...stones, hunt]);
  // A new lift can open before the last carrier gets home.
  path.gate = gate;
  path.refuge = path.stops.at(-2);
  member.returnRoad = member.road;
  member.road = path;
  member.progress = path.length;
  member.action = `Heading to the ${shortcutName(town)}`;
}
function millWork(town, mill) {
  const mere = stopAt(town).event === "bell";
  for (const member of town.crew) {
    if (!member.winding || member.role !== 6) continue;
    member.turns++;
    if (member.turns < 46) continue;
    if (member.turns === 46) {
      member.load = 1;
      progression.award(member, "engineering", 24);
    }
    if ((member.tow ?? member.offer) && !mill.operator) {
      const geared = !mere && !!town.capstan;
      member.action = mere
        ? "Winding the bell rope"
        : geared
          ? "Engaging the capstan"
          : "Engaging the ice tow";
      if (member.turns < 79) continue;
      if (geared) town.capstan = "installed";
      else member.load--;
      mill.operator = member.name;
      mill.started = town.tick;
      town.notice = [
        member.name,
        mere
          ? "Spent one glass to ring the bell"
          : geared
            ? "Started the ice tow with the capstan"
            : "Spent one glass on the ice tow",
      ];
    }
    member.direction = -1;
    member.winding = false;
    member.action = member.load ? "Carrying 1 glass" : mere ? "Rang the bell" : "Ice tow running";
  }
}
function windGate(town, gate) {
  const hands = town.crew.filter((member) => member.winding);
  gate.previous = gate.turns ?? 0;
  if (!hands.length || !town.open) return;
  gate.turns = gate.previous + hands.length;
  const donor =
    gate.turns >= 69 &&
    !gate.donor &&
    !gate.released &&
    (hands.find((member) => member.divert && !member.seal) ??
      hands.find((member) => member.divert == null && member.offer && !member.seal));
  if (donor) {
    gate.donor = donor.name;
    gate.raised = town.tick;
    donor.divert = undefined;
    town.notice = town.gateNotice = [
      donor.name,
      `Spent one glass to raise the ${shortcutName(town)}`,
    ];
  }
  for (const member of hands) {
    member.turns++;
    if (!member.load && gate.turns >= 69) {
      member.load = 1;
      progression.award(member, "engineering", 24);
      member.action = "Opening the sluice";
    }
    if (member.load && (gate.donor || !member.deep || gate.turns >= 214)) {
      if (member === donor) member.load--;
      member.winding = false;
      member.direction = -1;
      member.action = member.load ? "Carrying 1 glass" : `Raised the ${shortcutName(town)}`;
    }
  }
  if (!gate.donor && gate.previous < 214 && gate.turns >= 214) {
    town.duration += 90;
    town.open += 90;
    gate.released = town.tick;
    town.notice = [
      hands.map((member) => member.name).join(" & "),
      "Sluice open · 9 seconds gained",
    ];
    town.gateNotice = town.notice;
  }
}
const { basinStyles } = orchardRules.basinCombat;
function shotGear(member) {
  const item = loot.weaponLook(member);
  if (!item) return {};
  if (item.family === "musket") return { span: item.index };
  if (item.family === "briar") return { hold: loot.holdTicks(member) };
  return {};
}
function attackPhase(member, style, beat) {
  const gain = loot.recoveryGain(member);
  if (!gain) return (beat % style.cycle) / style.cycle;
  const cycle = style.cycle - gain;
  const at = beat % cycle;
  return at <= style.release
    ? at / style.cycle
    : 1 - ((cycle - at) * (1 - style.release / style.cycle)) / (cycle - style.release);
}
function holdCharge(target, style, tick, hold = 5) {
  if (style === "Briar" && target.charge && tick >= (target.rootUntil ?? 0))
    target.rootUntil = tick + hold;
}
function huntBlow(member) {
  return (
    (basinStyles[huntStyle(member)]?.damage ?? 3) + progression.damage(member) + (member.inlay || 0)
  );
}
function huntStyle(member) {
  return member.basinStyle && member.basinStyle !== "Sword" ? member.basinStyle : "";
}
function huntEnd(member) {
  if (member.role !== 5 && member.role !== 7) return member.road.length;
  const range = basinStyles[huntStyle(member)]?.range ?? 0;
  return member.road.length - Math.floor(range * 0.68);
}
const leaderApproach = 10;
function waitingForLeader(pack, strike, tick, hit = 8) {
  return strike < hit && pack.entry + leaderApproach - tick > hit - strike;
}
// The next guard can take over the target while the first is still falling.
function keeperFall(pack, tick, aim) {
  const age = tick - (pack.rush ?? -100);
  if (age < 10) pack.lastShove = { beat: age, target: pack.landing };
  else if (pack.charge && pack.charge <= 11 && aim)
    pack.lastShove = { beat: -pack.charge, target: aim };
}
function roadStagger(target, ticks, element, sash = target.sash?.worn) {
  return loot.trailStagger(
    target,
    ticks - 2 * (target.mantle || 0) - orchardRules.jewels.road(target.jewel) - Number(!!sash),
    element,
  );
}
function hunt(town, pack, place) {
  if (pack.lastShove && town.tick - pack.fall >= 13) delete pack.lastShove;
  if (pack.shots?.length) pack.shots = pack.shots.filter((shot) => town.tick < shot.arrival + 13);
  if (pack.spent) return;
  const engine = fieldEngines[pack.engine];
  const guard = bankGuards[pack.guard];
  let hunters = town.crew.filter((member) => member.role === place + 5 && member.fighting);
  if (pack.hunters && pack.rank) {
    const element = pack.engine
      ? "lightning"
      : pack.nova || pack.guard === "veil"
        ? "cold"
        : "fire";
    const friends = hunters.length - 1;
    const armed = orchardRules.frost.shockwave(pack);
    for (const m of hunters) {
      const action = orchardRules.breach.onTrail(
        m,
        town.tick,
        pack.entry,
        friends,
        town.journeys,
        element,
        armed,
      );
      if (action !== "fallen") continue;
      loot.lose(m, "carried");
      m.load = 0;
      m.pelt = 0;
      m.quill = 0;
      m.find = null;
      if (m.scrap) m.scrap = [];
      m.stun = m.strike = 0;
      m.fighting = false;
      m.direction = -1;
      m.delay = 18;
      m.action = "Fallen";
      town.notice = [m.name, "Fallen"];
    }
    hunters = hunters.filter((m) => m.fighting);
  }
  const den = place === 2 && town.packs[0].nova;
  const reeds = place === 2 && !den && orchardRules.frost.haste(pack);
  orchardRules.frost.advance(
    pack,
    hunters,
    town.tick,
    (target, ticks) => {
      if (pack.engine === "dredger") {
        target.chilled = town.tick;
        return roadStagger(target, ticks, "cold");
      }
      if (pack.nova) {
        if (huntStyle(target)) return 0;
        target.chilled = town.tick;
        return roadStagger(target, ticks, "cold");
      }
      return roadStagger(
        target,
        reeds || (hunters.length === 1 && orchardRules.frost.haste(pack)) ? 5 : ticks,
        engine || pack.guard === "keeper"
          ? "lightning"
          : pack.flankers && !pack.leech && !den
            ? "fire"
            : "cold",
      );
    },
    reeds,
  );
  if (!hunters.length) {
    pack.charge = 0;
    pack.target = null;
    return;
  }
  if (
    town.tick === pack.entry + orchardRules.frost.shockDelay &&
    orchardRules.frost.shockwave(pack)
  ) {
    const smallFlight = pack.spirits?.length === 2;
    for (const hunter of hunters) {
      if (huntStyle(hunter)) continue;
      hunter.knock = town.tick;
      hunter.stagger = hunter.stun = Math.max(
        hunter.stun || 0,
        roadStagger(hunter, smallFlight ? 10 : 14, "fire"),
      );
      if (!smallFlight) hunter.strike = 0;
    }
  }
  const lynx = place === 2 && !guard && town.journeys % 2;
  const mantle = place === 2 && pack.rank;
  const recovering = town.tick - pack.broken < 31;
  if (!pack.charge && !recovering) {
    pack.target =
      hunters.find(loot.rattles) ??
      tactics.target(
        !!lynx,
        pack.health,
        hunters,
        (member) => basinStyles[huntStyle(member)]?.range ?? 0,
        pack.engine === "dredger" && pack.rank && loot.huntTier(town.journeys) >= 2
          ? pack
          : undefined,
      );
    pack.charge = engine ? engine.windup + 7 - pack.rank * 3 : pack.rank ? 25 : 33;
    if (place === 0 && orchardRules.frost.haste(pack)) pack.charge = 16;
    if (guard) pack.charge = guard.interval - pack.rank * 3;
  }
  if (
    pack.charge &&
    town.tick >= (pack.rootUntil ?? 0) &&
    !--pack.charge &&
    hunters.includes(pack.target)
  ) {
    const target = pack.target;
    if (lynx || guard) pack.landing = shorePoint(target, target.progress);
    const brace = lynx && target.grip ? orchardRules.glass.brace : 0;
    pack.rush = town.tick;
    target.knock = town.tick;
    if (pack.guard === "veil") {
      target.chilled = town.tick;
      target.icePoint = pack.landing;
    }
    target.stagger = Math.max(
      pack.flankers || (pack.guard !== "veil" && pack.spirits) ? target.stun || 0 : 0,
      roadStagger(
        target,
        (guard ? guard.stun + 2 * pack.rank : (pack.rank ? 9 : 5) + (engine ? 3 : 0)) - brace,
        lynx || pack.guard === "veil" ? "cold" : engine ? "lightning" : "fire",
      ),
    );
    target.stun = target.stagger;
    // Overlapping attacks must leave a lone hunter time to finish a swing.
    const keepSwing =
      hunters.length === 1 &&
      (orchardRules.frost.haste(pack) ||
        (pack.guard === "keeper" && orchardRules.frost.hazard(pack) === "ward"));
    if (!keepSwing) target.strike = 0;
    if (brace) town.notice = [target.name, "Held the ice in cleats"];
  }
  for (const member of hunters) {
    if (!member.fighting || member.blockAt >= town.tick) continue;
    const style = huntStyle(member);
    const attack = basinStyles[style];
    const impact =
      attack &&
      pack.shots?.find(
        (shot) =>
          shot.index === member.index && shot.arrival === town.tick && shot.rank === pack.rank,
      );
    if (member.stun) {
      member.stun--;
      if (!impact) continue;
    } else if (attack) {
      // A released shot survives a stagger, but cannot strike the next animal.
      if (!waitingForLeader(pack, member.strike, town.tick - 1, attack.release + attack.flight)) {
        member.strike = (member.strike + 1) % (attack.cycle - loot.recoveryGain(member));
        if (member.strike === attack.release) {
          const [left, base] = shorePoint(member, member.progress);
          pack.shots ??= [];
          const spirit = orchardRules.frost.choose(pack, member.index);
          pack.shots.push({
            ...(spirit === undefined ? {} : { spirit }),
            style,
            ...shotGear(member),
            left,
            base,
            index: member.index,
            rank: pack.rank,
            arrival: town.tick + attack.flight,
          });
        }
      }
      if (!impact) continue;
    } else {
      if (waitingForLeader(pack, member.strike, town.tick - 1)) continue;
      member.strike = (member.strike + 1) % 13;
      if (member.strike !== 8) continue;
    }
    const slot = impact ? impact.spirit : orchardRules.frost.choose(pack, member.index);
    const escort = slot === undefined ? null : (pack.spirits ?? pack.flankers)[slot];
    if (escort && !escort.health) continue;
    if (impact) {
      impact.hit = true;
      if (escort && style === "Briar" && pack.engine !== "sower") {
        if (escort.windup) escort.windup = Math.min(60, escort.windup + (impact.hold ?? 5));
      } else holdCharge(pack, style, town.tick, impact.hold);
    }
    member.contact = town.tick;
    const tusk = pack.rank && member.tusk;
    const victim = escort ?? pack;
    const beforeHit = victim.health;
    const strike = loot.resolveHit(
      member,
      town.tick,
      huntBlow(member) + (pack.rank ? settingPower(member, "drake") : 0) + (tusk ? 6 : 0),
    );
    const cast = orchardRules.heroes.cast(member, town.tick, pack, town.tick, slot);
    victim.health -=
      (cast?.bonus ?? 0) +
      strike.damage +
      progression.aimedShot(member, impact?.style, pack, town.tick) +
      progression.counterShot(member, impact?.style, pack, town.tick);
    // The ice drones draw from the dredger's shell. A crushing blow
    // carries through the coupling, leaving the leader to take the last hit.
    const spill =
      escort && pack.engine === "dredger" && victim.health < 0
        ? Math.min(pack.health - 1, -victim.health)
        : 0;
    if (spill) pack.health -= spill;
    const removed = beforeHit - Math.max(0, victim.health) + spill;
    const contact = orchardRules.combat.impact(
      pack,
      town.tick,
      member.name,
      strike.crit,
      removed,
      victim.health,
    );
    if (cast) Object.assign(contact, cast.mark);
    progression.award(member, "hunting", (removed + (cast?.damage ?? 0)) * 4);
    if (escort) {
      contact.spirit = slot;
      escort.hit = town.tick;
      if (pack.guard === "drake" && impact && escort.cast === undefined) {
        escort.aim = member.index;
        escort.cast = member.knock = town.tick;
        member.stagger = member.stun = Math.max(member.stun || 0, roadStagger(member, 22, "fire"));
        town.notice = [member.name, "Fire spit · use Sword against hatchlings"];
      }
      if (pack.thorns && !impact) {
        escort.cast = member.knock = member.chilled = town.tick;
        member.stagger = member.stun = roadStagger(member, 10, "cold");
      }
      if (escort.health <= 0) {
        escort.health = 0;
        escort.fall = town.tick;
        if (pack.engine === "sower" && !impact) {
          const driven = orchardRules.frost.powderBurst(
            pack,
            slot,
            hunters,
            town.tick,
            loot.huntTier(town.journeys),
            (hunter) => (huntStyle(hunter) ? 0 : roadStagger(hunter, 18, "fire")),
          );
          if (driven.length) {
            hunters = hunters.filter((h) => h.fighting);
            town.notice = [driven[0].name, "Chain blast · " + driven.length + " driven back"];
          } else town.notice = [member.name, "Powder burst · shoot the carts from range"];
        }
        if (orchardRules.frost.shattered(pack))
          town.notice = [member.name, orchardRules.frost.rewardNotice(pack)];
      }
      continue;
    }
    pack.lastHit = town.tick;
    if (tusk) {
      member.tusk = false;
      town.notice = [
        member.name,
        member.otterFang
          ? "Used an otter fang · 6 extra damage"
          : "Spent a winter tusk · 6 extra damage",
      ];
      member.otterFang = false;
    }
    if (
      mantle &&
      pack.health > 0 &&
      pack.charge > 0 &&
      pack.charge <= 12 &&
      pack.target !== member &&
      hunters.includes(pack.target)
    ) {
      pack.broken = town.tick;
      if (pack.guard === "veil") pack.interruptedCharge = pack.charge;
      pack.charge = 0;
      town.breakNotice = [
        member.name,
        `Broke the ${guard?.attack ?? (lynx ? "pounce" : "sweep")} for ${pack.target.name}`,
      ];
    }
    if (pack.health > 0) continue;
    pack.fall = town.tick;
    pack.fallenRank = pack.rank;
    if (pack.guard === "keeper")
      keeperFall(pack, town.tick, pack.target && shorePoint(pack.target, pack.target.progress));
    if (pack.guard === "keeper" && pack.rank && springAge(town) >= springFillTicks) {
      member.load++;
      town.notice = [member.name, "Found 1 extra glass in the spring"];
    }
    pack.rush = undefined;
    if (!pack.rank) {
      pack.entry = town.tick;
      if (engine || guard)
        for (const hunter of hunters) progression.award(hunter, "hunting", progression.guardXP);
    }
    // Before the lift opens, lift_eta reports the VM's no-deadline value.
    const continuing = pack.rank
      ? null
      : tactics.continuing(hunters, town.open || (town.earlyIce ? 9999 : 0), town.tick);
    const rattled = pack.rank && hunters.includes(pack.target) && loot.rattles(pack.target);
    for (const companion of hunters) {
      if (pack.rank || companion.zone === "edge") {
        const packBonus = orchardRules.frost.shattered(pack);
        const rare = loot.drop(town, companion, rattled || packBonus, pack.rank ? "hunt" : "edge");
        if (rare !== undefined) {
          const id = town.nextLoot - 1;
          orchardRules.combat.award(pack, town.tick, companion.name, id, rare);
          programs.haulDrop(town, companion, id);
        }
        if (rare) orchardRules.spotlight.note(town, companion.name, "rare");
      }
      if (companion !== continuing?.snare)
        companion.load += 1 + (pack.rank ? settingPower(companion, "keeper") : 0);
      if (engine) {
        companion.scrap ??= [];
        companion.scrap.push(engine.parts[pack.rank]);
        town.notice = [companion.name, `Recovered ${engine.parts[pack.rank].toLowerCase()}`];
      }
      if (lynx && pack.rank + 1 > (companion.mantle || 0)) companion.pelt = pack.rank + 1;
      if (guard) companion.find = { kind: pack.guard, rank: pack.rank + 1 };
      if (place === 2 && !guard && !lynx && pack.rank + 1 > (companion.plume || 0))
        companion.quill = pack.rank + 1;
      if (continuing?.group.has(companion)) {
        companion.action = guard
          ? `Facing the ${guard.name.toLowerCase()}`
          : engine
            ? "Breaking the drive"
            : lynx
              ? "Facing the silver lynx"
              : place === 2
                ? "Facing the mantled heron"
                : "Facing the crown";
        continue;
      }
      companion.fighting = false;
      companion.direction = -1;
      companion.action = guard
        ? "return:find"
        : engine
          ? "return:salvage"
          : !pack.rank
            ? "return:first"
            : lynx
              ? "return:lynx"
              : place === 2
                ? "return:heron"
                : "return:hart";
    }
    if (pack.rank) pack.spent = true;
    else {
      pack.rank = 1;
      pack.health = packCapacity(pack, place, town.journeys);
      if (continuing.snare) {
        pack.rootUntil = Math.max(pack.rootUntil ?? 0, town.tick + 1 + progression.snareTicks);
        pack.snare = continuing.snare.index;
      }
      const burst = loot.blotBurst(member, pack.health);
      if (burst) {
        contact.burst = burst;
        pack.health -= burst;
      }
      pack.charge = 0;
    }
    break;
  }
}
const junction = roads[0].points[0];
function huntingPlace(member) {
  return 5 + (member.destination ?? (member.school ? 2 * (member.index % 2) : member.index % 3));
}
function smallParty(town, member) {
  const party = town.crew.filter(
    (other) => other.preference >= 0 && huntingPlace(other) === huntingPlace(member),
  );
  const rank = party.indexOf(member);
  member.role = huntingPlace(member);
  if (member.role === 5 || member.role === 7)
    orchardRules.styles.trail(
      member,
      town.tick,
      member.role - 4,
      party.length,
      town.packs[member.role - 5],
    );
  member.lane = (rank - (party.length - 1) / 2) * Math.min(35, 68 / Math.max(1, party.length - 1));
}
function deckApproach(prefix, trail) {
  const path = route([...prefix, ...trail.points]);
  if (
    trail === lakeShelf ||
    lakeTrails.includes(trail) ||
    ridgeTrails.includes(trail) ||
    trail === eastRidge[2]
  ) {
    const offset = path.stops[prefix.length];
    path.stops = [...path.stops.slice(0, prefix.length), ...trail.stops.map((at) => offset + at)];
    path.length = offset + trail.length;
  }
  if (trail.stairStart !== undefined) {
    const approach = path.stops[prefix.length];
    path.stairStart = approach + trail.stairStart;
    path.stairEnd = approach + trail.stairEnd;
  }
  return path;
}
function smallRoute(town, member, role) {
  if (role >= 5) return deckApproach([member.home], trails(town)[role - 5]);
  const path = workplace(town, role).points;
  const approach =
    role === 2 || role === 3
      ? [
          [800, 444],
          [775, 403],
        ]
      : [];
  return route([member.home, ...approach, ...(role < 2 || role === 4 ? path.slice(1) : path)]);
}
function soloJob(town, member) {
  const leaving = town.raises > town.journeys,
    priming = town.crew.some((other) => other.role === 4 && other.load);
  const target = leaving || !town.journeys ? 1 : 2;
  const pending = (role) =>
    town.crew.filter(
      (other) =>
        other !== member &&
        other.role === role &&
        (other.load || (role < 2 && other.direction === 1 && other.progress)),
    ).length;
  const fuel = target - town.fuel - pending(2),
    parts = target - town.parts - pending(3);
  let role;
  if (town.open > dispatchCutoff && member.preference >= 0) role = huntingPlace(member);
  else if (fuel > 0 && town.oil) role = 2;
  else if (parts > 0 && town.iron) role = 3;
  else if (fuel > pending(0)) role = 0;
  else if (parts > pending(1)) role = 1;
  else if (!leaving && !priming && town.parts >= target && town.fuel >= target) role = 4;
  else role = town.oil + pending(0) <= town.iron + pending(1) ? 0 : 1;
  if (member.role === role) return;
  member.road = smallRoute(town, member, role);
  member.role = role;
  member.lane = 0;
  if (role >= 5) smallParty(town, member);
}
const journeyTicks = 430;
const { fitted, fireKiln, spareOil, spareIron, kilnRecord, createKiln } = orchardRules.kiln;
const { planKiln, candidates: glassHands, restoreKiln } = createKiln(layout, journeyTicks);
function winterRun(names, boots, help, press = false) {
  const world = valley(names),
    hunter = world.crew.find((member) => member.name === "SirNapsAlot");
  if (press) world.crew.find((member) => member.name === "Ravenclaw_Rae").makeRosin = true;
  hunter.bootsFirst = boots;
  hunter.preference = 1;
  while (!world.journeys && world.tick < 5000) stepTown(world);
  hunter.deep = true;
  const partner = world.crew.find((member) => member.wave === 3 && member.role === 5);
  partner.deep = help;
  return { world, hunter, partner };
}
function reserveGarden(town) {
  for (const member of town.crew) {
    member.seat = member.index;
    member.reserved = false;
  }
  if (town.journeys % 2) return;
  const applicants = town.crew
    .filter((member) => member.makeRosin)
    .sort((first, second) => (first.harvests || 0) - (second.harvests || 0));
  const available = [2, 12];
  for (const member of applicants.slice(0, 2)) {
    const seat = available.splice(Math.max(0, available.indexOf(member.seat)), 1)[0];
    const other = town.crew.find((worker) => worker.seat === seat);
    if (other) other.seat = member.seat;
    member.seat = seat;
    member.reserved = true;
  }
}
const {
  shops,
  bookShops,
  benchWork,
  bookingRecord,
  restoreBookings,
  bookCommission,
  commissionWork,
  commissionRecord,
} = orchardRules.benches.createBenches(layout, journeyTicks, fitGlass);
const { createFreight, freightWork, freightRecord } = orchardRules.freight;
const { assignFreight, staffAnvil, restoreFreight } = createFreight(layout, journeyTicks, [
  shops[4][0] - 20,
  shops[4][1],
]);
const { canBottle } = shifts;
const { gardenShift, bookGarden, pressTime, pressFruit, validateGarden } =
  orchardRules.press.createPress(berth);
function fitGlass(town, member) {
  orchardRules.spotlight.note(town, member.name, "fitting");
  if (member.tailoring) {
    if (!loot.fitMantle(town, member)) return;
    town.notice = [
      member.name,
      member.mantle === 2 ? "Fitted a silver mantle" : "Fitted a tawny mantle",
    ];
    return;
  }
  const held = fitted(member),
    amount = held + Number(held < 3 && member.stash > 0);
  if (amount > held) {
    member.stash--;
    town.setGlass++;
  }
  if (amount) orchardRules.glass.fit(town, member, amount, member.bootsFirst);
  town.notice = [
    member.name,
    member.harness
      ? member.inlay
        ? "Set a runner’s inlay"
        : "Fitted a pack harness"
      : member.grip
        ? "Fitted ice cleats"
        : `Glass inlay · +${member.inlay} per hit`,
  ];
}
const mews = [420, 268];
const fieldPost = [952, 549];
const postTrades = [
  { name: "bronze clasp", job: "Riveting the clasp", start: [548, 387], face: 1, beats: 4 },
  { name: "silk cord", job: "Winding the cord", start: [165, 384], face: 1, beats: 3 },
  { name: "leather satchel", job: "Sewing the satchel", start: [413, 433], face: 1, beats: 4 },
  { name: "waxed lining", job: "Waxing the lining", start: [515, 250], face: -1, beats: 3 },
];
function preparePost(town, scouts) {
  for (const member of town.crew) if (member.work?.post) member.work = null;
  town.post = town.hawk = null;
  if (town.journeys || scouts.length < 2) return;
  // The rear file is still working at court when a supplied lift opens.
  const [keeper, receiver, ...makers] = scouts.length >= 24 ? scouts.slice(-6) : scouts.slice(0, 6);
  town.post = { keeper, receiver, makers, delivered: [], perch: false };
  const post = town.post;
  town.hawk = { keeper, ready: false };
  function station(member, point, face, kind) {
    const [left, level] = point;
    member.face = face;
    member.work = { post: kind, left, level, prior: left, previous: level, age: 0 };
  }
  station(keeper, [401, 268], 1, "keeper");
  station(receiver, [543, 283], 1, "receiver");
  receiver.work.path = route([
    [543, 283],
    ...stairs,
    [785, 402],
    [827, 447],
    [844, 521],
    [935, 552],
  ]);
  for (const [slot, member] of makers.entries()) {
    const trade = postTrades[slot];
    station(member, trade.start, trade.face, "maker");
    const work = member.work;
    work.slot = slot;
    work.path = route([
      trade.start,
      ...(trade.start[1] > 310 ? [[625, 407], ...stairs.slice().reverse()] : []),
      [462, 291],
    ]);
  }
}
function postalWork(town, member) {
  const work = member.work,
    post = town.post;
  work.prior = work.left;
  work.previous = work.level;
  work.setting = work.lacing = work.carrying = false;
  const age = work.age++;
  function advance(path) {
    const distance = Math.min(path.length, (work.distance || 0) + 4.6);
    member.walk += distance - (work.distance || 0);
    work.distance = distance;
    [work.left, work.level] = position(path, distance);
    member.face = Math.sign(work.left - work.prior) || member.face;
    return distance === path.length;
  }
  if (work.leave) {
    if (work.distance === work.leave.length) {
      member.work = null;
      member.face = 1;
      return false;
    }
    advance(work.leave);
    return true;
  }
  if (work.post === "maker") {
    const trade = postTrades[work.slot],
      duration = trade.beats * 13;
    if (age < duration) {
      member.action = trade.job;
      work.beat = age;
      if (work.slot === 0) work.setting = true;
      else if (work.slot === 1) work.spinning = true;
      else work.stitching = true;
      return true;
    }
    work.spinning = work.stitching = false;
    if (age < duration + 22) {
      work.lacing = true;
      work.laceAge = age - duration;
      member.action = `Packing the ${trade.name}`;
      return true;
    }
    work.carrying = true;
    member.action = `Taking the ${trade.name} to court`;
    if (!advance(work.path)) return true;
    if (!work.handoff) {
      work.handoff = town.tick;
      post.delivered.push(work.slot);
    }
    member.face = -1;
    work.carrying = false;
    member.action = `Handed over the ${trade.name}`;
    if (town.tick - work.handoff < 9) return true;
  } else {
    const tending = work.post === "keeper";
    if (!tending) {
      if (age < 39) {
        member.action = "Binding the perch";
        work.stitching = true;
        work.beat = age;
        return true;
      }
      work.stitching = false;
      if (work.distance !== work.path.length) {
        member.action = "Taking the perch to the lock";
        work.carrying = true;
        advance(work.path);
        return true;
      }
      post.build ??= town.tick;
      if (town.tick - post.build < 39) {
        member.action = "Building the field perch";
        work.setting = true;
        work.beat = town.tick - post.build;
        return true;
      }
      post.perch = true;
    }
    if (post.perch && post.delivered.length === post.makers.length && post.flight == null)
      post.flight = town.tick;
    const flight = town.tick - post.flight;
    if (tending) {
      work.stitching = age < 45 || (post.delivered.length > 0 && post.flight == null);
      work.beat = age;
      member.action =
        post.flight == null
          ? age < 45
            ? "Fitting the jesses"
            : "Preparing the courier"
          : flight < 54
            ? "Testing the route"
            : "Calling the hawk home";
    } else {
      member.action = flight >= 43 && flight < 66 ? "Receiving the hawk" : "Watching the court";
      member.face = -1;
    }
    if (post.flight == null || flight < (tending ? 110 : 66)) return true;
    if (tending) {
      town.hawk.ready = true;
      town.notice = [member.name, "Court hawk ready"];
    }
  }
  const home = shorePoint(member, 0);
  work.leave = route([
    [work.left, work.level],
    ...(work.post === "receiver" ? [] : [...stairs, [785, 402], [827, 447], [844, 521]]),
    home,
  ]);
  work.distance = 0;
  member.action = "Going to the crossing";
  return true;
}
function bookMews(town) {
  const free = town.crew.filter(
    (member) =>
      shifts.available(town, member, "mews") && berth(member)[1] < 310 && berth(member)[0] >= 250,
  );
  free.sort((first, second) => (first.flights || 0) - (second.flights || 0));
  const keeper = free[0];
  town.hawk = keeper
    ? { keeper, approach: route([berth(keeper), [401, 268]]), ready: false }
    : null;
}
function trainHawk(town, member, work) {
  const hawk = town.hawk,
    path = hawk.approach,
    time = town.travel;
  const along = Math.min(path.length, Math.max(0, Math.min(time - 61, 368 - time) * 3.6));
  [work.left, work.level] = position(path, along);
  member.walk += Math.hypot(work.left - work.prior, work.level - work.previous);
  member.face = along === path.length ? 1 : Math.sign(work.left - work.prior) || member.face;
  work.lacing = (time >= 109 && time < 131) || (time >= 263 && time < 285);
  work.laceAge = time - (time < 263 ? 109 : 263);
  member.action = !along
    ? "Aboard"
    : along < path.length
      ? time < 150
        ? "Going to the mews"
        : "Leaving the mews"
      : time < 131
        ? "Fitting the jesses"
        : time < 263
          ? "Calling the hawk back"
          : time < 285
            ? "Fitting the glass satchel"
            : "Hawk ready";
  if (time === 284) {
    hawk.ready = true;
    member.flights = (member.flights || 0) + 1;
    town.notice = [member.name, "Trained a courier for the crossing"];
  }
}
function courier(town) {
  const hawk = town.hawk;
  if (!hawk?.ready) return;
  if (!hawk.owner) {
    if (town.open < 88) return;
    const owner =
      town.crew.find((member) => member.callHawk && member.load && member.fighting) ??
      town.crew.find(
        (member) => member.callHawk == null && member.send && member.load && member.fighting,
      );
    if (!owner) return;
    hawk.owner = owner;
    hawk.start = town.tick;
    town.notice = [owner.name, "Called the court hawk"];
  }
  const owner = hawk.owner,
    age = town.tick - hawk.start;
  if (age <= 38) {
    hawk.point = shorePoint(owner, owner.progress);
    hawk.point[1] -= 32;
    if (age === 38) {
      if (!owner.load || owner.rescue) return;
      owner.load--;
      if (!owner.load && owner.drinking) owner.drinking = null;
      hawk.carrying = true;
      hawk.notice = [owner.name, "Sent one glass home"];
    }
  }
  if (age === 80 && hawk.carrying) {
    hawk.ready = false;
    hawk.carrying = false;
    bankGlass(town, owner, 1);
    progression.award(owner, "hauling", 12);
    owner.delivered++;
    hawk.notice = [owner.name, "Hawk delivered one glass"];
  }
}
function bankGlass(town, member, amount) {
  town.glass += amount;
  member.stash += amount;
  if (!amount || !member.creditor) return;
  const maker = town.crew.find((worker) => worker.name === member.creditor);
  member.stash--;
  maker.stash++;
  member.creditor = null;
  maker.client = null;
  town.award = { notice: [member.name, `Repaid one glass to ${maker.name}`], at: town.tick };
}

function loomRoute(town, hand, side) {
  const slots = side < 0 ? [2, 1, 0] : [3, 4, 5];
  const slot = slots.sort(
    (first, second) => (town.colours[first]?.at ?? 0) - (town.colours[second]?.at ?? 0),
  )[0];
  const across = colourPosition(slot);
  const home = berth(hand),
    upper = home[1] < 310;
  const path = route([
    home,
    ...(upper ? [...stairs, [552, 389]] : deckAccess(home)),
    [432 + side * 108, 401],
    [432 + side * 88, 429],
    [across + side * 14, 441],
  ]);
  const pace = upper ? 4.5 : 3.6,
    walk = Math.ceil(path.length / pace);
  if (walk * 2 + 88 >= journeyTicks) return null;

  return {
    slot,
    side,
    path,
    pace,
    begin: Math.min(177 + (side > 0 ? 47 : 0), journeyTicks - 89 - walk),
  };
}
const loomPriority = (first, second) =>
  (first.honours || 0) - (second.honours || 0) ||
  Math.abs(berth(first)[0] - 432) - Math.abs(berth(second)[0] - 432);
function loomQueue(town, preview = false) {
  const orders = town.crew
    .filter((member) => member.loomOrder && !member.loomOrder.maker)
    .sort((a, b) => a.loomOrder.at - b.loomOrder.at || a.index - b.index);
  const hands = town.crew.filter((member) =>
    shifts.loomHand(
      town,
      member,
      orders.length,
      tradeAt(member),
      preview ? gardenShift(town, member) : member.garden,
    ),
  );

  return { orders, hands };
}
function dressCourt(town, volunteers = []) {
  town.colours ??= Array(6).fill(null);
  const { orders, hands } = loomQueue(town);
  for (const m of town.crew) m.embroidery = null;
  const eastFirst = orders.length === 1 && volunteers.some((m) => berth(m)[0] > 432);
  for (const side of eastFirst ? [1, -1] : [-1, 1]) {
    const choices = hands
      .filter(
        (m) =>
          (berth(m)[0] - 432) * side > 0 &&
          (orders.length ||
            (fitted(m) === 3 && !town.colours.some((flag) => flag?.name === m.name))),
      )
      .sort(loomPriority);
    const hand = (orders.length && choices.find((m) => volunteers.includes(m))) || choices[0];
    if (!hand) continue;
    const job = loomRoute(town, hand, side);
    if (!job) continue;
    const client = orders.shift();
    if (client) client.loomOrder.maker = hand.name;
    hand.embroidery = { ...(client ? { client, kind: client.loomOrder.kind } : {}), ...job };
  }
}
function makeChoices(town, preview, barred = []) {
  const { orders, hands } = loomQueue(town, preview);
  const looms = [-1, 1].map((side) =>
    hands
      .filter(
        (m) => !barred.includes(m) && (berth(m)[0] - 432) * side > 0 && loomRoute(town, m, side),
      )
      .sort(loomPriority),
  );
  return orchardRules.make.choose(
    town,
    orders.length,
    preview ? glassHands(town) : [],
    looms,
    town.kiln?.maker,
  );
}
function bookCrossing(town) {
  const jobs = {
    bookShops,
    assignFreight,
    planKiln,
    bookMews,
    bookGarden,
    bookCommission,
    dressCourt,
    staffAnvil,
  };
  if (!orchardRules.make.requested(town.crew)) return shifts.book(town, jobs);
  shifts.book(town, {
    ...jobs,
    planKiln(t) {
      // Preview the jobs between the two workshops. Only the preview
      // receives a keeper and a loan. The real booking runs after casting.
      const preview = { ...t, kiln: null, colours: t.colours ?? Array(6).fill(null) };
      bookMews(preview);
      bookCommission(preview);
      // The caster can pass a hawk or a loan to a tentative weaver.
      // Each retry rules out at least one more hand for the loom.
      const barred = [];
      for (;;) {
        const result = makeChoices(preview, true, barred);
        planKiln(t, result.caster ?? null);
        if (!result.weavers.length || !t.kiln) break;
        const next = { ...t };
        bookMews(next);
        bookCommission(next);
        const lost = result.weavers.filter(
          (m) => !shifts.available(next, m, "loom", gardenShift(next, m)),
        );
        if (!lost.length) break;
        barred.push(...lost);
      }
    },
    dressCourt(t) {
      // A different caster can change who tends the hawk or takes a loan.
      t.colours ??= Array(6).fill(null);
      dressCourt(t, makeChoices(t, false).weavers);
    },
  });
  orchardRules.make.record(town);
}
function colourPosition(slot) {
  return 432 + (slot < 3 ? -1 : 1) * (26 + 20 * Math.abs(slot - (slot < 3 ? 2 : 3)));
}
function sewColours(town, member, work) {
  const { slot, side, path, begin, pace } = member.embroidery,
    age = town.travel - begin;
  const along = Math.max(0, path.length - pace * Math.max(0, -age, age - 86));
  [work.left, work.level] = position(path, along);
  member.walk += Math.hypot(work.left - work.prior, work.level - work.previous);
  member.face = along === path.length ? -side : Math.sign(work.left - work.prior) || member.face;
  work.stitching = age >= 0 && age < 78;
  work.beat = age;
  if (age === 0 && town.reelBearing === "stored") {
    town.reelBearing = "installed";
    town.notice = [member.name, "Fitted the reel bearing to the court loom"];
  }
  const client = member.embroidery.client;
  if (client) {
    const kind = member.embroidery.kind ?? "sash";
    const name = kind === "laurel" ? "laurel cloak" : "silver sash";
    member.action = !along
      ? "Aboard"
      : age < 0
        ? kind === "laurel"
          ? "Taking wool to the court"
          : "Taking flax to the court"
        : age < 78
          ? "Weaving for " + client.name
          : age <= 86
            ? "Finishing the " + name
            : "Leaving the court";
    if (age === 78 && orchardRules.court.finish(town, client, kind, member.name)) {
      town.notice = [member.name, "Wove a " + name + " for " + client.name];
    }
    return;
  }
  member.action = !along
    ? "Aboard"
    : age < 0
      ? "Taking silk to the court"
      : age < 78
        ? "Embroidering a pennon"
        : age <= 86
          ? "Hanging the pennon"
          : "Leaving the court";
  if (age === 78) {
    member.honours = (member.honours || 0) + 1;
    town.colours[slot] = {
      name: member.name,
      runner: orchardRules.glass.find(member)?.item.feet ?? member.grip,
      brocade: town.reelBearing === "installed",
      at: town.tick,
      dye: member.look.dye,
    };
    town.notice = [member.name, "Hung their colours at the glass court"];
  }
}
function tradeAt(member) {
  const seat = member.seat ?? member.index;
  if (seat === 6 || seat === 8) return "oil";
  if (seat === 0 || seat === 7) return "iron";
  return null;
}
function deckWork(town, member) {
  const [home, level] = berth(member);
  const clock = town.travel - ((member.index % 4) * 19 + 4);
  const duration = 124;
  const age = clock % duration;
  member.work ??= { left: home, prior: home, level, previous: level };
  const work = member.work;
  work.prior = work.left;
  work.previous = work.level;
  if (member === town.commission?.maker || member === town.commission?.client) {
    commissionWork(town, member, work);
    return;
  }
  if (freightWork(town, member, work)) return;
  if (member.booking) {
    benchWork(town, member, work);
    return;
  }
  if (member === town.kiln?.maker) {
    fireKiln(town, work);
    return;
  }
  if (member === town.hawk?.keeper) {
    trainHawk(town, member, work);
    return;
  }
  if (member.garden) {
    pressFruit(town, member, work);
    return;
  }
  if (member.embroidery) {
    sewColours(town, member, work);
    return;
  }
  const trade = tradeAt(member);
  if (!trade) {
    member.action = "Aboard";
    member.face = home < 430 ? 1 : -1;
    return;
  }
  const destination = trade === "oil" ? (home < 200 ? 128 : 271) : home < 560 ? 520 : 581;
  const station = trade === "oil" ? (home < 200 ? 155 : 246) : 568;
  const refining = trade === "oil" && spareOil(town) > 0 && town.fuel < 3;
  const forging = trade === "iron" && spareIron(town) > 0 && town.parts < 3;
  if (!age) work.batch = refining || forging;
  const active = work.batch && clock >= 0 && town.travel - age + duration < 425;
  const part = active ? Math.min(1, age / 42, (duration - age) / 42) : 0;
  work.left = home + (destination - home) * part;
  work.level = level + (level > 397 ? -5 : 6) * part;
  member.walk += Math.hypot(work.left - work.prior, work.level - work.previous);
  member.face = Math.sign(work.left - work.prior) || Math.sign(station - work.left) || 1;
  const job = destination < 300 ? "Feeding the still" : "Working the forge";
  member.action = !active
    ? "Aboard"
    : part < 1
      ? age < 42
        ? "Going to work"
        : "Heading back"
      : job;
  work.carrying = active && age < 54 && (refining || forging);
  work.riveting = active && age >= 42 && age < 54 && forging;
  if (active && age === 54 && level > 310) {
    if (refining) {
      town.oil--;
      town.fuel++;
      town.notice = [member.name, "Refined one fuel"];
    }
    if (forging) {
      town.iron--;
      town.parts++;
      town.notice = [member.name, "Forged one fitting"];
    }
  }
}
function winterDrive(town) {
  town.boar = null;
  if (
    !town.standing ||
    !(town.journeys % 2) ||
    town.crew.length < 10 ||
    Math.min(town.oil, town.iron) < 6 ||
    Math.min(town.parts, town.fuel) < 2
  )
    return;
  const volunteers = town.crew
    .filter((member) => member.role < 2 && !member.tusk && member.preference === 0)
    .sort(
      (first, second) => (first.drives || 0) - (second.drives || 0) || first.index - second.index,
    )
    .slice(0, 4);
  if (volunteers.length < 2) return;
  town.oil -= 3;
  town.iron -= 3;
  town.boar = {
    otter: stopAt(town).id === "mere",
    health: beastCapacity,
    group: volunteers,
    started: town.tick,
    next: town.tick + 122,
    hit: -100,
    rush: -100,
    breakAt: -100,
  };
  for (const [slot, member] of volunteers.entries()) {
    const side = slot % 2 ? 1 : -1,
      front = slot >= 2;
    const start = bankPoint(member, 0),
      edge = 812 + side * (front ? 112 : 84);
    const path = route([
      start,
      [edge, 650],
      [edge, front ? 784 : 735],
      [812 + side * (front ? 69 : 68), front ? 843 : 802],
    ]);
    member.work = {
      drive: true,
      path,
      side,
      left: start[0],
      prior: start[0],
      level: start[1],
      previous: start[1],
      at: 0,
    };
    member.drives = (member.drives || 0) + 1;
    member.delay = slot * 6;
    member.stun = member.strike = 0;
  }
  town.notice = town.boar.otter
    ? ["Pale Mere", `${volunteers.length} tracking the otter`]
    : ["Rimewater", `${volunteers.length} tracking the boar`];
}
function driveStep(town, member) {
  const beast = town.boar,
    work = member.work;
  work.prior = work.left;
  work.previous = work.level;
  if (member.delay) {
    member.delay--;
    member.action = "Reading the tracks";
    return;
  }
  if (beast.fall && town.tick - beast.fall < 9) {
    if (town.tick - beast.fall > 4) work.engaged = false;
    member.action = work.prize
      ? beast.otter
        ? "Collecting a fang"
        : "Collecting a tusk"
      : "Guarding the trail";
    return;
  }
  if (town.phase === "boarding" || (town.open && town.open < 135) || beast.fall) {
    work.returning = true;
    work.engaged = false;
  }
  if (work.engaged) return;
  const path = work.path;
  work.at = Math.max(0, Math.min(path.length, work.at + (work.returning ? -3.7 : 3.4)));
  [work.left, work.level] = position(path, work.at);
  member.face = Math.sign(work.left - work.prior) || member.face;
  member.action = work.returning
    ? work.prize
      ? beast.otter
        ? "Bringing a fang home"
        : "Bringing a tusk home"
      : "Leaving the drive"
    : beast.otter
      ? "Tracking the otter"
      : "Tracking the boar";
  if (work.returning && !work.at) {
    if (work.prize) {
      member.tusk = true;
      member.otterFang = beast.otter;
      progression.award(member, "hunting", 36);
      town.notice = [
        member.name,
        beast.otter
          ? "Otter fang ready for the next elite"
          : "Winter tusk ready for the next elite",
      ];
    }
    member.work = null;
    member.direction = 1;
  } else if (work.at === path.length) {
    work.engaged = true;
    member.face = -work.side;
    member.action = beast.otter ? "Hunting the otter" : "Hunting the boar";
  }
}
function resolveDrive(town) {
  const beast = town.boar;
  if (!beast || beast.fall) return;
  const hands = beast.group.filter((member) => member.work?.engaged);
  if (!hands.length) {
    beast.target = null;
    return;
  }
  if (!beast.target && town.tick >= beast.next) {
    beast.target = hands.find((member) => member.work.side !== beast.side) || hands[0];
    if (beast.otter) beast.previousSide = beast.side ?? -1;
    beast.side = beast.target.work.side;
    beast.impact = town.tick + 17;
  }
  if (beast.target && town.tick === beast.impact) {
    const target = beast.target;
    target.knock = beast.rush = town.tick;
    target.stagger = target.stun = target.mantle ? 7 : 12;
    target.strike = 0;
    beast.target = null;
    beast.next = town.tick + 15;
  }
  for (const member of hands) {
    if (member.stun) {
      member.stun--;
      continue;
    }
    member.strike = (member.strike + 1) % 13;
    if (member.strike !== 8) continue;
    member.contact = beast.hit = town.tick;
    const beforeHit = beast.health;
    beast.hitSide = member.work.side;
    beast.health -= 3 + member.inlay + progression.damage(member);
    orchardRules.combat.impact(
      beast,
      town.tick,
      member.name,
      false,
      beforeHit - Math.max(0, beast.health),
      beast.health,
    );
    if (beast.target && beast.side !== member.work.side && beast.impact - town.tick <= 4) {
      town.notice = [
        member.name,
        `Turned the ${beast.otter ? "otter" : "boar"} away from ${beast.target.name}`,
      ];
      beast.breakAt = town.tick;
      beast.target = null;
      beast.next = town.tick + 22;
    }
    if (beast.health > 0) continue;
    beast.fall = town.tick;
    beast.target = null;
    for (const side of [-1, 1]) {
      const winner = hands
        .filter((hand) => hand.work.side === side && hand.contact >= beast.started)
        .sort((first, second) => second.contact - first.contact)[0];
      if (winner) winner.work.prize = true;
    }
    return;
  }
}
function bankPoint(member, travel) {
  const [left, base] = position(member.road, travel);
  const side = member.role === 1 ? 1 : -1;
  if (member.home) return [left, base + side * 20 * Math.min(1, travel / 150)];
  if (snowRoads.includes(member.road)) {
    const along = member.lane * Math.min(1, (member.road.length - travel) / 90);
    const slot = member.unload;
    const dock = member.role
      ? [807 - 37 * slot, 532 + 6 * slot]
      : [823 + 34 * (slot % 3), 580 - 12 * (slot % 3) + Math.floor(slot / 3) * 36];
    const blend = Math.min(1, travel / 295);
    const [roadLeft, roadBase] = travel < 295 ? position(member.road, 295) : [left, base];
    return [
      dock[0] + (roadLeft + along * (member.role ? 0.28 : 0.48) - dock[0]) * blend,
      dock[1] + (roadBase + side * 20 + along * (member.role ? 0.25 : 0.18) - dock[1]) * blend,
    ];
  }
  const along =
    member.role === 0
      ? member.lane * Math.min(1, (member.road.length - travel) / 160)
      : member.lane;
  return [left + along, base + side * 20 - along * 0.26];
}
function waitingOnQuay(town, member) {
  return (
    town.crew.length > 20 &&
    member.road.points[0][0] > 840 &&
    (member.role < 2 || member.role >= 5) &&
    !member.returnRoad
  );
}
const { dispatchCutoff } = orchardRules.deck;
function openDen(town) {
  // The western sled track stays on dry ground. If nobody opens the
  // shelf early, the lift operator starts both files.
  if (town.crew.length > 20 && town.packs[2].flankers && trails(town) === ridgeTrails)
    town.packs[2].started ??= town.tick;
}
function waitingForTrail(town, member, yard) {
  if (member.returnRoad) return false;
  const start = town.packs[2].started;
  if (member.role === 7 && member.partySize && start != null && trails(town) === ridgeTrails) {
    // Leave room for loaded hunters returning through the bend below the mine.
    const interval = member.partySize > 22 ? 4 : 2;
    return (
      (!town.earlyIce && town.open < dispatchCutoff) || town.tick - start <= member.wave * interval
    );
  }
  if (town.open < dispatchCutoff) return true;
  const delay = yard
    ? orchardRules.formations.yardWait(member, town.dispatchGap, town.crew)
    : orchardRules.formations.wait(member, town.dispatchGap, town.raises === 1);
  return town.duration - town.open < liftTicks(town) + delay;
}
function earlyBoarding(town, member) {
  return (
    town.phase === "landing" &&
    town.crew.length > 20 &&
    town.drive > 0 &&
    town.open > 0 &&
    town.open < dispatchCutoff &&
    member.role >= 5 &&
    member.direction === 1 &&
    !member.progress &&
    !member.load &&
    !member.hold &&
    !member.delay &&
    !member.rescue &&
    !member.work &&
    waitingOnQuay(town, member)
  );
}
function boardingRoute(town, member) {
  const [left, base] = member.road.points[0];
  const scout = member.role >= 5;
  const start = waitingOnQuay(town, member)
    ? orchardRules.deck.quayPlace(member.quaySlot ?? member.index)
    : scout
      ? shorePoint(member, 0)
      : member.role < 2
        ? bankPoint(member, 0)
        : [left, base];
  return approachBerth(member, start, left);
}
function iceDrag(town, member) {
  return town.journeys % 2 &&
    (stopAt(town).event === "bell" ? !bellPath(town) : !town.packs[1]?.operator) &&
    member.role === 5 &&
    member.load &&
    !member.grip &&
    member.direction < 0 &&
    member.progress > 335
    ? member.load * (member.rosin ? 0.5 : 1)
    : 0;
}
function shorePoint(member, travel) {
  const point = trailPoint(member, travel);
  return member.sidestep ? orchardRules.formations.offset(member, travel, point) : point;
}
function trailPoint(member, travel) {
  const [left, base] = position(member.road, travel);
  if (member.road.refuge) return [left, base];
  const trail = member.road.trail ?? member.road;
  if (hillTrails.some((path) => trail.points.includes(path.points[0])))
    return orchardRules.formations.openGround(member, travel, true);
  if (trail.points.includes(ridgeTrails[2].points[0]))
    return orchardRules.formations.denPoint(member, travel);
  if (member.partySize && eastRidge.some((p) => trail.points.includes(p.points[0])))
    return member.role === 5
      ? orchardRules.formations.point(member, travel, left, base, false, true)
      : orchardRules.formations.openGround(member, travel);
  if (
    onLake(trail) ||
    mereTrails.some((path) => trail.points.includes(path.points[0])) ||
    slagTrails.some((path) => trail.points.includes(path.points[0]))
  )
    return orchardRules.formations.openGround(member, travel);
  if (member.partySize)
    return orchardRules.formations.point(member, travel, left, base, trail === farTrails[2]);
  const iceSpread = trail.split
    ? Math.min(1, Math.max(0, 1 - Math.min(left - 1088, 1302 - left) / 55))
    : 1;
  const stair = trail.stairStart
    ? Math.max(0, 1 - Math.max(0, trail.stairStart - travel, travel - trail.stairEnd) / 44)
    : 0;
  const spreadAtStair = 1 - 0.68 * stair * stair * (3 - 2 * stair);
  const close = Math.max(0, 1 - (member.road.length - travel) / 95);
  const room = Math.min(1, Math.max(0, (left - 1414) / 132));
  if (member.home)
    return [
      left + member.lane * 0.68 * room * spreadAtStair,
      base +
        member.lane *
          (room + Math.min(1, Math.max(0, (left - 985) / 90)) * (1 - room) * 0.5) *
          spreadAtStair *
          iceSpread,
    ];
  const approach = Math.min(1, travel / 400, Math.max(0, (1368 - left) / 126));
  const width =
    trail === shelf || trail.split
      ? room
      : winterTrails.includes(trail) || trail.ice
        ? room + approach
        : Math.min(1, travel / 400);
  const flank = member.flank * 36 * Math.max(room, close);
  const spread =
    member.lane < 0 ? Math.max(room, close, Math.min(1, Math.max(0, (1360 - left) / 70))) : 1;
  const lane = member.lane * (1.45 - close * 0.67) * width * spread;
  const settle = member.role === 6 ? 0 : close * close * (3 - 2 * close);
  const stance = Math.max(-19, Math.min(23, member.lane * 1.2 + 4));
  // Spread the two banks of hunters after the fog, where the Mere opens out.
  const openIce =
    trail.ice && member.role === 7 && huntStyle(member)
      ? Math.max(0, Math.min(1, (travel - member.road.length + 195) / 92))
      : 0;
  const separation = member.lane * 1.44 * openIce * openIce * (3 - 2 * openIce);
  const lateral = lane + (stance - lane) * settle - flank;
  const across =
    left - Math.max(0, 1 - travel / 150) * (member.role - 5) * 41 + lateral * spreadAtStair;
  const throat = Math.max(0, Math.min(1, (across - 1230) / 76, (1450 - across) / 48));
  const narrow = member.lane < 0 ? (base - 508) / 54 : (443 - base) / 53;
  const depth = 1 - 0.77 * throat * Math.max(0, Math.min(1, narrow));
  return [
    across,
    base +
      separation +
      member.lane * (1 - close * 0.05 - 0.21 * settle) * depth * spreadAtStair * iceSpread,
  ];
}
function floodRisk(town) {
  const crew = town.crew.filter(
    (member) =>
      member.role >= 5 &&
      member.progress > (member.road.refuge ?? (town.crew.length < 6 ? 210 : 62)),
  );
  const keeper = town.crew.find((member) => member.role === 4);
  const secure = !!(
    keeper?.salvage &&
    (town.parts || town.counterweight) &&
    crew.some((member) => member.load)
  );
  const exposed = (member) => Math.max(0, member.load - Number(secure) - Number(!!member.seal));
  const glass = crew.reduce((sum, member) => sum + exposed(member), 0);
  const pelts = crew.filter((member) => member.pelt).length;
  const quills = crew.filter((member) => member.quill).length;
  const scrap = crew.reduce((total, member) => total + (member.scrap?.length ?? 0), 0);
  const finds = crew.filter((member) => member.find).length;
  const rewards = crew.reduce(
    (total, m) => total + (m.loot?.filter((p) => p.state === "carried").length ?? 0),
    0,
  );
  return { crew, keeper, secure, glass, pelts, quills, scrap, finds, rewards, exposed };
}
const denPickup = [600, 620];
function denRescue(town) {
  return trails(town) === ridgeTrails && town.ferry.riders.every((m) => m.role === 7);
}
function launch(town) {
  const { crew, keeper, secure, exposed } = floodRisk(town);
  if (!crew.length) return;
  town.ferry = { riders: crew, slide: 0, previous: 0, secured: 0, lost: 0 };
  const ferry = town.ferry;
  const den = denRescue(town);
  ferry.weighted = !!(secure && town.counterweight);
  if (ferry.weighted) town.counterweight = town.governor === "installed";
  else if (secure) town.parts--;
  for (const [index, member] of crew.entries()) {
    if (member.dash) delete member.dash;
    const lostGear = loot.lose(member, "carried");
    if (member.scrap) member.scrap = [];
    if (member.find) member.find = null;
    member.pelt = 0;
    if (member.quill) member.quill = 0;
    const lost = exposed(member),
      saved = member.load - lost;
    if (saved > Number(secure)) {
      member.seal = null;
      member.sealUsed = town.tick;
    }
    ferry.secured += saved;
    ferry.lost += lost;
    town.lost += lost;
    member.losses += lost;
    member.load = saved;
    member.fighting = false;
    member.winding = false;
    member.recall = false;
    member.hold = 0;
    member.rosin = false;
    const start = shorePoint(member, member.progress),
      target = [
        1260 + (index - (crew.length - 1) / 2) * Math.min(41, 116 / Math.max(1, crew.length - 1)),
        749 + (index % 2) * 9,
      ];
    const points = [start];
    const lake = trails(town) === lakeTrails;
    if (den) {
      target[0] += denPickup[0] - 1260;
      target[1] += denPickup[1] - 749;
    }
    if (lake) target[0] -= 750;
    const hill = trails(town) === hillTrails;
    if (hill) target[1] -= 130;
    const yard = lake || hill || trails(town) === slagTrails;
    if (!yard)
      for (let stop = member.road.stops.length - 1; stop >= 0; stop--) {
        const along = member.road.stops[stop];
        if (along < member.progress && position(member.road, along)[0] > 1360)
          points.push(shorePoint(member, along));
      }
    if (!yard && start[0] > 1340) points.push([1358, 636]);
    const swept = !yard && start[0] < 1300;
    if (trails(town) === ridgeTrails && member.role === 7) {
      if (start[1] > 710 && start[0] < 300) points.push([287, 745]);
      if (start[1] > 650 && start[0] < 360) points.push([319, 657]);
      if (!den && start[0] < 600) points.push(denPickup);
    } else if (lake) {
      if (start[0] < 240) points.push([240, 716]);
    } else if (hill) points.push([1120, 548]);
    else if (yard) points.push([1060, 795]);
    else if (swept) points.push([start[0] + 14, 667], [Math.max(1190, start[0]), 719]);
    else points.push([1324, 701], [1302, 748]);
    points.push(target);
    if (member.drinking) member.drinking = null;
    member.rescue = { path: route(points), at: 0, previous: 0, swept };
    if (Object.keys(lostGear).length) member.rescue.lostGear = lostGear;
    member.action = lost ? `Lost ${lost} glass · to the ferry` : "To the ferry";
  }
  ferry.duration = 60 + (ferry.weighted ? 0 : ferry.secured * 15);
  town.notice = [
    keeper?.name ?? "Iron Quay",
    `${crew.length} stranded · ${ferry.lost} glass lost` +
      (secure ? ` · ${ferry.secured} secured` : ""),
  ];
}
function recover(town) {
  const ferry = town.ferry;
  const den = denRescue(town);
  ferry.previous = ferry.slide;
  const ready = ferry.riders.every((member) => member.rescue.at === member.rescue.path.length);
  if (ready && ferry.slide < ferry.duration) {
    ferry.slide++;
    for (const member of ferry.riders) {
      member.rescue.previous = member.rescue.at;
      member.action = den ? "On the rescue sled" : "On the cable ferry";
      member.face = den ? 1 : -1;
    }
    return;
  }
  if (ready && ferry.returning) {
    for (const member of ferry.riders) {
      member.rescue = null;
      member.progress = member.prior = 0;
      member.direction = 1;
      member.delay = 20;
      member.action = "Recovering";
      bankGlass(town, member, member.load);
      if (member.load) progression.award(member, "hauling", member.load * 12);
      member.delivered += member.load;
      member.load = 0;
    }
    town.notice = ["Iron Quay", `${ferry.riders.length} ashore · ${ferry.secured} glass recovered`];
    town.docked = town.tick;
    town.ferry = null;
    return;
  }
  if (ready) {
    ferry.returning = true;
    for (const member of ferry.riders) {
      const [left, base] = member.rescue.path.points.at(-1);
      member.rescue = {
        ...(member.rescue.lostGear ? { lostGear: member.rescue.lostGear } : {}),
        path: route([
          [left + (den || trails(town) === lakeTrails ? 174 : -174), base],
          ...(den
            ? [[910, 615]]
            : trails(town) === lakeTrails
              ? [
                  [780, 710],
                  [883, 661],
                ]
              : trails(town) === hillTrails
                ? [[1034, 620]]
                : [
                    [1034, 748],
                    [1008, 704],
                    [966, 640],
                  ]),
          shorePoint(member, 0),
        ]),
        at: 0,
        previous: 0,
      };
      member.action = "Back to the quay";
    }
  }
  for (const member of ferry.riders) {
    const trip = member.rescue;
    trip.previous = trip.at;
    trip.at = advanceRoute(trip.at, 5.2, trip.path.length);
    member.walk += trip.at - trip.previous;
    member.face =
      Math.sign(position(trip.path, trip.at)[0] - position(trip.path, trip.previous)[0]) ||
      member.face;
  }
}
function updateSpotlight(town) {
  if (town.crew.length <= 20 && !town.calls?.length) return;
  const field = town.expedition;
  const exposed =
    !field && town.open && town.tick % 10 === 0 ? new Set(floodRisk(town).crew) : null;
  orchardRules.spotlight.advance(town, (i) => {
    const m = field ? field.crew[i] : town.crew[i];
    if (field) {
      if (
        m.state === "fallen" ||
        m.state === "stranded" ||
        m.state === "hurt" ||
        (m.wounds && m.run > 0) ||
        (m.run &&
          field.tick + Math.ceil(m.run / (m.bundle ? basinPace * 0.85 : basinPace)) >=
            basinDeadline)
      )
        return "danger";
      if (m.site?.target === m && m.site.charge) return "target";
      if (m.state === "fight") return "fight";
      if (
        m.state !== "home" ||
        m.deckAt < m.deckPath.length ||
        (tendingWard(m, field.tick) &&
          (tendingWard(m, field.tick + 20) ||
            town.highlights?.some((e) => e.name === m.name && e.reason === "quiet")))
      )
        return "quiet";
    } else {
      if (m.rescue || (exposed?.has(m) && town.open <= 60) || (m.fighting && m.stun))
        return "danger";
      const pack = town.packs[m.role - 5];
      if (m.fighting && pack?.target === m && pack.charge) return "target";
      if (m.fighting) return "fight";
      if (exposed?.has(m)) return "flood";
      if (m.action && m.action !== "Aboard") return "quiet";
    }
  });
}
function expireRoadContacts(town) {
  for (const pack of town.packs ?? []) orchardRules.combat.expire(pack, town.tick);
  if (town.boar) orchardRules.combat.expire(town.boar, town.tick);
}
function stepTown(town, arrivals) {
  advanceTown(town, arrivals);
  expireRoadContacts(town);
  updateSpotlight(town);
}
function trailParty(town, slot) {
  return town.crew.filter((m) => (town.crew.length < 6 ? huntingPlace(m) : m.role) === slot + 5);
}
function rallyPack(town, slot, pack) {
  const size = trailParty(town, slot).length;
  pack.hunters = size;
  orchardRules.frost.rally(pack, size);
  pack.health = packCapacity(pack, slot, town.journeys);
}
function beginSortie(town) {
  if (!town.crew.some((m) => m.school)) return;
  town.drive = Math.max(1, town.drive);
  town.open = town.duration = town.crew.length > 20 ? 1510 : 1250;
  for (const slot of [0, 2]) rallyPack(town, slot, town.packs[slot]);
  town.raises++;
  town.packs[0].waiting = false;
  town.earlyIce = null;
  openDen(town);
  town.notice = ["Hunt", "The trails are open"];
}
function reinforce(town) {
  if (town.open < dispatchCutoff || town.packs[0].hunters === undefined) return;
  for (const slot of [0, 2]) {
    const old = town.packs[slot];
    if (!old.rank || town.tick - old.fall < 24) continue;
    if (!old.spent) {
      // Only replace an untouched leader when every hunter chose the outskirts.
      if (old.lastHit > old.entry) continue;
      const party = trailParty(town, slot);
      if (!party.length || party.some((m) => m.zone !== "edge" || m.fighting)) continue;
    }
    const next = newPacks(
      regionIndex(town),
      town.journeys,
      town.crew.filter((m) => m.role === 5).length,
      town.crew.filter((m) => m.role === 7).length,
      town.lockCircuit,
    )[slot];
    if (!slot) {
      next.before = next.range = old.range;
      next.waiting = false;
    } else if (old.started != null) next.started = old.started;
    rallyPack(town, slot, next);
    town.packs[slot] = next;
  }
}
function arriveHunt(town, arrivals) {
  town.phase = "unloading";
  town.journeys++;
  town.travel = 0;
  town.freight = null;
  town.kiln = null;
  town.commission = null;
  town.packs = town.ahead;
  town.ahead = null;
  town.notice = ["Iron Quay", "Lowering the gangway"];
  const settled = town.crew.length;
  if (arrivals?.length) {
    const occupied = new Set(town.crew.map((member) => member.seat ?? member.index));
    for (const name of arrivals) {
      const citizen = newCitizen(name, town.crew.length);
      if (settled + arrivals.length > 20) citizen.joinedAt = town.tick;
      citizen.seat = 0;
      while (occupied.has(citizen.seat)) citizen.seat++;
      occupied.add(citizen.seat);
      town.crew.push(citizen);
    }
    assignLikenesses(town.crew, settled);
  }
  if (town.hunt || town.enterHunt) orchardRules.breach.prepare(town.crew);
  assignments(town);
  // Pack must skip offers still open on the final travel tick.
  for (const member of town.crew) for (const piece of member.loot ?? []) delete piece.offer;
  if (town.hunt || town.enterHunt) beginHunt(town);
}
function advanceTown(town, arrivals) {
  if (!town.tick && town.crew.some((m) => m.school)) {
    beginSortie(town);
  }
  town.tick++;
  if (town.brace && town.tick - town.brace.at >= progression.braceTicks) delete town.brace;
  if (town.phase === "travel") {
    for (const member of town.crew) deckWork(town, member);
    if (++town.travel >= journeyTicks) {
      arriveHunt(town, arrivals);
      if (town.hunt) return;
      for (const member of town.crew) {
        const approach = boardingRoute(town, member);
        const path =
          member.joinedAt === town.tick
            ? orchardRules.deck.quayArrival(approach.points[0])
            : approach;
        member.transfer = { path, at: path.length, previous: path.length };
        member.work = null;
        member.action = "Going ashore";
      }
      scheduleDeck(
        town.crew.filter((m) => m.joinedAt !== town.tick),
        -1,
      );
    }
    return;
  }
  if (town.phase === "unloading") {
    for (const member of town.crew) transfer(member, -1, town.crew);
    if (town.crew.every((member) => !member.transfer.at)) {
      for (const member of town.crew) {
        if (!member.transfer.previous) member.transfer = null;
        member.action = "Waiting";
        member.direction = 1;
      }
      town.phase = "landing";
      town.notice = ["Iron Quay", "Resuming work"];
      if (town.crew.some((m) => m.school)) beginSortie(town);
      else winterDrive(town);
      if (
        !town.open &&
        town.journeys % 2 &&
        town.crew.some((member) => member.role === 5 && member.grip)
      ) {
        town.earlyIce = town.tick;
        openDen(town);
        town.packs[0].waiting = false;
        rangeHerd(town, town.packs[0]);
      }
    }
    return;
  }
  reinforce(town);
  const yard = town.open && trails(town) === slagTrails;
  let freshHunt = false;
  const boarding = [];
  const speeds = town.crew.length > 20 ? new Map() : null;
  if (town.ferry) recover(town);
  const valve = town.packs[2].valve;
  if (
    valve &&
    valve.started == null &&
    !town.crew.some((m) => m.name === valve.by && canCloseValve(town, m))
  )
    delete town.packs[2].valve;
  if (stopAt(town).id === "rimewater-shelf") breakShelf(town);
  if (town.open > 0 && !--town.open) {
    town.floodTick = town.tick;
    launch(town);
    if (town.drive > 0) {
      reserveGarden(town);
      town.phase = "boarding";
      town.notice = ["Iron Quay", "All hands aboard"];
    }
  }
  for (const member of town.crew) {
    if (town.phase === "landing" && member.transfer) {
      if (earlyBoarding(town, member)) {
        boarding.push(member);
        continue;
      }
      member.transfer = null;
    }
    if (member.rescue) continue;
    if (member.work?.drive) {
      driveStep(town, member);
      continue;
    }
    if (member.work?.post && postalWork(town, member)) continue;
    if (
      town.crew.length < 6 &&
      town.raises > town.journeys &&
      !town.drive &&
      town.parts &&
      town.fuel
    ) {
      town.parts--;
      town.fuel--;
      town.drive++;
      town.notice = ["Iron Quay", "Drive supplied"];
      if (!town.open) {
        reserveGarden(town);
        town.phase = "boarding";
      }
    }
    if (member.atLever) {
      if (town.duration - town.open < liftTicks(town)) continue;
      member.atLever = false;
      smallParty(town, member);
      member.road = deckApproach(
        [member.home, roads[4].points.at(-1)],
        trails(town)[member.role - 5],
      );
      member.progress = member.prior = member.road.stops[1];
      member.hold = 0;
      member.action = "Crossing";
    }
    if (member.returnRoad && !member.progress) {
      member.road = member.returnRoad;
      member.returnRoad = null;
    }
    if (town.phase === "boarding" && !member.progress && !member.load && !member.delay) {
      member.hold = 0;
      member.prior = 0;
      boarding.push(member);
      continue;
    }
    if (
      town.phase === "landing" &&
      town.crew.length < 6 &&
      !member.progress &&
      member.direction === 1 &&
      !member.hold
    )
      soloJob(town, member);
    if (
      member.returnRoad &&
      !member.road.refuge &&
      member.direction === -1 &&
      member.load > 1 &&
      member.progress === huntEnd(member)
    ) {
      if (!town.open) {
        member.action = "Waiting for the heavy crossing";
        member.prior = member.progress;
        continue;
      }
      member.road = member.returnRoad;
      member.returnRoad = null;
      member.progress = huntEnd(member);
    }
    if (!member.returnRoad) {
      firstIce(town, member);
      iceReturn(town, member);
      abbeyReturn(town, member);
    }
    const { role, road, name } = member,
      scout = role >= 5,
      solo = town.crew.length < 6;
    member.prior = member.progress;
    const operating = valve && valve.by === member.name && valve.started != null;
    if (operating && town.tick - valve.started <= valveTicks) {
      member.face = 1;
      if (town.tick - valve.started === valveTicks) {
        town.notice = [name, "Shut the discharge valve"];
        member.action = "Crossing";
      }
      continue;
    }
    if (member.delay > 0) {
      member.delay--;
      if (!member.delay && member.fallenAt) member.action = "Returning";
      continue;
    }
    if (scout && member.direction === 1 && member.progress > 0 && town.packs[role - 5]?.spent) {
      member.direction = -1;
      member.action = "return:spent";
    }
    if (scout && member.recall && member.progress > 0) {
      member.direction = -1;
      member.hold = 0;
      member.fighting = false;
      member.winding = false;
      member.action = "return:recall";
    }
    if (member.fighting || member.winding) continue;
    // Let the last strike settle before the carrier sets out on the broken shelf.
    if ((road.trail ?? road).split && member.direction < 0 && town.tick - member.contact < 5)
      continue;
    if (member.hold > 0) {
      if (--member.hold) continue;
      member.direction *= -1;
      if (member.direction === -1) {
        if (role < 2) member.load = 1;
        member.action = member.load ? `Carrying ${cargo[role]}` : "Returning";
      } else {
        member.recall = false;
        member.action = "Waiting";
        if (solo) continue;
      }
    }
    if (member.progress === 0 && member.direction === 1) {
      if (member.fallenAt) {
        member.action = "Recovering";
        continue;
      }
      const recipe = recipes.landingRecipe(role);
      if (recipe) {
        const batch = recipes.batchCost(recipe, town.crew.length);
        if (town[recipe.input] < batch || town[recipe.output] >= recipe.stopAt) {
          member.action = recipe.idle;
          continue;
        }
        town[recipe.input] -= batch;
        member.load = 1;
        member.action = recipe.working;
      } else if (role === 4) {
        if (town.ferry) {
          member.action = "Winching the ferry";
          continue;
        }
        if (town.open || !town.fuel || !town.parts) {
          member.action = town.open ? "Tending the lock" : "Waiting for parts";
          continue;
        }
        const excess = Math.min(1, Math.min(town.fuel, town.parts) - 1);
        if (!solo && town.raises > town.journeys && !town.drive && !excess) {
          member.action = "Saving for departure";
          continue;
        }
        town.drive += excess;
        town.fuel -= 1 + excess;
        town.parts -= 1 + excess;
        member.load = 1;
        member.action = "Priming the lift";
      } else if (scout) {
        // Once dispatch closes, a hunter back on the quay can take a
        // gangway slot while the rest of the party is still hunting.
        if (earlyBoarding(town, member)) {
          boarding.push(member);
          continue;
        }
        if (town.packs[role - 5]?.spent || (member.zone === "edge" && town.packs[role - 5]?.rank)) {
          member.action = "Hunt complete";
          continue;
        }
        if (waitingForTrail(town, member, yard)) {
          member.action =
            town.open && town.open < dispatchCutoff ? "Back at the quay" : "Waiting for the lift";
          continue;
        }
        if (role === 5 && town.journeys % 2 && !member.grip && !member.rosin && town.balm?.length) {
          member.rosin = town.balm.shift();
          town.notice = [member.name, `Used ${member.rosin}’s boot resin`];
        }
        if (!member.returnRoad) member.action = "Crossing";
      } else {
        if (town[role ? "iron" : "oil"] >= 6) {
          member.action = "Store full";
          continue;
        }
        member.action =
          stopAt(town).id === "mere"
            ? role
              ? "Recovering iron from the gate"
              : "Collecting lamp oil"
            : town.journeys % 2
              ? role
                ? "Hauling ore from the adit"
                : "Drawing pine oil"
              : role
                ? "Collecting iron"
                : "Collecting oil";
      }
    }
    const drag = iceDrag(town, member);
    const carrying = member.harness && member.load && member.direction < 0;
    const remaining = (road.trail ?? road).length - member.progress;
    const onIce = member.returnRoad && !road.refuge && remaining >= 70 && remaining < 418;
    const narrowIce = skirtingIce(member);
    const laden = member.load > 0 && member.direction < 0 && member.progress > 0;
    if (laden && member.cordial) {
      member.drinking = member.cordial;
      member.cordial = null;
    }
    const speed =
      (member.dash ? 1 + progression.dashBonus / 100 : 1) *
      (laden && member.drinking ? 1.2 : 1) *
      (narrowIce ? 4.4 : onIce ? 7 : scout ? 5.2 - drag * 1.4 : role < 2 ? 4.4 : 3.1) *
      (carrying ? orchardRules.glass.ladenPace / 100 : 1) *
      trailPace(town, member, remaining);
    const destination = huntEnd(member);
    let limit = member.direction === 1 ? destination : road.length;
    const singleStation =
      (role === 0 && town.journeys % 2 === 0) || (role < 2 && stopAt(town).id === "mere");
    if (singleStation && member.direction === 1) {
      for (const other of town.crew) {
        if (
          other === member ||
          other.role !== role ||
          other.direction !== 1 ||
          other.progress < member.progress ||
          other.progress < road.length - 170
        )
          continue;
        if (other.progress === member.progress && other.index > member.index) continue;
        limit = Math.min(limit, Math.max(member.progress, other.progress - 42));
      }
    }
    if (member.partySize) speeds.set(member, speed);
    const pace = member.partySize ? orchardRules.formations.pace(member, speed) : speed;
    const stride =
      member.partySize && member.direction < 0
        ? orchardRules.formations.returnStep(town.crew, member, pace)
        : pace;
    member.progress = advanceRoute(member.progress, member.direction * stride, limit);
    if (
      valve &&
      valve === town.packs[2].valve &&
      valve.by === name &&
      valve.started == null &&
      member.direction === 1 &&
      road.length - member.progress <= valveDistance
    ) {
      member.progress = road.length - valveDistance;
      valve.started = town.tick;
      member.action = "Closing the discharge valve";
    }
    // A climber with cleats can lever the loose edging off the bottom tread.
    if (
      member.grip &&
      member.direction === 1 &&
      remaining >= treadRemaining &&
      remaining - (member.progress - member.prior) < treadRemaining &&
      stopAt(town).event === "clearance" &&
      trailHazard(town, member, remaining) &&
      town.packs[2].clearedAt == null
    ) {
      town.packs[2].clearedAt = town.tick;
      town.packs[2].clearedBy = member.name;
    }
    if (road.refuge && member.prior > road.refuge && member.progress <= road.refuge) {
      member.action = `Crossing the ${shortcutName(town)}`;
      town.notice = [
        name,
        `Reached the ${trails(town) === slagTrails ? "rail gate" : "arch"} with ${member.load} glass`,
      ];
    }
    member.walk += Math.abs(member.progress - member.prior);
    const shift =
      role < 2
        ? bankPoint(member, member.progress)[0] - bankPoint(member, member.prior)[0]
        : position(road, member.progress)[0] - position(road, member.prior)[0];
    if (Math.abs(shift) > 0.01) member.face = Math.sign(shift);
    if (member.progress === destination && member.direction === 1) {
      member.hold = scout ? 0 : 22;
      if (role === 0 && town.journeys % 2 === 0)
        member.action = stopAt(town).id === "calder" ? "Pumping waste oil" : "Pressing olives";
      if (role === 1 && stopAt(town).id === "calder") member.action = "Sorting iron ore";
      if (stopAt(town).id === "mere" && role < 2)
        member.action = role ? "Unloading the hoist" : "Drawing lamp oil";
      if (role === 6) {
        member.winding = true;
        member.turns = 0;
        member.action = atSluice(town, member) ? "Raising the glass cage" : "Cutting river glass";
      } else if (scout) {
        if (member.zone === "edge" && town.packs[role - 5].rank) {
          member.direction = -1;
          member.action = "Returning";
          continue;
        }
        member.action =
          role === 7 ? (town.journeys % 2 ? "Hunting lynxes" : "Hunting reed herons") : "Hunting";
        if (role === 7 && town.packs[2].guard)
          member.action = `Facing the ${bankGuards[town.packs[2].guard].name.toLowerCase()}`;
        if (role === 5 && town.packs[0].engine)
          member.action = town.packs[0].rank
            ? "Breaking the drive"
            : `Stripping the ${fieldEngines[town.packs[0].engine].name.toLowerCase()}`;
        member.strike = 0;
        member.stun = 0;
        member.fighting = true;
      }
      if (role >= 2 && !scout) {
        const recipe = recipes.landingRecipe(role);
        if (recipe) town[recipe.output]++;
        if (role === 4) {
          if (!town.earlyIce && !town.packs[0].waiting) {
            freshHunt = true;
            town.packs = newPacks(
              regionIndex(town),
              town.journeys,
              town.crew.filter((m) => m.role === 5).length,
              town.crew.filter((m) => m.role === 7).length,
              town.lockCircuit,
            );
          }
          town.packs[0].waiting = false;
          town.earlyIce = null;
          openDen(town);
          town.open = town.duration = programs.openLift(town, member, solo);
          town.raises++;
          town.notice = [name, "Started the lift", "lift"];
          if (solo && member.preference >= 0) {
            member.atLever = true;
            member.prior = member.progress;
          }
        }
        progression.award(member, role === 4 ? "engineering" : "hauling", 16);
        member.delivered++;
        orchardRules.spotlight.note(town, member.name, "delivery");
        member.load = 0;
      }
    } else if (member.progress === 0 && member.direction === -1) {
      if (member.dash) delete member.dash;
      if (member.drinking) member.drinking = null;
      if (member.rosin && member.load) {
        const maker = town.crew.find((worker) => worker.name === member.rosin);
        const receipt = {
          maker: maker.name,
          carrier: member.name,
          amount: member.load,
          at: town.tick,
        };
        member.receipt = maker.receipt = receipt;
      }
      if (scout) member.rosin = false;
      loot.bank(member);
      if (member.find && bankJewel(town, member))
        orchardRules.spotlight.note(town, member.name, "jewel");
      if (member.scrap?.length) {
        town.parts += member.scrap.length;
        if (!town.reelBearing && member.scrap.includes("Reel bearing")) {
          town.reelBearing = "stored";
        }
        if (!town.governor && member.scrap.includes("Governor")) {
          town.governor = "stored";
          town.parts--;
        }
        if (!town.winchDrum && member.scrap.includes("Winch drum")) {
          town.winchDrum = "stored";
          town.parts--;
        }
        if (!town.seedWheel && member.scrap.includes("Seed wheel")) {
          town.seedWheel = "stored";
          town.parts--;
        }
        if (!town.capstan && member.scrap.includes("Capstan")) {
          town.capstan = "stored";
          town.parts--;
        }
        if (!town.meter && member.scrap.includes("Metering gear")) {
          town.meter = "pattern";
        }
        member.partsReceipt = { at: town.tick, names: member.scrap };
        member.scrap = [];
      }
      if (member.pelt) {
        member.fur = Math.max(member.fur || 0, member.pelt);
        member.pelt = 0;
      }
      if (member.quill) {
        member.plume = member.quill;
        member.quill = 0;
      }
      if (member.load) {
        if (role === 0) town.oil++;
        else if (role === 1) town.iron++;
        else {
          bankGlass(town, member, member.load);
          if (road.refuge) {
            const gate = road.gate ?? town.packs[1];
            const donor = town.crew.find((worker) => worker.name === gate.donor);
            member.abbeyReceipt = { at: town.tick, amount: member.load, donor: gate.donor };
            if (donor && !gate.repaid) {
              gate.repaid = true;
              town.award = {
                notice: [
                  gate.donor,
                  `Earned an abbey seal · ${name} brought back ${member.load} glass`,
                ],
                at: town.tick,
              };
              donor.seal = {
                at: town.tick,
                carrier: name,
              };
            }
          }
        }
        town.shipments++;
        member.delivered += member.load;
        progression.award(member, "hauling", member.load * 12);
        town.notice = [name, `Banked ${member.load} ${cargo[role]}`];
        member.load = 0;
      }
      member.hold = 20 - progression.mastery(member, "hauling");
      member.action = "Unloading";
      member.recall = false;
    }
  }
  if (freshHunt) orchardRules.styles.reopen(town);
  if (boarding.length) {
    if (boarding.some((m) => !m.transfer)) {
      for (const m of boarding) m.transfer ??= { path: boardingRoute(town, m), at: 0, previous: 0 };
      scheduleDeck(boarding, 1, town.crew.length);
    }
    for (const member of boarding) {
      transfer(member, 1, town.crew);
      member.action =
        member.transfer.at === member.transfer.path.length
          ? "Aboard"
          : member.transfer.wait
            ? "Waiting for the gangway"
            : "Boarding";
    }
  }
  if (speeds) orchardRules.formations.separate(town.crew, trailPoint, speeds);
  resolveDrive(town);
  if (!town.packs[0].waiting) rangeHerd(town, town.packs[0]);
  town.packs.forEach((pack, index) => {
    index !== 1
      ? hunt(town, pack, index)
      : town.journeys % 2
        ? millWork(town, pack)
        : windGate(town, pack);
  });
  courier(town);
  const gate = town.packs[1];
  if (
    gate.donor &&
    !town.open &&
    !gate.sinking &&
    !town.crew.some((member) => member.road.refuge && member.progress && !member.rescue)
  )
    gate.sinking = town.tick;
  if (
    town.phase === "boarding" &&
    town.crew.every(
      (member) => member.transfer && member.transfer.at === member.transfer.path.length,
    )
  ) {
    town.phase = "travel";
    town.drive--;
    town.post = null;
    town.boar = null;
    town.ahead = waitingPacks(regionIndex(town, 1), town.journeys + 1);
    town.notice = ["Iron Quay", "On the high road"];
    for (const member of town.crew) {
      loot.bank(member);
      loot.dressForDeparture(member);
      const held = fitted(member);
      member.tailoring = !member.reserved && loot.canFit(member);
      member.settingTrip =
        member.tailoring ||
        (!member.reserved &&
          orchardRules.glass.find(member)?.state !== "stored" &&
          ((member.stash > 0 && held < 3) || (held > 0 && member.grip !== member.bootsFirst)));
      if (member.settingTrip) {
        const choice = programs.decide(member, "bench", town.tick, {
          glass: member.stash,
          held,
          fur: member.fur || 0,
        });
        const fit = choice === "default" ? tactics.takeFitting(member) : choice === "fit";
        if (choice !== "default" && member.fitRule) member.fitDecision = fit ? "accepted" : "held";
        programs.applied(member, "bench", fit ? "fit" : "bank");
        if (!fit) member.settingTrip = member.tailoring = false;
      }
      member.transfer.previous = member.transfer.at;
      member.face = 1;
      member.action = "Aboard";
    }
    bookCrossing(town);
  }
}
// Camps use the same 1920 by 1080 ground coordinates as the regional paintings.
// Each row starts at the city gate, then lists two outskirts, a keep and a den.
const huntingGrounds = [
  [
    [822, 609],
    [650, 684],
    [645, 758],
    [1550, 482],
    [1570, 663],
  ],
  [
    [810, 726],
    [802, 902],
    [1360, 793],
    [450, 757],
    [1500, 690],
  ],
  [
    [1270, 568],
    [1350, 780],
    [664, 662],
    [524, 775],
    [1650, 354],
  ],
  [
    [1590, 537],
    [1345, 743],
    [937, 713],
    [530, 691],
    [472, 363],
  ],
  [
    [1160, 877],
    [1460, 906],
    [703, 975],
    [555, 918],
    [1540, 597],
  ],
  [
    [823, 740],
    [510, 810],
    [1064, 849],
    [340, 817],
    [1570, 489],
  ],
];
const valleyCamps = [
  [885, 565],
  [535, 760],
  [355, 409],
  [1360, 336],
  [1591, 635],
];
function beginHunt(town) {
  delete town.enterHunt;
  town.phase = "landing";
  town.duration = town.open = 1500;
  town.notice = ["Hunt", "Clear the outskirts"];
  town.drive = 1;
  const basin = regionIndex(town) === 5;
  const [[x, y], ...camps] = basin ? valleyCamps : huntingGrounds[regionIndex(town)];
  const foes = [];
  const party = town.crew.map((m) => {
    m.transfer = null;
    m.work = null;
    m.life = orchardRules.breach.vitality(m);
    delete m.fallenAt;
    m.action = "Hunting";
    return {
      x,
      y,
      px: x,
      py: y,
      next: 0,
      hit: -100,
      swing: -100,
      wager: false,
      primed: town.hunt?.party[m.index]?.primed ?? false,
      home: false,
      rest: 0,
      prey: -1,
      path: (m.identity >>> 0) % 49,
      haul: 0,
      face: 1,
      evade: 0,
    };
  });
  for (const [camp, point] of camps.entries()) {
    const count = (camp === 3 ? 4 : 3) + Math.floor(party.length / 12);
    for (let k = 0; k < count; k++) {
      const [a, b] = point;
      // Scatter around the camp without consuming the loot sequence.
      const seed = Math.imul(1 + k + camp * 41 + town.journeys * 103, 0x9e3779b1) >>> 0;
      const u = a + (seed % 203) - 101,
        v = b + ((seed >>> 13) % 109) - 54;
      const boss = camp === 3 && k === 0;
      const elite = camp >= 2 && k === 0;
      const max =
        boss && !basin
          ? 760 + party.length * 67
          : (boss ? 490 : elite ? 196 : 34) +
            Math.floor(party.length * (boss ? 37 : elite ? 5 : 0.41));
      foes.push({
        camp,
        elite,
        boss,
        x: u,
        y: v,
        px: u,
        py: v,
        ax: u,
        ay: v,
        max,
        health: max,
        hit: -100,
        fall: -100,
        rootUntil: 0,
        next: 0,
        windup: 0,
        tx: u,
        ty: v,
        swing: -100,
        face: seed & 128 ? 1 : -1,
        phase: 1,
      });
      const enemy = foes.at(-1);
      clearGround(regionIndex(town), enemy);
      // A clipped patrol origin would keep sending the pack back to the
      // same edge. Try interior points first, keeping the least crowded.
      if (!elite) {
        let best = -1;
        for (let attempt = 0; attempt < 24; attempt++) {
          const bits = Math.imul(seed ^ (attempt * 0x85ebca6b), 0x27d4eb2d) >>> 0;
          const x = a + (bits % 279) - 139,
            y = b + ((bits >>> 11) % 169) - 84;
          const candidate = { x, y, px: x, py: y };
          clearGround(regionIndex(town), candidate);
          if (candidate.x !== x || candidate.y !== y) continue;
          let space = 82;
          for (const other of foes)
            if (other !== enemy) space = Math.min(space, gap(other, candidate));
          if (space > best) {
            best = space;
            enemy.x = x;
            enemy.y = y;
          }
          if (best >= 65) break;
        }
      }
      enemy.ax = enemy.px = enemy.x;
      enemy.ay = enemy.py = enemy.y;
    }
  }
  town.hunt = { party, foes, fx: [], drops: [], slain: 0, ...(basin ? { basin: true } : {}) };
}
function gap(a, b) {
  return Math.round(Math.hypot(a.x - b.x, a.y - b.y));
}
// The hull blocks the direct line to a camp. Round its front corner
// before walking along the wheels, in either direction.
const hulls = [
  [0, 947, 544],
  [0, 990, 710],
  [0, 1430, 546],
  [897, 1920, 525],
  [399, 1370, 876],
  [0, 946, 706],
];
// Walkable clearings in painting coordinates, including the ends of
// the crossings. A step across a terrace edge can slide along it.
const clearings = [
  [
    [486, 710, 550, 748],
    [638, 710, 748, 897],
    [710, 966, 550, 711],
    [966, 1390, 563, 647],
    [1390, 1660, 408, 660],
  ],
  [
    [352, 687, 710, 804],
    [687, 990, 710, 939],
    [990, 1522, 642, 831],
    [1522, 1630, 628, 746],
  ],
  [
    [411, 747, 546, 824],
    [747, 1430, 546, 896],
    [1430, 1520, 373, 744],
    [1520, 1670, 373, 548],
  ],
  [
    [234, 773, 330, 698],
    [773, 897, 409, 770],
    [897, 1710, 525, 770],
  ],
  [
    [487, 1370, 876, 991],
    [1370, 1672, 522, 986],
  ],
  [
    [298, 530, 338, 822],
    [530, 975, 552, 822],
    [955, 975, 463, 552],
    [975, 1170, 463, 501],
    [975, 1170, 575, 613],
    [1170, 1690, 327, 829],
  ],
];
const obstacles = [
  [],
  [
    [1135, 1256, 657, 753],
    [869, 981, 849, 949],
  ],
  [[747, 1002, 658, 919]],
  [[302, 648, 402, 519]],
  [[993, 1097, 919, 968]],
  [
    [605, 793, 639, 735],
    [1190, 1302, 666, 753],
    [1403, 1540, 736, 820],
    [1194, 1368, 396, 483],
  ],
];
function clearGround(region, a) {
  let best = Infinity,
    u,
    v;
  for (const [l, r, t, b] of clearings[region]) {
    const x = Math.max(l, Math.min(r, a.x)),
      y = Math.max(t, Math.min(b, a.y));
    const distance = (x - a.x) ** 2 + (y - a.y) ** 2;
    if (distance < best) {
      best = distance;
      u = x;
      v = y;
    }
  }
  a.x = u;
  a.y = v;
  for (const [l, r, t, b] of obstacles[region]) {
    if (a.x <= l || a.x >= r || a.y <= t || a.y >= b) continue;
    if (a.px <= l) a.x = l;
    else if (a.px >= r) a.x = r;
    else if (a.py <= t) a.y = t;
    else if (a.py >= b) a.y = b;
    else a.x = a.x - l < r - a.x ? l : r;
  }
}
function skirt(region, a, x, y) {
  for (const [l, r, t, b] of obstacles[region]) {
    const across = (a.x <= l && x > l) || (a.x >= r && x < r);
    const along = (a.y <= t && y > t) || (a.y >= b && y < b);
    if (across && a.y > t && a.y < b) {
      const above =
        region === 2 ||
        (region === 1 && l === 869) ||
        Math.abs(a.y - t) + Math.abs(y - t) <= Math.abs(a.y - b) + Math.abs(y - b);
      return [a.x <= l ? l - 5 : r + 5, above ? t - 8 : b + 8];
    }
    if (along && a.x > l && a.x < r) {
      const left = Math.abs(a.x - l) + Math.abs(x - l) <= Math.abs(a.x - r) + Math.abs(x - r);
      return [left ? l - 8 : r + 8, a.y <= t ? t - 5 : b + 5];
    }
  }
  return [x, y];
}
function roam(town, a, x, y, pace) {
  // The lock has one walkable crossing. Approach its nearer end first.
  const region = regionIndex(town);
  if (town.hunt.basin) {
    // Pick the crossing on approach, then keep that span until clear of the water.
    if (a.camp !== undefined) x = a.camp < 2 ? Math.min(943, x) : Math.max(1220, x);
    else if ((a.x <= 975 && x > 975) || (a.x >= 1170 && x < 1170) || (a.x > 975 && a.x < 1170)) {
      const inside = a.x > 975 && a.x < 1170;
      const span = (inside ? a.y : (a.y + y) / 2) < 538 ? 482 : 594;
      const lane = span + Math.floor((a.path - 24) / 3);
      const east = x > 1072;
      if (!inside && Math.abs(a.y - lane) > 11) x = a.x <= 975 ? 975 : 1170;
      else x = east ? 1182 : 963;
      y = lane;
    }
  } else if (region === 0 && a.camp !== undefined) {
    x = a.camp < 2 ? Math.min(915, x) : Math.max(1545, x);
  } else if (region === 0) {
    const crossing = 582 + (a.path ?? 25);
    if ((a.x <= 966 && x > 966) || (a.x >= 1390 && x < 1390)) {
      const bank = a.x <= 966 ? 966 : 1390;
      if (Math.abs(a.y - crossing) > 17) {
        x = bank;
        y = crossing;
      } else y = crossing;
    }
    if (a.x > 966 && a.x < 1390) {
      x = x < 1178 ? 951 : 1405;
      y = crossing;
    }
  }

  const [left, right, floor] = town.hunt.basin ? [530, 955, 552] : hulls[region];
  if (a.y < floor && ((a.x <= left && x > left) || (a.x >= right && x < right))) {
    x = a.x <= left ? left : right;
    y = floor + 12;
  } else if (a.x > left && a.x < right && y < floor) y = floor;
  [x, y] = skirt(region, a, x, y);
  const dx = x - a.x,
    dy = y - a.y;
  const step = Math.min(1, pace / Math.max(1, Math.round(Math.hypot(dx, dy))));
  a.x = Math.min(1860, Math.max(60, a.x + Math.round(step * dx)));
  a.y = Math.min(1010, Math.max(205, a.y + Math.round(step * dy)));
  if (a.x > left && a.x < right && a.y < floor) {
    if (a.px <= left) a.x = left;
    else if (a.px >= right) a.x = right;
    else a.y = floor;
  }
  if (region === 0 && a.x >= 1390)
    a.y = Math.min(a.y, Math.min(725, 633 + Math.floor((a.x - 1390) / 2)));
  clearGround(region, a);
  if (dx) a.face = Math.sign(dx);
}
function fieldLoss(town, m, late) {
  m.deaths = (m.deaths ?? 0) + 1;
  delete m.readyGear;
  town.hunt.party[m.index].primed = false;
  loot.lose(m, "carried");
  if (late || town.hunt.party[m.index].wager) loot.lose(m, "worn");
  m.life = 0;
  m.fallenAt = town.tick;
  m.action = late ? "Stranded" : "Fallen";
  town.notice = [m.name, m.action];
}
function bankHunt(town, m, h) {
  if (h.haul) h.primed = true;
  h.haul = 0;
  loot.bank(m);
  loot.dressForDeparture(m);
  if (h.scraps) {
    town.stores ??= {};
    town.stores.Hemp = (town.stores.Hemp ?? 0) + h.scraps * 4;
    town.stores.Wool = (town.stores.Wool ?? 0) + h.scraps * 2;
    h.scraps = 0;
  }
}
// Blast 4–6 lock the direction and width at ignition, even across phase changes.
function reaperAxes(blast) {
  return blast === 5 ? [83, 272] : [272, blast === 6 ? 109 : 72];
}
// Each row holds the impact centres and radii relative to the locked target.
// Use the same outlines for damage, evasion and the warning on the ground.
const hazards = {
  7: [[0, 0, 126]],
  8: [
    [-88, 0, 105],
    [88, 0, 105],
  ],
  9: [
    [-99, 52, 105],
    [99, 52, 105],
    [0, -91, 105],
  ],
  10: [[0, 0, 122]],
  11: [
    [0, 0, 96],
    [0, 155, 85],
    [0, -155, 85],
  ],
  12: [
    [0, 0, 96],
    [0, 155, 85],
    [0, -155, 85],
    [155, 0, 85],
    [-155, 0, 85],
  ],
  13: [[0, 0, 142]],
  14: [
    [-92, -63, 116],
    [92, 63, 116],
  ],
  15: [
    [-122, -81, 111],
    [0, 0, 113],
    [122, 81, 111],
  ],
  16: [[0, 0, 115]],
  17: [
    [0, 0, 125],
    [146, -98, 95],
    [-146, 98, 95],
  ],
  18: [
    [0, 0, 143],
    [151, -99, 98],
    [-151, 99, 98],
    [0, 182, 85],
  ],
};
const guardianStart = [7, 10, 4, 13, 16, 10];
// A stride into the depth of the painting covers half as many pixels.
for (const patches of Object.values(hazards))
  for (const patch of patches) patch[1] = Math.round(patch[1] / 2);
function groundDistance2(dx, dy) {
  return dx * dx + 4 * dy * dy;
}
function inStrike(h, e, margin = 0) {
  if (hazards[e.blast])
    return hazards[e.blast].some(
      ([x, y, r]) => groundDistance2(h.x - e.tx - x, h.y - e.ty - y) <= (r + margin) ** 2,
    );
  if (e.blast >= 4) {
    const [rx, ry] = reaperAxes(e.blast);
    const dx = h.x - e.tx,
      dy = h.y - e.ty;
    return (
      dx * dx * (ry + margin) ** 2 + dy * dy * (rx + margin) ** 2 <=
      ((rx + margin) * (ry + margin)) ** 2
    );
  }
  const d = groundDistance2(h.x - e.tx, h.y - e.ty);
  return d <= (huntRadius(e) + margin) ** 2 && (e.blast !== 2 || d >= (82 - margin) ** 2);
}
// Try short exits first. Simulate the step so a wall or the lock cannot
// trap a guard trying to leave overlapping warnings.
function dodgeCluster(town, h, enemy, id) {
  let best = Infinity,
    exit;
  for (let k = 0; k < 8; k++) {
    const dir = (k + (id % 8)) % 8;
    const dx = [1, 1, 0, -1, -1, -1, 0, 1][dir],
      dy = [0, 1, 1, 1, 0, -1, -1, -1][dir];
    const p = { x: h.x, y: h.y, path: h.path };
    for (let steps = 1; steps < best && steps <= 20; steps++) {
      p.px = p.x;
      p.py = p.y;
      roam(town, p, h.x + dx * 280, h.y + dy * 280, 15);
      if (!inStrike(p, enemy, 22)) {
        best = steps;
        exit = [h.x + dx * 280, h.y + dy * 280];
        break;
      }
    }
  }
  if (exit) roam(town, h, exit[0], exit[1], 15);
  else roam(town, h, enemy.ax, enemy.ay, 14);
}
function huntRadius(e) {
  if (e.blast === 2) return 215;
  if (e.blast === 3) return 192;
  return e.boss ? 145 : e.elite ? 94 : 69;
}
// The workshop and the gallery each have a hearth. Walk along the current deck.
function hearthVisit(m, travel) {
  const [home, level] = berth(m);
  const hearth = level < 310 ? (home < 335 ? 247 : 457) : home < 455 ? 337 : 590;
  const run = Math.max(6, Math.ceil(Math.abs(home - hearth) / 9));
  const start = 4 + ((m.identity >>> 0) % (160 - 2 * run));
  const age = travel - start;
  const along = Math.max(0, Math.min(run, age, 2 * run + 26 - age));
  const work = age >= run && age < run + 26;
  const face = Math.sign(hearth - home) || 1;
  return {
    x: home + ((hearth - home) * along) / run,
    walk: along > 0 && !work,
    work,
    face: age >= run + 26 ? -face : face,
  };
}
// A charging pack can follow a returning hero over the same bridge.
// Keep each approach through the choke point stable across subsequent ticks.
function rushGate(town, e, j, x, y, speed) {
  const p = { x: e.x, y: e.y, px: e.x, py: e.y, path: (j * 31) % 49 };
  roam(town, p, x, y, speed);
  // Fan out around the nearest bodies while charging. A lunge keeps its line.
  if (speed < 14) {
    let dx = 0,
      dy = 0;
    for (const other of town.hunt.foes) {
      if (other === e || !other.health) continue;
      const d = gap(other, e);
      const room = other.boss ? 122 : 73;
      if (d >= room) continue;
      dx += (e.x - other.x || (j % 2) * 2 - 1) * (room - d);
      dy += (e.y - other.y || (j % 3) - 1) * (room - d);
    }
    if (dx || dy) {
      const face = p.face;
      p.px = p.x;
      p.py = p.y;
      roam(town, p, p.x + dx, p.y + dy, 6);
      p.face = face;
    }
  }
  if (p.face) e.face = p.face;
  e.x = p.x;
  e.y = p.y;
}
function advancing(open, e, j) {
  return !e.boss && open <= 300 - ((j * 31 + e.camp * 13) % 62);
}
function runHunt(town, arrivals) {
  const f = town.hunt,
    now = ++town.tick;
  const { party, foes } = f;
  if (town.phase === "travel") {
    for (const m of town.crew) {
      if (!m.life && town.travel >= 30 + (m.index % 60)) {
        delete m.fallenAt;
        m.life = 1;
      }
      if (m.life) m.life = Math.min(orchardRules.breach.vitality(m), m.life + 1);
      const visit = party[m.index].primed ? hearthVisit(m, town.travel + 1) : null;
      m.action = !m.life
        ? "Fallen"
        : m.life < orchardRules.breach.vitality(m)
          ? "Healing"
          : visit?.work
            ? "Forging"
            : visit?.walk
              ? "Walking"
              : "Aboard";
    }
    if (++town.travel === 200) arriveHunt(town, arrivals);
    return;
  }
  const [baseX, baseY] = f.basin ? valleyCamps[0] : huntingGrounds[regionIndex(town)][0];
  const gate = { x: baseX, y: baseY };
  f.fx = f.fx.filter((e) => now - e.at < 10);
  f.drops = f.drops.filter((d) => !d.taken && now - d.at < 140);
  // Give the last fall four seconds on the field, then walk on.
  if (party.length && !town.crew.some((m) => m.life)) {
    const last = Math.max(...town.crew.map((m) => m.fallenAt ?? 0));
    town.open = Math.min(town.open, Math.max(1, last + 41 - now));
  }
  if (!--town.open) {
    for (const [i, h] of party.entries()) {
      const m = town.crew[i];
      if (m.life && gap(h, gate) > 72) fieldLoss(town, m, true);
      else if (m.life) {
        bankHunt(town, m, h);
      }
      if (!m.life) delete m.readyGear;
    }
    f.drops = [];
    f.fx = [];
    town.phase = "travel";
    town.balm ??= [];
    town.ahead = waitingPacks(regionIndex(town, 1), town.journeys + 1);
    town.travel = 0;
    town.notice = ["High Road", f.slain + " slain"];
    return;
  }
  const guardian = foes.findIndex((e) => e.boss && e.health);
  const committed = foes.find((e) => e.health && e.windup && e.boss);
  for (const a of [...party, ...foes]) {
    a.px = a.x;
    a.py = a.y;
  }
  for (const [i, h] of party.entries()) {
    const m = town.crew[i];
    if (!m.life) continue;
    if (now - h.hit <= 2 && h.next >= now) {
      m.action = "Staggered";
      continue;
    }
    const id = m.identity >>> 0;
    const distance = gap(h, gate);
    const max = orchardRules.breach.vitality(m);
    const returnAt =
      Math.ceil(
        (distance +
          (regionIndex(town) === 0 && h.x > 960 ? Math.abs(h.y - 607) : Math.max(0, baseY - h.y))) /
          9,
      ) + (m.guarding === false ? -4 : 12 + (id % 36));
    if (
      town.open <= returnAt ||
      m.recall ||
      m.life < max * (m.guarding === false ? 0.13 : 0.24 + (id % 20) / 100)
    )
      h.home = true;
    if (
      town.open <= 300 &&
      !h.home &&
      !tactics.stay(m, town.open, party.length - 1) &&
      (m.huntPlan || m.huntCondition)
    )
      h.home = true;
    if (h.home) {
      if (distance > 32) {
        roam(town, h, baseX, baseY, 10);
        m.action = "Returning";
        continue;
      }
      if (!h.rest) {
        bankHunt(town, m, h);
        m.recall = false;
        h.wager = false;
        h.rest = now + 12 + (id % 24);
      }
      m.life = Math.min(orchardRules.breach.vitality(m), m.life + 4);
      m.action =
        m.life < orchardRules.breach.vitality(m)
          ? "Healing"
          : h.primed && now < h.rest
            ? "Forging"
            : "Aboard";
      if (
        now >= h.rest &&
        town.open > 164 &&
        (town.open > 300 || !m.huntPlan || tactics.stay(m, town.open, party.length - 1))
      ) {
        m.action = "Hunting";
        h.home = false;
        h.rest = 0;
        h.prey = -1;
      }
      continue;
    }
    if (m.zone === "titan" || m.zone === "keep") h.wager = true;
    const drop = f.drops.find((d) => d.owner === i && !d.taken && now - d.at > 5);
    // Resolve the boss attack before a pickup or a smaller warning.
    const danger =
      committed && inStrike(h, committed, 21)
        ? committed
        : !drop && foes.find((e) => e.health && e.windup && inStrike(h, e, 9));
    if (danger) {
      const guard = orchardRules.breach.brace(
        m,
        m.life,
        party.length - 1,
        danger.phase,
        now,
        m.life < max * 0.65 || (danger.boss ? id % 5 !== 0 : id % 3 !== 0),
        danger.elite,
      );
      if (guard) {
        h.evade = now + 3;
        const dx = h.x - danger.tx,
          dy = h.y - danger.ty;
        if (danger.blast >= 4) dodgeCluster(town, h, danger, id);
        else if (danger.blast === 2 && groundDistance2(dx, dy) < 145 ** 2)
          roam(town, h, danger.tx, danger.ty, 14);
        else if (regionIndex(town) === 0 && h.x > 966 && h.x < 1390)
          roam(town, h, dx < 0 ? 945 : 1450, 607, 16);
        else
          roam(
            town,
            h,
            h.x + (dx || (id % 2 ? 63 : -63)) * 12,
            h.y + (dy || (id % 3 ? 47 : -47)) * 12,
            14,
          );
        m.action = "Dodging";
        continue;
      }
    }
    if (drop) {
      if (gap(h, drop) > 24) {
        roam(town, h, drop.x, drop.y, 10);
        m.action = "Collecting loot";
        continue;
      }
      drop.taken = true;
      const roll = { journeys: town.journeys, nextRoll: drop.roll, nextLoot: drop.serial };
      const rare = loot.drop(roll, m, drop.elite, "hunt");
      if (rare !== undefined) {
        const item = m.loot.at(-1);
        if (item.item.rarity === "rare" || item.item.rarity === "unique")
          town.notice = [m.name, "Found " + item.item.rarity + " " + item.item.base];
      } else {
        h.scraps = (h.scraps ?? 0) + (drop.kind === "unique" ? 6 : drop.kind === "rare" ? 3 : 1);
      }
      if (++h.haul >= 2 + (id % 3) || !tactics.stay(m, town.open, party.length - 1)) h.home = true;
      continue;
    }
    let camp =
      m.zone === "edge"
        ? id % 2
        : m.zone === "keep"
          ? 2
          : m.zone === "titan"
            ? 3
            : (id + Math.floor((now + (id % 310)) / 420)) % 4;
    if (!foes.some((e) => e.health && e.camp === camp)) {
      // Edge hunters stay on the near bank. With the guardian dead its
      // hunters can pursue the remaining elite instead of idling on deck.
      const live = foes.filter(
        (e) => e.health && (m.zone === "keep" ? e.camp < 3 : m.zone !== "edge" || e.camp < 2),
      );
      if (live.length)
        camp =
          (m.zone === "titan" || m.zone === "keep") && live.some((e) => e.camp === 2)
            ? 2
            : live[id % live.length].camp;
    }
    if (camp === 3 && guardian >= 0 && (m.zone === "titan" || (!m.zone && id % 3 !== 0)))
      h.prey = guardian;
    let foe = foes[h.prey];
    if (!foe?.health || foe.camp !== camp) {
      let best = Infinity;
      h.prey = -1;
      for (const [j, e] of foes.entries()) {
        if (!e.health || e.camp !== camp) continue;
        const score =
          gap(h, e) + ((id + j * 97) % 113) + party.filter((p) => p.prey === j).length * 32;
        if (score < best) {
          best = score;
          h.prey = j;
        }
      }
      foe = foes[h.prey];
    }
    if (!foe) {
      if (!f.drops.some((d) => d.owner === i && !d.taken)) h.home = true;
      continue;
    }
    const melee = m.school === "sun";
    const reach = melee ? 77 : 186;
    const d = gap(h, foe);
    const dx = h.x - foe.x,
      dy = h.y - foe.y;
    const flank = (id + Math.floor((now + (id % 43)) / (33 + (id % 21)))) % 2 ? 1 : -1;
    if (d > reach || (regionIndex(town) === 0 && h.x >= 940 && h.x <= 1450)) {
      let across = foe.x + flank * 27;
      let base = foe.y + (id % 61) - 30;
      if (d < reach + 155 && d > 0) {
        let left = 0,
          right = 0;
        for (const [k, ally] of party.entries()) {
          if (
            !town.crew[k].life ||
            ally === h ||
            ally.home ||
            gap(h, ally) > 105 ||
            gap(ally, foe) > d
          )
            continue;
          if ((ally.x - h.x) * dy > (ally.y - h.y) * dx) left++;
          else right++;
        }
        if (left + right >= 4) {
          // Turn across the line of approach toward the thinner flank.
          const turn = (left === right ? flank : left > right ? 1 : -1) * 1.8;
          across = foe.x - turn * dy;
          base = foe.y + turn * dx;
          if (regionIndex(town) === 0 && h.x >= 1390) across = Math.max(1470, across);
        }
      }
      roam(town, h, across, base, 8 + (id % 4));
      m.action = "Pursuing";
      continue;
    }
    m.action = "Fighting";
    if (now < h.next) {
      const retreat = (!melee && d < 129) || (melee && d < 58);
      roam(
        town,
        h,
        h.x + (retreat ? dx : 0) - flank * dy,
        h.y + (retreat ? dy : 0) + flank * dx,
        retreat ? 5 : 2,
      );
      h.face = foe.x < h.x ? -1 : 1;
      continue;
    }
    h.next = now + 12 + (id % 6) - loot.recoveryGain(m);
    h.swing = now;
    h.face = foe.x < h.x ? -1 : 1;
    if (melee) roam(town, h, foe.x, foe.y, Math.min(24, Math.max(0, d - 32)));
    const near = foes.filter((e) => e !== foe && e.health > 0 && gap(foe, e) < 202).slice(0, 6);
    const slot = Math.floor(near.length / 2);
    const group = [...near.slice(0, slot), foe, ...near.slice(slot)];
    const before = group.map((e) => e.health);
    const pack = { flankers: group, rootUntil: foe.rootUntil };
    const countdowns = group.map((e) => e.windup);
    const cast = orchardRules.heroes.cast(m, now, pack, now, slot);
    group.forEach((e, k) => {
      e.windup = countdowns[k];
    });
    if (cast?.mark.spell === "frost") for (const e of group) e.rootUntil = pack.rootUntil;
    const forged = h.primed;
    if (forged) {
      h.primed = false;
      for (const enemy of group)
        if (gap(foe, enemy) <= 125) enemy.health = Math.max(0, enemy.health - 6);
    }
    const hit = loot.resolveHit(m, now, 5 + Math.min(9, progression.damage(m)));
    foe.health = Math.max(0, foe.health - hit.damage - (cast?.bonus ?? 0));
    f.fx.push({
      at: now,
      owner: i,
      target: h.prey,
      crit: hit.crit,
      ...cast?.mark,
      ...(forged ? { forged: true } : {}),
      links: group.map((e) => foes.indexOf(e)),
    });
    for (const [j, e] of group.entries()) {
      if (before[j] === e.health) continue;
      progression.award(m, "hunting", (before[j] - e.health) * 4);
      e.hit = now;
      if (e.health) continue;
      e.fall = now;
      e.windup = 0;
      f.slain++;
      if (e.boss) town.notice = [m.name, f.basin ? "Defeated Ashwing" : "Defeated the Titan"];
      const roll = town.nextRoll ?? 1;
      const preview = { ...m, loot: loot.worn(m) };
      const bounty = e.elite || town.open <= 300;
      loot.drop({ journeys: town.journeys, nextRoll: roll }, preview, bounty, "hunt");
      town.nextRoll = roll + 1;
      const serial = town.nextLoot ?? 1;
      town.nextLoot = serial + 1;
      f.drops.push({
        serial,
        owner: i,
        at: now,
        x: e.x,
        y: e.y,
        elite: bounty,
        taken: false,
        roll,
        kind: preview.loot.at(-1).item.rarity,
      });
    }
  }
  // Steer apart in a scrum without assigning seats or displacing the dead.
  for (const [i, h] of party.entries()) {
    if (h.home || !town.crew[i].life || gap(h, gate) < 55) continue;
    let x = 0,
      y = 0,
      crowd = 0;
    for (const [j, a] of party.entries()) {
      if (j === i || !town.crew[j].life) continue;
      const d = gap(h, a);
      if (d >= 44) continue;
      crowd++;
      x += (h.x - a.x || (i < j ? -1 : 1)) * (44 - d);
      y += (h.y - a.y || ((i + j) % 2 ? 1 : -1)) * (44 - d);
    }
    if (x || y) {
      const across =
        crowd > 1 && regionIndex(town) === 0 && h.x >= 1390 ? Math.max(1390, h.x + x) : h.x + x;
      roam(town, h, across, h.y + y, crowd > 1 ? 5 : 3);
    }
  }
  for (const [j, e] of foes.entries()) {
    if (!e.health) {
      if (e.boss) continue;
      if (now - e.fall > (town.open <= 300 ? 25 + (j % 19) : 64 + (j % 35)) && town.open > 55) {
        e.x = e.px = e.ax;
        e.y = e.py = e.ay;
        e.health = e.max;
        e.phase = 1;
        if (e.camp === 3) e.elite = false;
      }
      continue;
    }
    if (e.rootUntil > now && !e.boss) continue;
    const phase = e.health * 3 < e.max ? 3 : e.health * 3 < e.max * 2 ? 2 : 1;
    if (e.boss && phase > e.phase) {
      e.phase = phase;
      let wave = 0;
      for (const add of foes) {
        if (add.camp !== e.camp || add.boss) continue;
        if (!add.health) {
          add.health = add.max;
          add.x = add.px = add.ax;
          add.y = add.py = add.ay;
        }
        if (add.windup || wave >= phase - 1 + Math.floor(party.length / 25)) continue;
        add.elite = true;
        add.phase = phase;
        add.next = now + wave * 5;
        wave++;
      }
    }
    if (e.windup) {
      if (!--e.windup) {
        e.swing = now;
        if (advancing(town.open, e, j)) rushGate(town, e, j, e.tx, e.ty, 42);
        else roam(town, e, e.tx, e.ty, 55);
        for (const [i, h] of party.entries()) {
          const m = town.crew[i];
          if (!m.life || (!e.elite && now - h.hit < 6) || gap(h, gate) < 50 || !inStrike(h, e))
            continue;
          h.hit = now;
          // Resolve the impulse against the actual ground before the next
          // attacker tests for a hit. A bridge edge arrests the shove.
          const dx = h.x - e.tx || h.x - e.px || h.face;
          const dy = h.y - e.ty || h.y - e.py;
          const reach = Math.max(1, Math.round(Math.sqrt(groundDistance2(dx, dy))));
          const force = e.boss ? 55 : e.elite ? 34 : 12;
          const origin = { x: h.x, y: h.y };
          for (let k = 1; k <= 4; k++) {
            const p = {
              x: origin.x + Math.round((force * dx * k) / (4 * reach)),
              y: origin.y + Math.round((force * dy * k) / (4 * reach)),
              px: h.x,
              py: h.y,
            };
            clearGround(regionIndex(town), p);
            if (gap(h, p) > 16) break;
            h.x = p.x;
            h.y = p.y;
          }
          if (e.elite) h.next = Math.max(h.next, now + 4);
          const damage = loot.stagger(
            m,
            (e.blast >= 4
              ? 62 + 16 * ((e.blast - 4) % 3)
              : e.blast
                ? 39 + 13 * e.blast
                : e.boss
                  ? 17 + e.phase * 6
                  : e.elite
                    ? 35 + (e.phase - 1) * 9
                    : 10) +
              Math.min(8, Math.floor(town.journeys / 3)) +
              (town.open < 250 ? 6 : 0),
            town.journeys % 2 && !f.basin ? "cold" : "fire",
          );
          m.life = Math.max(0, m.life - damage);
          if (!m.life && loot.tearHoist(m)) {
            m.life = 1;
            town.notice = [m.name, "Survived on 1 HP"];
          }
          if (!m.life) fieldLoss(town, m, false);
        }
      }
      continue;
    }
    const reaper = e.boss && regionIndex(town) === 2;
    const escort = !e.boss && e.phase > 1;
    const surge = advancing(town.open, e, j);
    let nearest = surge
      ? town.open < 138
        ? 178
        : 303
      : escort
        ? 412
        : reaper
          ? 410
          : e.boss && !f.basin
            ? 365
            : 265;
    let target;
    for (const [i, h] of party.entries()) {
      const d = gap(h, e);
      if (
        town.crew[i].life &&
        gap(h, gate) > 55 &&
        d < nearest &&
        !(regionIndex(town) === 0 && h.x >= 930 && h.x <= 1450)
      ) {
        nearest = d;
        target = h;
      }
    }
    if (
      target &&
      nearest < (e.boss && !f.basin ? 284 : escort ? 248 : e.elite ? 210 : surge ? 154 : 110) &&
      now >= e.next
    ) {
      if (e.boss) {
        e.blast = f.basin ? e.phase : guardianStart[regionIndex(town)] + e.phase - 1;
        e.face = target.x < e.x ? -1 : 1;
      }
      e.tx = e.blast === 2 ? e.x : target.x;
      e.ty = e.blast === 2 ? e.y : target.y;
      e.windup = e.boss ? 18 : 10 + (j % 4);
      e.next =
        now +
        (e.boss ? 48 - e.phase * 7 : surge ? 23 : escort ? 33 : e.elite ? 32 : 49) +
        (j % (e.boss ? 4 : 13));
    } else if (e.rootUntil > now) continue;
    else if (surge) {
      const distance = gap(e, gate);
      if (distance < 89 && now >= e.next) {
        e.tx = baseX;
        e.ty = baseY;
        e.windup = 10 + (j % 4);
        e.next = now + 39 + (j % 13);
      } else if (distance < 54 || (now - e.swing < 17 && e.tx === baseX && e.ty === baseY)) {
        rushGate(town, e, j, e.ax + (j % 2 ? 120 : -120), e.ay, 13);
      } else if (target && nearest < 190) {
        rushGate(town, e, j, target.x, target.y, 9);
      } else {
        rushGate(
          town,
          e,
          j,
          baseX + ((j * 71) % 97) - 48,
          baseY + ((j * 41) % 47) - 12,
          6 + (j % 4),
        );
      }
    } else if (reaper && !target) {
      const deep = Math.floor(now / 93) % 2 === 0;
      roam(town, e, deep ? 1490 : e.ax, deep ? 672 : e.ay, 4);
    } else if (target && gap(e, { x: e.ax, y: e.ay }) < (reaper ? 475 : 296) && nearest > 53)
      roam(town, e, target.x, target.y, 5);
    else {
      const n = Math.floor((now + j * 17) / 42);
      roam(
        town,
        e,
        e.ax + ((n * 47 + j * 31) % 147) - 73,
        e.ay + ((n * 61 + j * 17) % 119) - 59,
        2,
      );
    }
  }
}
