const basinGate = [948, 488];
const eastPost = [2832, 439];
const pitchLookout = [2150, 1423];
function pitchTraffic(world) {
  return world.crew.some(
    (member) =>
      member.site.name === "Pitch" &&
      member.run > 0 &&
      position(member.site.road, member.run)[1] >= 1318,
  );
}
function drawPitchLookout(world, clock) {
  const lit = pitchTraffic(world);
  pen.save();
  pen.translate(...pitchLookout);
  if (lit) {
    pen.globalAlpha = 0.38;
    pen.drawImage(smokeBrush("#ffac48"), -18, -88, 80, 34);
    pen.globalAlpha = 1;
    for (const x of [-4, 9, 22, 35, 48]) {
      pen.fillStyle = "#f8b964";
      pen.fillRect(x - 1.6, -77, 3.2, 12);
      ellipse(x - 0.4, -70, 0.9, 4.2, "#fff1bc");
    }
  }
  pen.translate(19, -150);
  const lift = 3 * Math.sin(clock * 0.34),
    tail = 4 * Math.sin(clock * 0.34 - 2) + 1.5 * Math.sin(clock * 0.69);
  pen.beginPath();
  pen.moveTo(0, 0);
  pen.bezierCurveTo(10, lift - 4, 18, -lift, 34, tail);
  pen.quadraticCurveTo(23, tail + 1, 16, 9 - lift);
  pen.quadraticCurveTo(7, lift + 6, 0, 10);
  pen.closePath();
  pen.fillStyle = "#963d30";
  pen.fill();
  pen.beginPath();
  pen.moveTo(0, 0);
  pen.bezierCurveTo(10, lift - 4, 18, -lift, 34, tail);
  pen.lineWidth = 1.3;
  pen.strokeStyle = "#eeb566";
  pen.stroke();
  pen.restore();
}
const postRoads = ["Quartz", "Lead", "Hemp"];
function postTraffic(world) {
  return postRoads.map((name) =>
    world.crew.some(
      (member) =>
        member.site.name === name &&
        member.run > 0 &&
        position(member.site.road, member.run)[0] >= eastMarch.at(-1)[0],
    ),
  );
}
function drawPostLights(world) {
  pen.save();
  pen.translate(...eastPost);
  for (const [i, lit] of postTraffic(world).entries()) {
    const x = 68 + i * 9,
      y = -56 - i * 2;
    ellipse(x, y, 4, 6, "#39292a");
    ellipse(x, y, 3.2, 5, "#bc8859");
    ellipse(x, y, 2.55, 4.2, lit ? "#fff1b0" : "#243334");
    if (lit) {
      pen.drawImage(smokeBrush("#ffad46"), x - 9, y - 10, 18, 20);
      ellipse(x, y, 1.9, 3.1, "#fff6c6");
    }
  }
  pen.restore();
}
const {
  northFord,
  southFord,
  eastMarch,
  sites: basinDefinitions,
  mill: basinMill,
} = orchardRules.destinations;
const saltHeaps = [
  [-66, 8],
  [-40, 5],
  [-14, 4],
  [14, 0],
  [39, -3],
  [64, -7],
];
const harvestYards = {
  Pears: [
    [-81, -18],
    [-62, -22],
    [-44, -23],
    [24, -16],
    [42, -11],
    [-30, -7],
  ],
  "Cider apples": [
    [-56, -31],
    [-39, -24],
    [53, -28],
    [44, -19],
    [-21, -22],
    [14, -11],
  ],
  "Bog oak": [
    [-120, -18],
    [-94, -20],
    [-107, -23],
    [-122, -9],
    [-97, -10],
    [-74, -5],
  ],
  Amber: [
    [-59, -17],
    [-43, -13],
    [30, -31],
    [17, -21],
    [4, -14],
    [-8, -7],
  ],
  Silver: [
    [44, -32],
    [64, -30],
    [47, -20],
    [62, -15],
    [52, -5],
    [57, 8],
  ],
  Tin: [
    [-53, -28],
    [-30, -25],
    [-5, -24],
    [-48, -13],
    [-25, -12],
    [-4, -10],
  ],
  Resin: [
    [97, -47],
    [80, -45],
    [62, -43],
    [53, -34],
    [34, -30],
    [13, -17],
  ],
  Pitch: [
    [-82, -21],
    [-65, -26],
    [-48, -20],
    [-75, -11],
    [-56, -9],
    [-31, -6],
  ],
};
const basinSites = basinDefinitions.map(({ name, yieldSize, danger, points }) => [
  name,
  yieldSize,
  danger,
  ...points,
]);
const basinBounds = { left: -1920, top: -1080, width: 5760, height: 3240 };
const basinScale = 0.42;
const basinPaces = new WeakMap();
// Measure travel in the same projected units as the two walking bearings.
// Integrating up to each corner keeps the feet in phase when a road turns.
function projectedRun(path, travel) {
  let lengths = basinPaces.get(path);
  if (!lengths) {
    lengths = [0];
    for (let i = 1; i < path.points.length; i++) {
      const dx = Math.abs(path.points[i][0] - path.points[i - 1][0]);
      const dy = Math.abs(path.points[i][1] - path.points[i - 1][1]);
      const run = path.stops[i] - path.stops[i - 1];
      lengths.push(lengths[i - 1] + (dy > run * 0.43 ? run / Math.hypot(0.58, 0.36) : dx));
    }
    basinPaces.set(path, lengths);
  }
  const end = path.stops.findIndex((stop) => stop >= travel);
  if (end < 1) return end === 0 ? 0 : lengths.at(-1);
  const part = (travel - path.stops[end - 1]) / (path.stops[end] - path.stops[end - 1]);
  return lengths[end - 1] + (lengths[end] - lengths[end - 1]) * part;
}
function basinStride(member, aboard, travel, back) {
  const road = aboard ? member.deckPath : member.site.road;
  const travelled =
    projectedRun(road, travel) +
    (!aboard && member.pickup && travel > road.length
      ? projectedRun(member.pickup.spur, travel - road.length)
      : 0);
  // Reference the junction even after the sim releases the pickup spur.
  const run = back ? projectedRun(road, road.length) - travelled : travelled;
  const beats = run / (basinScale * (member.bundle ? 52 : 64));
  return beats - Math.floor(beats);
}
const basinDeadline = 2650;
const basinPace = 3.3;
function basinAim(member) {
  const road = member.site.road;
  const [left, base] = position(road, member.run);
  const [end, level] = road.points.at(-1);
  return [(left - end) / 0.55, (base - level + basinLane(member)) / 0.55];
}
function basinHit(site, style, tick, damage = basinStyles[style].damage, hold) {
  if (!site.hp) return;
  site.hp = Math.max(0, site.hp - damage);
  site.lastHit = tick;
  holdCharge(site, style, tick, hold);
  if (!site.hp) {
    if (site.guard === "keeper") keeperFall(site, tick, site.target && basinAim(site.target));
    if (site.guard === "drake") site.finalCharge = site.charge;
    site.spent = true;
    site.fall = tick;
    site.charge = 0;
  }
}
const basinCrossings = [
  { left: 1221, base: 370, width: 176, bays: 3, ford: northFord },
  { left: 1182, base: 709, width: 236, bays: 4, ford: southFord },
];
function basinTrail(points) {
  let trail = [basinGate, ...points];
  for (let pass = 0; pass < 3; pass++) {
    const rounded = [trail[0]];
    for (let index = 1; index < trail.length; index++) {
      const previous = trail[index - 1],
        current = trail[index];
      for (const part of [0.25, 0.75])
        rounded.push(
          current.map((value, axis) => previous[axis] + (value - previous[axis]) * part),
        );
    }
    rounded.push(trail.at(-1));
    trail = rounded;
  }
  const crossing = basinCrossings.find(
    ({ ford }) => points[2]?.[0] === ford[2][0] && points[2][1] === ford[2][1],
  );
  if (crossing) {
    for (const point of trail) {
      const distance = Math.max(
        crossing.left - point[0],
        point[0] - crossing.left - crossing.width,
        0,
      );
      if (distance >= 54 || Math.abs(point[1] - crossing.base) > 60) continue;
      const amount = distance / 54;
      point[1] = crossing.base + (point[1] - crossing.base) * amount * amount * (3 - 2 * amount);
    }
  }
  return trail;
}
function basinCamera(world) {
  const zoom = (world.zoom * 1920) / basinBounds.width;
  const [midX, midY] = world.focus;
  return {
    zoom,
    west: Math.max(
      basinBounds.left,
      Math.min(basinBounds.left + basinBounds.width - 1920 / zoom, midX - 960 / zoom),
    ),
    north: Math.max(
      basinBounds.top,
      Math.min(basinBounds.top + basinBounds.height - 1080 / zoom, midY - 540 / zoom),
    ),
  };
}
function loadBasinGround() {
  const image = new Image();
  image.hidden = true;
  image.id = "basinGround";
  image.src = "dist/lock-basin.webp";
  document.body.append(image);
}
function startBasin(world) {
  loadBasinGround();
  resetBasin(world);
}
const basinRoads = new Map();
for (const { id, points } of [...basinDefinitions, basinMill]) {
  const road = route(basinTrail(points));
  basinRoads.set(id, road);
  // Terrain painting also loads this script without the save codec.
  if (typeof landmark === "function") landmark("basin/" + id, road);
}

