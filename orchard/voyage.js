function fieldCommand(field, sender, order, town) {
  if (field.breach) return false;
  const member = field.crew.find((m) => m.name === sender);
  if (!member || field.tick >= basinDeadline || member.state === "fallen") return false;
  if (order.startsWith("retreat ")) return tactics.configureRetreat(member, order.slice(8));
  if (order === "push" || order === "withdraw") {
    if (!canPush(member)) return false;
    member.push = order === "push";
    return true;
  }
  if (order === "recall") basinOrder(member, null);
  else if (order.startsWith("gather ")) {
    const site = field.sites.find((s) => s.name.toLowerCase() === order.slice(7).toLowerCase());
    if (!site || !site.stock) return false;
    const starting =
      member.state === "home" || member.site !== site || member.recall || member.nextSite;
    basinOrder(member, site, field);
    if (town && starting && member.state === "out")
      orchardRules.styles.basin(town, field.crew, [member]);
  } else if (order === "mill" && canMill(field, member)) member.millOrder = !member.millOrder;
  else if (order === "madder" && member.madderEarned) wearMadder(member, !member.look.floweringHem);
  else {
    const style = Object.keys(basinStyles).find((id) => id.toLowerCase() === order);
    if (!style || !canEquip(member)) return false;
    member.style = style;
  }
  return true;
}

function validFieldRisk(member, tick) {
  // Earlier voyages predate voluntary risk. A missing flag always means retreat.
  if (
    member.push === undefined &&
    member.casualties === undefined &&
    member.earnedSkill === undefined &&
    member.pendingHunting === undefined
  ) {
    member.push = false;
    member.casualties = member.pendingHunting = 0;
    member.fell = member.lostJewel = null;
  }
  if (Object.hasOwn(member, "earnedSkill")) {
    if (Object.hasOwn(member, "pendingHunting") || !Number.isSafeInteger(member.earnedSkill))
      return false;
    member.pendingHunting = member.earnedSkill * progression.riskXP;
    delete member.earnedSkill;
  }
  return (
    (member.checkReturn === undefined ||
      (typeof member.checkReturn === "boolean" &&
        member.state === "out" &&
        !member.run &&
        (member.deckAt > 0 || member.priorDeck > 0))) &&
    typeof member.push === "boolean" &&
    Number.isSafeInteger(member.casualties) &&
    member.casualties >= 0 &&
    Number.isSafeInteger(member.pendingHunting) &&
    member.pendingHunting % progression.riskXP === 0 &&
    member.pendingHunting >= 0 &&
    Number.isSafeInteger(member.saved) &&
    Number.isSafeInteger(member.saved * 3) &&
    member.pendingHunting / progression.riskXP <= member.saved &&
    (member.state !== "fallen" ||
      (member.casualties > 0 &&
        !member.push &&
        member.wounds === 5 &&
        member.bundle === 0 &&
        Number.isInteger(member.fell) &&
        member.fell <= tick &&
        member.fell > tick - 80))
  );
}

const { wheelAvailable, orderWheel } = orchardRules.ward;

function fieldKitMatches(scout, owner) {
  if (
    scout.hoisted !== undefined &&
    (scout.wounds !== 4 ||
      !["hurt", "back"].includes(scout.state) ||
      !loot
        .worn(owner)
        .some(
          (p) =>
            p.id === scout.hoisted &&
            p.item.base === "padded_coat" &&
            p.item.level >= 10 &&
            p.item.rarity === "magic" &&
            p.item.lines.length === 1 &&
            !p.plain,
        ))
  )
    return false;
  if (scout.casualties && !scout.lostKit && loot.worn(owner).length) return false;
  const expectedItems = scout.lostKit ? [] : loot.worn(owner);
  const pieces = scout.loot ?? [];
  if (
    !Array.isArray(pieces) ||
    pieces.length !== expectedItems.length ||
    pieces.some((piece, i) => piece !== expectedItems[i])
  )
    return false;
  // Older saves only removed the jewel before returning to the road.
  if (!scout.lostKit)
    return (
      scout.inlay === owner.inlay &&
      scout.grip === owner.grip &&
      scout.harness === owner.harness &&
      scout.laurel === owner.laurel &&
      scout.sash === owner.sash &&
      (scout.casualties ? scout.jewel === null : scout.jewel === owner.jewel)
    );
  if (!scout.casualties && scout.state !== "stranded") return false;
  const { copy, lost: expected } = previewFieldLoss(owner);
  return (
    Object.keys(scout.lostKit).length === Object.keys(expected).length &&
    Object.entries(expected).every(([name, count]) => scout.lostKit[name] === count) &&
    [
      "laurel",
      "sash",
      "jewel",
      "inlay",
      "grip",
      "harness",
      "mantle",
      "plume",
      "seal",
      "rosin",
      "tusk",
    ].every((key) => scout[key] === copy[key])
  );
}

