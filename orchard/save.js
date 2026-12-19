const lockCircuit = new URLSearchParams(globalThis.location?.search).get("route") === "lock";
const voyageMode =
  !lockCircuit &&
  new URLSearchParams(globalThis.location?.search).has("voyage") &&
  !new URLSearchParams(globalThis.location?.search).has("basin");
const saveKey = lockCircuit
  ? "idlin.orchard.lock.v1"
  : voyageMode
    ? "idlin.orchard.voyage.v1"
    : "idlin.orchard.v1";

const landmarks = new Map();
const landmarkIds = new Map();
function landmark(id, value) {
  if (landmarks.has(id) || landmarkIds.has(value)) throw Error("Duplicate landmark " + id);
  landmarks.set(id, value);
  landmarkIds.set(value, id);
}
for (const [id, path] of fixedPaths) {
  landmark(id, path);
  for (const point of path.points) landmark(id + "/" + point.join(","), point);
}
// A deck approach borrows points from a trail. Keep existing names for
// Orchard and winter points. Both Sun Steps climbs share the same stair.
for (const [id, path] of regionalPaths) {
  landmark(id, path);
  for (const point of path.points) {
    if (landmarkIds.has(point)) continue;
    const owner =
      sunTrails[0].points.includes(point) && sunTrails[2].points.includes(point)
        ? "steps/stair"
        : id;
    landmark(owner + "/" + point.join(","), point);
  }
}
// Small parties save individual approach points. The west garden has
// identical segment lengths, so an old step still lands on the same tread.
const eastGarden = [
  "985,602",
  "1057,530",
  "1053,407",
  "1139,341",
  "1137,225",
  "1232,154",
  "1257,72",
  "1302,11",
  "1340,-17",
];
for (const [i, key] of eastGarden.entries())
  if (i) landmarks.set("steps/garden/" + key, hillTrails[2].points[i]);
landmark("mews", mews);
landmark("field-post", fieldPost);
for (const [group, points] of Object.entries({ stairs, berths, abbeyWay, shops }))
  for (const point of points) landmark(group + "/" + point.join(","), point);
for (const trade of postTrades) {
  landmark("trade/" + trade.name, trade);
  landmark("station/" + trade.name, trade.start);
}

// Original slot order, frozen for reading saves without a schema marker.
const legacyLandmarks = `orchard/press
orchard/sort
deck/west
deck/east
quay
orchard/north
orchard/sluice
orchard/east
winter/press
winter/sort
winter/north
winter/tow
winter/east
winter/shelf
orchard/press/866,532
orchard/press/738,564
orchard/press/599,600
orchard/press/473,645
orchard/press/332,728
orchard/press/238,767
orchard/sort/866,532
orchard/sort/738,564
orchard/sort/599,600
orchard/sort/495,645
orchard/sort/605,678
orchard/sort/708,743
orchard/sort/782,849
deck/west/241,402
deck/west/503,402
deck/east/734,401
deck/east/544,401
quay/786,444
quay/875,549
quay/970,606
orchard/north/985,602
orchard/north/1370,602
orchard/north/1455,569
orchard/north/1503,511
orchard/north/1533,436
orchard/north/1620,384
orchard/sluice/985,602
orchard/sluice/1370,602
orchard/sluice/1430,588
orchard/sluice/1544,666
orchard/sluice/1651,672
orchard/east/985,602
orchard/east/1370,602
orchard/east/1455,569
orchard/east/1503,511
orchard/east/1580,502
orchard/east/1696,534
winter/press/866,532
winter/press/822,584
winter/press/790,654
winter/press/770,742
winter/press/734,811
winter/press/662,879
winter/press/594,911
winter/press/539,923
winter/sort/866,532
winter/sort/755,533
winter/sort/636,550
winter/sort/522,586
winter/sort/446,625
winter/sort/343,649
winter/sort/245,648
winter/north/985,602
winter/north/1414,578
winter/north/1456,423
winter/north/1494,336
winter/tow/985,602
winter/tow/1368,602
winter/tow/1463,712
winter/tow/1536,758
winter/tow/1599,744
winter/east/985,602
winter/east/1414,581
winter/east/1443,518
winter/east/1550,509
winter/east/1635,472
winter/east/1734,465
winter/shelf/985,602
winter/shelf/948,531
winter/shelf/963,482
winter/shelf/1002,428
winter/shelf/1088,391
winter/shelf/1172,380
winter/shelf/1230,388
winter/shelf/1302,381
winter/shelf/1440,361
winter/shelf/1494,336
mews
field-post
stairs/565,292
stairs/697,402
berths/513,405
berths/732,398
berths/225,292
berths/460,288
berths/375,298
berths/295,281
berths/136,399
berths/617,410
berths/235,390
berths/296,408
berths/354,395
berths/427,410
berths/154,284
berths/533,286
berths/672,392
abbeyWay/951,517
abbeyWay/965,458
abbeyWay/1005,413
abbeyWay/1056,399
abbeyWay/1122,385
abbeyWay/1198,378
abbeyWay/1274,381
abbeyWay/1345,392
abbeyWay/1410,399
shops/381,256,1
shops/495,250,-1
shops/185,384,1
shops/433,433,-1
shops/568,387,1
trade/bronze clasp
trade/silk cord
trade/leather satchel
trade/waxed lining
station/bronze clasp
station/silk cord
station/leather satchel
station/waxed lining`.split("\n");