function resetBasin(world) {
  delete world.holdSince;
  delete world.boardUntil;
  delete world.leaveUntil;
  world.zoom = 1;
  world.focus = basinGate;
  world.tick = 0;
  world.banked = 0;
  world.shots = [];
  world.mill = {
    id: basinMill.id,
    name: basinMill.name,
    road: basinRoads.get(basinMill.id),
    banked: 0,
    stock: 0,
  };
  world.siege = basinSiege();
  world.lost = 0;
  world.sites = basinDefinitions.map(({ id, name, yieldSize, danger, west }) => ({
    id,
    name,
    yieldSize,
    road: basinRoads.get(id),
    stock: yieldSize * 6,
    picked: 0,
    ...(id === "silver" ? { furnaceYard: true } : {}),
    banked: 0,
    danger,
    engine: danger === "reaper" || danger === "sower" ? danger : null,
    guard: danger === "keeper" || danger === "drake" ? danger : null,
    springDrake: id === "opal",
    west,
    hp: danger ? yieldSize + 3 : 0,
    rank: 0,
    lastHit: -100,
    rootUntil: -100,
    fall: -100,
    waiting: true,
    charge: 0,
    hits: 0,
  }));
  for (const member of world.crew) {
    member.site = world.sites[member.index % world.sites.length];
    member.originalLook ??= member.look;
    member.style = "Sword";
    member.pickup = null;
    member.returnLength = null;
    member.recovery = 0;
    member.unloading = false;
    member.push = false;
    member.casualties = member.pendingHunting = 0;
    member.fell = member.lostJewel = null;
    delete member.retreatRule;
    delete member.lastRecovery;
    delete member.lostKit;
    member.millOrder = false;
    member.milled = false;
    member.recall = false;
    member.nextSite = null;
    member.run = member.priorRun = 0;
    member.deckPath = wardRoute(member.index, world.crew.length);
    member.deckAt = member.priorDeck = 0;
    member.state = "out";
    member.delay = member.index * 5;
    member.wounds = member.bundle = member.saved = member.beat = 0;
    member.deliveries = {};
  }
}
function basinLane(member) {
  return ((member.index % 3) - 1) * 9;
}
// A saved pickup spur ends beside its original load. Keep the entire
// roadside yard for that expedition so later claims use the same ground.
const roadsideSilver = [
  [-58, -23],
  [-38, -19],
  [-17, -17],
  [3, -18],
  [-29, -7],
  [-10, -5],
];
function yardPositions(site) {
  return site.name === "Silver" && !site.furnaceYard ? roadsideSilver : harvestYards[site.name];
}
function nextHarvest(world, member) {
  const site = member.site;
  const madder = site.name === "Madder";
  const loads = madder ? basinBeds.Madder : site.name === "Salt" ? saltHeaps : yardPositions(site);
  if (!loads) return null;
  const [left, base] = site.road.points.at(-1);
  const lane = basinLane(member);
  const options = [];
  for (const [index, [offset, level]] of loads.entries()) {
    if (site.picked & (1 << index)) continue;
    if (
      world.crew.some(
        (other) => other.site === site && other.state !== "back" && other.pickup?.index === index,
      )
    )
      continue;
    const facing = madder || offset < 0 ? -1 : 1;
    const end = [left + offset - 8 * facing, base + level + 4 - lane];
    const points = [[left, base]];
    if (site.engine && offset < -40 && site.west)
      points.push([left - 38, base + 16 - lane], [left + offset - 8 * facing, base + 13 - lane]);
    points.push(end);
    const spur = route(points);
    options.push({ index, facing, spur });
  }
  // Clear the near row before walking across it to the back of the bed.
  return options.sort((first, second) => {
    const row = madder ? Math.floor(second.index / 3) - Math.floor(first.index / 3) : 0;
    return row || first.spur.length - second.spur.length;
  })[0];
}
function timeForHarvest(world, member) {
  const pickup = nextHarvest(world, member);
  if (pickup === undefined) return false;
  const travel = member.site.road.length + (pickup?.spur.length ?? 0);
  return world.tick + (travel * 2.18) / basinPace + 45 < basinDeadline;
}
// Spring drakes can follow a runner down the last stretch of the Opal road.
// Give fighters priority until takeoff. Once airborne, finish the same leap.
function inPursuit(site, member) {
  return (
    site.springDrake &&
    member?.site === site &&
    member.state === "back" &&
    member.run > 0 &&
    site.road.length - member.run <= 72
  );
}
function fieldStagger(member) {
  const ticks = 9 - (member.jewel?.opal ? member.jewel.rank : 0);
  if (!member.loot?.length) return ticks;
  return loot.stagger(
    member,
    ticks,
    member.site.engine ? "lightning" : member.site.guard === "veil" ? "cold" : "fire",
  );
}
// The expedition carries equipped rewards. Stored pieces stay aboard.
function loseFieldKit(member) {
  const lost = member.loot ? loot.lose(member, "worn") : {};
  if (member.jewel) {
    const { kind, rank } = member.jewel;
    lost[bankGuards[kind].loot[rank - 1]] = 1;
    if (member.jewels) delete member.jewels[kind];
  }
  member.jewel = null;
  for (const [key, label, empty] of [
    ["inlay", "Glass inlay", 0],
    ["grip", "Ice cleats", false],
    ["harness", "Pack harness", false],
    ["mantle", member.mantle === 2 ? "Silver mantle" : "Tawny mantle", 0],
    ["plume", member.plume === 2 ? "Red heron feather" : "Silver heron feather", 0],
    ["seal", "Abbey seal", null],
    ["rosin", "Boot resin", false],
    ["tusk", member.otterFang ? "Otter fang" : "Winter tusk", false],
  ]) {
    if (!member[key]) continue;
    lost[label] = key === "inlay" ? member.inlay : 1;
    member[key] = empty;
  }
  if (member.collarOnly) member.collarOnly = false;
  if (member.otterFang) member.otterFang = false;
  for (const [key, label] of [
    ["laurel", "Laurel cloak"],
    ["sash", "Silver sash"],
  ]) {
    if (!member[key]?.worn) continue;
    lost[label] = 1;
    delete member[key];
  }
  return lost;
}