// Old voyages embedded the rounded road and cumulative distances. Only
// accept the original geometry before replacing it with the named route.
function matchesBasinRoad(saved, road) {
  return (
    Array.isArray(saved?.points) &&
    saved.points.length === road.points.length &&
    saved.points.every(
      (p, i) => Array.isArray(p) && p.length === 2 && p.every((n, j) => n === road.points[i][j]),
    ) &&
    Array.isArray(saved.stops) &&
    saved.stops.length === road.stops.length &&
    saved.stops.every((n, i) => typeof n === "number" && Math.abs(n - road.stops[i]) < 1e-8) &&
    saved.length === saved.stops.at(-1)
  );
}

function restoreDestinations(field) {
  if (!Array.isArray(field.sites) || field.sites.length !== basinDefinitions.length) return false;
  const destinations = [...field.sites, field.mill];
  if (destinations.some((site) => !site || typeof site !== "object" || Array.isArray(site)))
    return false;
  const legacy = destinations.every((site) => !Object.hasOwn(site, "id"));
  const byId = new Map();
  for (const site of destinations) {
    const id = legacy ? orchardRules.destinations.legacy.get(site.name) : site.id;
    const road = basinRoads.get(id);
    if (
      !road ||
      byId.has(id) ||
      !Number.isSafeInteger(site.banked) ||
      site.banked < 0 ||
      (legacy ? site.road === road || !matchesBasinRoad(site.road, road) : site.road !== road)
    )
      return false;
    byId.set(id, site);
  }
  if (byId.get(basinMill.id) !== field.mill || field.mill.name !== basinMill.name) return false;
  for (const definition of basinDefinitions) {
    const { id, name, yieldSize, danger } = definition;
    const site = byId.get(id);
    if (
      !site ||
      site.name !== name ||
      (Object.hasOwn(site, "furnaceYard") && (id !== "silver" || site.furnaceYard !== true)) ||
      site.yieldSize !== yieldSize ||
      site.danger !== danger ||
      site.guard !== (danger === "keeper" || danger === "drake" ? danger : null) ||
      site.engine !== (danger === "sower" || danger === "reaper" ? danger : null) ||
      site.west !== definition.west ||
      site.springDrake !== (id === "opal")
    )
      return false;
  }
  // Keep all references from active orders and queued changes of route.
  for (const [i, { id }] of basinDefinitions.entries()) field.sites[i] = byId.get(id);
  if (legacy)
    for (const [id, site] of byId) {
      site.id = id;
      site.road = basinRoads.get(id);
    }
  return true;
}

function validateExpedition(town, frame = false) {
  const field = town.expedition;
  return (
    town.phase === "travel" &&
    town.travel === 0 &&
    basinDue(town) &&
    Number.isInteger(field.tick) &&
    field.tick >= 0 &&
    field.tick <= basinDeadline &&
    orchardRules.ward.validTraffic(field) &&
    orchardRules.quay.valid(field.crew) &&
    [1, 2, 4].includes(field.zoom) &&
    field.focus?.length === 2 &&
    field.siege &&
    (field.siege.ordered == null ||
      field.siege.ordered === false ||
      (field.siege.ordered === true && wheelAvailable(town))) &&
    (town.flywheel
      ? Number.isInteger(field.siege.reserve) &&
        field.siege.reserve >= 0 &&
        field.siege.reserve <= wheelSlots(town)
      : field.siege.reserve == null) &&
    field.mill &&
    Array.isArray(field.sites) &&
    Array.isArray(field.shots) &&
    field.shots.every(
      (shot) =>
        shot &&
        field.sites.includes(shot.site) &&
        (shot.shooter === undefined || field.crew.some((c) => c.name === shot.shooter)) &&
        loot.validShot(shot) &&
        (shot.spirit === undefined ||
          (Number.isSafeInteger(shot.spirit) &&
            !!(shot.site.spirits ?? shot.site.flankers)?.[shot.spirit] &&
            shot.shooter !== undefined)) &&
        (shot.damage === undefined ||
          (Number.isSafeInteger(shot.damage) && shot.damage > 0 && shot.damage <= 1000)),
    ) &&
    field.crew.length === town.crew.length &&
    field.crew.every(
      (member, i) =>
        member.index === i &&
        validFieldRisk(member, field.tick) &&
        tactics.validRetreat(member, field.tick, field.crew.length, frame) &&
        fieldKitMatches(member, town.crew[i]) &&
        member.name === town.crew[i].name &&
        Object.hasOwn(basinStyles, member.style) &&
        (member.nextSite == null || field.sites.includes(member.nextSite)) &&
        (member.site === field.mill || field.sites.includes(member.site)),
    ) &&
    restoreDestinations(field)
  );
}

