const { content, loot, progression, tactics } = orchardRules;
const distance = (from, to) => Math.hypot(from[0] - to[0], from[1] - to[1]);
function route(points) {
  const stops = [0];
  for (let index = 1; index < points.length; index++)
    stops.push(stops[index - 1] + distance(points[index - 1], points[index]));
  return { points, stops, length: stops.at(-1) };
}
function position(path, travel) {
  const end = path.stops.findIndex((value) => value >= travel);
  if (end < 1) return path.points[end === 0 ? 0 : path.points.length - 1];
  const weight = (travel - path.stops[end - 1]) / (path.stops[end] - path.stops[end - 1]);
  return path.points[end].map(
    (value, axis) => value * weight + path.points[end - 1][axis] * (1 - weight),
  );
}
const fixedPaths = new Map();
function namedRoute(id, points) {
  if (fixedPaths.has(id)) throw Error("Duplicate route " + id);
  const path = route(points);
  fixedPaths.set(id, path);
  return path;
}
const roads = [
  namedRoute("orchard/press", [
    [866, 532],
    [738, 564],
    [599, 600],
    [473, 645],
    [332, 728],
    [238, 767],
  ]),
  namedRoute("orchard/sort", [
    [866, 532],
    [738, 564],
    [599, 600],
    [495, 645],
    [605, 678],
    [708, 743],
    [782, 849],
  ]),
  namedRoute("deck/west", [
    [241, 402],
    [503, 402],
  ]),
  namedRoute("deck/east", [
    [734, 401],
    [544, 401],
  ]),
  namedRoute("quay", [
    [786, 444],
    [875, 549],
    [970, 606],
  ]),
  namedRoute("orchard/north", [
    [985, 602],
    [1370, 602],
    [1455, 569],
    [1503, 511],
    [1533, 436],
    [1620, 384],
  ]),
  namedRoute("orchard/sluice", [
    [985, 602],
    [1370, 602],
    [1430, 588],
    [1544, 666],
    [1651, 672],
  ]),
  namedRoute("orchard/east", [
    [985, 602],
    [1370, 602],
    [1455, 569],
    [1503, 511],
    [1580, 502],
    [1696, 534],
  ]),
];
const snowRoads = [
  namedRoute("winter/press", [
    [866, 532],
    [822, 584],
    [790, 654],
    [770, 742],
    [734, 811],
    [662, 879],
    [594, 911],
    [539, 923],
  ]),
  namedRoute("winter/sort", [
    [866, 532],
    [755, 533],
    [636, 550],
    [522, 586],
    [446, 625],
    [343, 649],
    [245, 648],
  ]),
];
const workplace = (town, role) => (role < 2 && town.journeys % 2 ? snowRoads[role] : roads[role]);
const winterTrails = [
  namedRoute("winter/north", [
    [985, 602],
    [1414, 578],
    [1456, 423],
    [1494, 336],
  ]),
  namedRoute("winter/tow", [
    [985, 602],
    [1368, 602],
    [1463, 712],
    [1536, 758],
    [1599, 744],
  ]),
  namedRoute("winter/east", [
    [985, 602],
    [1414, 581],
    [1443, 518],
    [1550, 509],
    [1635, 472],
    [1734, 465],
  ]),
];
const { fieldEngines, bankGuards, circuit } = content;
const regionNames = circuit.map((stop) => stop.name);
const sunStair = [
  [985, 602],
  [1370, 602],
  [1428, 565],
];
const sunTrails = [
  route([...sunStair, [1434, 509], [1461, 463], [1508, 435], [1541, 384], [1585, 370]]),
  route([
    [985, 602],
    [1370, 602],
    [1440, 624],
    [1496, 662],
    [1558, 677],
    [1651, 672],
  ]),
  route([...sunStair, [1504, 544], [1570, 554], [1621, 537], [1666, 503], [1732, 491]]),
];
sunTrails[0].stairStart = sunTrails[0].stops[3];
sunTrails[0].stairEnd = sunTrails[0].stops[6];
sunTrails[2].stairStart = sunTrails[2].stops[5];
sunTrails[2].stairEnd = sunTrails[2].stops[6];
// Projected tread centres and edge slope, shared by the scenery and walk.
const sunFlights = [
  [0, 3, 9, 26],
  [0, 5, 10, 27],
  [2, 5, 7, 21],
].map(([routeIndex, index, count, width]) => {
  const trail = sunTrails[routeIndex];
  const [x, y] = trail.points[index];
  const [end, top] = trail.points[index + 1];
  const run = (end - x) / count,
    rise = (y - top) / count;
  return {
    role: routeIndex + 5,
    x,
    y,
    run,
    rise,
    count,
    width,
    edge: (0.21 * run) / rise,
    pitch: Math.hypot(run, rise),
    depth: 0.7 + (y + top) * 0.00017,
    offset: trail.stops[index] - trail.stairStart,
  };
});
const farTrails = {
  2: route([...roads[7].points.slice(0, 3), [1510, 554], [1548, 468], [1676, 462], [1696, 534]]),
  3: route([...winterTrails[2].points.slice(0, 3), [1520, 467], [1590, 439], [1734, 465]]),
  4: sunTrails[2],
};
const worksTrails = [
  route([
    [985, 602],
    [1370, 602],
    [1411, 545],
    [1418, 467],
    [1421, 425],
    [1440, 399],
    [1514, 376],
    [1620, 384],
  ]),
  route([
    [985, 602],
    [1370, 602],
    [1435, 642],
    [1517, 640],
    [1591, 677],
    [1651, 672],
  ]),
  farTrails[2],
];
worksTrails[0].stairStart = worksTrails[0].stops[2];
worksTrails[0].stairEnd = worksTrails[0].stops[5];
const mereTrails = [
  route([
    [985, 602],
    [1374, 597],
    [1411, 534],
    [1394, 463],
    [1413, 393],
    [1494, 336],
  ]),
  route([
    [985, 602],
    [1368, 602],
    [1460, 634],
    [1492, 689],
    [1550, 710],
    [1599, 744],
  ]),
  farTrails[3],
];
for (const trail of mereTrails) trail.ice = true;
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
  return member.grip ? (1 + hazard.pace) / 2 : hazard.pace;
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
    works: worksTrails,
    mere: mereTrails,
    steps: sunTrails,
    winter: winterTrails,
    orchard: roads.slice(5),
  }[circuit[region].trails];
}
function trails(town) {
  return regionTrails(regionIndex(town));
}
const shelf = namedRoute("winter/shelf", [
  [985, 602],
  [948, 531],
  [963, 482],
  [1002, 428],
  [1088, 391],
  [1172, 380],
  [1230, 388],
  [1302, 381],
  [1440, 361],
  [1494, 336],
]);
function chasePath(path, herd) {
  if (!herd?.stand) return path;
  const [left, level] = path.points.at(-1);
  const extended = route([...path.points, [left + herd.stand, level + herd.stand * 0.075]]);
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
function winterShelf(town, home) {
  const split = town.packs[0].splitAt != null;
  if (!split && !home) return chasePath(shelf, town.packs[0]);
  const points = [...shelf.points];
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
    member.road = winterShelf(town, old.points[0] === member.home ? member.home : null);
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
  const path = winterShelf(town, member.home);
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
  if (town.tick < town.earlyIce + member.wave * town.dispatchGap || town.packs[0].spent) return;
  member.triedIce = town.journeys;
  member.returnRoad = member.road;
  member.road = winterShelf(town);
  member.action = "Crossing before the lift";
  town.notice = [member.name, "First tracks on the ice"];
}
const cargo = ["lamp oil", "iron", "fuel", "fittings", "bridge parts", "glass", "glass", "glass"];
const foundingCast = [
  "LuckyLuka_",
  "OatmilkOtis",
  "Ravenclaw_Rae",
  "SirNapsAlot",
  "brb_snacks",
  "dunkmaster3000",
  "frogsong_",
  "goofguy",
  "joshyboy88",
  "moss_and_mud",
  "pixel_pete",
  "quietkoala",
  "tinytoaster",
  "xXxKittyKatxXx",
  "zzz_jen",
];
const clothDyes = {
  madder: ["#421f2b", "#9e3434", "#ec8662", "#f3c478"],
  indigo: ["#18213b", "#304f83", "#859fbd", "#dfd3af"],
  myrtle: ["#17302c", "#27624f", "#91b68a", "#e7ba75"],
  mulberry: ["#372138", "#754261", "#c38193", "#f5e6c6"],
};
const hairstyles = { braid: 11, knot: 5, crop: 7, flowers: 3 };
const garments = { apron: 7, gown: 3, coat: 10, fleece: 14 };
function startingLook(name, identity) {
  const founder = foundingCast.indexOf(name);
  if (founder >= 0) return { face: founder, dye: null, hair: null, garment: null };
  const palette = Object.keys(clothDyes);
  return {
    face: identity % foundingCast.length,
    dye: palette[Math.floor(identity / foundingCast.length) % palette.length],
    hair: Object.keys(hairstyles)[Math.floor(identity / 61) % 4],
    garment: Object.keys(garments)[Math.floor(identity / 251) % 4],
  };
}
// Preserve settled faces first, then reserve free founder designs.
function assignLikenesses(crew, settled = 0) {
  const taken = new Set(crew.slice(0, settled).map((m) => m.look.face));
  const waiting = [];
  for (const member of crew.slice(settled)) {
    if (!foundingCast.includes(member.name)) continue;
    if (taken.has(member.look.face)) waiting.push(member);
    else taken.add(member.look.face);
  }
  const outfits = new Set(
    crew.slice(0, settled).map(({ look }) => look.garment + ":" + look.hair + ":" + look.dye),
  );
  const dyes = Object.keys(clothDyes);
  for (const member of crew) {
    if (member.index < settled || foundingCast.includes(member.name)) continue;
    const look = member.look;
    if (taken.has(look.face)) waiting.push(member);
    else taken.add(look.face);
    const first = dyes.indexOf(look.dye);
    for (let i = 0; i < dyes.length; i++) {
      const dye = dyes[(first + i) % dyes.length];
      const key = look.garment + ":" + look.hair + ":" + dye;
      if (outfits.has(key)) continue;
      outfits.add(key);
      look.dye = dye;
      break;
    }
  }
  const spare = foundingCast.map((_, slot) => slot).filter((slot) => !taken.has(slot));
  const assigned = crew.filter((m) => !waiting.includes(m)).map((m) => m.look);
  for (const member of waiting) {
    const look = member.look;
    if (spare.length) {
      const index = Math.floor(member.identity / foundingCast.length) % spare.length;
      look.face = spare.splice(index, 1)[0];
    } else {
      // A founder's default cut and hair use their face index in portrait.js.
      const free = (face) => assigned.filter((other) => other.face === face).length < 2;
      if (!free(look.face)) look.face = foundingCast.findIndex((_, face) => free(face));
      if (look.face < 0) throw Error("No spare likeness");
      const prior = assigned.find((other) => other.face === look.face);
      // Several founder portraits use variants of the same silhouette.
      const locks = hairstyles[prior.hair] ?? prior.face;
      const family = { 0: 11, 2: 5, 12: 5, 9: 3 }[locks] ?? locks;
      const hair = Object.keys(hairstyles).filter((key) => hairstyles[key] !== family);
      const native = [
        "myrtle",
        "madder",
        "mulberry",
        "madder",
        "indigo",
        "myrtle",
        "mulberry",
        "madder",
        "myrtle",
        "myrtle",
        "indigo",
        "indigo",
        "madder",
        "mulberry",
        "indigo",
      ];
      const cloth = prior.dye ?? native[prior.face];
      const cuts = Object.keys(garments).filter(
        (key) => garments[key] !== (garments[prior.garment] ?? prior.face),
      );
      const choices = [];
      for (const cut of cuts)
        for (const style of hair)
          for (const dye of dyes) {
            if (
              dye === cloth ||
              assigned.some(
                (other) => other.garment === cut && other.hair === style && other.dye === dye,
              )
            )
              continue;
            choices.push({ garment: cut, hair: style, dye });
          }
      Object.assign(look, choices[member.identity % choices.length]);
    }
    assigned.push(look);
  }
}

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
    skill: 0,
    xp: {},
    deep: !!(identity & 1),
    action: "Waiting",
    recall: false,
  };
}
function valley(names, standing = false, lockCircuit = false) {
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
  assignments(town);
  if (names.length && names.length < 6) {
    town.parts = town.fuel = 1;
    town.notice = ["Iron Quay", "First lift supplied"];
  }
  return town;
}
function assignments(town) {
  const score = (member) =>
    member.expeditions * 10 + member.stash + member.inlay - member.identity / 4294967296;
  const ordered = town.crew
    .slice()
    .sort((first, second) => second.preference - first.preference || score(first) - score(second));
  const requests = ordered.filter((member) => member.preference === 1).length;
  const willing = ordered.filter((member) => member.preference >= 0).length;
  const duties = [2, 3, 4, 0, 1];
  if (requests > ordered.length - 5 && ordered.length >= 6) {
    const batch = ordered.length < 10 ? 1 : 2;
    duties.length = 0;
    for (const [supply, raw, worker] of [
      [town.fuel, town.oil, 0],
      [town.parts, town.iron, 1],
    ]) {
      if (supply < 2) duties.push(worker + 2);
      if (raw < (2 - supply) * batch) duties.push(worker);
    }
    duties.push(4);
  }
  const scouts = Math.max(
    0,
    Math.min(
      ordered.length - duties.length,
      willing,
      Math.max(requests, Math.ceil(ordered.length * 0.4)),
    ),
  );
  town.dispatchGap = Math.min(9, Math.floor(78 / Math.max(1, scouts - 1)));
  const used = [0, 0],
    parties = [[], [], []];
  for (const member of ordered.slice(0, scouts))
    if (member.destination != null) parties[member.destination].push(member);
  for (const member of ordered.slice(0, scouts))
    if (member.destination == null) {
      const smallest = parties.reduce((best, party) => (party.length < best.length ? party : best));
      smallest.push(member);
    }
  for (const [rank, member] of ordered.entries()) {
    const duty = rank - scouts;
    const role =
      ordered.length < 6
        ? 0
        : duty < 0
          ? 5 + parties.findIndex((party) => party.includes(member))
          : (duties[duty] ?? (duty - duties.length) % 2);
    member.role = role;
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
    member.wave = 0;
    member.flank = 0;
    if (role >= 5) {
      const party = parties[role - 5],
        place = party.indexOf(member),
        row = place % 4;
      member.road = trails(town)[role - 5];
      member.expeditions++;
      member.wave = rank;
      member.lane =
        (row - (Math.min(4, party.length) - 1) / 2) *
        Math.min(28, 66 / Math.max(1, party.length - 1));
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
  if (!town.tick) preparePost(town, ordered.slice(0, scouts));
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
  const piece = member.jewel;
  return piece?.amber && piece.kind === kind ? piece.rank : 0;
}
function ownedJewel(owner, kind, rank) {
  if (!Object.hasOwn(bankGuards, kind) || ![1, 2].includes(rank)) throw Error("Invalid jewel");
  return { id: JSON.stringify([owner, kind]), owner, kind, rank };
}
function bankJewel(member) {
  const { kind, rank } = member.find;
  member.jewels ??= {};
  member.jewels[kind] ??= ownedJewel(member.name, kind, rank);
  const item = member.jewels[kind];
  item.rank = Math.max(rank, item.rank);
  if (
    !member.jewelStored &&
    (!member.jewel || (!member.jewel.amber && !member.jewel.opal && rank > member.jewel.rank))
  )
    member.jewel = item;
  member.find = null;
}
function newPacks(journeys = 0) {
  const packs = [16, 14, 18].map((health) => ({
    health,
    rank: 0,
    lastHit: -100,
    charge: 0,
    target: null,
    spent: false,
  }));
  const { engine, guard } = circuit[journeys % circuit.length];
  if (engine) Object.assign(packs[0], { engine, health: fieldEngines[engine].shell });
  if (guard) Object.assign(packs[2], { guard, health: 22 });
  return packs;
}
function waitingPacks(journeys) {
  const packs = newPacks(journeys);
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
  return stopAt(town).id === "calder" ? "lift bridge" : "abbey road";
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
    hunt = shorePoint(member, member.progress);
  const spacing = stopAt(town).id === "calder" ? 0.17 : 0.4;
  const stones = abbeyWay.map(([left, base]) => [left, base + member.lane * spacing]);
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
      member.skill++;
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
      member.skill++;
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
const basinStyles = {
  Sword: { range: 0, cycle: 12, release: 6, flight: 0, damage: 2 },
  Musket: { range: 138, cycle: 36, release: 10, flight: 1, damage: 8 },
  Bow: { range: 82, cycle: 14, release: 7, flight: 3, damage: 3 },
  Briar: { range: 48, cycle: 20, release: 9, flight: 4, damage: 3 },
};
function holdCharge(target, style, tick) {
  if (style === "Briar" && target.charge && tick >= (target.rootUntil ?? 0))
    target.rootUntil = tick + 5;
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
function hunt(town, pack, place) {
  if (pack.shots?.length) pack.shots = pack.shots.filter((shot) => town.tick < shot.arrival + 13);
  if (pack.spent) return;
  const engine = fieldEngines[pack.engine];
  const guard = bankGuards[pack.guard];
  const hunters = town.crew.filter((member) => member.role === place + 5 && member.fighting);
  if (!hunters.length) {
    pack.charge = 0;
    pack.target = null;
    return;
  }
  const lynx = place === 2 && !guard && town.journeys % 2;
  const mantle = place === 2 && pack.rank;
  const recovering = town.tick - pack.broken < 31;
  if (!pack.charge && !recovering) {
    pack.target = tactics.target(
      !!lynx,
      pack.health,
      hunters,
      (member) => basinStyles[huntStyle(member)]?.range ?? 0,
    );
    pack.charge = engine ? engine.windup + 7 - pack.rank * 3 : pack.rank ? 25 : 33;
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
    const brace = lynx && target.grip ? 4 : 0;
    pack.rush = town.tick;
    target.knock = town.tick;
    if (pack.guard === "veil") {
      target.chilled = town.tick;
      target.icePoint = pack.landing;
    }
    target.stagger = loot.stagger(
      target,
      (guard ? guard.stun + 2 * pack.rank : (pack.rank ? 9 : 5) + (engine ? 3 : 0)) -
        brace -
        2 * (target.mantle || 0) -
        (target.jewel?.rank ?? 0) -
        settingPower(target, "veil") -
        Number(!!target.sash?.worn),
      lynx || pack.guard === "veil" ? "cold" : engine ? "lightning" : "fire",
    );
    target.stun = target.stagger;
    target.strike = 0;
    if (brace) town.notice = [target.name, "Held the ice in cleats"];
  }
  for (const member of hunters) {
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
        member.strike = (member.strike + 1) % attack.cycle;
        if (member.strike === attack.release) {
          const [left, base] = shorePoint(member, member.progress);
          pack.shots ??= [];
          pack.shots.push({
            style,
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
    if (impact) {
      impact.hit = true;
      holdCharge(pack, style, town.tick);
    }
    member.contact = town.tick;
    const tusk = pack.rank && member.tusk;
    const beforeHit = pack.health;
    pack.health -= loot.strike(
      member,
      town.tick,
      (attack?.damage ?? 3) +
        progression.damage(member) +
        (member.inlay || 0) +
        (pack.rank ? settingPower(member, "drake") : 0) +
        (tusk ? 6 : 0),
    );
    progression.award(member, "hunting", (beforeHit - Math.max(0, pack.health)) * 4);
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
    if (pack.guard === "keeper" && pack.rank && springAge(town) >= springFillTicks) {
      member.load++;
      town.notice = [member.name, "Found 1 extra glass in the spring"];
    }
    pack.rush = undefined;
    if (!pack.rank) pack.entry = town.tick;
    // Before the lift opens, lift_eta reports the VM's no-deadline value.
    const continuing =
      !pack.rank && tactics.continuing(hunters, town.open || (town.earlyIce ? 9999 : 0));
    for (const companion of hunters) {
      if (pack.rank) loot.drop(town, companion);
      companion.skill++;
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
      if (continuing && continuing.has(companion)) {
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
      pack.health = engine ? engine.core : [22, 17, 25][place];
      pack.charge = 0;
    }
    break;
  }
}
const junction = roads[0].points[0];
function huntingPlace(member) {
  return 5 + (member.destination ?? member.index % 3);
}
function smallParty(town, member) {
  const party = town.crew.filter(
    (other) => other.preference >= 0 && huntingPlace(other) === huntingPlace(member),
  );
  const rank = party.indexOf(member);
  member.role = huntingPlace(member);
  member.lane = (rank - (party.length - 1) / 2) * Math.min(35, 68 / Math.max(1, party.length - 1));
}
function deckApproach(prefix, trail) {
  const path = route([...prefix, ...trail.points]);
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
  if (town.open > 360 && member.preference >= 0) role = huntingPlace(member);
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
const berths = [
  [513, 405],
  [732, 398],
  [225, 292],
  [460, 288],
  [375, 298],
  [295, 281],
  [136, 399],
  [617, 410],
  [235, 390],
  [296, 408],
  [354, 395],
  [427, 410],
  [154, 284],
  [533, 286],
  [672, 392],
  [496, 296],
  [323, 427],
  [548, 425],
  [842, 376],
  [902, 346],
];
const stairs = [
  [565, 292],
  [697, 402],
];
// These two flights descend to the right. Keep the existing route points
// independent so a saved visit keeps the same shared references.
const deckFlights = [
  [stairs[0], stairs[1], 20],
  [[785, 402], [827, 447], 8],
].map(([[topX, top], [x, y], count]) => {
  const run = (x - topX) / count,
    rise = (y - top) / count;
  return {
    x,
    y,
    run,
    rise,
    count,
    edge: 0,
    pitch: Math.hypot(run, rise),
    depth: 0.7 + (y + top) * 0.00017,
    deck: true,
  };
});
function berth(member) {
  return berths[member.seat ?? member.index];
}
// The freight planks meet the workshop floor at the head of the gangway.
function deckAccess(home) {
  if (home[1] > 411) return [[home[0] < 433 ? 397 : 497, 410]];
  return home[0] > 785 ? [[785, 402]] : [];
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
const shops = [
  [381, 256, 1],
  [495, 250, -1],
  [185, 384, 1],
  [433, 433, -1],
  [568, 387, 1],
];
function bookShops(town) {
  const rounds = shops.map(() => 0);
  for (const member of town.crew) {
    member.booking = null;
    if (!member.settingTrip) continue;
    const [home, level] = berth(member);
    const index = level < 310 ? (home < 330 ? 0 : 1) : home < 320 ? 2 : home < 575 ? 3 : 4;
    const [left, base, face] = shops[index],
      stop = left - 20 * face;
    const path =
      index === 3
        ? route([
            [home, level],
            [home < left ? 397 : 497, 410],
            [stop, base],
          ])
        : route([
            [home, level],
            ...deckAccess([home, level]),
            [home + (stop - home) * 0.74, level < 310 ? 284 : 401],
            [stop, base],
          ]);
    member.booking = { index, path, face, begin: 82 + rounds[index]++ * 106 + index * 5 };
  }
  // Keep the forty-tick fitting and enough time to walk back to the quay.
  for (const [index, count] of rounds.entries()) {
    if (count < 2) continue;
    const queue = town.crew.filter((m) => m.booking?.index === index);
    const first = queue[0].booking.begin;
    const gap = Math.min(
      106,
      ...queue
        .slice(1)
        .map(({ booking }, i) =>
          Math.floor((journeyTicks - 41 - first - Math.ceil(booking.path.length / 4.8)) / (i + 1)),
        ),
    );
    for (const [i, member] of queue.entries()) member.booking.begin = first + i * gap;
  }
}
function benchWork(town, member, work) {
  const { path, face, begin } = member.booking,
    age = town.travel - begin;
  const along = Math.max(0, path.length - 4.8 * Math.max(0, -age, age - 40));
  [work.left, work.level] = position(path, along);
  member.walk += Math.hypot(work.left - work.prior, work.level - work.previous);
  work.setting = age >= 1 && age <= 39;
  work.beat = age - 1;
  member.face = age >= 0 && age <= 40 ? face : Math.sign(work.left - work.prior) || member.face;
  member.action = work.setting
    ? member.tailoring
      ? "Clasping the mantle"
      : "Setting glass"
    : along
      ? age < 0
        ? "Taking glass to the bench"
        : "Returning from the bench"
      : "Aboard";
  if (age === 34) fitGlass(town, member);
}
function planKiln(town) {
  town.kiln = null;
  if (town.oil < 2 || town.iron < 1 + Number(!!town.freight?.porter)) return;
  const makers = town.crew.filter(
    (member) =>
      member.preference < 0 &&
      !member.reserved &&
      !member.booking &&
      member !== town.freight?.driver &&
      member !== town.freight?.porter &&
      fitted(member) < 3,
  );
  makers.sort((first, second) => (first.castings || 0) - (second.castings || 0));
  const maker = makers[0];
  if (!maker) return;
  const home = berth(maker),
    access = home[1] < 310 ? stairs : deckAccess(home);
  const runs = [
    route([home, ...access, [271, 400], [246, 372]]),
    route([
      [246, 372],
      [321, 364],
      [409, 366],
    ]),
    route([
      [409, 366],
      [490, 381],
      [548, 370],
    ]),
    route([
      [548, 370],
      [473, 370],
    ]),
    route([[473, 370], [491, 402], ...[...access].reverse(), home]),
  ];
  const speed = Math.max(4.5, runs.reduce((total, run) => total + run.length, 0) / 343);
  const lengths = runs.map((run) => Math.ceil(run.length / speed));
  const start = Math.max(
    0,
    Math.min(
      132 - lengths[0] - lengths[1],
      journeyTicks - 79 - lengths.reduce((sum, value) => sum + value, 0),
    ),
  );
  const oil = start + lengths[0] + 9,
    lit = oil + lengths[1],
    iron = lit + lengths[2] + 9,
    turn = iron + lengths[3];
  town.kiln = {
    maker,
    runs,
    lengths,
    start,
    oil,
    lit,
    iron,
    turn,
    cast: turn + 41,
    finish: turn + 54,
  };
}
function fireKiln(town, member, work) {
  const { runs, lengths, start, oil, lit, iron, turn, cast, finish } = town.kiln;
  const time = town.travel;
  const stage = time < oil ? 0 : time < lit ? 1 : time < iron ? 2 : time < finish ? 3 : 4;
  const age = time - [start, oil, lit, iron, finish][stage];
  const path = runs[stage],
    along = path.length * Math.min(1, Math.max(0, age / lengths[stage]));
  [work.left, work.level] = position(path, along);
  member.walk += Math.hypot(work.left - work.prior, work.level - work.previous);
  member.face = Math.sign(work.left - work.prior) || (stage === 0 || stage === 3 ? -1 : 1);
  work.carrying = stage === 1 || (stage === 3 && time < turn);
  work.tending = time >= turn && time < finish;
  member.action =
    time < start || (stage === 4 && along === path.length)
      ? "Aboard"
      : [
          "Collecting lamp oil",
          "Fueling the furnace",
          "Fetching an iron mould",
          "Carrying the mould",
          "Bringing glass home",
        ][stage];
  if (work.tending) member.action = time < cast ? "Turning the glass drum" : "Cooling the glass";
  if (time === oil) town.oil -= 2;
  if (time === iron) town.iron--;
  if (time === cast) {
    member.stash++;
    member.castings = (member.castings || 0) + 1;
    town.glass++;
    town.notice = [member.name, "Cast one glass for the next fitting"];
  }
}
function liftTicks(town) {
  return town.winchDrum === "installed" ? 20 : 30;
}
function assignFreight(town) {
  town.freight = null;
  const governor = town.counterweight && town.governor === "stored";
  const drum = !governor && town.winchDrum === "stored";
  const retrofit = governor || drum;
  if (!retrofit && (town.counterweight || !town.iron)) return;
  const free = town.crew.filter((member) => !member.settingTrip && berth(member)[1] > 380);
  function nearest(left) {
    return free
      .sort((first, second) => Math.abs(berth(first)[0] - left) - Math.abs(berth(second)[0] - left))
      .shift();
  }
  if (free.length < (retrofit ? 1 : 2)) return;
  const driver = nearest(780);
  const upper = drum
    ? route([berth(driver), ...deckAccess(berth(driver)), [780, 406], [875, 359], [927, 332]])
    : route([
        berth(driver),
        ...deckAccess(berth(driver)),
        [789, 398],
        [808, 389],
        [850, 288],
        [896, 265],
        [923, 252],
      ]);
  if (retrofit) {
    const walk = Math.ceil(upper.length / 4);
    const ready = drum ? Math.ceil(upper.length / 2) + 10 - 95 : Math.max(65, walk * 2 - 95);
    if (ready + 132 + walk < journeyTicks)
      town.freight = { driver, upper, ready, retrofit, drum, state: "carried" };
    return;
  }
  const porter = nearest(565);
  const lower = route([
    berth(porter),
    ...deckAccess(berth(porter)),
    [585, 393],
    [780, 406],
    [875, 359],
    [969, 315],
  ]);
  // Three legs follow the iron pickup, regardless of the approach from home.
  const pickup = Math.max(29, Math.ceil(lower.stops.at(-4) / 4) + 10);
  const unload = pickup + Math.ceil((lower.length - lower.stops.at(-4)) / 3.7);
  const ready = Math.max(unload + 22, Math.ceil(upper.length / 4) + 12);
  if (ready + 132 + Math.ceil(Math.max(upper.length, lower.length) / 4) > journeyTicks - 2) return;
  town.freight = { driver, porter, upper, lower, pickup, unload, ready, state: "empty" };
}
function staffAnvil(town) {
  const job = town.freight;
  if (!job || job.retrofit || job.pickup >= 102) return;
  const [left, base] = shops[4];
  const start = job.pickup - 13;
  const approach = (m) => route([berth(m), ...deckAccess(berth(m)), [left - 20, base]]);
  const smith = town.crew
    .filter(
      (member) =>
        member.preference <= 0 &&
        !member.booking &&
        !member.embroidery &&
        !member.garden &&
        member !== job.driver &&
        member !== job.porter &&
        member !== town.kiln?.maker &&
        member !== town.hawk?.keeper &&
        member !== town.commission?.maker &&
        member !== town.commission?.client &&
        berth(member)[1] > 380 &&
        approach(member).length <= start * 4,
    )
    .sort((first, second) => first.preference - second.preference || first.skill - second.skill)[0];
  if (!smith) return;
  job.smith = smith;
  job.approach = approach(smith);
}
function forgeWeight(town, member, work) {
  const job = town.freight;
  const beat = town.travel - job.pickup + 13;
  const along = Math.max(0, job.approach.length - 4 * Math.max(-beat, beat - 13, 0));
  [work.left, work.level] = position(job.approach, along);
  member.walk += Math.hypot(work.left - work.prior, work.level - work.previous);
  member.face =
    along === job.approach.length ? 1 : Math.sign(work.left - work.prior) || member.face;
  if (beat === 0 && town.iron > 0) {
    town.iron--;
    job.state = "forging";
  }
  if (beat === 8 && job.state === "forging") {
    job.state = "forged";
    progression.award(member, "engineering", 45);
    member.skill++;
  }
  work.setting = beat >= 0 && beat < 13 && (job.state === "forging" || job.state === "forged");
  work.beat = beat;
  member.action = work.setting
    ? "Forging the counterweight"
    : !along
      ? "Aboard"
      : beat < 0
        ? "Going to the anvil"
        : "Leaving the anvil";
}
function freightWork(town, member, work) {
  const job = town.freight,
    driver = job.driver === member,
    path = driver ? job.upper : job.lower;
  const age = town.travel,
    stage = age - job.ready;
  let along;
  if (driver) {
    along = Math.min(age * (job.retrofit ? 2 : 4), path.length) - Math.max(0, stage - 132) * 4;
    member.action =
      along < path.length
        ? stage > 0
          ? "Returning from the crane"
          : "Climbing to the crane"
        : stage < 0
          ? "Waiting for iron"
          : stage < 95
            ? "Hoisting iron"
            : stage < 125
              ? "Fitting a counterweight"
              : "Locking the winch";
    work.riveting = stage >= 95 && stage < 125;
    if (job.retrofit) {
      work.carrying = stage < 95;
      const part = job.drum ? "winch drum" : "governor";
      if (stage < 95)
        member.action =
          along < path.length
            ? job.drum
              ? "Taking the winch drum to the quay"
              : "Taking the governor to the crane"
            : `Checking the ${part}`;
      else if (stage < 125) member.action = `Fitting the ${part}`;
      else if (job.drum)
        member.action = along < path.length ? "Returning from the quay" : "Testing the winch";
      if (stage === 95) job.state = "seated";
      if (stage === 125) {
        if (job.drum) {
          town.winchDrum = "installed";
          town.drumTick = town.tick;
        } else {
          town.governor = "installed";
          town.governorTick = town.tick;
        }
        job.state = "fitted";
        member.delivered++;
        town.notice = [
          member.name,
          job.drum
            ? "Fitted the winch drum to the bridge lift"
            : "Fitted the governor to the ferry winch",
        ];
      }
    }
    if (stage === 0 && job.state === "loaded") job.state = "lifting";
    if (stage === 125 && job.state === "lifting") {
      town.counterweight = true;
      job.state = "fitted";
      member.delivered++;
      town.notice = [member.name, "Fitted a ferry counterweight"];
    }
  } else {
    along =
      age < job.pickup
        ? Math.min(path.stops.at(-4), age * 4)
        : Math.min(path.length, path.stops.at(-4) + (age - job.pickup) * 3.7) -
          Math.max(0, stage - 4) * 4;
    if (age === job.pickup && (job.smith ? job.state === "forged" : town.iron)) {
      if (!job.smith) town.iron--;
      job.state = "carried";
    }
    if (age === job.unload + 10 && job.state === "carried") {
      job.state = "loaded";
      member.delivered++;
      town.notice = [member.name, "Loaded iron at the quay"];
    }
    work.carrying = job.state === "carried";
    member.action =
      age < job.pickup
        ? "Collecting iron"
        : age < job.unload
          ? "Carrying iron to the crane"
          : stage < 4
            ? "Securing the load"
            : "Returning to the forge";
  }
  const [left, level] = position(path, Math.max(0, along));
  work.left = left;
  work.level = level;
  member.walk += Math.hypot(left - work.prior, level - work.previous);
  member.face = Math.sign(left - work.prior) || (along >= path.length ? 1 : member.face);
  if (along <= 0 && stage > 0) member.action = "Aboard";
}
function bookGarden(town) {
  town.balm = [];
  town.extraOil = false;
  for (const member of town.crew) {
    member.rosin = false;
    const [home, level] = berth(member);
    member.garden = level < 300 && home < 250 && !member.booking && member !== town.kiln?.maker;
    member.distill = member.garden && member.reserved;
    member.picked = false;
  }
}
function pressTime(town, member) {
  return town.travel - (berth(member)[0] < 200 ? 73 : 171);
}
function canBottle(town, member) {
  return (
    town.phase === "travel" &&
    !town.expedition &&
    member.garden &&
    ![
      town.commission?.client,
      town.commission?.maker,
      town.hawk?.keeper,
      town.freight?.porter,
      town.freight?.driver,
      town.freight?.smith,
      town.kiln?.maker,
    ].includes(member) &&
    !member.booking
  );
}
function pressFruit(town, member, work) {
  const home = berth(member),
    west = home[0] < 200,
    sign = west ? 1 : -1;
  const fruit = west ? 165 : 306,
    still = west ? 205 : 259;
  const time = pressTime(town, member);
  const finish = member.bottling ? 149 : 127;
  const stages = [
    [0, ...home],
    [26, fruit, 288],
    [48, fruit, 288],
    [66, still, 286],
    [finish, still, 286],
    [finish + 30, ...home],
  ];
  const next = stages.findIndex((stage) => stage[0] > time);
  if (next > 0) {
    const [start, left, level] = stages[next - 1],
      [end, right, floor] = stages[next];
    const part = (time - start) / (end - start);
    work.left = left + (right - left) * part;
    work.level = level + (floor - level) * part;
  } else [work.left, work.level] = home;
  member.face =
    time >= 26 && time < 48
      ? -sign
      : time >= 48 && time < finish
        ? sign
        : Math.sign(work.left - work.prior) || member.face;
  work.lacing = (time >= 26 && time < 48) || (time >= 105 && time < finish);
  work.laceAge = time - (time < 48 ? 26 : time < 127 ? 105 : 127);
  work.tendingResin = time >= 66 && time < 105;
  work.resinAge = time - 66;
  work.carrying = time >= 48 && time < 66;
  member.action =
    time < 0 || time >= finish + 30
      ? "Aboard"
      : time < 26
        ? "Going to the citrus trees"
        : time < 48
          ? "Picking bitter oranges"
          : time < 66
            ? "Carrying the harvest"
            : time < 105
              ? "Turning the citrus press"
              : time < 127
                ? member.distill
                  ? "Bottling boot resin"
                  : "Drawing oil to the still"
                : time < finish
                  ? "Bottling pear cordial"
                  : "Leaving the glasshouse";
  if (member.bottling && time === 148) {
    work.bottled = true;
    member.bottling.cordial = member.name;
    town.notice = [member.name, "Bottled pear cordial for " + member.bottling.name];
  }
  // Keep the extended shift until the walk back to berth is over.
  if (member.bottling && time === 179) member.bottling = null;
  if (time === 39) member.picked = true;
  if (time === 66 && town.seedWheel === "stored") {
    town.seedWheel = "installed";
    town.notice = [member.name, "Fitted the seed wheel to the citrus press"];
  }
  if (time === 66 && town.meter === "pattern" && member.distill && town.parts > 1) {
    town.parts--;
    town.meter = "installed";
    town.notice = [member.name, "Fitted the metering gear to the resin still"];
  }
  work.secondDraw =
    town.seedWheel === "installed" &&
    !member.distill &&
    !town.extraOil &&
    time >= 66 &&
    time <= 119;
  if (time === 119) {
    if (member.distill) {
      member.harvests = (member.harvests || 0) + 1;
      town.balm.push(member.name);
      const paired = town.meter === "installed";
      if (paired) town.balm.push(member.name);
      town.notice = [
        member.name,
        paired ? "Bottled two measures of boot resin" : "Pressed boot resin for the ice",
      ];
    } else {
      town.oil += work.secondDraw ? 2 : 1;
      if (work.secondDraw) town.extraOil = true;
      town.notice = [
        member.name,
        work.secondDraw
          ? "Sent two flasks of oil to the still"
          : "Sent one flask of oil to the still",
      ];
    }
  }
}
function fitted(member) {
  return member.inlay + Number(member.grip) + Number(!!member.harness);
}
function fitGlass(town, member) {
  if (member.tailoring) {
    if (!member.mantle) {
      member.stash--;
      town.setGlass++;
    }
    member.mantle = member.fur;
    member.fur = 0;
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
  member.grip = amount > 0 && member.bootsFirst;
  member.harness = member.grip && amount >= 2;
  member.inlay = amount - Number(member.grip) - Number(member.harness);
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
  const [keeper, receiver, ...makers] = scouts.slice(0, 6);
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
      !member.booking &&
      member !== town.kiln?.maker &&
      berth(member)[1] < 310 &&
      berth(member)[0] >= 250,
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
function bookCommission(town) {
  town.commission = null;
  const free = town.crew.filter(
    (member) =>
      berth(member)[1] > 310 &&
      !member.booking &&
      member !== town.kiln?.maker &&
      member !== town.freight?.porter &&
      member !== town.freight?.driver,
  );
  const maker = free.find(
    (member) => member.lend && member.stash > 0 && fitted(member) === 3 && !member.client,
  );
  const client = free.find(
    (member) => member.requestFit && !member.stash && !fitted(member) && !member.creditor,
  );
  if (!maker || !client) return;
  const begin = Math.max(
    100,
    ...town.crew
      .filter((member) => member.booking?.index === 3)
      .map((member) => member.booking.begin + 106),
  );
  const paths = [maker, client].map((member, index) => {
    const [home, base] = berth(member),
      [left, floor] = shops[3],
      side = index ? 1 : -1;
    return route([
      [home, base],
      ...deckAccess([home, base]),
      [left + side * 58, 404],
      [left + side * 20, floor],
    ]);
  });
  const walk = Math.ceil(Math.max(...paths.map((path) => path.length)) / 4);
  if (begin + 61 + walk >= journeyTicks || begin < walk) return;
  town.commission = { maker, client, begin, paths };
}
function commissionWork(town, member, work) {
  const { maker, client, begin, paths } = town.commission,
    craft = member === maker,
    age = town.travel - begin;
  const path = paths[Number(!craft)],
    along = Math.max(0, path.length - 4 * Math.max(0, -age, age - 61));
  [work.left, work.level] = position(path, along);
  member.walk += Math.hypot(work.left - work.prior, work.level - work.previous);
  member.face =
    along === path.length ? (craft ? 1 : -1) : Math.sign(work.left - work.prior) || member.face;
  work.beat = age;
  work.setting = craft && age >= 0 && age < 39;
  work.lacing = !craft && age >= 39 && age < 61;
  work.laceAge = age - 39;
  member.action = !along
    ? "Aboard"
    : age < 0
      ? "Going to the glass bench"
      : age > 61
        ? "Leaving the glass bench"
        : craft
          ? `Fitting ${client.name}`
          : `First fitting by ${maker.name}`;
  if (craft && age === 60) {
    maker.stash--;
    client.stash++;
    fitGlass(town, client);
    client.creditor = maker.name;
    maker.client = client.name;
    client.requestFit = false;
    maker.lend = false;
    town.notice = [
      maker.name,
      `Made ${client.bootsFirst ? "cleats" : "an inlay"} for ${client.name}`,
    ];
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
function dressCourt(town) {
  town.colours ??= Array(6).fill(null);
  const busy = [
    town.freight?.driver,
    town.freight?.porter,
    town.kiln?.maker,
    town.hawk?.keeper,
    town.commission?.maker,
    town.commission?.client,
  ];
  const orders = town.crew
    .filter((member) => member.loomOrder && !member.loomOrder.maker)
    .sort((a, b) => a.loomOrder.at - b.loomOrder.at || a.index - b.index);
  // The sole berth is normally the smith's. An idle forge can spare its
  // hand for a commission once their own fittings are finished.
  const soloWeaver = town.crew.length === 1 && orders.length && (!town.iron || town.parts >= 3);
  const hands = town.crew.filter(
    (member) =>
      !busy.includes(member) &&
      !member.booking &&
      !member.garden &&
      (soloWeaver || !tradeAt(member)),
  );
  for (const member of town.crew) member.embroidery = null;
  for (const side of [-1, 1]) {
    const hand = hands
      .filter(
        (member) =>
          (berth(member)[0] - 432) * side > 0 &&
          (orders.length ||
            (fitted(member) === 3 && !town.colours.some((flag) => flag?.name === member.name))),
      )
      .sort(
        (first, second) =>
          (first.honours || 0) - (second.honours || 0) ||
          Math.abs(berth(first)[0] - 432) - Math.abs(berth(second)[0] - 432),
      )[0];
    if (!hand) continue;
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
    if (walk * 2 + 88 >= journeyTicks) continue;
    const client = orders.shift();
    if (client) client.loomOrder.maker = hand.name;
    hand.embroidery = {
      ...(client ? { client, kind: client.loomOrder.kind } : {}),
      slot,
      side,
      path,
      pace,
      begin: Math.min(177 + (side > 0 ? 47 : 0), journeyTicks - 89 - walk),
    };
  }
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
    if (age === 78) {
      client[kind] = { maker: member.name, at: town.tick, worn: true };
      client.loomOrder = null;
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
      runner: member.grip,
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
  if (
    member === town.freight?.smith &&
    town.travel <= town.freight.pickup + Math.ceil(town.freight.approach.length / 4)
  ) {
    forgeWeight(town, member, work);
    return;
  }
  if (town.freight && (member === town.freight.porter || member === town.freight.driver)) {
    freightWork(town, member, work);
    return;
  }
  if (member.booking) {
    benchWork(town, member, work);
    return;
  }
  if (member === town.kiln?.maker) {
    fireKiln(town, member, work);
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
  const spareOil = town.oil - (town.kiln && town.travel <= town.kiln.oil ? 2 : 0);
  const spareIron =
    town.iron -
    Number(town.freight?.state === "empty") -
    Number(!!town.kiln && town.travel <= town.kiln.iron);
  const refining = trade === "oil" && spareOil > 0 && town.fuel < 3;
  const forging = trade === "iron" && spareIron > 0 && town.parts < 3;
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
    health: 112,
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
      member.skill++;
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
    beast.hitSide = member.work.side;
    beast.health -= 3 + member.inlay + progression.damage(member);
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
function boardingRoute(member) {
  const [left, base] = member.road.points[0];
  const scout = member.role >= 5,
    ashore = left > 840;
  const start = scout
    ? shorePoint(member, 0)
    : member.role < 2
      ? bankPoint(member, 0)
      : [left, base];
  const seat = berth(member),
    upper = seat[1] < 310;
  const approach = ashore
    ? [
        [844, 521],
        [827, 447],
        [785, 402],
      ]
    : left > 750 || seat[0] > 785
      ? [[785, 402]]
      : [];
  return route([
    start,
    ...approach,
    ...(upper ? [...stairs].reverse() : seat[1] > 411 ? deckAccess(seat) : []),
    seat,
  ]);
}
// Berths line the front rail. Walk behind them, then turn in to stop.
// Keep the distance parameter on the original path for saved transfers.
function deckPoint(path, at) {
  const point = position(path, at);
  const segment = path.stops.findIndex((stop) => stop > at);
  if (segment <= 0) return point;
  const from = path.points[segment - 1],
    to = path.points[segment];
  if (
    Math.min(from[1], to[1]) < 380 ||
    Math.max(from[1], to[1]) > 411 ||
    Math.abs(from[0] - to[0]) < 78
  )
    return point;
  const near = Math.min(at - path.stops[segment - 1], path.stops[segment] - at);
  const short = Math.abs(from[0] - to[0]) < 125;
  const t = Math.min(near / (short ? 42 : 66), 1);
  // Stay in front of the winch and the wheels under the staircase.
  const clearance = Math.max(0, Math.min(1, (point[0] - 510) / 65));
  const aisle = 376 + 13 * clearance * clearance * (3 - 2 * clearance);
  return [point[0], point[1] + (aisle - point[1]) * t * t * (3 - 2 * t)];
}
// Reserve the instant each walker passes the head of the narrow flight.
// Each tick an approaching walker covers 4.6 units. Delay at the origin
// so the gangway and treads remain clear of anyone waiting their turn.
function deckSlot(trip, sign) {
  const head = trip.path.points.findIndex(([x, y]) => x === 785 && y === 402);
  // A worker arriving from the west joins at the upper flight.
  // Reserve the equivalent time 88 units before that merge.
  const upper = trip.path.points.at(-1)[1] < 310;
  const [start, base] = trip.path.points[0];
  if (head < 0 && !upper && (base < 380 || base > 411 || start < 697)) return null;
  const stop =
    head >= 0 ? trip.path.stops[head] : upper ? trip.path.stops.at(-3) - 88 : start - 785;
  return ((stop - trip.at) * sign) / 4.6 + (trip.wait ?? 0);
}
function bookFlight(trip, sign, others, slack) {
  const due = deckSlot(trip, sign);
  if (due === null) return;
  const booked = others
    .map((other) => deckSlot(other, sign))
    .filter((time) => time !== null)
    .sort((a, b) => a - b);
  for (const spacing of [6, 5, 4]) {
    let wait = 0;
    for (const time of booked) {
      if (Math.abs(due + wait - time) < spacing) wait = Math.ceil(time + spacing - due);
    }
    if (wait <= slack) {
      trip.wait = wait;
      return;
    }
  }
}
function scheduleDeck(crew, sign) {
  // A late arrival can change the queue only for people still at the origin.
  const remaining = (t) => (sign > 0 ? t.path.length - t.at : t.at);
  const trips = crew.map((m) => m.transfer).sort((a, b) => remaining(b) - remaining(a));
  if (!trips.length) return;
  const ticks = (t) => Math.ceil(remaining(t) / 4.6);
  const duration = ticks(trips[0]);
  const ready = trips.filter((t) => remaining(t) !== t.path.length);
  for (const trip of trips) {
    if (remaining(trip) !== trip.path.length) continue;
    trip.wait = 0;
    bookFlight(trip, sign, ready, duration - ticks(trip));
    ready.push(trip);
  }
}
function transfer(member, sign, crew) {
  const trip = member.transfer;
  trip.previous = trip.at;
  if (trip.wait > 0) {
    trip.wait--;
    return;
  }
  trip.at = Math.min(trip.path.length, Math.max(0, trip.at + sign * 4.6));
  if (sign > 0 && berth(member)[1] < 310) {
    // Routes converge from both ends of the deck. Compare distance from
    // the bottom step, using the same start-of-tick positions for everyone.
    const foot = trip.path.stops.at(-3);
    const offset = trip.previous - foot;
    if (offset >= -120 && trip.previous < trip.path.stops.at(-2)) {
      for (const other of crew) {
        const leader = other.transfer;
        if (!leader || other === member || berth(other)[1] >= 310) continue;
        const at = other.index < member.index ? leader.previous : leader.at;
        const ahead = at - leader.path.stops.at(-3);
        if (ahead < offset || (ahead === offset && other.index > member.index)) continue;
        trip.at = Math.max(trip.previous, Math.min(trip.at, foot + ahead - 22));
      }
    }
  }
  const dx = position(trip.path, trip.at)[0] - position(trip.path, trip.previous)[0];
  member.walk += Math.abs(trip.at - trip.previous);
  if (dx) member.face = Math.sign(dx);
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
  const [left, base] = position(member.road, travel);
  if (member.road.refuge) return [left, base];
  const trail = member.road.trail ?? member.road;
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
function launch(town) {
  const { crew, keeper, secure, exposed } = floodRisk(town);
  if (!crew.length) return;
  town.ferry = { riders: crew, slide: 0, previous: 0, secured: 0, lost: 0 };
  const ferry = town.ferry;
  ferry.weighted = !!(secure && town.counterweight);
  if (ferry.weighted) town.counterweight = town.governor === "installed";
  else if (secure) town.parts--;
  for (const [index, member] of crew.entries()) {
    loot.lose(member, "carried");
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
    for (let stop = member.road.stops.length - 1; stop >= 0; stop--) {
      const along = member.road.stops[stop];
      if (along < member.progress && position(member.road, along)[0] > 1360)
        points.push(shorePoint(member, along));
    }
    if (start[0] > 1340) points.push([1358, 636]);
    const swept = start[0] < 1300;
    if (swept) points.push([start[0] + 14, 667], [Math.max(1190, start[0]), 719]);
    else points.push([1324, 701], [1302, 748]);
    points.push(target);
    if (member.drinking) member.drinking = null;
    member.rescue = { path: route(points), at: 0, previous: 0, swept };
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
  ferry.previous = ferry.slide;
  const ready = ferry.riders.every((member) => member.rescue.at === member.rescue.path.length);
  if (ready && ferry.slide < ferry.duration) {
    ferry.slide++;
    for (const member of ferry.riders) {
      member.rescue.previous = member.rescue.at;
      member.action = "On the cable ferry";
      member.face = -1;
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
        path: route([
          [left - 174, base],
          [1034, 748],
          [1008, 704],
          [966, 640],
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
    trip.at = Math.min(trip.path.length, trip.at + 5.2);
    member.walk += trip.at - trip.previous;
    member.face =
      Math.sign(position(trip.path, trip.at)[0] - position(trip.path, trip.previous)[0]) ||
      member.face;
  }
}
function stepTown(town, arrivals) {
  town.tick++;
  if (town.phase === "travel") {
    for (const member of town.crew) deckWork(town, member);
    if (++town.travel >= journeyTicks) {
      town.phase = "unloading";
      for (const member of town.crew) for (const piece of member.loot ?? []) delete piece.offer;
      town.journeys++;
      town.travel = 0;
      town.freight = null;
      town.kiln = null;
      town.commission = null;
      town.packs = town.ahead;
      town.ahead = null;
      town.notice = ["Iron Quay", "Lowering the gangway"];
      if (arrivals?.length) {
        const settled = town.crew.length;
        const occupied = new Set(town.crew.map((member) => member.seat ?? member.index));
        for (const name of arrivals) {
          const citizen = newCitizen(name, town.crew.length);
          citizen.seat = berths.findIndex((_, index) => !occupied.has(index));
          if (citizen.seat < 0) throw Error("No free berth");
          occupied.add(citizen.seat);
          town.crew.push(citizen);
        }
        assignLikenesses(town.crew, settled);
      }
      assignments(town);
      for (const member of town.crew) {
        const path = boardingRoute(member);
        member.transfer = { path, at: path.length, previous: path.length };
        member.work = null;
        member.action = "Going ashore";
      }
      scheduleDeck(town.crew, -1);
    }
    return;
  }
  if (town.phase === "unloading") {
    for (const member of town.crew) transfer(member, -1);
    if (town.crew.every((member) => !member.transfer.at)) {
      for (const member of town.crew) {
        if (!member.transfer.previous) member.transfer = null;
        member.action = "Waiting";
        member.direction = 1;
      }
      town.phase = "landing";
      town.notice = ["Iron Quay", "Resuming work"];
      winterDrive(town);
      if (town.journeys % 2 && town.crew.some((member) => member.role === 5 && member.grip)) {
        town.earlyIce = town.tick;
        town.packs[0].waiting = false;
        rangeHerd(town, town.packs[0]);
      }
    }
    return;
  }
  const boarding = [];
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
    if (town.phase === "landing" && member.transfer) member.transfer = null;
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
      if (role === 2 || role === 3) {
        const resource = role === 2 ? "oil" : "iron";
        const batch = town.crew.length < 10 ? 1 : 2;
        if (town[resource] < batch || town[role === 2 ? "fuel" : "parts"] >= 3) {
          member.action = role === 2 ? "Tending the still" : "Tending the forge";
          continue;
        }
        town[resource] -= batch;
        member.load = 1;
        member.action = role === 2 ? "Refining oil" : "Forging fittings";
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
        if (town.packs[role - 5]?.spent) {
          member.action = "Hunt complete";
          continue;
        }
        if (
          !member.returnRoad &&
          (town.open < 360 ||
            town.open > town.duration - liftTicks(town) - member.wave * town.dispatchGap)
        ) {
          member.action =
            town.open && town.open < 360 ? "Back at the quay" : "Waiting for the lift";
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
      (laden && member.drinking ? 1.2 : 1) *
      (narrowIce ? 4.4 : onIce ? 7 : scout ? 5.2 - drag * 1.4 : role < 2 ? 4.4 : 3.1) *
      (carrying ? 1.2 : 1) *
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
    member.progress = Math.max(0, Math.min(limit, member.progress + member.direction * speed));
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
      town.notice = [name, `Reached the arch with ${member.load} glass`];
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
        if (role === 2) town.fuel++;
        if (role === 3) town.parts++;
        if (role === 4) {
          if (!town.earlyIce && !town.packs[0].waiting) town.packs = newPacks(regionIndex(town));
          town.packs[0].waiting = false;
          town.earlyIce = null;
          town.open = town.duration =
            (solo ? 700 : 470) +
            10 * progression.mastery(member, "engineering") +
            Math.min(90, Math.floor(town.glass / 3) * 20);
          town.raises++;
          town.notice = [name, "Started the lift", "lift"];
          if (solo && member.preference >= 0) {
            member.atLever = true;
            member.prior = member.progress;
          }
        }
        progression.award(member, role === 4 ? "engineering" : "hauling", 16);
        member.skill++;
        member.delivered++;
        member.load = 0;
      }
    } else if (member.progress === 0 && member.direction === -1) {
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
      if (member.find) bankJewel(member);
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
        member.skill++;
        town.notice = [name, `Banked ${member.load} ${cargo[role]}`];
        member.load = 0;
      }
      member.hold = 20 - progression.mastery(member, "hauling");
      member.action = "Unloading";
      member.recall = false;
    }
  }
  if (boarding.length) {
    if (boarding.some((m) => !m.transfer)) {
      for (const m of boarding) m.transfer ??= { path: boardingRoute(m), at: 0, previous: 0 };
      scheduleDeck(boarding, 1);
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
    town.ahead = waitingPacks(regionIndex(town, 1));
    town.notice = ["Iron Quay", "Crossing the viaduct"];
    for (const member of town.crew) {
      loot.bank(member);
      const held = fitted(member);
      member.tailoring = !!(member.fur && (member.stash || member.mantle) && !member.reserved);
      member.settingTrip =
        member.tailoring ||
        (!member.reserved &&
          ((member.stash > 0 && held < 3) || (held > 0 && member.grip !== member.bootsFirst)));
      member.transfer.previous = member.transfer.at;
      member.face = 1;
      member.action = "Aboard";
    }
    bookShops(town);
    assignFreight(town);
    planKiln(town);
    bookMews(town);
    bookGarden(town);
    bookCommission(town);
    dressCourt(town);
    staffAnvil(town);
  }
}