function chooseSite(world, member, town) {
  const owner = town?.crew[member.index];
  if (!owner?.plans?.some((p) => p.context === "site")) return;
  const siteFor = (id) => world.sites.find((s) => s.id === id);
  const choice = programs.decide(
    owner,
    "site",
    town.tick,
    { ticks: basinDeadline - world.tick, saved: member.saved, wounds: member.wounds },
    (id) => {
      const site = siteFor(id);
      return !!site?.stock && timeForHarvest(world, { ...member, site });
    },
  );
  if (choice !== "default") member.site = siteFor(choice);
  programs.applied(
    owner,
    "site",
    member.site.stock && timeForHarvest(world, member) ? member.site.id : "home",
  );
}
function stepBasin(world, town) {
  if (world.tick >= basinDeadline) return;
  world.tick++;
  for (const shot of world.shots) {
    if (shot.arrival === world.tick)
      basinHit(shot.site, shot.style, world.tick, shot.damage, shot.hold);
  }
  if (world.shots.length)
    world.shots = world.shots.filter((shot) => world.tick < shot.arrival + 13);
  for (const site of world.sites) {
    if (site.lastShove && world.tick - site.fall >= 13) delete site.lastShove;
    if (!site.hp) continue;
    const group = world.crew.filter((member) => member.site === site && member.state === "fight");
    if (site.springDrake) {
      const committed = site.charge > 0 && site.charge <= 5;
      if (committed && inPursuit(site, site.target)) {
        group.length = 0;
        group.push(site.target);
      } else if (!group.length) {
        for (const runner of world.crew) {
          if (!inPursuit(site, runner)) continue;
          // Break off before takeoff if the runner will clear the bank mid-leap.
          if (site.charge === 6 && site.road.length - runner.run + 5 * basinPace > 72) continue;
          group.push(runner);
        }
      }
    }
    if (!group.length) {
      site.charge = 0;
      site.target = null;
      continue;
    }
    const target =
      site.guard === "keeper"
        ? tactics.keeperTarget(group, site.hits, (member) => basinStyles[member.style].range)
        : group[site.hits % group.length];
    if (site.guard) site.target = target;
    if (!site.charge) site.charge = site.engine ? 28 : 21;
    if (world.tick >= site.rootUntil && --site.charge === 0) {
      site.rush = world.tick;
      site.hits++;
      if (site.guard) site.landing = basinAim(target);
      const style = basinStyles[target.style];
      const cycle = style.cycle - loot.recoveryGain(target);
      const phase = target.beat % cycle;
      target.recovery =
        style.range && phase >= style.release ? Math.min(cycle, phase + fieldStagger(target)) : 0;
      if (target.state === "back") target.returnLength ??= target.run;
      target.wounds++;
      target.state = "hurt";
      if (target.wounds >= 5) {
        target.state = "fallen";
        target.casualties++;
        target.lostJewel ??= target.jewel?.kind ?? null;
        target.lostKit ??= loseFieldKit(target);
        target.push = false;
        target.nextSite = null;
        target.recall = true;
        world.lost += target.bundle;
        target.bundle = 0;
        target.fell = world.tick;
      }
      target.beat = 0;
    }
  }
  // Count before any scout recovers so simultaneous decisions see the same party.
  const party = world.crew.some(
    (m) =>
      m.state === "hurt" &&
      (m.retreatRule || town?.crew[m.index].plans?.some((p) => p.context === "hurt")),
  )
    ? world.crew.filter(
        (m) =>
          (m.state === "fight" || m.state === "hurt") &&
          m.returnLength == null &&
          !m.recall &&
          !m.nextSite,
      )
    : null;
  const turn = world.crew.length > 20 ? orchardRules.ward.traffic(world) : null;
  for (const member of world.crew) {
    const site = member.site;
    member.priorRun = member.run;
    const previousDeck = member.priorDeck;
    member.priorDeck = member.deckAt;
    if (member.state === "fallen") {
      if (world.tick - member.fell >= 80 || world.tick === basinDeadline) {
        member.state = "home";
        member.returnLength = null;
        member.wounds = member.priorRun = member.run = 0;
        member.priorDeck = member.deckAt = member.deckPath.length;
        member.beat = 0;
      }
      continue;
    }
    if (world.tick === basinDeadline) {
      world.lost += member.bundle;
      member.bundle = 0;
      member.state = member.run ? "stranded" : "home";
      if (member.run) member.lostKit ??= loseFieldKit(member);
      continue;
    }
    if (member.delay > 0) {
      if (!--member.delay) member.unloading = false;
      continue;
    }
    member.beat++;
    if (member.state === "home") {
      member.deckAt = wardStep(world, member, previousDeck, turn);
      continue;
    }
    if (member.deckAt > 0) {
      member.deckAt = wardStep(world, member, previousDeck, turn);
      continue;
    }
    if (member.state === "out") {
      const stop = site.road.length - (site.hp ? basinStyles[member.style].range : 0);
      member.run = Math.min(stop, member.run + basinPace * (member.bundle ? 0.85 : 1));
      if (member.run === stop) {
        member.state = site === world.mill ? "mill" : site.hp ? "fight" : "gather";
        member.beat = 0;
      }
    } else if (member.state === "approach") {
      const end = site.road.length + member.pickup.spur.length;
      member.run = Math.min(end, member.run + basinPace);
      if (member.run === end) {
        member.state = "gather";
        member.beat = 0;
      }
    } else if (member.state === "fight") {
      const style = basinStyles[member.style];
      const phase = member.beat % (style.cycle - loot.recoveryGain(member));
      if (site.hp && phase === style.release) {
        const damage = member.loot?.length
          ? loot.strike(member, world.tick, style.damage)
          : style.damage;
        if (!style.flight) basinHit(site, member.style, world.tick, damage);
        else {
          const [left, base] = position(site.road, member.run);
          world.shots.push({
            shooter: member.name,
            damage,
            ...shotGear(member),
            style: member.style,
            site,
            left,
            base: base + basinLane(member),
            arrival: world.tick + style.flight,
          });
        }
      }
      if (!site.hp && (phase === 0 || (style.range && phase < style.release))) {
        member.state = style.range ? "out" : "gather";
        member.beat = 0;
      }
    } else if (member.state === "hurt" && member.beat >= fieldStagger(member)) {
      const allies = party?.filter((other) => other !== member && other.site === site).length ?? 0;
      const retreat = tactics.retreat(
        member,
        world.tick,
        basinDeadline - world.tick,
        allies,
        town?.crew[member.index],
        town?.tick,
      );
      if (retreat && !member.nextSite) member.recall = true;
      member.state = retreat
        ? "back"
        : site.hp
          ? "fight"
          : member.run < site.road.length
            ? "out"
            : "gather";
      member.beat = member.recovery;
    } else if (member.state === "mill") {
      if (member.beat >= millTicks) {
        member.bundle += 4;
        member.milled = true;
        member.state = "back";
      }
    } else if (member.state === "gather" && member.beat >= 26) {
      if (member.pickup) site.picked |= 1 << member.pickup.index;
      member.bundle = Math.min(site.stock, site.yieldSize);
      site.stock -= member.bundle;
      member.state = "back";
    } else if (member.state === "back") {
      member.returnLength ??= member.run;
      if (member.run <= site.road.length) member.pickup = null;
      member.run = Math.max(0, member.run - (member.bundle ? basinPace * 0.85 : basinPace));
      if (member.run === 0) {
        if (
          member.millOrder &&
          site.name === "Barley" &&
          member.bundle &&
          !member.recall &&
          !member.nextSite
        ) {
          member.millOrder = false;
          member.site = world.mill;
          member.priorRun = 0;
          member.state = "out";
          continue;
        }
        world.banked += member.bundle;
        member.returnLength = null;
        const origin =
          site === world.mill ? world.sites.find((item) => item.name === "Barley") : site;
        const depot = member.milled ? world.mill : origin;
        if (member.bundle) {
          depot.firstDelivery ??= world.tick;
          const cargo = depot === world.mill ? "Flour" : depot.name;
          // Older saves recorded a total without the names of the goods.
          member.deliveries ??= member.saved ? { "Earlier cargo": member.saved } : {};
          member.deliveries[cargo] = (member.deliveries[cargo] ?? 0) + member.bundle;
        }
        depot.banked += member.bundle;
        member.unloading = member.bundle > 0;
        member.saved += member.bundle;
        if (member.push && member.wounds === 4 && member.bundle)
          member.pendingHunting += orchardRules.progression.riskXP;
        member.push = false;
        if (origin.name === "Madder" && member.bundle && !member.madderEarned) {
          member.madderEarned = true;
          world.rememberCloth?.(member);
        }
        member.milled = false;
        member.millOrder = false;
        member.bundle = 0;
        member.site = member.nextSite ?? origin;
        if (!member.recall && !member.nextSite) chooseSite(world, member, town);
        member.wounds = 0;
        member.nextSite = null;
        member.state =
          !member.recall && member.site.stock && timeForHarvest(world, member) ? "out" : "home";
        member.delay = 14;
      }
    }
    if (member.state === "gather" && !member.pickup) {
      const pickup = nextHarvest(world, member);
      if (pickup !== null) {
        member.pickup = pickup ?? null;
        member.state = pickup ? "approach" : "back";
      }
    }
  }
  stepSiege(world);
}
function canPush(member) {
  return !!member?.site.hp && member.wounds < 4 && ["out", "fight", "hurt"].includes(member.state);
}
function basinOrder(member, site) {
  if (member.state === "fallen") return;
  if (site === member.site && !member.recall && member.state !== "home" && !member.nextSite) return;
  // An order for the next trip must not erase a risk already taken.
  if (!member.bundle) member.push = false;
  if (!member.run && !member.bundle) member.unloading = false;
  member.recall = !site;
  member.nextSite = site;
  member.millOrder = false;
  if (member.run > 0 || member.bundle) member.state = "back";
  else if (site) {
    member.site = site;
    member.nextSite = null;
    member.state = "out";
    member.delay = 0;
  } else {
    member.state = "home";
    member.delay = 0;
  }
}
function wearMadder(member, wear) {
  member.look = wear
    ? { ...member.originalLook, dye: "madder", floweringHem: true }
    : member.originalLook;
}
let showingSites = false;
function bindBasin(world, voyage = false) {
  const starts = new URLSearchParams(voyage ? "" : location.search);
  const remember = starts.size === 1 && starts.has("basin");
  const preference = (member) => `idlin.basin.style.v1:${member.name}`;
  if (remember) {
    const clothKey = (member) => `idlin.basin.madder.v1:${member.name}`;
    world.rememberCloth = (member) => {
      try {
        localStorage.setItem(clothKey(member), member.look.floweringHem ? "worn" : "earned");
      } catch {
        world.sessionOnly = true;
      }
    };
    try {
      for (const member of world.crew) {
        const prior = localStorage.getItem(preference(member));
        if (prior && Object.hasOwn(basinStyles, prior)) member.style = prior;
        const cloth = localStorage.getItem(clothKey(member));
        if (cloth === "earned" || cloth === "worn") {
          member.madderEarned = true;
          wearMadder(member, cloth === "worn");
        }
      }
    } catch {
      world.sessionOnly = true;
    }
  }
  if (starts.has("post")) {
    world.crew[12].site = world.sites.find((site) => site.name === "Lead");
    while (world.tick < basinDeadline && !postTraffic(world).every(Boolean)) stepBasin(world);
    world.focus = [2670, 440];
    world.zoom = 4;
  } else if (starts.has("quarry")) {
    const site = world.sites.find((entry) => entry.name === "Quartz");
    const archer = world.crew[14];
    archer.style = "Bow";
    archer.site = site;
    while (world.tick < basinDeadline && archer.state !== "fight") stepBasin(world);
    world.focus = site.road.points.at(-1);
    world.zoom = 4;
  } else if (starts.has("glassworks")) {
    const site = world.sites.find((entry) => entry.name === "River glass");
    const archer = world.crew[11];
    archer.style = "Bow";
    archer.site = site;
    while (world.tick < basinDeadline && archer.state !== "fight") stepBasin(world);
    world.focus = site.road.points.at(-1);
    world.zoom = 4;
  } else if (starts.has("salt")) {
    const carrier = world.crew.find((member) => member.site.name === "Salt");
    while (world.tick < basinDeadline && carrier.state !== "approach") stepBasin(world);
    world.focus = [1580, 435];
    world.zoom = 4;
  } else if (starts.has("barley")) {
    const carrier = world.crew.find((member) => member.site.name === "Barley");
    while (world.tick < basinDeadline && carrier.state !== "gather") stepBasin(world);
    world.focus = [0, 1660];
    world.zoom = 4;
  } else if (starts.has("fold")) {
    const carrier = world.crew.find((member) => member.site.name === "Wool");
    while (world.tick < basinDeadline && carrier.run < carrier.site.road.length - 49)
      stepBasin(world);
    world.focus = carrier.site.road.points.at(-1);
    world.zoom = 4;
  } else if (starts.has("mill")) {
    const carrier = world.crew.find((member) => member.site.name === "Barley");
    carrier.millOrder = true;
    while (world.tick < basinDeadline && carrier.site !== world.mill) stepBasin(world);
    while (world.tick < basinDeadline && carrier.run < world.mill.road.length - 84)
      stepBasin(world);
    world.focus = [1192, 265];
    world.zoom = 4;
  } else if (["sortie", "foundry", "slate", "spring"].some((name) => starts.has(name))) {
    const [resource, focus, styles] = starts.has("spring")
      ? ["Opal", [956, 1690], ["Bow", "Briar", "Sword"]]
      : starts.has("slate")
        ? ["Slate", [-1300, 665], ["Bow", "Briar", "Sword"]]
        : starts.has("foundry")
          ? ["Lead", [3360, 704], ["Musket", "Bow", "Sword"]]
          : ["Copper", [1710, 558], ["Musket", "Bow", "Briar"]];
    const site = world.sites.find((site) => site.name === resource);
    const party = [world.crew[3], world.crew[2], world.crew[1]];
    for (const member of world.crew) if (member.site === site) basinOrder(member, null);
    for (const [index, member] of party.entries()) {
      member.style = styles[index];
      member.site = site;
    }
    while (world.tick < basinDeadline && party[0].state !== "fight") stepBasin(world);
    world.focus = focus;
    world.zoom = 4;
  }
  get("place").textContent = "Alder Basin";
  get("subject").textContent = "Space · pause";
  showingSites = false;
  function toggleSites() {
    if (!orders.hidden) toggleOrders(true);
    showingSites = !showingSites;
    portraitButton.setAttribute("aria-expanded", String(showingSites));
    draw();
  }
  portraitButton.onclick = toggleSites;
  portraitButton.title = "Resource sites (O)";
  portraitButton.setAttribute("aria-label", "Resource sites");
  portraitButton.removeAttribute("aria-controls");
  function pointer(event) {
    const bounds = canvas.getBoundingClientRect();
    const { zoom, west, north } = basinCamera(world);
    return [
      west + (1920 * (event.clientX - bounds.left)) / bounds.width / zoom,
      north + (1080 * (event.clientY - bounds.top)) / bounds.height / zoom,
    ];
  }
  canvas.onwheel = (event) => {
    event.preventDefault();
    const point = pointer(event);
    const next = Math.min(4, Math.max(1, world.zoom * (event.deltaY < 0 ? 2 : 0.5)));
    if (world.zoom === 1) world.focus = point;
    world.zoom = next;
    draw();
  };
  canvas.onclick = (event) => {
    const point = pointer(event);
    const hit = visible.find(
      (unit) => distance(point, [unit.left, unit.base - 15]) < Math.max(18, 36 / world.zoom),
    );
    const site = world.sites.find((site) => distance(point, site.road.points.at(-1)) < 102);
    showingSites = false;
    if (hit) selected = hit.member;
    else if (!stream && site && selected && world.tick < basinDeadline) {
      basinOrder(selected, site);
      if (voyage) checkpoint();
    } else selected = null;
    draw();
  };
  window.onkeydown = (event) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = nextSeatKey(event);
    if (key === "i" && selected) {
      showingSites = false;
      toggleOrders(true);
      draw();
      return;
    }
    if (key === "escape" && !orders.hidden) {
      toggleOrders(true);
      draw();
      return;
    }
    if (key === "o" && selected) return toggleSites();
    if (key === "escape" && showingSites) return toggleSites();
    if (key === "s") toggleBasinSound(world.tick);
    if (stream && key !== "f" && key !== "escape") return;
    if (key === "d" && canPush(selected)) selected.push = !selected.push;
    if (key === "m" && canMill(world, selected)) selected.millOrder = !selected.millOrder;
    if (key === " " && world.tick < basinDeadline) {
      event.preventDefault();
      playing = !playing;
      last = 0;
      cancelAnimationFrame(request);
      if (playing) request = requestAnimationFrame(frame);
    }
    if (key === "escape") {
      selected = null;
      world.zoom = 1;
    }
    if (key === "f") {
      selected = world.crew[selected ? (selected.index + 1) % world.crew.length : 0];
      const unit = visible.find((unit) => unit.member === selected);
      world.focus = [unit.left, unit.base];
    }
    if (key === "h" && selected && world.tick < basinDeadline) basinOrder(selected, null);
    if (
      key === "y" &&
      selected?.state !== "fallen" &&
      selected?.madderEarned &&
      world.tick < basinDeadline
    ) {
      wearMadder(selected, !selected.look.floweringHem);
      world.rememberCloth?.(selected);
    }
    const style = Object.keys(basinStyles)[Number(key) - 1];
    if (style && selected && world.tick < basinDeadline && canEquip(selected)) {
      selected.style = style;
      if (remember) {
        try {
          localStorage.setItem(preference(selected), style);
        } catch {
          world.sessionOnly = true;
        }
      }
    }
    if (voyage && key === "q") orderWheel(town);
    if (key === "b" && lensAvailable(world)) world.siege.lens = !world.siege.lens;
    if (voyage) checkpoint();
    draw();
  };
}
const millTicks = 36;
function canMill(world, member) {
  return (
    member?.site.name === "Barley" &&
    !member.nextSite &&
    !member.recall &&
    member.state !== "home" &&
    world.tick < basinDeadline &&
    !world.crew.some((other) => other !== member && (other.millOrder || other.site === world.mill))
  );
}
function fleeingDrake(member) {
  const site = member.site;
  return site.hp && inPursuit(site, member) && (!site.target || site.target === member);
}