const checkpointBindings = {
  landmarks,
  landmarkIds,
  bookingRecord,
  kilnRecord,
  commissionRecord,
  freightRecord,
};

function packWorld(world, frame = false) {
  // A duplicated runtime ledger would silently split on the next load.
  const ledgers = new Set();
  for (const member of world.crew) {
    orchardRules.breach.validateChoice(member, world.tick);
    orchardRules.heroes.validate(member, world.tick);
    progression.validate(member);
    if (member.xp === undefined) continue;
    if (ledgers.has(member.xp)) throw Error("Shared experience ledger");
    ledgers.add(member.xp);
  }
  const encode = frame
    ? orchardRules.checkpoint.broadcastFrame
    : orchardRules.checkpoint.checkpoint;
  return JSON.stringify(
    encode(
      world,
      circuit[regionIndex(world)].id,
      orchardRules.equipment.equipmentRecord(world),
      checkpointBindings,
    ),
  );
}

// Only compatibility fixtures still write the original transport.
function packGraph(world, frame = false) {
  const equipped = new Set([...world.crew, ...(world.expedition?.crew ?? [])]);
  const ids = new Map();
  const records = [];
  // These maps are displayed in acquisition order. Jewel cycling uses it too.
  const ordered = new Set([
    "jewels",
    "stores",
    "deliveries",
    "lostKit",
    "basinReceipt",
    "lastKitLoss",
    "lostGear",
  ]);
  function link(value, field) {
    if (value === undefined) return [];
    if (value === null || typeof value !== "object") return value;
    const landmark = landmarkIds.get(value);
    if (landmark !== undefined) return [landmark];
    if (!ids.has(value)) {
      const index = ids.size;
      ids.set(value, index);
      const record = Array.isArray(value) ? [] : {};
      records.push(record);
      const citizen = equipped.has(value);
      const fields = Object.keys(value);
      if (frame && !Array.isArray(value) && !ordered.has(field)) fields.sort();
      for (const key of fields) {
        if (
          citizen &&
          world.jeweled !== undefined &&
          (key === "jewel" || key === "jewels") &&
          value[key] != null
        )
          continue;
        if (citizen && ["inlay", "grip", "harness", "loot"].includes(key)) continue;
        if (
          frame &&
          (key === "readyGear" || key === "fitRule" || key === "plans" || key === "nextRoll")
        )
          continue;
        if (frame && key === "retreatRule") record[key] = true;
        else if (value === world && key === "kiln" && world.kiln)
          record[key] = kilnRecord(world.kiln);
        else if (value === world && key === "freight" && world.freight)
          record[key] = freightRecord(world.freight);
        else if (value === world && key === "commission" && world.commission?.paths)
          record[key] = commissionRecord(world.commission);
        else if (key === "booking" && value.booking?.path && world.crew.includes(value))
          record[key] = link(bookingRecord(value.booking));
        else record[key] = link(value[key], key);
      }
    }
    return [ids.get(value)];
  }
  link(world);
  records[0].$schema = 3;
  records[0].$equipment = orchardRules.equipment.equipmentRecord(world);
  records[0].$stop = circuit[regionIndex(world)].id;
  return JSON.stringify(records);
}

