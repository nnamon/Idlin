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
const { basinDeadline } = orchardRules.basinDelivery;
const { basinPace, fieldStagger } = orchardRules.basinCombat;
function basinAim(member) {
  const road = member.site.road;
  const [left, base] = position(road, member.run);
  const [end, level] = road.points.at(-1);
  return [(left - end) / 0.55, (base - level + basinLane(member)) / 0.55];
}
function basinHit(
  site,
  style,
  tick,
  name,
  crit,
  damage = basinStyles[style].damage,
  hold,
  slot,
  world,
  town,
) {
  const owner = town?.crew.find((m) => m.name === name);
  function spell() {
    return orchardRules.heroes.cast(owner, town?.tick, site, tick, slot);
  }
  if (slot !== undefined) {
    const young = (site.spirits ?? site.flankers)[slot];
    if (!young.health) return;
    const cast = spell();
    const dealt = Math.min(damage + (cast?.bonus ?? 0), young.health);
    young.health -= dealt;
    young.hit = tick;
    if (!young.health) young.fall = tick;
    const contact = orchardRules.combat.impact(site, tick, name, crit, dealt, young.health);
    contact.spirit = slot;
    if (cast) Object.assign(contact, cast.mark);
    if (site.engine === "sower") {
      if (!young.health && style === "Sword") {
        const attacker = world.crew.find((m) => m.name === name);
        if (attacker?.site === site && attacker.state === "fight") {
          young.cast = tick;
          orchardRules.basinCombat.wound(world, attacker, loseFieldKit);
        }
      }
    } else if (site.guard === "keeper" || site.flankers) {
      if (style === "Briar" && young.windup)
        young.windup = Math.min(60, young.windup + (hold ?? 5));
    } else if (style !== "Sword" && young.cast === undefined) {
      const shooter = world.crew.find((m) => m.name === name);
      if (shooter?.site === site && shooter.state === "fight") {
        young.aim = shooter.index;
        young.cast = tick;
        orchardRules.basinCombat.wound(world, shooter, loseFieldKit);
      }
    }
    return;
  }
  if (!site.hp) return;
  const beforeHit = site.hp;
  const cast = spell();
  site.hp = Math.max(0, site.hp - damage - (cast?.bonus ?? 0));
  site.lastHit = tick;
  if (name !== undefined)
    Object.assign(
      orchardRules.combat.impact(site, tick, name, crit, beforeHit - site.hp, site.hp),
      cast?.mark,
    );
  holdCharge(site, style, tick, hold);
  if (!site.hp) {
    if (site.guard === "keeper") keeperFall(site, tick, site.target && basinAim(site.target));
    if (site.guard === "drake") site.finalCharge = site.charge;
    if (site.engine) site.target = null;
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
  orchardRules.quay.arrange(world.crew);
}
const basinRoads = new Map();
for (const { id, points } of [...basinDefinitions, basinMill]) {
  const road = route(basinTrail(points));
  basinRoads.set(id, road);
  // Terrain painting also loads this script without the save codec.
  if (typeof landmark === "function") landmark("basin/" + id, road);
}

function siteCapacity(yieldSize, journeys = 0) {
  return yieldSize + 3 + 2 * loot.huntTier(journeys);
}
function resetBasin(world, journeys = 0) {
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
  world.siege = basinSiege(journeys, world.crew.length);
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
    hp: danger ? siteCapacity(yieldSize, journeys) : 0,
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
    delete member.checkReturn;
    delete member.hoisted;
    delete member.lastRecovery;
    delete member.lostKit;
    member.millOrder = false;
    member.milled = false;
    member.recall = false;
    member.nextSite = null;
    member.run = member.priorRun = 0;
    delete member.quay;
    delete member.approach;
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
function timeForHarvest(world, member, delay = 0) {
  const pickup = nextHarvest(world, member);
  if (pickup === undefined) return false;
  const travel = member.site.road.length + (pickup?.spur.length ?? 0);
  return (
    world.tick + delay + (travel * 2.18) / basinPace + 19 + loot.gatherTicks(member) < basinDeadline
  );
}
// Loss clears the wearer's fields and can remove a stone from the collection.
function previewFieldLoss(member) {
  const copy = { ...member, jewels: null };
  const lost = loseFieldKit(copy);
  return { copy, lost };
}
function fieldInventory(town, field, member) {
  return orchardRules.follow.fieldInventory(
    field,
    member,
    town.crew[member.index]?.loot,
    previewFieldLoss(member).lost,
  );
}
// The expedition carries equipped rewards. Stored pieces stay aboard.
function loseFieldKit(member) {
  const lost = member.loot ? loot.lose(member, "worn") : {};
  // Older field records still name the lost stone without a serial.
  if (member.jewel && member.jewel.rarity !== "guard") {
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
  orchardRules.basinDelivery.chooseSite(world, member, town, timeForHarvest);
}
function stepBasin(world, town) {
  if (world.tick >= basinDeadline) return;
  world.tick++;
  orchardRules.combat.basinShots(
    world,
    town?.journeys ?? 0,
    basinStyles,
    (site, style, tick, name, crit, damage, hold, slot) =>
      basinHit(site, style, tick, name, crit, damage, hold, slot, world, town),
  );
  for (const site of world.sites) {
    if (site.engine === "sower") continue;
    const escorts = site.flankers ?? (site.guard === "keeper" ? site.spirits : undefined);
    if (!escorts?.some((s) => s.health)) continue;
    const fighters = world.crew.filter((m) => m.site === site && m.state === "fight");
    orchardRules.frost.advance(site, fighters, world.tick, (target) => {
      // A Basin wound handles recovery and retreat instead of trail stun.
      if (target.state === "fight") orchardRules.basinCombat.wound(world, target, loseFieldKit);
      return 0;
    });
    for (const spirit of escorts) {
      // A wound breaks the lock next tick. Keep the flash on the scout it hit.
      if (spirit.cast === world.tick) spirit.castAim = spirit.aim;
    }
  }
  orchardRules.basinCombat.strikes(world, town, basinAim, loseFieldKit);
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
  // Check before reserving the ramp. A worker already on the stairs
  // finishes the descent and makes the same decision at the foot.
  for (const m of world.crew) {
    if (m.checkReturn === undefined || !orchardRules.ward.atDeparture(m)) continue;
    if (
      !m.site.stock ||
      (m.checkReturn && !timeForHarvest(world, m, Math.ceil(m.deckAt / wardPace(world)) - 1))
    )
      basinOrder(m, null);
    if (!m.deckAt) delete m.checkReturn;
  }
  const turn = world.crew.length > 20 ? orchardRules.ward.traffic(world) : null;
  const leaving = [];
  const pause =
    turn && orchardRules.quay.advance(world.crew, turn.holdQuay, world.tick < wardStart);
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
      delete member.checkReturn;
      world.lost += member.bundle;
      member.bundle = 0;
      delete member.hoisted;
      member.state = member.run ? "stranded" : "home";
      if (member.run) member.lostKit ??= loseFieldKit(member);
      continue;
    }
    if (member.delay > 0) {
      if (!--member.delay) member.unloading = false;
      continue;
    }
    member.beat++;
    if (pause?.has(member)) continue;
    if (member.quay || member.approach) {
      if (member.approach && member.state === "back") {
        const { distance, left, ticks } = member.approach;
        member.run = (distance / 6) * Math.min(1, left / (ticks - 4));
      }
      continue;
    }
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
        const { damage, crit } = loot.resolveHit(member, world.tick, style.damage);
        const slot = orchardRules.frost.choose(site, member.index);
        if (!style.flight)
          basinHit(
            site,
            member.style,
            world.tick,
            member.name,
            crit,
            damage,
            undefined,
            slot,
            world,
            town,
          );
        else {
          const [left, base] = position(site.road, member.run);
          world.shots.push({
            shooter: member.name,
            ...(slot === undefined ? {} : { spirit: slot }),
            ...(crit ? { crit } : {}),
            damage: damage + (member.style === "Bow" ? loot.cover(member, site.target) : 0),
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
        member.bundle = orchardRules.progression.flourYield(
          town?.crew[member.index],
          member.bundle,
        );
        member.milled = true;
        programs.carryHome(town, member, basinDeadline - world.tick);
      }
    } else if (member.state === "gather" && member.beat >= loot.gatherTicks(member)) {
      if (member.pickup) site.picked |= 1 << member.pickup.index;
      member.bundle = Math.min(site.stock, site.yieldSize);
      site.stock -= member.bundle;
      programs.carryHome(town, member, basinDeadline - world.tick);
    } else if (member.state === "back") {
      if (orchardRules.basinDelivery.step(world, member, town, timeForHarvest))
        leaving.push(member);
    }
    if (member.state === "gather" && !member.pickup) {
      const pickup = nextHarvest(world, member);
      if (pickup !== null) {
        member.pickup = pickup ?? null;
        member.state = pickup ? "approach" : "back";
      }
    }
  }
  if (town && leaving.length) orchardRules.styles.basin(town, world.crew, leaving);
  stepSiege(world, town);
}
function canPush(member) {
  return !!member?.site.hp && member.wounds < 4 && ["out", "fight", "hurt"].includes(member.state);
}
function basinOrder(member, site, world) {
  orchardRules.basinDelivery.order(member, site, world, timeForHarvest, wardPace);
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
      (unit) =>
        distance(point, [unit.left, unit.base - (unit.height ?? 30) / 2]) <
        Math.max(18, (unit.height ?? 36) * 0.45, 36 / world.zoom),
    );
    const site = world.sites.find((site) => distance(point, site.road.points.at(-1)) < 102);
    showingSites = false;
    if (hit) selected = hit.member;
    else if (!world.breach && !stream && site?.stock && selected && world.tick < basinDeadline) {
      basinOrder(selected, site, world);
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
    if (key === "s") return toggleSound();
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
const { fleeingDrake, fieldActivity, fieldDelivery, basinCargo } = orchardRules.follow;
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
function basinGuard(site, offset, clock, aim, wide, targets) {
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
    return drawGuard(pen, site, offset, 0, clock, aim, targets);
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
function drawBasinCity(gate = basinGate, size = basinScale) {
  undercarriage ??= paintUndercarriage();
  pen.save();
  pen.translate(...gate);
  pen.scale(size, size);
  pen.translate(-847, -526);
  pen.drawImage(undercarriage, 0, 360);
  pen.drawImage(cityArt, 0, 0, 1040, 560);
  pen.drawImage(railArt, 1594, 438, 486, 540, 797, 219, 243, 270);
  gangway(0);
  pen.restore();
}
function drawBasin(world, fraction, preparing = false) {
  combatBounds.length = 0;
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
  if (world.breach) {
    drawBasinCity();
    return drawBreach(world, fraction);
  }
  pierWake(clock);
  drawPostLights(world);
  drawPitchLookout(world, clock);
  const miller = world.crew.find((member) => member.state === "mill");
  drawHeadrace(pen, clock, miller ? (miller.beat + fraction) / millTicks : null);
  drawBridgeLights(
    pen,
    basinCrossings.find((bridge) => bridge.ford === northFord),
  );
  drawBasinCity();
  wardMachinery(world, fraction);
  const drakeTargets = new Map();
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
        if (site.flankers) engineEscorts(site, -12, 0, clock, 0, null, site.west ? -1 : 1, world);
      } else if (site.guard) {
        const aim = site.target ? basinAim(site.target) : null;
        const offset = site.guard === "keeper" ? 45 : site.west ? -62 : 62;
        const targets = site.guard === "drake" ? [] : undefined;
        if (site.guard === "keeper" && site.spirits)
          frostHost(site, offset, 0, clock, targets, 1, world);
        else if (site.spirits) drakeBrood(site, offset, 0, clock, targets, 1, world);
        basinGuard(site, offset, clock, aim, world.zoom === 1, targets);
        if (targets?.[site.rank]) drakeTargets.set(site, targets[site.rank]);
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
  visible = world.crew
    .map((member) => {
      const waiting = orchardRules.quay.pose(basinRoads, member, fraction);
      if (waiting)
        return {
          member,
          aboard: true,
          left: waiting.x,
          base: waiting.y,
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
        aboard || member.site === world.mill
          ? 0
          : basinLane(member) * orchardRules.quay.laneWidth(world.crew.length, travel);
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
          : (state === "out" ||
              state === "approach" ||
              (back && (world.crew.length <= 20 || member.run !== member.priorRun))) &&
            !member.delay;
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
                  ? (member.beat + fraction) / loot.gatherTicks(member)
                  : 0;
    const pose = cycle[Math.floor((beat % 1) * cycle.length)];
    pen.save();
    pen.translate(left, base);
    if (selected === member) ellipse(0, 0, 7, 2, "#ffdd9377");
    if (fallen) pen.globalAlpha *= 1 - smoothUnit((clock - member.fell - 73) / 7);
    const ranged =
      member.style !== "Sword" && (mode === 0 || state === "fight" || state === "hurt" || fallen);
    if (
      waiting && !walking
        ? left > basinGate[0]
        : walking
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
  for (const site of world.sites) {
    if (!site.danger) continue;
    const [left, base] = site.road.points.at(-1);
    const offset = site.engine
      ? site.west
        ? -48
        : 48
      : site.guard === "keeper"
        ? 25
        : site.west
          ? -34
          : 34;
    const engaged = world.crew.some((m) => m.site === site && m.state === "fight");
    // Use the painted pose through a leap, including the turn towards a fleeing scout.
    const target = drakeTargets.get(site);
    const escorts = site.spirits ?? site.flankers;
    const y = target ? base + 0.55 * target[1] : base - 20;
    combatMark(
      site,
      clock,
      left + (target ? 0.55 * target[0] : offset),
      y,
      escorts && (escorts[1].health || clock - escorts[1].fall < 13)
        ? Math.max(base + 0.55 * 52, y + 0.55 * 21 * commonDrakeSize)
        : target
          ? y + 0.55 * 21 * commonDrakeSize
          : base,
      siteCapacity(site.yieldSize, basinMode ? 0 : town.journeys),
      zoom,
      engaged,
      false,
      escorts ? [null, null, ...escorts.map((_, i) => basinTarget(site, clock, i))] : undefined,
    );
  }
  drawWarnings(world, true, zoom);
  const show = (id, text) => {
    if (get(id).textContent !== text) get(id).textContent = text;
  };
  if (!orders.hidden) refreshOrders();
  const atRisk = world.crew.reduce((sum, member) => sum + member.bundle, 0);
  fieldCounters(world, atRisk);
  fieldControls(world);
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
    const labelText = citizenLabel(selected.name);
    if (get("name").textContent !== labelText) get("name").textContent = labelText;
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
    activityTag(get("activity"), fieldTag(selected, world));
    show("haul", fieldDetail(selected, world));
  }
  broadcastCrew?.(world, { west, north, zoom });
}

// Centres in the 1920-wide overview. Follow and zoom use the same world projection.
const breachCourts = [
  [411, 475],
  [733, 828],
  [1395, 467],
];
function breachLight(x, y, size, colour) {
  const glow = pen.createRadialGradient(x, y, 0, x, y, size);
  glow.addColorStop(0, colour);
  glow.addColorStop(1, "#140f2100");
  pen.fillStyle = glow;
  pen.fillRect(x - size, y - size, size * 2, size * 2);
}
function breachRing(x, y, r, phase, clock, opacity) {
  pen.save();
  pen.translate(x, y);
  pen.scale(1, 0.59);
  pen.globalCompositeOperation = "lighter";
  pen.globalAlpha *= opacity;
  const hot = phase === 2 ? "#a557ff" : "#ff5626";
  const glow = pen.createRadialGradient(0, 0, r * 0.74, 0, 0, r * 1.12);
  glow.addColorStop(0, "#22131900");
  glow.addColorStop(0.57, hot + "50");
  glow.addColorStop(0.7, hot);
  glow.addColorStop(0.77, "#ffe79fbd");
  glow.addColorStop(1, "#220e0e00");
  pen.fillStyle = glow;
  pen.fillRect(-r * 1.12, -r * 1.12, r * 2.24, r * 2.24);
  for (let i = 0; i < 104; i++) {
    pen.rotate(Math.PI / 52);
    const h = 6 + 22 * (0.5 + 0.5 * Math.sin(i * 17 + clock * 1.3));
    pen.beginPath();
    pen.moveTo(r, -4);
    pen.lineTo(r + h, h * 0.3);
    pen.lineTo(r - 7, 3);
    pen.fillStyle = i % 4 ? hot + "ab" : "#fff4bd";
    pen.fill();
  }
  pen.restore();
}
const titanBeams = {
  unique: [0, -7, 7],
  rare: [-1, 1, -3, 3, -5, 5],
  magic: [2, -2, 4, -4, 6, -6],
};
function breachPillar(x, y, kind, age, delay = 0) {
  if (age < delay) return;
  const gold = kind === "rare",
    unique = kind === "unique";
  const colour = unique ? "#ff6738" : gold ? "#ffc332" : "#519aff";
  const h = (unique ? 204 : gold ? 144 : 88) * Math.min(1, (age - delay + 1) / 4);
  pen.save();
  pen.translate(x, y);
  pen.globalAlpha *= Math.min(1, (36 - age) / 12);
  pen.globalCompositeOperation = "lighter";
  breachLight(0, 0, 33, colour);
  const light = pen.createLinearGradient(0, 0, 0, -h);
  light.addColorStop(0, "#fffce5");
  light.addColorStop(0.23, colour);
  light.addColorStop(1, colour + "00");
  pen.fillStyle = light;
  for (const w of [10, 4, 1.4]) {
    pen.globalAlpha *= w === 10 ? 0.35 : w === 4 ? 2 : 1.3;
    pen.beginPath();
    pen.moveTo(-w, 0);
    pen.lineTo(-w * 0.42, -h);
    pen.lineTo(w * 0.42, -h);
    pen.lineTo(w, 0);
    pen.fill();
  }
  pen.restore();
}

let breachLandscape;
function paintBreachLandscape() {
  const layer = document.createElement("canvas");
  layer.width = 3840;
  layer.height = 2160;
  const p = layer.getContext("2d");
  p.scale(2, 2);
  let seed = 71267;
  function roll(n = 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed / 4294967296) * n;
  }
  const pick = (tones) => tones[Math.floor(roll(tones.length))];
  function dab(x, y, w, h, tone, lean = 0) {
    p.fillStyle = tone;
    p.beginPath();
    p.moveTo(x - w, y - lean);
    p.lineTo(x - w * 0.52, y - h - lean * 0.52);
    p.lineTo(x + w * 0.77, y - h * 0.59 + lean * 0.77);
    p.lineTo(x + w, y + lean);
    p.lineTo(x + w * 0.08, y + h);
    p.lineTo(x - w * 0.7, y + h * 0.43 - lean * 0.7);
    p.fill();
  }
  function haze(x, y, w, h, tone) {
    p.save();
    p.translate(x, y);
    p.scale(w, h);
    const g = p.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, tone);
    g.addColorStop(1, tone.slice(0, 7) + "00");
    p.fillStyle = g;
    p.fillRect(-1, -1, 2, 2);
    p.restore();
  }
  function shard(x, y, w, h, palette) {
    const tilt = roll(w) - w * 0.7;
    haze(x + 3, y, w * 2, w * 0.6, "#0f0c19c0");
    for (let i = 0; i < h; i += 1.2) {
      const r = i / h;
      const edge = x + tilt * r;
      const span = w * (1 - r * 0.83 + roll(0.15));
      dab(edge, y - i, span, 2, pick(palette.slice(0, 2)), roll(2));
      dab(edge - span * 0.6, y - i, span * 0.42, 1.4, pick(palette.slice(1, 4)), roll(2) - 2);
      if (roll() < 0.4) dab(edge - span * 0.92, y - i, 1.4, 1, palette[4]);
    }
    dab(x + tilt, y - h, w * 0.24, 1.2, palette[4], -1);
  }
  function bough(x, y, height, lean, depth) {
    for (let i = 0; i < height; i++) {
      x += lean + roll(0.65) - 0.32;
      y--;
      const w = height * 0.055 * (1 - i / height) + 0.6;
      dab(x, y, w, 1.6, "#141821");
      if (roll() < 0.65) dab(x - w * 0.85, y, 0.76, 1, pick(["#6e7461", "#444752", "#39414a"]));
      if (depth && i === Math.floor(height * 0.54))
        bough(x, y, Math.floor(height * 0.53), lean + (roll() < 0.5 ? -0.62 : 0.62), depth - 1);
    }
  }
  function turret(x, y, w, rows) {
    haze(x, y, w * 2, w * 0.53, "#190f27fa");
    const colours = ["#322934", "#443842", "#534451", "#685555", "#87716a"];
    for (let j = 0; j < rows; j++) {
      const rise = y - j * 5;
      const span = w * (j < 3 ? 1.1 : 1);
      for (let i = 0; i < 10; i++) {
        const a = ((i + 0.5 + (j % 2) * 0.27) * Math.PI) / 10;
        if (j > rows - 4 && i % 2) continue;
        const u = x + Math.cos(a) * span,
          v = rise + Math.sin(a) * span * 0.29;
        const width = 2 + Math.sin(a) * span * 0.17;
        dab(u, v, width, 3.6, "#1b1826");
        dab(
          u - 0.3,
          v - 1,
          width * 0.97,
          2.7,
          colours[Math.min(4, Math.floor(i * 0.3 + roll(1.8)))],
          roll(0.9) - 0.42,
        );
        if (roll() < 0.6) dab(u, v - 3, width * 0.76, 0.6, "#98827198");
      }
    }
    for (const dx of [-0.54, 0, 0.54]) {
      const a = x + dx * w,
        b = y - rows * 3.3;
      haze(a, b, 11, 16, "#ff4d1bcd");
      dab(a, b, 1.6, 6, "#ffb965");
      dab(a, b + 1, 0.8, 4, "#fff1a0");
    }
  }
  const basalt = ["#171521", "#27222a", "#432e32", "#67433b", "#d48757"];
  const slate = ["#131921", "#232333", "#313044", "#554657", "#918173"];
  for (const [zone, [x, y]] of breachCourts.entries()) {
    const r = [258, 280, 385][zone],
      ry = r * 0.56;
    const ash = zone === 2;
    const tones = ash
      ? ["#291e25", "#453036", "#523535", "#68423b"]
      : zone
        ? ["#2b2331", "#453243", "#504051", "#5d4c54"]
        : ["#182636", "#203641", "#304450", "#4e5960"];
    haze(x, y, r * 1.6, ry * 1.7, tones[0]);
    haze(x, y, r * 1.25, ry * 1.4, tones[1]);
    for (let k = 0; k < 4800; k++) {
      const angle = roll(6.283),
        d = Math.sqrt(roll()) * (1 + roll(0.18));
      p.globalAlpha = (1 - Math.max(0, d - 0.72) * 2.1) * 0.68;
      dab(
        x + Math.cos(angle) * r * d,
        y + Math.sin(angle) * ry * d,
        3 + roll(18),
        1 + roll(4),
        pick(tones),
        roll(5) - 2,
      );
    }
    p.globalAlpha = 1;
    if (ash)
      for (let i = 0; i < 17; i++) {
        let a = roll(6.283);
        for (let d = 0.4 + roll(0.4); d < 1.14; d += 0.009) {
          a += roll(0.026) - 0.013;
          const u = x + Math.cos(a) * d * r,
            v = y + Math.sin(a) * d * ry;
          haze(u, v, 18, 10, "#fb38122d");
          dab(u, v, 4, 1.5, "#fc5719", Math.sin(a) * 1.6);
          if (roll() < 0.54) dab(u, v, 2, 0.7, "#ffcb68");
        }
      }
    for (let i = 0; i < 160; i++) {
      const a = roll(6.283),
        d = 0.84 + roll(0.3);
      const u = x + Math.cos(a) * d * r,
        v = y + Math.sin(a) * d * ry;
      if (v > y && Math.abs(u - x) < r * 0.6) continue;
      const h = 7 + roll(v < y ? 56 : 17);
      if (!zone && v < y) bough(u, v, Math.floor(h * 1.8), roll(0.48) - 0.24, 3);
      else shard(u, v, h * 0.22, h, ash ? basalt : slate);
    }
    if (zone === 1) {
      for (let i = -22; i <= 22; i++) {
        const u = x + i * 10,
          v = y - 156 + Math.abs(i) * 2.7;
        for (let j = 0; j < 5 + Math.floor(roll(4)); j++) {
          dab(u + (j % 2) * 4, v - j * 5, 6, 3, pick(slate));
        }
      }
      for (const dx of [-208, -123, 118, 206])
        turret(x + dx, y - 132 + Math.abs(dx) * 0.22, 27, 14 + Math.floor(roll(8)));
    }
    if (ash)
      for (const dx of [-303, 288]) {
        const u = x + dx;
        haze(u, y - 125, 92, 174, "#da351568");
        for (let i = 0; i < 8; i++)
          shard(u + roll(65) - 32, y - 80 + roll(38), 9 + roll(22), 56 + roll(127), basalt);
      }
  }
  return layer;
}
// Each arc terminates on a real fighter. Sample the formation so a raid
// stays legible even when the whole front rank takes the same blow.
function titanSweep([headX, headY], targets, t, prep, age) {
  if (!targets.length) return;
  const hit = age >= 0;
  pen.save();
  pen.globalCompositeOperation = "lighter";
  const power = hit ? 1 - age / 10 : 0.25 + prep * 0.65;
  pen.globalAlpha = power;
  breachLight(headX, headY, hit ? 88 : 40 + prep * 50, "#73aaff");
  const count = Math.min(9, targets.length);
  const cursor = Math.min(count - 1, Math.floor((age * count) / 7));
  for (let k = 0; k < count; k++) {
    const {
      point: [a, c],
    } = targets[Math.round((k * (targets.length - 1)) / Math.max(1, count - 1))];
    const focus = hit && Math.abs(k - cursor) <= 1;
    const width = focus ? 2.8 : hit ? 1.3 : 0.7;
    pen.globalAlpha = power * (focus ? 1 : hit ? 0.7 : 0.45);
    pen.beginPath();
    pen.moveTo(headX, headY);
    for (let j = 1; j <= 23; j++) {
      const f = j / 23;
      const spark = Math.sin(j * j * 7 + k * j * 3 + Math.floor(t * 2)) * Math.sin(f * Math.PI);
      pen.lineTo(
        headX + (a - headX) * f + spark * 15,
        headY + (c - 16 - headY) * f - 42 * Math.sin(f * Math.PI) + spark * 9,
      );
    }
    for (const [size, colour] of [
      [9, "#492ffc55"],
      [3, "#768dff"],
      [1, "#dcffff"],
    ]) {
      pen.strokeStyle = colour;
      pen.lineWidth = width * size;
      pen.stroke();
    }
    breachLight(a, c - 16, focus ? 46 : 21, "#77adff");
  }
  for (const {
    point: [a, c],
    shield,
  } of targets) {
    if (!shield) continue;
    pen.globalAlpha = power;
    pen.lineWidth = 3;
    pen.strokeStyle = "#66ffd9";
    pen.beginPath();
    pen.arc(a, c - 22, 21, Math.PI * 1.06, Math.PI * 1.94);
    pen.stroke();
  }
  pen.restore();
}
function fallenBlade(x, y, age, index) {
  const settle = smoothUnit((age - 3) / 8);
  pen.save();
  pen.translate(x, y);
  pen.globalAlpha *= settle;
  ellipse(0, 0, 12, 4, "#1c1014bf");
  pen.translate(0, -10 * (1 - settle));
  pen.rotate((index % 2 ? 1 : -1) * (0.12 + (index % 3) * 0.07));
  // The red tie hangs from the guard, clear of the bright edge.
  pen.fillStyle = "#7b1e20";
  pen.fill(new Path2D("M-6 -17L-14 -10L-11 -10L-13 -6L-3 -14Z"));
  pen.strokeStyle = "#ed7140";
  pen.lineWidth = 2;
  pen.stroke(new Path2D("M-12 -10L-6 -16"));
  const sword = new Path2D("M0 1L-3 -14H-8V-17H-1V-24H1V-17H8V-14H3Z");
  pen.strokeStyle = "#25171b";
  pen.lineWidth = 3;
  pen.stroke(sword);
  pen.fillStyle = "#ab7847";
  pen.fill(sword);
  pen.fillStyle = "#78909d";
  pen.fill(new Path2D("M0 1L-3 -14H3Z"));
  pen.fillStyle = "#eee8d1";
  pen.fill(new Path2D("M0 1L-3 -14H0Z"));
  pen.fillRect(-8, -17, 16, 1);
  ellipse(0, -24, 2.5, 2.5, "#deb273");
  pen.restore();
}
// The long facets face the same light as the antlers. The fan folds on impact.
function iceSpire(length, width) {
  const path = (color, ...points) => {
    pen.fillStyle = color;
    pen.beginPath();
    for (let i = 0; i < points.length; i += 2) pen.lineTo(points[i], points[i + 1]);
    pen.closePath();
    pen.fill();
  };
  const h = -length,
    w = width;
  path("#153459", 0, 0, -w, h * 0.65, 0, h, w, h * 0.73);
  const sheen = pen.createLinearGradient(0, 0, 0, h);
  sheen.addColorStop(0, "#171e40");
  sheen.addColorStop(0.4, "#294466");
  sheen.addColorStop(0.53, "#7295ac");
  sheen.addColorStop(0.57, "#457397");
  sheen.addColorStop(0.76, "#a8dbdf");
  sheen.addColorStop(1, "#efffff");
  path(sheen, 0, 0, -w, h * 0.65, 0, h, w * 0.16, h * 0.55);
  path("#c2f5ff80", -w, h * 0.65, 0, h, w * 0.16, h * 0.55);
  path("#87dcecaa", 0, h, w, h * 0.73, w * 0.16, h * 0.55);
  path("#142d5f8a", 0, 0, w * 0.16, h * 0.55, w, h * 0.73);
  path("#f6ffff", 0, h, -w, h * 0.65, -w * 0.64, h * 0.69);
}
function rimeWings(x, y, enemy, t, prep) {
  const fade = enemy.hp ? 1 : 1 - smoothUnit((t - enemy.fall) / 11);
  if (!fade) return;
  pen.save();
  pen.globalAlpha *= fade;
  pen.translate(x, y - 95 * fade);
  pen.globalAlpha *= 0.75 + 0.25 * prep;
  breachLight(0, -50, 320, "#5bbcff91");
  const fold = smoothUnit((t - enemy.slam) / 6) * (1 - smoothUnit((t - enemy.slam - 6) / 12));
  for (const side of [-1, 1]) {
    pen.save();
    pen.scale(side, 1);
    for (let i = 7; i >= 0; i--) {
      pen.save();
      pen.rotate(0.44 + i * 0.195 + 0.14 * Math.sin(0.09 * t + i * 0.4) + 0.2 * fold - 0.14 * prep);
      const len =
        (191 + 87 * Math.sin(i * 0.56) + enemy.phase * 12 + prep * 19 - (i % 2) * 35) *
        (1 - 0.29 * fold) *
        fade;
      pen.translate(0, -14);
      iceSpire(len, 15 + 3 * enemy.phase);
      pen.save();
      pen.rotate(0.092);
      iceSpire(len * 0.71, 12);
      pen.restore();
      if (prep) breachLight(0, -len, 36 * prep, "#96ffffee");
      pen.restore();
    }
    pen.restore();
  }
  pen.restore();
}
function rimeVolley(targets, prep, age, second) {
  const hit = age >= 0;
  pen.save();
  for (const {
    point: [x, y],
    shield,
  } of targets) {
    pen.save();
    pen.translate(x, y - 14);
    if (targets.length > 24) pen.scale(0.6, 0.6);
    if (hit) {
      pen.globalAlpha *= 1 - age / 10;
      breachLight(0, 0, 42, shield ? "#6dfff9" : "#989aff");
      for (let i = 0; i < 5; i++) {
        pen.save();
        pen.rotate((i - 2) * 0.54);
        pen.translate(0, -age * 3);
        iceSpire(9 + age * 2, 4);
        pen.restore();
      }
    } else {
      const height = second ? 125 - 75 * prep ** 3 : -135 + 85 * prep ** 3;
      pen.translate(0, height);
      if (!second) pen.rotate(Math.PI);
      pen.globalAlpha *= 0.45 + 0.55 * prep;
      breachLight(0, -24, 45, "#a4deffbb");
      iceSpire(19 + 40 * prep, 5 + 6 * prep);
    }
    pen.restore();
  }
  pen.restore();
}
function drawBreach(world, fraction) {
  const b = world.breach;
  const t = b.tick + fraction;
  const { west, north, zoom } = basinCamera(world);
  pen.save();
  pen.translate(-1920, -1080);
  pen.scale(3, 3);
  pen.fillStyle = "#19132e76";
  pen.fillRect(0, 0, 1920, 1080);
  breachLandscape ??= paintBreachLandscape();
  pen.drawImage(breachLandscape, 0, 0, 1920, 1080);
  visible = [];
  const positions = [];
  for (const [zone, enemy] of b.bands.entries()) {
    const [x, y] = breachCourts[zone];
    const boss = zone === 2;
    const ice = boss && b.rime;
    const team = b.party.map((h, i) => ({ h, i })).filter(({ h }) => h.zone === zone);
    if (!team.length) continue;
    const radius = boss ? 291 : 179;
    const rise = boss ? 88 : 46;
    const warning = orchardRules.breach.warning(zone, enemy.phase);
    const wind = enemy.charge <= warning && enemy.hp > 0 && !b.end;
    const time = t - enemy.slam;
    const aimed = [x - (boss ? 240 : 68), y + 34];
    const shade = ice
      ? "#173473ee"
      : zone === 0
        ? "#242531c7"
        : zone === 1
          ? "#321c3ad9"
          : "#420f14e8";
    pen.save();
    pen.translate(x, y);
    pen.scale(1, 0.65);
    breachLight(0, 0, radius * 1.65, shade);
    pen.restore();
    const sweep = boss && wind && (ice || enemy.attack % 2 === 1);
    const swept = boss && (ice || enemy.attack % 2 === 0) && time >= 0 && time < 10;
    if (wind && !sweep) {
      const prep = 1 - (enemy.charge - fraction) / warning;
      breachRing(x, y, radius * (1 - 0.65 * prep), enemy.phase, t, 0.36 + 0.58 * prep);
      breachLight(x, y - rise, 118, "#ff592a98");
    }
    if (!swept && time >= 0 && time < 10)
      breachRing(x, y, 24 + (radius * time) / 9, enemy.phase, t, 1 - time / 10);
    const body = {
      guard: (b.rime ? ["drake", "keeper", "widow"] : ["widow", "keeper", "drake"])[zone],
      rank: 1,
      entry: -30,
      fallenRank: 1,
      spent: !enemy.hp,
      fall: enemy.fall,
      lastHit: enemy.hit,
      charge: enemy.charge,
      rush: enemy.slam,
      landing: aimed,
      rootUntil: enemy.rootUntil,
    };
    const targets = [];
    const mouth = sweep || swept ? [] : undefined;
    if (ice) rimeWings(x, y, enemy, t, wind ? 1 - (enemy.charge - fraction) / warning : 0);
    drawGuard(
      pen,
      body,
      x,
      y,
      t,
      aimed,
      targets,
      ice ? 3.12 + enemy.phase * 0.1 : boss ? 3.48 + enemy.phase * 0.19 : 1.55,
      mouth,
    );
    for (const [j, m] of enemy.flankers.entries()) {
      const angle = boss
        ? ((j + 0.5) * Math.PI) / enemy.flankers.length
        : (2 * Math.PI * j) / enemy.flankers.length + 0.25;
      const a = x + Math.cos(angle) * radius * 0.53,
        c = y + Math.sin(angle) * radius * (boss ? 0.24 : 0.32);
      targets[2 + j] = [a, c - 16];
      if (!m.health && t - m.fall > 13) continue;
      const add = {
        ...body,
        guard: zone === 1 || ice ? "keeper" : "drake",
        rank: 0,
        fallenRank: 0,
        spent: !m.health,
        fall: m.fall,
        lastHit: m.hit,
        charge: 0,
        rush: -100,
        west: a < x,
      };
      drawGuard(pen, add, a, c + Math.sin(t * 0.31 + j) * 3, t, null, null, boss ? 1.22 : 0.86);
    }
    if (!boss && enemy.hp) {
      pen.fillStyle = "#170f16";
      pen.fillRect(x - 60, y - 207, 120, 7);
      pen.fillStyle = zone ? "#d57ce9" : "#ec995e";
      pen.fillRect(x - 59, y - 206, (118 * enemy.hp) / enemy.max, 5);
    }
    // Keep the dragon's back clear. Spread even a partial last row across the apron.
    const rows = Math.ceil(team.length / 15);
    for (const [rank, { h, i }] of team.entries()) {
      const m = world.crew[i];
      const row = rank % rows;
      const seats = Math.ceil((team.length - row) / rows);
      const angle = boss
        ? ((Math.floor(rank / rows) + (row % 2 ? 0.68 : 0.4)) * Math.PI) / seats
        : (((rank % 18) + 0.5) * Math.PI * 2) / Math.min(18, team.length);
      const r = boss ? 236 + row * 35 : radius * (0.71 + 0.14 * Math.floor(rank / 18));
      const progress = smoothUnit(t / (30 + (i % 12)));
      const px = x + Math.cos(angle) * r,
        py = y + Math.sin(angle) * r * 0.55 + (boss ? 24 + row * 12 : 10);
      const a = 956 + (px - 956) * progress,
        c = 523 + (py - 523) * progress;
      positions[i] = [a, c];
      visible.push({
        member: m,
        left: a * 3 - 1920,
        base: c * 3 - 1080,
        height: team.length > 24 ? 144 : 192,
      });
      const dead = !h.hp;
      const mode = dead ? 10 : progress < 1 ? 0 : t - h.strike < 12 ? 1 : 3;
      const frames = atlas.frames[m.look.face][mode + atlas.modes];
      const beat = dead
        ? Math.min(0.51, (t - h.fall) / 12)
        : mode === 1
          ? (t - h.strike) / 12
          : (t / 9 + i) % 1;
      const pose = frames[Math.floor(beat * frames.length)];
      if (!dead || t - h.fall < 10) {
        pen.save();
        pen.translate(a, c);
        if (a > x) pen.scale(-1, 1);
        if (dead) pen.globalAlpha *= 1 - smoothUnit((t - h.fall) / 10);
        const size = team.length > 24 ? 0.65 : 0.88;
        contactShade(pen, pose, size);
        pen.scale(size, size);
        dressedPose(m, pose, mode, frames, "", m.style === "Sword" || dead ? "" : m.style);
        pen.restore();
      }
      if (dead) fallenBlade(a, c, t - h.fall, i);
      if (selected === m) breachRing(a, c, 16, 2, t, 0.75);
      if (dead && t - h.fall < 16) {
        breachLight(a, c - 15 - (t - h.fall) * 3, 46, "#ff3419e3");
        if (team.length <= 24 || selected === m)
          breachRing(a, c, 12 + (t - h.fall) * 1.8, 1, t, 1 - (t - h.fall) / 16);
      } else if (h.hp === 1 && t - h.hit < 18) {
        const lift = (t - h.hit) / 18;
        pen.save();
        pen.globalCompositeOperation = "lighter";
        pen.globalAlpha = 1 - lift * lift;
        pen.translate(a, c - 22 - 34 * lift);
        breachLight(0, 0, 44, "#ffa31dc9");
        pen.strokeStyle = "#ffec9f";
        pen.lineWidth = 3;
        for (const side of [-1, 1]) {
          pen.beginPath();
          pen.moveTo(0, 9);
          pen.quadraticCurveTo(13 * side, -8, side * (19 + lift * 18), -17);
          pen.stroke();
        }
        ellipse(0, 0, 3, 12, "#fff6db");
        pen.restore();
      } else if (!dead && t - h.hit < 7)
        breachLight(a, c - 12, 24, h.guard === h.hit ? "#52dfff" : "#f13924");
      if (!dead && h.hp < h.max) {
        pen.fillStyle = "#160e17";
        pen.fillRect(a - 9, c + 2, 18, 3);
        pen.fillStyle = h.hp * 3 < h.max ? "#ff7544" : "#91e8bb";
        pen.fillRect(a - 8, c + 3, (16 * h.hp) / h.max, 1.5);
      }
    }
    if (sweep || swept) {
      const struck = team
        .filter(({ h }) => (swept ? h.hit === enemy.slam : h.hp))
        .map(({ h, i }) => ({
          point: positions[i],
          shield: swept ? h.guard === enemy.slam : h.blocking,
        }))
        .sort((a, b) => a.point[0] - b.point[0]);
      const prep = 1 - (enemy.charge - fraction) / warning;
      if (ice) rimeVolley(struck, prep, swept ? time : -1, enemy.attack % 2 === 1);
      else titanSweep(mouth, struck, t, prep, swept ? time : -1);
    }
    const shown = new Set();
    // A raid can bank 300 drops at once. Share beams within each rarity
    // and let the dragon land before the treasure lights up.
    const pillars = { magic: 0, rare: 0, unique: 0 };
    for (let k = b.effects.length - 1; k >= 0; k--) {
      const e = b.effects[k];
      if (e.zone !== zone) continue;
      const age = t - e.at;
      const [a, c] = positions[e.index];
      if (e.serial) {
        if (boss) {
          const slot = titanBeams[e.rarity][pillars[e.rarity]++];
          if (slot !== undefined)
            breachPillar(
              x + slot * 23,
              y + 62 - slot * slot + (slot % 2 === 0 ? 17 : 0),
              e.rarity,
              age,
              9 + Math.abs(slot),
            );
          continue;
        }
        const angle = e.serial * 2.39996;
        const reach = 70 * (0.38 + (0.62 * ((e.serial * 17) % 31)) / 31);
        breachPillar(
          x + Math.cos(angle) * reach,
          y + Math.sin(angle) * reach * 0.57,
          e.rarity,
          age,
        );
        continue;
      }
      const [u, v] = e.slot < 0 ? [x, y - rise] : targets[2 + e.slot];
      if (age < 4) {
        const p = age / 4;
        pen.save();
        pen.globalCompositeOperation = "lighter";
        breachLight(a + (u - a) * p, c - 19 + (v - c + 19) * p, 13, e.crit ? "#ff8027" : "#ffd47e");
        pen.restore();
      }
      const key = e.spell + (e.ember ?? 0) + (e.twin ? "t" : "");
      if (!e.spell || age >= 9 || shown.has(key)) continue;
      shown.add(key);
      pen.save();
      pen.translate(x, y - rise);
      paintHeroCast(
        { ...e, spirit: e.slot < 0 ? undefined : e.slot },
        age,
        x,
        y - rise,
        1,
        targets,
      );
      pen.restore();
    }
  }
  pen.restore();
  const titan = b.bands[2];
  const alive = b.party.filter((h) => h.hp).length;
  pen.save();
  pen.setTransform(canvas.width / 1920, 0, 0, canvas.width / 1920, 0, 0);
  if (b.party.some((h) => h.zone === 2)) {
    pen.fillStyle = "#140d19eb";
    pen.fillRect(725, 65, 470, 13);
    pen.fillStyle = b.rime
      ? ["", "#3887d3", "#74e8f4", "#fcf9ef"][titan.phase]
      : ["", "#da5843", "#eb7437", "#ffe088"][titan.phase];
    pen.fillRect(728, 68, (464 * titan.hp) / titan.max, 7);
    for (const notch of [882, 1037]) {
      pen.fillStyle = "#160f1b";
      pen.fillRect(notch, 66, 2, 10);
    }
  }
  pen.restore();
  clockSlip(
    "Alder Basin",
    !titan.hp
      ? "Titan slain"
      : b.end
        ? "Returning"
        : b.party.some((h) => h.zone === 2)
          ? (b.rime ? "Rime Queen" : "Ash King") +
            (b.tier ? " +" + b.tier : "") +
            " · " +
            ["", "I", "II", "III"][titan.phase]
          : "Strongholds",
  );
  get("shield-status").hidden = true;
  counter("tank", ["crew", alive + " / " + b.party.length]);
  counter("cost", ["bag", b.bands.reduce((sum, e) => sum + e.wave + Number(!e.hp), 0) + " slain"]);
  get("follow").hidden = get("pin").hidden = !selected;
  if (selected) {
    const i = selected.index,
      h = b.party[i];
    const [a, c] = positions[i];
    get("pin").style.transform =
      "translate(-50%,-100%) translate(" +
      ((a * 3 - 1920 - west) * zoom) / 19.2 +
      "cqw," +
      ((c * 3 - 1080 - north) * zoom - 44) / 19.2 +
      "cqw)";
    get("name").textContent = selected.name;
    activityTag(get("activity"), h.hp ? h.hp + " / " + h.max + " HP" : "Fallen");
    get("haul").textContent = orchardRules.breach.zones[h.zone];
    showLikeness(selected);
  }
  broadcastCrew?.(world, { west, north, zoom });
}