// The last recovery can belong to a previous trip. Only explain a
// wounded return while that trip is still under way.
function retreatReason(member, world) {
  if (
    member.state !== "back" ||
    member.bundle ||
    member.nextSite ||
    !member.wounds ||
    !member.recall
  )
    return;
  const last = member.lastRecovery;
  if (!world || last?.action !== "return" || last.hp !== 5 - member.wounds) return;
  // An empty-handed scout walks one pace per tick after the decision.
  // A previous trip can end at the same HP but has an earlier decision tick.
  const walked = member.returnLength == null ? 0 : (member.returnLength - member.run) / basinPace;
  if (world.tick - last.tick === Math.round(walked)) return last.reason;
}

function fieldActivity(member, world) {
  const site = member.site;
  const resource = site.name.toLowerCase();
  const opponent = site.springDrake
    ? "Spring drake"
    : site.engine
      ? fieldEngines[site.engine]?.name
      : bankGuards[site.guard]?.name;
  switch (member.state) {
    case "out":
      if (member.unloading) return "Unloading";
      if (world.crew.length > 20 && member.deckAt) {
        if (member.deckAt > member.priorDeck) return "Boarding";
        if (member.deckAt === member.priorDeck) return "Waiting for the stairs";
      }
      if (member.deckAt) return "Going ashore";
      return site === world.mill ? "Taking barley to the mill" : "Going for " + resource;
    case "mill":
      return "Milling barley";
    case "approach":
    case "gather":
      return "Gathering " + resource;
    case "fight":
      return opponent ? "Facing the " + opponent.toLowerCase() : "Fighting";
    case "hurt":
      return "Wounded";
    case "fallen":
      return "Killed by the " + (opponent ?? "guard").toLowerCase();
    case "back":
      if (fleeingDrake(member)) return "Fleeing the spring drake";
      if (member.millOrder && member.bundle) return "To the mill via the quay";
      if (member.bundle) return "Delivering " + basinCargo(member).toLowerCase();
      if (member.nextSite) return "Changing routes";
      switch (retreatReason(member, world)) {
        case "rule":
          return "Retreating by rule";
        case "fault":
          return "Retreat rule failed";
      }
      if (member.wounds >= 4) return "Retreating wounded";
      return member.recall ? "Recalled" : "Site exhausted";
    case "home":
      if (member.deckAt < member.deckPath.length && world.tick < basinDeadline) {
        if (world.crew.length > 20 && member.deckAt < member.priorDeck) return "Going ashore";
        if (member.delay) return member.unloading ? "Unloading" : "At the quay";
        return member.deckAt === member.priorDeck && (member.deckAt > 0 || world.crew.length > 20)
          ? "Waiting for the stairs"
          : "Boarding";
      }
      return tendingWard(member, world.tick) ? "Charging the shield" : "Aboard";
    case "stranded":
      return "Left behind";
  }
}