// Older saves wrote regional trails inline. Match a whole trail after
// the home and optional lift points. Equal coordinates alone cannot
// identify a junction, since separate roads can start at the same place.
function restoreRegionalRoad(owner, key) {
  const road = owner[key];
  if (!road || landmarkIds.has(road)) return;
  const base = road.trail ?? road;
  if (landmarkIds.has(base)) return;
  if (
    ![road, base].every((path) => Array.isArray(path?.points) && path.points.every(Array.isArray))
  )
    throw Error("Invalid crew road");
  for (const trail of regionalPaths.values()) {
    const offset = base.points.length - trail.points.length;
    if (offset < 0 || offset > 2) continue;
    if (
      !(
        trail === hillTrails[2] &&
        eastGarden.every((key, i) => base.points[offset + i].join(",") === key)
      ) &&
      !trail.points.every(([x, y], i) => {
        const saved = base.points[offset + i];
        return saved[0] === x && saved[1] === y;
      })
    )
      continue;
    // Only replace a whole road if its timing and flags also match.
    const fixed =
      !offset &&
      Object.keys(base).length === Object.keys(trail).length &&
      Object.keys(trail).every(
        (field) =>
          field === "points" ||
          (field === "stops"
            ? base.stops.length === trail.stops.length &&
              trail.stops.every((stop, i) => base.stops[i] === stop)
            : base[field] === trail[field]),
      );
    if (fixed) {
      if (road.trail) road.trail = trail;
      else owner[key] = trail;
    }
    for (const [i, point] of trail.points.entries()) {
      const index = offset + i;
      if (road !== base && road.points[index] === base.points[index]) road.points[index] = point;
      if (!fixed) base.points[index] = point;
    }
    return;
  }
}

// Shots and shoves in flight store absolute coordinates on the old east stair.
function restoreGardenFight(pack) {
  const [x, y] = hillTrails[2].points.at(-1);
  const move = (left, base) =>
    left > 985 && base < 225 ? [x + (1340 - left), y + (base + 17)] : null;
  for (const [owner, key] of [
    [pack, "landing"],
    [pack.lastShove, "target"],
  ]) {
    const point = owner?.[key];
    if (Array.isArray(point)) owner[key] = move(point[0], point[1]) ?? point;
  }
  for (const [index, shot] of (pack.shots ?? []).entries()) {
    const point = move(shot.left, shot.base);
    if (point) pack.shots[index] = { ...shot, left: point[0], base: point[1] };
  }
}

function readGraph(records) {
  if (!Array.isArray(records) || !records[0] || Array.isArray(records[0]))
    throw Error("Invalid world records");
  const legacy = !Object.hasOwn(records[0], "$schema");
  const plainEquipment = records[0].$schema === 3;
  const equipment = records[0].$equipment;
  if (plainEquipment !== Object.hasOwn(records[0], "$equipment"))
    throw Error("Invalid equipment schema");
  delete records[0].$equipment;
  if (!legacy && !plainEquipment && records[0].$schema !== 2)
    throw Error("Unsupported world schema");
  delete records[0].$schema;
  const commission = records[0].commission;
  if (Array.isArray(commission) && commission.length !== 1)
    throw Error("Invalid commission reference");
  const plainCommission =
    !legacy && commission !== null && typeof commission === "object" && !Array.isArray(commission);
  const freight = records[0].freight;
  if (Array.isArray(freight) && freight.length !== 1) throw Error("Invalid freight reference");
  const plainFreight =
    !legacy && freight !== null && typeof freight === "object" && !Array.isArray(freight);
  const job = records[0].kiln;
  if (Array.isArray(job) && job.length !== 1) throw Error("Invalid kiln reference");
  const plainJob = !legacy && job !== null && typeof job === "object" && !Array.isArray(job);
  for (const record of records) {
    if (!record || typeof record !== "object") throw Error("Invalid world record");
    for (const [key, value] of Object.entries(record)) {
      if (
        record === records[0] &&
        ((plainCommission && key === "commission") ||
          (plainJob && key === "kiln") ||
          (plainFreight && key === "freight"))
      )
        continue;
      if (!Array.isArray(value)) {
        if (value !== null && typeof value === "object") throw Error("Invalid world field");
        continue;
      }
      if (!value.length) {
        record[key] = undefined;
        continue;
      }
      let [id] = value;
      if (
        value.length !== 1 ||
        !((!legacy && typeof id === "string") || (Number.isSafeInteger(id) && id >= 0))
      )
        throw Error("Broken world reference");
      if (legacy) id = legacyLandmarks[id] ?? id - legacyLandmarks.length;
      const target = typeof id === "string" ? landmarks.get(id) : records[id];
      if (!target) throw Error("Broken world reference");
      record[key] = target;
    }
  }
  return {
    world: records[0],
    legacy,
    plainEquipment,
    equipment,
    plainCommission,
    plainFreight,
    plainJob,
    job,
  };
}