// Travel pauses at the quay while the field party is ashore.
function departBasin(town) {
  const field = town.expedition;
  town.stores ??= {};
  const manifest = town.stores;
  let spoiled = field.siege.spoiled;
  // Unload the oldest consignments against recorded spoilage first.
  const cargo = [...field.sites, field.mill]
    .filter((site) => site.banked)
    .sort((a, b) => a.firstDelivery - b.firstDelivery);
  for (const site of cargo) {
    const name = site === field.mill ? "Flour" : site.name;
    const booked = site.banked - (field.siege.spent ? (lensCost[name] ?? 0) : 0);
    if (!booked) continue;
    const loss = Math.min(spoiled, booked);
    spoiled -= loss;
    manifest[name] = (manifest[name] ?? 0) + booked - loss;
  }
  const iron = Math.floor((manifest.Iron ?? 0) / 5);
  const fuel = Math.floor((manifest.Pitch ?? 0) / 10);
  if (iron) manifest.Iron -= iron * 5;
  if (fuel) manifest.Pitch -= fuel * 10;
  town.iron += iron;
  town.fuel += fuel;
  const missing = [];
  const fallen = [];
  for (const scout of field.crew) {
    const member = town.crew[scout.index];
    member.basinStyle = scout.style;
    member.basinReceipt = scout.deliveries ?? (scout.saved ? { "Earlier cargo": scout.saved } : {});
    member.basinCloth = scout.madderEarned;
    member.look = scout.look;
    progression.settleBasin(member, scout, !!town.flywheel);
    const fighter = field.breach?.party[scout.index];
    if (scout.casualties || fighter?.hp === 0) fallen.push(scout.name);
    if (scout.casualties) {
      member.deaths = (member.deaths ?? 0) + scout.casualties;
    }
    if (scout.state === "stranded") missing.push(member.name);
    if (scout.casualties || scout.state === "stranded" || (fighter?.wager && !fighter.hp)) {
      member.lastKitLoss = loseFieldKit(member);
      // A pre-booked upgrade may have lost its trade-in during the detour.
      if (member.booking && !member.stash) {
        member.booking = null;
        member.settingTrip = member.tailoring = false;
      }
    }
  }
  town.lastBasin = {
    at: town.tick,
    stock: wardStock(field),
    lost: field.lost,
    spoiled: field.siege.spoiled,
    spent: field.siege.spent,
    iron,
    fuel,
    missing,
    fallen,
  };

  town.expedition = null;
}

function basinDue(town) {
  return town.journeys % 6 === 0;
}
function stepVoyage(town, arrivals) {
  if (town.enterHunt && town.tick === 1 && !town.expedition) beginHunt(town);
  if (town.hunt) {
    runHunt(town, arrivals);
    orchardRules.spotlight.advance(town, (i) =>
      town.crew[i].action === "Fighting" ? "fight" : town.crew[i].life < 20 ? "danger" : "quiet",
    );
    return;
  }
  if (town.expedition) {
    town.tick++;
    expireRoadContacts(town);
    const battle = town.expedition.breach;
    if (battle) {
      if (battle.end && battle.tick - battle.end >= 36) departBasin(town);
      else orchardRules.breach.step(town, battle);
    } else if (town.expedition.tick === basinDeadline) departBasin(town);
    else {
      const field = town.expedition;
      orchardRules.ward.fitWheel(town);
      stepBasin(field, town);
      if (field.tick === orchardRules.breach.opening && town.crew.some((m) => m.school || m.zone)) {
        field.breach = orchardRules.breach.start(town.crew, town.journeys);
      }
    }
    updateSpotlight(town);
    return;
  }
  const boarding = town.phase === "boarding";
  const size = town.crew.length;
  stepTown(town, arrivals);
  if (town.crew.length > size && town.crew.some((m) => m.school))
    orchardRules.breach.prepare(town.crew);
  if (!boarding || town.phase !== "travel" || !basinDue(town)) return;
  const field = {
    crew: town.crew.map(
      ({
        name,
        index,
        look,
        identity,
        inlay,
        grip,
        harness,
        rosin,
        tusk,
        otterFang,
        mantle,
        plume,
        seal,
        jewel,
        collarOnly,
        laurel,
        sash,
      }) => ({
        name,
        index,
        look,
        identity,
        inlay,
        grip,
        harness,
        rosin,
        tusk,
        otterFang,
        mantle,
        plume,
        seal,
        jewel,
        collarOnly,
        ...(laurel ? { laurel } : {}),
        ...(sash ? { sash } : {}),
      }),
    ),
  };
  resetBasin(field, town.journeys);
  if (town.flywheel) field.siege.reserve = 0;
  for (const scout of field.crew) {
    const member = town.crew[scout.index];
    chooseSite(field, scout, town);
    const pieces = loot.worn(member);
    if (pieces.length) scout.loot = pieces;
    scout.style = member.basinStyle ?? "Sword";
    scout.madderEarned = member.basinCloth;
    if (member.look.floweringHem && member.basinOriginal) scout.originalLook = member.basinOriginal;
    else member.basinOriginal = member.look;
  }
  for (const site of field.sites) {
    if (field.crew.filter((m) => m.site === site).length < 4) continue;
    if (site.engine === "reaper") site.flankers = orchardRules.frost.drones(4);
    else if (site.engine === "sower") site.flankers = orchardRules.frost.brood(0);
    else if (site.guard === "drake" || site.guard === "keeper")
      site.spirits = orchardRules.frost.brood(0);
  }
  orchardRules.styles.basin(town, field.crew, field.crew);
  orchardRules.quay.arrange(field.crew);
  town.expedition = field;
}