function fieldDelivery(member, world) {
  const details = [];
  if (member.bundle) details.push(member.bundle + " carried");
  if (!member.bundle && member.state === "back" && member.wounds >= 4) details.push("4 wounds");
  if (member.nextSite) details.push("Next: " + member.nextSite.name.toLowerCase());
  else if (member.state === "out" && member.unloading)
    details.push("Next: " + member.site.name.toLowerCase());
  else if (member.state === "fight") details.push(member.site.name);
  switch (retreatReason(member, world)) {
    case "rule":
      details.push("Retreat rule");
      break;
    case "fault":
      details.push("Safety fallback");
      break;
    case "wounded":
      details.push("Safety limit");
      break;
  }
  details.push(member.saved + " banked");
  if (member.lostKit && Object.keys(member.lostKit).length) details.push("Gear lost");
  if (member.pendingHunting) details.push("+" + member.pendingHunting + " Hunting XP pending");
  return details.join(" · ");
}

function basinCargo(member) {
  if (!member.bundle) return "";
  if (member.site.name === "Watermill") return member.milled ? "Flour" : "Barley";
  return member.site.name;
}
function canEquip(member) {
  if (member.state === "fallen") return false;
  return (
    !member.run ||
    (member.state === "out" && member.site.road.length - member.run > basinStyles.Musket.range)
  );
}
function pierWake(clock) {
  pen.save();
  pen.lineWidth = 0.9;
  pen.strokeStyle = "#e5efd9";
  for (const { left, base, width, bays } of basinCrossings) {
    for (let pier = 1; pier < bays; pier++) {
      const center = left + (width * pier) / bays;
      for (let crest = 0; crest < 4; crest++) {
        const phase = (clock / 24 + pier * 0.37 + crest / 4) % 1;
        const level = base + 45 + phase * 16;
        const spread = 4 + phase * 9;
        pen.globalAlpha = 0.48 * Math.sin(phase * Math.PI);
        pen.beginPath();
        pen.moveTo(center - spread, level);
        pen.quadraticCurveTo(center - 2, level + 4, center + spread, level - 1);
        pen.stroke();
      }
    }
  }
  pen.restore();
}
const barleyStooks = [
  [95, -44, -0.19],
  [68, -34, 0.15],
  [85, -24, 0.04],
  [46, -14, -0.14],
  [61, -5, 0.19],
  [15, -12, 0.12],
];
let stookSheet;
function paintStooks() {
  const sheet = new OffscreenCanvas(96 * barleyStooks.length, 96);
  const ink = sheet.getContext("2d");
  ink.scale(2, 2);
  for (const [index, [, , lean]] of barleyStooks.entries()) {
    ink.save();
    ink.translate(48 * index + 18, 39);
    ink.fillStyle = "#18211e60";
    for (let shade = 0; shade < 3; shade++) {
      ink.beginPath();
      ink.ellipse(6 - shade * 2, 0, 17 - shade * 4, 4 - shade * 0.7, 0.06, 0, Math.PI * 2);
      ink.fill();
    }
    ink.rotate(lean);
    const tie = -14 - (index % 4);
    for (let straw = 0; straw < 54; straw++) {
      const spread = Math.sin(straw * 14 + index);
      const foot = spread * (9 + (index % 3)) + Math.cos(straw) * 2;
      const tip = spread * 6 + Math.sin(straw * 3) * 2;
      const height = tie - 9 - Math.cos(straw * 7) * 3;
      ink.beginPath();
      ink.moveTo(foot, Math.sin(straw) * 2);
      ink.quadraticCurveTo(spread * 3, -10, spread * 3, tie);
      ink.lineTo(tip, height);
      ink.strokeStyle = ["#4c3021", "#825028", "#b98643", "#e1b568", "#f6d898"][
        Math.floor(2.48 - spread * 1.37 + Math.sin(straw) * 0.98)
      ];
      ink.lineWidth = straw < 30 ? 1.8 : 0.67;
      ink.stroke();
      ink.beginPath();
      ink.ellipse(tip, height, 0.68, 2.6, spread * 0.52, 0, Math.PI * 2);
      ink.fillStyle = straw % 4 ? ink.strokeStyle : "#d6a555";
      ink.fill();
    }
    for (const [delta, colour, width] of [
      [0, "#493022", 3],
      [-0.8, "#bd9660", 0.85],
    ]) {
      ink.strokeStyle = colour;
      ink.lineWidth = width;
      ink.beginPath();
      ink.moveTo(-5, tie + delta);
      ink.quadraticCurveTo(-1, tie + delta + 2, 5, tie + delta);
      ink.stroke();
    }
    ink.restore();
  }
  return sheet;
}
const sortieCycles = new WeakMap();
function sortieCycle(cycle, style) {
  const count = basinStyles[style].cycle * 3;
  if (count <= cycle.length) return cycle;
  if (!sortieCycles.has(cycle)) sortieCycles.set(cycle, new Map());
  const variants = sortieCycles.get(cycle);
  if (!variants.has(count))
    variants.set(
      count,
      Array.from({ length: count }, (_, index) =>
        cycle[Math.floor((index * cycle.length) / count)].slice(),
      ),
    );
  return variants.get(count);
}
// At valley scale an idle guardian is only a few pixels across. Cache
// the breathing poses alone. Keep every combat and close-up pose live.
const restingGuards = new Map();
function basinGuard(site, offset, clock, aim, wide) {
  if (
    !wide ||
    site.spent ||
    site.rank ||
    site.charge ||
    aim ||
    clock - site.lastHit < 6 ||
    clock - (site.rush ?? -100) < 11 ||
    clock - site.fall < 13
  )
    return drawGuard(pen, site, offset, 0, clock, aim);
  const rate = site.guard === "keeper" ? 0.21 : 0.23;
  const breath = Math.round(6 * Math.sin(clock * rate));
  const key = [site.guard, site.west, site.springDrake, breath].join(":");
  if (!restingGuards.has(key)) {
    const drawing = new OffscreenCanvas(128, 112);
    const ink = drawing.getContext("2d");
    ink.translate(64, 80);
    ink.scale(0.5, 0.5);
    drawGuard(ink, site, 0, 0, Math.asin(breath / 6) / rate);
    restingGuards.set(key, drawing.transferToImageBitmap());
  }
  pen.drawImage(restingGuards.get(key), offset - 128, -160, 256, 224);
}
function prepareValley() {
  const preview = { crew: town.crew.map(({ index, name }) => ({ index, name })) };
  resetBasin(preview);
  pen.save();
  drawBasin(preview, 0, true);
  pen.restore();
}
// The pin hangs from its bottom centre. Stay above the canopy by trying
// both sides of the finder before dropping below the corner readouts.
function basinPin(x, y) {
  const frame = canvas.getBoundingClientRect();
  if (!frame.width) return [x, y];
  const scale = frame.width / 1920;
  const { width, height } = get("pin").getBoundingClientRect();
  const half = width / 2;
  const gap = 12;
  const min = frame.left + half + gap,
    max = frame.right - half - gap;
  const centre = Math.max(min, Math.min(max, frame.left + x * scale));
  const ceiling = Math.max(frame.top, canvas.parentElement.getBoundingClientRect().top);
  const bottom = Math.max(ceiling + gap + height, frame.top + y * scale);
  const boxes = [get("finder"), document.querySelector(".where"), document.querySelector(".party")]
    .map((el) => el.getBoundingClientRect())
    .filter((box) => box.width && box.height);
  const rows = [
    bottom,
    ...boxes
      .map((box) => box.bottom + gap + height)
      .filter((level) => level > bottom)
      .sort((a, b) => a - b),
  ];
  for (const level of rows) {
    const obstacles = boxes.filter(
      (box) => level + gap > box.top && level < box.bottom + gap + height,
    );
    const positions = [
      centre,
      ...obstacles.flatMap((box) => [box.left - gap - half, box.right + gap + half]),
    ];
    const clear = positions
      .sort((a, b) => Math.abs(a - centre) - Math.abs(b - centre))
      .find(
        (at) =>
          at >= min &&
          at <= max &&
          obstacles.every((box) => at <= box.left - gap - half || at >= box.right + gap + half),
      );
    if (clear !== undefined) return [(clear - frame.left) / scale, (level - frame.top) / scale];
  }
  return [x, y];
}
function drawBasin(world, fraction, preparing = false) {
  const clock = world.tick + fraction;
  const { west, north, zoom } = basinCamera(world);
  pen.setTransform(canvas.width / 1920, 0, 0, canvas.width / 1920, 0, 0);
  pen.scale(zoom, zoom);
  pen.translate(-west, -north);
  pen.drawImage(
    get("basinGround"),
    basinBounds.left,
    basinBounds.top,
    basinBounds.width,
    basinBounds.height,
  );
  pierWake(clock);
  drawPostLights(world);
  drawPitchLookout(world, clock);
  const miller = world.crew.find((member) => member.state === "mill");
  drawHeadrace(pen, clock, miller ? (miller.beat + fraction) / millTicks : null);
  drawBridgeLights(
    pen,
    basinCrossings.find((bridge) => bridge.ford === northFord),
  );
  undercarriage ??= paintUndercarriage();
  pen.save();
  pen.translate(...basinGate);
  pen.scale(basinScale, basinScale);
  pen.translate(-847, -526);
  pen.drawImage(undercarriage, 0, 360);
  pen.drawImage(cityArt, 0, 0, 1040, 560);
  pen.drawImage(railArt, 1594, 438, 486, 540, 797, 219, 243, 270);
  drawGangway(1, pen, line, ellipse);
  pen.restore();
  wardMachinery(world, fraction);
  for (const site of world.sites) {
    const [left, base] = site.road.points.at(-1);
    drawBed(pen, site, left, base);
    if (
      left + 368 >= west &&
      left - 392 <= west + 1920 / zoom &&
      base + 128 >= north &&
      base - (site.name === "Lead" ? 320 : 257) <= north + 1080 / zoom
    ) {
      if (site.name === "Barley") drawSouthGreen(pen, left, base, clock);
      drawRiverLoads(pen, site, left, base, clock);
      drawHarvest(pen, site, left, base, clock);
      if (site.name === "Flax") drawLinen(pen, left, base, clock);
      if (site.name === "Madder") drawDyehouse(pen, left, base, clock);
      if (site.name === "Wool") drawFold(pen, site, left, base, clock);
    }
    if (site.name === "Barley") {
      stookSheet ??= paintStooks();
      for (
        let index = 0;
        index < barleyStooks.length && index * site.yieldSize < site.stock;
        index++
      ) {
        const [offset, level] = barleyStooks[index];
        pen.drawImage(
          stookSheet,
          index * 96,
          0,
          96,
          96,
          left + offset - 12,
          base + level - 26,
          32,
          32,
        );
      }
    }
    if (
      site.danger &&
      left + 250 >= west &&
      left - 250 <= west + 1920 / zoom &&
      base + 160 >= north &&
      base - 260 <= north + 1080 / zoom
    ) {
      pen.save();
      pen.translate(left, base);
      pen.scale(0.55, 0.55);
      if (site.engine) {
        if (site.west) pen.scale(-1, 1);
        drawEngine(pen, site, -12, 0, clock, 0);
      } else if (site.guard) {
        const aim = site.target ? basinAim(site.target) : null;
        const offset = site.guard === "keeper" ? 45 : site.west ? -62 : 62;
        basinGuard(site, offset, clock, aim, world.zoom === 1);
      }
      pen.restore();
    }
    if (selected && showingSites) {
      const x = (left - west) * zoom;
      const y = (base - north - (site.engine ? 104 : 53)) * zoom;
      if (x < 0 || x > 1920 || y < 0 || y > 1080) continue;
      pen.save();
      pen.fillStyle = site.stock ? "#fff4d9" : "#b4c1b2";
      pen.font = "18px Georgia";
      pen.textAlign = "center";
      pen.shadowColor = "#0e191f";
      pen.shadowBlur = 4;
      const text = `${site.name} · ${site.stock}`;
      const margin = pen.measureText(text).width / 2 + 16;
      const labelX = Math.max(margin, Math.min(1920 - margin, x));
      const top = labelX - margin < 320 || labelX + margin > 1600 ? 130 : 42;
      const bottom = labelX + margin > 1490 ? 942 : labelX - margin < 730 ? 990 : 1060;
      const labelY = Math.max(top, Math.min(bottom, y));
      pen.translate(west + labelX / zoom, north + labelY / zoom);
      pen.scale(1 / zoom, 1 / zoom);
      pen.strokeStyle = "#122328b8";
      pen.lineWidth = 3;
      pen.strokeText(text, 0, -9);
      pen.fillText(text, 0, -9);
      pen.restore();
    }
  }
  if (preparing) return;
  for (const shot of world.shots) drawBasinShot(pen, shot, clock);
  const queue = orchardRules.ward.waiting(world.crew, fraction, deckPace);
  visible = world.crew
    .map((member) => {
      const waiting = queue.get(member.index);
      if (waiting)
        return {
          member,
          aboard: true,
          left: basinGate[0] + waiting.x,
          base: basinGate[1] + waiting.y,
          travel: 0,
          dx: waiting.dx,
          dy: waiting.dy,
          waiting,
        };
      const aboard = member.deckAt > 0 || member.priorDeck > 0;
      const path = aboard ? member.deckPath : member.site.road;
      const travel = aboard
        ? member.priorDeck + (member.deckAt - member.priorDeck) * fraction
        : member.priorRun + (member.run - member.priorRun) * fraction;
      const onSpur = member.pickup && travel > path.length;
      const segment = onSpur ? member.pickup.spur : path;
      const along = onSpur ? travel - path.length : travel;
      const [left, base] = position(segment, along);
      const start = Math.min(along, segment.length - 1);
      const [from, grade] = start === along ? [left, base] : position(segment, start);
      const [next, level] = position(segment, start + 1);
      const offset =
        aboard || member.site === world.mill ? 0 : basinLane(member) * Math.min(1, travel / 35);
      return {
        member,
        aboard,
        left,
        base: base + offset,
        travel,
        dx: next - from,
        dy: level - grade,
      };
    })
    .sort((first, second) => first.base - second.base);
  for (const { member, left, base, aboard, travel, dx, dy, waiting } of visible) {
    const state = member.state,
      back = aboard ? member.deckAt < member.priorDeck : state === "back",
      walking = waiting
        ? !!(dx || dy)
        : aboard
          ? member.deckAt !== member.priorDeck
          : (state === "out" || state === "approach" || back) && !member.delay;
    // The final stair step still interpolates after the simulation reaches the winch.
    const winding = !walking && tendingWard(member, world.tick);
    const fallen = state === "fallen";
    const mode = fallen
      ? 13
      : winding
        ? 9
        : walking
          ? member.bundle
            ? 6
            : !aboard && member.site.hp
              ? 0
              : 3
          : state === "fight"
            ? 1
            : state === "hurt"
              ? 10
              : state === "mill"
                ? 9
                : state === "gather"
                  ? 7
                  : 4;
    const direction = walking && Math.abs(dy) > 0.43 ? Math.sign(dy) * (back ? -1 : 1) : 0;
    const poses =
      atlas.frames[member.look.face][(fallen ? 10 : mode) + atlas.modes * (direction + 1)];
    const cycle = mode === 1 ? sortieCycle(poses, member.style) : poses;
    const beat = fallen
      ? Math.min(0.999, (clock - member.fell) / 13)
      : winding
        ? (wardStroke(member, world.tick) + fraction) / wardCycle
        : walking
          ? waiting
            ? (1 - (waiting.phase % 1)) % 1
            : basinStride(member, aboard, travel, back)
          : state === "fight"
            ? attackPhase(member, basinStyles[member.style], member.beat + fraction)
            : state === "hurt"
              ? (member.beat + fraction) / fieldStagger(member)
              : state === "mill"
                ? (member.beat + fraction) / millTicks
                : state === "gather"
                  ? (member.beat + fraction) / 26
                  : 0;
    const pose = cycle[Math.floor((beat % 1) * cycle.length)];
    pen.save();
    pen.translate(left, base);
    if (selected === member) ellipse(0, 0, 7, 2, "#ffdd9377");
    if (fallen) pen.globalAlpha *= 1 - smoothUnit((clock - member.fell - 73) / 7);
    const ranged =
      member.style !== "Sword" && (mode === 0 || state === "fight" || state === "hurt" || fallen);
    if (
      walking
        ? back
          ? dx > 0
          : dx < 0
        : ranged
          ? left > basinTarget(member.site)[0]
          : state === "gather" && member.pickup
            ? member.pickup.facing < 0
            : (fallen || state === "hurt") && member.returnLength != null
              ? dx > 0
              : (member.site.west || member.site.name === "Wool") && state !== "home"
    )
      pen.scale(-1, 1);
    const size = basinScale;
    const cargo = state === "mill" ? "" : basinCargo(member);
    const style = fallen || member.style === "Sword" ? "" : member.style;
    if (cargo || !paintedWalk(pen, member, mode, direction, style, beat, size)) {
      contactShade(pen, pose, size);
      pen.scale(size, size);
      dressedPose(member, pose, mode, cycle, cargo, style);
    }
    pen.restore();
  }
  pen.save();
  pen.translate(...basinGate);
  pen.scale(basinScale, basinScale);
  pen.drawImage(railArt, 144, 438, 1450, 540, 72 - 847, 219 - 526, 725, 270);
  pen.restore();
  drawSiege(world, clock);
  drawWarnings(world, true, zoom);
  const show = (id, text) => {
    if (get(id).textContent !== text) get(id).textContent = text;
  };
  if (!orders.hidden) refreshOrders();
  const atRisk = world.crew.reduce((sum, member) => sum + member.bundle, 0);
  show(
    "miles",
    world.tick === basinDeadline
      ? "EXPEDITION ENDED"
      : `DEPARTURE IN ${Math.ceil((basinDeadline - world.tick) / 10)} S`,
  );
  const { charge, spoiled, workers, capacity, lens, spent } = world.siege;
  const wheel = world.siege.reserve;
  show(
    "tank",
    wardStock(world) + " banked" + (wheel != null ? " · Reserve " + wheel + "/" + wheelSlots : ""),
  );
  show(
    "cost",
    world.tick === basinDeadline
      ? `${world.lost} left behind · ${spoiled} spoiled${spent ? ` · ${spent} spent` : ""}`
      : `${atRisk} in transit${spoiled ? ` · ${spoiled} spoiled` : ""}${spent ? ` · ${spent} spent` : ""}`,
  );
  show(
    "subject",
    world.tick === basinDeadline
      ? "Alder Basin"
      : showWardCharge(world)
        ? `Shield ${charge}/${capacity} · ${workers} tending`
        : stream
          ? "Alder Basin"
          : (lens || world.tick >= wardStart - 200) && lensAvailable(world)
            ? lens
              ? "B · Cancel shield upgrade"
              : "B · +4 shield capacity for 1 amber, 2 silver"
            : voyageMode && wheelAvailable(town)
              ? world.siege.ordered
                ? "Q · Cancel flywheel"
                : "Q · Flywheel · 6 tin, 5 quartz, 4 bog oak"
              : playing
                ? "Space · pause"
                : "Space · play",
  );
  const clothHint = selected?.madderEarned
    ? selected.look.floweringHem
      ? " · Y Original colours"
      : " · Y Wear madder"
    : "";
  show(
    "job",
    world.tick === basinDeadline
      ? voyageMode
        ? "Returning to the High Road"
        : "Reload to start again"
      : !orders.hidden
        ? "I  Close inventory   ·   O  Sites"
        : stream && selected
          ? showingSites
            ? "Esc · close sites"
            : "I  Inventory   ·   O  Sites   ·   Wheel  Zoom"
          : selected
            ? showingSites
              ? selected.state === "fallen"
                ? "Esc · close sites"
                : "Click a resource to assign · Esc to close"
              : selected.state === "fallen"
                ? "Recovering"
                : canPush(selected) && selected.wounds >= 2
                  ? selected.push
                    ? "D · Retreat at four wounds"
                    : "D · Risk death for +" + orchardRules.progression.riskXP + " Hunting XP"
                  : (canMill(world, selected)
                      ? selected.millOrder
                        ? "M · Bank barley instead"
                        : "M · Mill 8 barley into 12 flour"
                      : canEquip(selected)
                        ? "1 Sword · 2 Musket · 3 Bow · 4 Briar"
                        : "H · recall") +
                    " · I Inventory · O Sites" +
                    clothHint
            : "F  Follow   ·   Wheel  Zoom",
  );
  get("follow").hidden = get("pin").hidden = !selected;
  portraitButton.setAttribute("aria-expanded", String(showingSites));
  get("haul").hidden = false;
  if (selected) {
    const unit = visible.find((unit) => unit.member === selected);
    const anchor = unit.base - 39;
    const nearCity = smoothUnit((canopy.width + 260 - Math.abs(unit.left - canopy.left)) / 175);
    const lift =
      nearCity *
      Math.max(0, anchor - (canopy.base - canopy.rise - 44)) *
      smoothUnit((canopy.base + 310 - anchor) / 190);
    const label = Math.max(north + 52 / zoom, anchor - lift);
    get("follow").style.setProperty(
      "--route",
      `${Math.min(100, (100 * selected.run) / selected.site.road.length)}%`,
    );
    show(
      "name",
      `${citizenLabel(selected.name)} · ${selected.style}${loot.weaponLook(selected) ? " · " + loot.weaponLook(selected).name : ""}${world.sessionOnly ? " · Session only" : ""}`,
    );
    const [x, y] = basinPin((unit.left - west) * zoom, (label - north) * zoom);
    const left = west + x / zoom,
      top = north + y / zoom;
    if (Math.hypot(unit.left - left, anchor - top) > 16 / zoom) {
      line(left, top + 6 / zoom, unit.left, anchor, "#172024a8", 2.6 / zoom);
      line(left, top + 6 / zoom, unit.left, anchor, "#f1da9ece", 1 / zoom);
    }
    const pin = get("pin");
    const placement = "translate(-50%,-100%) translate(" + x / 19.2 + "cqw," + y / 19.2 + "cqw)";
    if (pin.dataset.position !== placement) {
      pin.dataset.position = placement;
      pin.style.transform = placement;
    }
    showLikeness(selected);
    show("activity", fieldActivity(selected, world));
    if (selected.state === "fallen") {
      show(
        "haul",
        `Return in ${Math.ceil((80 - world.tick + selected.fell) / 10)} s${selected.lostKit && Object.keys(selected.lostKit).length ? " · Gear lost" : ""}`,
      );
    } else if (fleeingDrake(selected)) {
      show("haul", selected.wounds === 4 ? "4 wounds · Next hit fatal" : "Within leaping distance");
    } else if (selected.retreatRule && ["fight", "hurt"].includes(selected.state)) {
      const wounds = selected.wounds;
      const count = wounds ? wounds + (wounds === 1 ? " wound · " : " wounds · ") : "";
      const fatal = selected.push || (selected.site.springDrake && selected.style === "Sword");
      const limit = selected.push ? "5th hit fatal" : "4-hit limit";
      show(
        "haul",
        count +
          (wounds === 4 ? (fatal ? "Next hit fatal" : "Safety limit") : "Retreat rule · " + limit),
      );
    } else if (
      selected.site.springDrake &&
      selected.style === "Sword" &&
      selected.wounds >= 2 &&
      !selected.push &&
      ["fight", "hurt"].includes(selected.state)
    ) {
      show(
        "haul",
        selected.wounds === 4
          ? "4 wounds · Next hit fatal"
          : selected.wounds + " wounds · H to retreat early",
      );
    } else if (selected.wounds && ["fight", "hurt"].includes(selected.state)) {
      show(
        "haul",
        `${selected.wounds} wound${selected.wounds === 1 ? "" : "s"} · ${selected.push ? "Death on fifth hit" : "Retreat on fourth hit"}`,
      );
    } else show("haul", fieldDelivery(selected, world));
  }
  broadcastCrew?.(world, { west, north, zoom });
}