function unpackWorld(text, names, arrivals = [], frame = false) {
  const data = JSON.parse(text);
  let decoded;
  if (Array.isArray(data)) decoded = readGraph(data);
  else {
    const restore = frame
      ? orchardRules.checkpoint.restoreFrame
      : orchardRules.checkpoint.restoreCheckpoint;
    const world = restore(data, checkpointBindings);
    if (world.expedition) {
      world.expedition.zoom = 1;
      world.expedition.focus = world.expedition.crew[0]?.deckPath.points[0] ?? basinGate;
    }
    decoded = {
      world,
      plainEquipment: true,
      equipment: data.equipment,
      plainCommission: world.commission != null,
      plainFreight: true,
      plainJob: true,
      job: world.kiln,
    };
  }
  const { world, legacy, plainEquipment, equipment, plainCommission, plainFreight, plainJob, job } =
    decoded;
  if (frame && Array.isArray(data)) {
    delete world.rotation;
    for (const member of world.crew) delete member.huntCondition;
    for (const scout of world.expedition?.crew ?? [])
      if (scout.retreatRule) scout.retreatRule = true;
    for (const notice of [
      world.notice,
      world.gateNotice,
      world.breakNotice,
      world.hawk?.notice,
      world.award?.notice,
    ])
      if (notice) notice[1] = orchardRules.checkpoint.publicNotice(notice[1]);
  }
  const stop = Array.isArray(data) ? world.$stop : data.stop;
  if (
    !Number.isSafeInteger(world.journeys) ||
    world.journeys < 0 ||
    (!legacy && stop !== circuit[regionIndex(world)].id)
  )
    throw Error("Incompatible circuit stop");
  delete world.$stop;
  const roster = [...names].sort().concat(arrivals);
  if (
    !Number.isSafeInteger(world.tick) ||
    world.tick < 1 ||
    world.crew.length !== roster.length ||
    world.crew.some((member, index) => member.name !== roster[index] || member.index !== index)
  )
    throw Error("Incompatible world or roster");
  validateHunt(world, frame);
  orchardRules.formations.validate(world);
  const seats = world.crew.map((m) => m.seat ?? m.index);
  if (
    new Set(seats).size !== seats.length ||
    seats.some(
      (seat) =>
        !Number.isSafeInteger(seat) || seat < 0 || seat >= Math.max(berths.length, seats.length),
    )
  )
    throw Error("Invalid deck seating");
  if (plainEquipment) orchardRules.equipment.restoreEquipment(world, equipment);
  for (const member of world.crew) {
    if (
      member.joinedAt !== undefined &&
      (!Number.isSafeInteger(member.joinedAt) ||
        member.joinedAt < 1 ||
        member.joinedAt > world.tick ||
        member.index < names.length)
    )
      throw Error("Invalid arrival tick");
    restoreRegionalRoad(member, "road");
    restoreRegionalRoad(member, "returnRoad");
  }
  if (world.kiln != null) {
    if (
      world.phase !== "travel" ||
      !Number.isSafeInteger(world.travel) ||
      world.travel < 0 ||
      world.travel >= journeyTicks
    )
      throw Error("Invalid kiln time");
    // Older snapshots linked to a full job graph. Resolve the original maker
    // before rebuilding the route, even if the supplies have already been spent.
    if (
      !plainJob &&
      (!world.crew.includes(world.kiln.maker) ||
        !Array.isArray(world.kiln.runs) ||
        world.kiln.runs.length !== 5 ||
        world.kiln.runs[0]?.points?.[0] !== berth(world.kiln.maker))
    )
      throw Error("Invalid legacy kiln job");
    world.kiln = restoreKiln(world.crew, plainJob ? job : kilnRecord(world.kiln));
    const maker = world.kiln.maker;
    if (
      maker.reserved ||
      maker.booking ||
      maker.garden ||
      maker.embroidery ||
      maker === world.hawk?.keeper ||
      maker === world.commission?.maker ||
      maker === world.commission?.client
    )
      throw Error("Invalid kiln assignment");
  }
  if (world.freight != null) world.freight = restoreFreight(world, world.freight, plainFreight);
  restoreBookings(world, plainCommission);
  for (const citizen of world.crew) orchardRules.equipment.validateGlass(citizen);
  if (!world.hunt) validateGarden(world);
  loot.validate(world, frame);
  orchardRules.jewels.bind(world);
  orchardRules.spotlight.validate(world, frame);
  const brace = world.brace;
  if (
    brace !== undefined &&
    (!Number.isSafeInteger(brace?.at) ||
      brace.at < 1 ||
      brace.at > world.tick ||
      world.tick - brace.at >= progression.braceTicks ||
      !Number.isSafeInteger(brace.by) ||
      !world.crew[brace.by])
  )
    throw Error("Invalid brace receipt");
  if (world.boar) orchardRules.combat.validate(world.boar, world.tick, world.crew);
  const field = world.expedition;
  if (field?.breach !== undefined)
    orchardRules.breach.validate(field.breach, world.crew.length, field.tick, world.tick);
  if (field)
    for (const site of field.sites) {
      orchardRules.combat.validate(site, field.tick, field.crew);
      const escorts = site.spirits ?? site.flankers;
      if (site.spirits !== undefined || site.flankers !== undefined) {
        if (
          (site.flankers !== undefined
            ? (site.engine !== "reaper" && site.engine !== "sower") ||
              site.danger !== site.engine ||
              site.spirits !== undefined
            : (site.guard !== "drake" && site.guard !== "keeper") || site.danger !== site.guard) ||
          !Array.isArray(escorts) ||
          escorts.length !== 2 ||
          (!site.hp && escorts.some((s) => s?.health))
        )
          throw Error("Invalid Basin escorts");
        orchardRules.frost.validate(site, field.tick, field.crew.length, site.engine ?? site.guard);
        for (const spirit of escorts) {
          if (site.engine === "sower" && spirit.windup) throw Error("Unexpected powder windup");
          if ((site.guard === "keeper" || site.engine === "reaper") && spirit.cast !== undefined) {
            if (!Number.isSafeInteger(spirit.castAim) || !field.crew[spirit.castAim])
              throw Error("Invalid escort target");
          } else if (spirit.castAim !== undefined) throw Error("Unexpected escort target");
        }
      }
    }
  for (const pack of [...(world.packs ?? []), ...(world.ahead ?? [])]) {
    if (pack) {
      const place = world.packs?.indexOf(pack) ?? -1;
      if (
        pack.snare !== undefined &&
        ((place !== 0 && place !== 2) ||
          pack.rank !== 1 ||
          !Number.isSafeInteger(pack.snare) ||
          !world.crew[pack.snare] ||
          !Number.isSafeInteger(pack.entry) ||
          pack.entry < 0 ||
          pack.entry > world.tick ||
          !Number.isSafeInteger(pack.rootUntil) ||
          pack.rootUntil < pack.entry + 1 + progression.snareTicks)
      )
        throw Error("Invalid snare receipt");
      const secondRank =
        place >= 0 && pack.rank === 1 ? packCapacity(pack, place, world.journeys) : 0;
      orchardRules.combat.validate(pack, world.tick, world.crew, world.nextLoot, secondRank);
    }
    if (
      pack?.shots !== undefined &&
      (!Array.isArray(pack.shots) || !pack.shots.every(loot.validShot))
    )
      throw Error("Invalid hunt projectile");
    if (
      pack?.hunters !== undefined &&
      (!Number.isSafeInteger(pack.hunters) ||
        pack.hunters < 0 ||
        pack.hunters > world.crew.length ||
        ![0, 2].includes(world.packs.indexOf(pack)))
    )
      throw Error("Invalid hunting party strength");
    if (pack?.guard === "keeper" && pack === world.packs?.[2] && trails(world) === hillTrails)
      restoreGardenFight(pack);
    if (pack) {
      const ahead = world.ahead?.includes(pack);
      const stop = circuit[regionIndex(world, Number(!!ahead))];
      const slot = (ahead ? world.ahead : world.packs).indexOf(pack);
      if (
        slot === 2 &&
        pack.started !== undefined &&
        (ahead ||
          !Number.isSafeInteger(pack.started) ||
          pack.started < 0 ||
          pack.started > world.tick ||
          !pack.flankers ||
          trails(world) !== ridgeTrails)
      )
        throw Error("Invalid den departure");
      const site =
        slot === 0 &&
        (stop.engine === "reaper" || stop.engine === "sower" || stop.engine === "dredger")
          ? stop.engine
          : slot === 0 && stop.id === "mere"
            ? "mere"
            : slot === 0 && stop.id === "rimewater"
              ? "ridge"
              : (slot === 0 || slot === 2) && !ahead && stop.id === "orchard"
                ? "orchard"
                : slot === 2 && (stop.guard === "drake" || stop.guard === "keeper")
                  ? stop.guard
                  : slot === 2 && stop.id === "rimewater"
                    ? "den"
                    : slot === 2 && stop.id === "rimewater-shelf"
                      ? "shelf"
                      : undefined;
      orchardRules.frost.validate(pack, world.tick, world.crew.length, site, pack.hunters);
    }
  }
  const ledgers = new Set();
  for (const member of world.crew) {
    programs.validate(member, world.tick, frame);
    if (!tactics.validFit(member, frame)) throw Error("Invalid fitting rule");
    if (!tactics.validPlan(member, frame)) throw Error("Invalid hunt plan");
    orchardRules.breach.validateChoice(member, world.tick);
    orchardRules.heroes.validate(member, world.tick);
    progression.validate(member);
    if (member.xp === undefined) continue;
    if (ledgers.has(member.xp)) throw Error("Shared experience ledger");
    ledgers.add(member.xp);
  }
  content.validateEvents(circuit[regionIndex(world)], world.packs, world.tick, roster);
  if (world.flywheel != null && ![true, false, 2, 3, 4, 5].includes(world.flywheel))
    throw Error("Invalid flywheel");
  if (
    world.expedition &&
    (typeof validateExpedition !== "function" || !validateExpedition(world, frame))
  )
    throw Error("Incompatible expedition");
  for (const site of field?.sites ?? []) {
    if (site.target != null && !field.crew.includes(site.target))
      throw Error("Invalid Basin target");
    // Older machines displayed the rotating fighter without saving a target.
    if (site.engine && site.charge && site.target == null) {
      const group = field.crew.filter((m) => m.site === site && m.state === "fight");
      if (group.length) site.target = group[site.hits % group.length];
    }
  }
  // The earliest Basin saves removed only the jewel on a fall. Check
  // the original kit above before converting that pending loss.
  if (
    (world.tailored === undefined || world.woven === undefined || world.jeweled === undefined) &&
    world.expedition
  ) {
    for (const scout of world.expedition.crew) {
      const owner = world.crew[scout.index];
      if (
        (owner.mantle ||
          owner.sash?.worn ||
          owner.laurel?.worn ||
          (world.jeweled === undefined && owner.jewel)) &&
        scout.casualties &&
        !scout.lostKit
      ) {
        scout.jewel = owner.jewel;
        scout.lostKit = loseFieldKit(scout);
      }
    }
  }
  loot.restoreMantles(world);
  for (const citizen of world.crew) {
    const pending = world.expedition?.crew[citizen.index].pendingHunting ?? 0;
    progression.migrate(citizen, pending / progression.riskXP);
    programs.validateDash(citizen);
    if (
      (citizen.cordial != null && !roster.includes(citizen.cordial)) ||
      (citizen.drinking != null &&
        (!roster.includes(citizen.drinking) ||
          citizen.cordial ||
          !citizen.load ||
          citizen.direction !== -1 ||
          !citizen.progress ||
          world.phase === "travel"))
    )
      throw Error("Invalid cordial");
    if (citizen.bottling != null) {
      const client = citizen.bottling;
      if (
        !world.crew.includes(client) ||
        !canBottle(world, citizen) ||
        pressTime(world, citizen) > 179 ||
        world.crew.some((other) => other !== citizen && other.bottling === client) ||
        (pressTime(world, citizen) >= 149
          ? client.cordial !== citizen.name
          : client.cordial != null)
      )
        throw Error("Invalid bottling shift");
    }
    const trip = citizen.transfer;
    if (
      trip?.wait != null &&
      (!Number.isSafeInteger(trip.wait) ||
        trip.wait < 0 ||
        (trip.wait > 0 &&
          (world.phase === "boarding" || earlyBoarding(world, citizen)
            ? trip.at !== 0
            : world.phase !== "unloading" || trip.at !== trip.path.length)) ||
        trip.wait >
          Math.max(
            // Each reservation excludes at most eight adjacent start ticks.
            world.crew.length > 20 ? 8 * (world.crew.length - 1) : 0,
            Math.ceil(
              Math.max(...world.crew.map((m) => m.transfer?.path.length ?? 0)) /
                orchardRules.deck.pace,
            ),
          ))
    )
      throw Error("Invalid gangway wait");
    if (citizen.sashOrder) {
      if (citizen.loomOrder) throw Error("Invalid court commission");
      citizen.loomOrder = { ...citizen.sashOrder, kind: "sash" };
      delete citizen.sashOrder;
    }
    const order = citizen.loomOrder;
    if (
      order &&
      (!["sash", "laurel"].includes(order.kind) ||
        !world.stores ||
        citizen[order.kind] ||
        (order.maker &&
          !world.crew.some(
            (hand) =>
              hand.name === order.maker &&
              hand.embroidery?.client === citizen &&
              (hand.embroidery.kind ?? "sash") === order.kind,
          )))
    )
      throw Error("Invalid court commission");
    for (const piece of [order, citizen.sash, citizen.laurel]) {
      if (!piece) continue;
      if (
        !Number.isSafeInteger(piece.at) ||
        piece.at < 1 ||
        piece.at > world.tick ||
        (piece !== order && (typeof piece.worn !== "boolean" || !roster.includes(piece.maker)))
      )
        throw Error("Invalid court commission");
    }
    if (citizen.basinStyle != null && !Object.hasOwn(basinStyles, citizen.basinStyle))
      throw Error("Unknown hunting style");
    if (citizen.find != null && !orchardRules.jewels.validFind(citizen.find))
      throw Error("Invalid jewel find");
    if (world.jeweled === undefined)
      for (const [kind, item] of Object.entries(citizen.jewels ?? {})) {
        if (typeof item === "number") {
          const piece = ownedJewel(citizen.name, kind, item);
          citizen.jewels[kind] = piece;
          if (citizen.jewel?.kind === kind) citizen.jewel = piece;
        } else if (
          !item ||
          (item.amber != null && item.amber !== true) ||
          (item.opal != null && (item.opal !== true || item.amber)) ||
          item.kind !== kind ||
          item.owner !== citizen.name ||
          item.id !== ownedJewel(citizen.name, kind, item.rank).id
        )
          throw Error("Invalid jewel ownership");
      }
    if (
      (citizen.jewel && citizen.jewels?.[citizen.jewel.kind] !== citizen.jewel) ||
      (citizen.jewelStored != null &&
        (citizen.jewel || !Object.hasOwn(citizen.jewels ?? {}, citizen.jewelStored)))
    )
      throw Error("Invalid jewel selection");
    citizen.look ??= startingLook(citizen.name, citizen.identity);
    citizen.look.hair ??= null;
    citizen.look.garment ??= null;
    const { face, dye, hair, garment } = citizen.look;
    if (
      !Number.isInteger(face) ||
      face < 0 ||
      face >= foundingCast.length ||
      (citizen.collarOnly !== undefined && typeof citizen.collarOnly !== "boolean") ||
      (hair !== null && (typeof hair !== "string" || !Object.hasOwn(hairstyles, hair))) ||
      (garment !== null && (typeof garment !== "string" || !Object.hasOwn(garments, garment))) ||
      (dye !== null && !Object.hasOwn(clothDyes, dye))
    )
      throw Error("Invalid citizen appearance");
  }
  orchardRules.court.restore(world);
  orchardRules.jewels.migrate(world);
  if (!frame) {
    // The earliest Basin saves kept no receipt for a fall. Write it
    // before numbering, as for the mantle and jewel above.
    if (world.kitVersion === undefined)
      for (const scout of world.expedition?.crew ?? []) {
        const owner = world.crew[scout.index];
        if ((owner.inlay || owner.grip) && scout.casualties && !scout.lostKit) {
          // Some field copies have already cleared the owner's trophies.
          loseFieldKit(scout);
          scout.lostKit = previewFieldLoss(owner).lost;
        }
      }
    orchardRules.glass.migrate(world);
  }
  return world;
}

function openWorld(names, heroStart = false) {
  let previous;
  let writable = true;
  function disable(error) {
    writable = false;
    console.warn("Orchard Lock: local saving disabled", error);
    document.getElementById("save-status").hidden = false;
  }
  function checkpoint() {
    if (!writable) return;
    try {
      if (localStorage.getItem(saveKey) !== previous) throw Error("Another tab changed the save");
      const next = packWorld(world);
      if (next !== previous) localStorage.setItem(saveKey, next);
      previous = next;
    } catch (error) {
      disable(error);
    }
  }
  let world;
  try {
    previous = localStorage.getItem(saveKey);
    if (previous !== null) world = unpackWorld(previous, names);
  } catch (error) {
    disable(error);
  }
  if (!world) {
    world = valley(names, true, lockCircuit, heroStart);
    stepTown(world);
  }
  return { world, checkpoint };
}
function validateHunt(world, frame) {
  const f = world.hunt;
  const bad = () => {
    throw Error("Invalid hunt checkpoint");
  };
  if (world.enterHunt !== undefined && (world.enterHunt !== true || f)) bad();
  if (f === undefined) return;
  const { tick, crew } = world;
  const valid = (x, n, min = 0) => Number.isSafeInteger(x) && x >= min && x <= n;
  const point = (a) =>
    a && valid(a.x, 1920) && valid(a.y, 1080) && valid(a.px, 1920) && valid(a.py, 1080);
  const member = (i) => valid(i, crew.length - 1);
  if (
    !f ||
    (f.basin !== undefined && (f.basin !== true || regionIndex(world) !== 5)) ||
    !world.voyage ||
    world.expedition ||
    !["landing", "travel"].includes(world.phase) ||
    (world.phase === "travel"
      ? world.open !== 0 || !valid(world.travel, 199)
      : !valid(world.open, 1500, 1)) ||
    !Array.isArray(f.party) ||
    f.party.length !== crew.length ||
    !Array.isArray(f.foes) ||
    f.foes.length !== 13 + 4 * Math.floor(crew.length / 12) ||
    !Array.isArray(f.fx) ||
    f.fx.length > 2 * crew.length ||
    !Array.isArray(f.drops) ||
    f.drops.length > f.foes.length * 4 ||
    !valid(f.slain, tick * 50)
  )
    bad();
  const enemy = (i) => valid(i, f.foes.length - 1);
  for (const [i, h] of f.party.entries()) {
    if (
      !point(h) ||
      !crew[i].school ||
      !valid(crew[i].life, 200) ||
      !valid(h.prey, f.foes.length - 1, -1) ||
      !valid(h.path, 48) ||
      !valid(h.next, tick + 20) ||
      !valid(h.rest, tick + 40) ||
      !valid(h.evade, tick + 4) ||
      !valid(h.hit, tick, -100) ||
      !valid(h.swing, tick, -100) ||
      Math.abs(h.face) !== 1 ||
      !valid(h.haul, 4) ||
      !valid(h.scraps ?? 0, 24) ||
      (h.primed !== undefined && typeof h.primed !== "boolean") ||
      typeof h.wager !== "boolean" ||
      typeof h.home !== "boolean"
    )
      bad();
  }
  const firstBlast = f.basin ? 1 : guardianStart[regionIndex(world)];
  for (const e of f.foes)
    if (
      !point(e) ||
      !valid(e.camp, 3) ||
      (e.blast !== undefined && (!e.boss || !valid(e.blast, firstBlast + 2, firstBlast))) ||
      !valid(e.windup, e.boss ? 18 : 13) ||
      !valid(e.health, e.max) ||
      !valid(e.max, 10000, 1) ||
      !valid(e.phase, 3, 1) ||
      !valid(e.ax, 1920) ||
      !valid(e.ay, 1080) ||
      !valid(e.tx, 1920) ||
      !valid(e.ty, 1080) ||
      !valid(e.rootUntil, tick + 12) ||
      !valid(e.next, tick + 80) ||
      !valid(e.hit, tick, -100) ||
      !valid(e.fall, tick, -100) ||
      !valid(e.swing, tick, -100) ||
      Math.abs(e.face) !== 1 ||
      typeof e.elite !== "boolean" ||
      typeof e.boss !== "boolean"
    )
      bad();
  for (const c of f.fx)
    if (
      !c ||
      (c.forged !== undefined && c.forged !== true) ||
      !member(c.owner) ||
      !enemy(c.target) ||
      !valid(c.at, tick, tick - 9) ||
      !Array.isArray(c.links) ||
      c.links.length > 7 ||
      c.links.some((i) => !enemy(i))
    )
      bad();
  const serials = new Set(crew.flatMap((m) => (m.loot ?? []).map((p) => p.id)));
  for (const d of f.drops) {
    if (
      !d ||
      !member(d.owner) ||
      !valid(d.at, tick, tick - 139) ||
      !valid(d.x, 1920) ||
      !valid(d.y, 1080) ||
      typeof d.taken !== "boolean" ||
      !["magic", "rare", "unique"].includes(d.kind) ||
      !valid(d.serial, world.nextLoot - 1, 1) ||
      (!d.taken && serials.has(d.serial)) ||
      (!frame && !valid(d.roll, world.nextRoll - 1, 1))
    )
      bad();
    serials.add(d.serial);
  }
}
