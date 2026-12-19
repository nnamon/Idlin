function requestedTrail(world, destination) {
  const next = world.ahead ?? newPacks(regionIndex(world, 1));
  return [
    next[0].engine ? `${fieldEngines[next[0].engine].name.toLowerCase()} trail` : "hart trail",
    "waterworks",
    next[2].guard
      ? `${bankGuards[next[2].guard].name.toLowerCase()} trail`
      : world.journeys % 2
        ? "heron trail"
        : "lynx trail",
  ][destination];
}
function availableOrders(world, citizen) {
  const choices = [];
  function offer(id, label, apply) {
    choices.push({ id, label, apply });
  }
  if (world.hunt) {
    const next = citizen.school === "sun" ? "storm" : citizen.school === "storm" ? "frost" : "sun";
    offer(
      "style",
      "Equip " + { sun: "Cleave", storm: "Chain Lightning", frost: "Frost Nova" }[next],
      () => orchardRules.heroes.equip(citizen, "hero " + next),
    );
    const zone = citizen.zone === "edge" ? "keep" : citizen.zone === "keep" ? "titan" : "edge";
    offer("trail", zone === "edge" ? "Hunt outskirts" : "Hunt " + zone + " · stake gear", () =>
      orchardRules.breach.order(citizen, "risk " + zone),
    );
    offer("risk", citizen.guarding ? "Press the attack" : "Dodge ground attacks", () =>
      orchardRules.breach.order(citizen, citizen.guarding ? "risk press" : "risk guard"),
    );
    if (world.phase === "landing" && citizen.life && !world.hunt.party[citizen.index].home)
      offer("home", "Return to bank and heal", () => {
        citizen.recall = true;
      });
    return choices;
  }
  if (
    !citizen.fighting &&
    !citizen.rescue &&
    !citizen.transfer &&
    (citizen.role < 5 || citizen.role === 6 || !citizen.progress)
  ) {
    const styles = Object.keys(basinStyles);
    const next = styles[(styles.indexOf(citizen.basinStyle ?? "Sword") + 1) % styles.length];
    offer("style", "Equip " + next.toLowerCase(), () => {
      citizen.basinStyle = next;
    });
  }
  for (const [kind, name, cost] of [
    ["sash", "silver sash", { Flax: 3, Silver: 2 }],
    ["laurel", "laurel cloak", { Wool: 4, Hemp: 2 }],
  ]) {
    const piece = citizen[kind],
      request = citizen.loomOrder;
    const bill = Object.entries(cost);
    if (piece && world.expedition) continue;
    if (piece)
      offer(kind, (piece.worn ? "Put away " : "Wear ") + name, () => {
        orchardRules.court.toggle(citizen, kind);
      });
    else if (request?.kind === kind && !request.maker)
      offer(kind, "Cancel " + name + " order", () => {
        for (const [material, n] of bill) world.stores[material] += n;
        citizen.loomOrder = null;
      });
    else if (!request && bill.every(([material, n]) => world.stores?.[material] >= n)) {
      const price = bill.map(([m, n]) => n + " " + m.toLowerCase()).join(", ");
      offer(kind, "Order " + name + " · " + price, () => {
        for (const [material, n] of bill) world.stores[material] -= n;
        citizen.loomOrder = { kind, at: world.tick };
      });
    }
  }
  const brewer = world.crew.find((m) => m.bottling === citizen);
  const recipe = { Pears: 3, Salt: 1, Reeds: 2 };
  if (brewer && pressTime(world, brewer) <= 127) {
    offer("cordial", "Cancel pear cordial", () => {
      for (const [item, count] of Object.entries(recipe)) world.stores[item] += count;
      brewer.bottling = null;
    });
  } else if (
    !brewer &&
    !citizen.cordial &&
    !citizen.drinking &&
    Object.entries(recipe).every(([item, count]) => world.stores?.[item] >= count)
  ) {
    const hand = world.crew
      .filter((m) => canBottle(world, m) && !m.bottling && pressTime(world, m) <= 127)
      .sort((a, b) => pressTime(world, b) - pressTime(world, a))[0];
    if (hand)
      offer("cordial", "Pear cordial · 3 pears, 1 salt, 2 reeds", () => {
        for (const [item, count] of Object.entries(recipe)) world.stores[item] -= count;
        hand.bottling = citizen;
      });
  }
  const duty = citizen.preference === 1 ? -1 : citizen.preference + 1;
  offer("duty", ["Prefer quay work", "Take turns", "Prefer expeditions"][duty + 1], () => {
    citizen.destination = null;
    citizen.preference = duty;
  });
  const destination = ((citizen.destination ?? -1) + 1) % 3;
  const trail = requestedTrail(world, destination);
  offer("trail", `Request the ${trail}`, () => {
    citizen.preference = 1;
    citizen.destination = destination;
  });
  offer("kit", citizen.bootsFirst ? "Fit glass blade first" : "Fit runner’s kit first", () => {
    citizen.bootsFirst = !citizen.bootsFirst;
  });
  offer("press", citizen.makeRosin ? "Leave the press rota" : "Join the winter press", () => {
    citizen.makeRosin = !citizen.makeRosin;
  });
  if (
    !citizen.client &&
    !citizen.creditor &&
    world.commission?.maker !== citizen &&
    world.commission?.client !== citizen
  ) {
    if (fitted(citizen) === 3) {
      offer("lend", citizen.lend ? "Withdraw glass offer" : "Offer glass for a fitting", () => {
        citizen.lend = !citizen.lend;
      });
    } else if (!fitted(citizen)) {
      offer(
        "borrow",
        citizen.requestFit ? "Cancel fitting request" : "Borrow for first fitting",
        () => {
          citizen.requestFit = !citizen.requestFit;
        },
      );
    }
  }
  if (citizen.role === 4) {
    offer(
      "salvage",
      citizen.salvage
        ? "Reserve salvage gear"
        : world.counterweight
          ? "Use counterweight at flood"
          : "Spend a fitting at flood",
      () => {
        citizen.salvage = !citizen.salvage;
      },
    );
  }
  for (const [part, options, labels] of [
    [
      "hair",
      hairstyles,
      ["Restore original hair", "Braid hair", "Tie hair up", "Crop hair", "Wear flowers"],
    ],
    [
      "garment",
      garments,
      [
        "Restore original outfit",
        "Wear work apron",
        "Wear long gown",
        "Wear short coat",
        "Wear fleece collar",
      ],
    ],
  ]) {
    const choices = [null, ...Object.keys(options)];
    let next = (choices.indexOf(citizen.look[part]) + 1) % choices.length;
    if (options[choices[next]] === citizen.look.face) next = (next + 1) % choices.length;
    offer(part, labels[next], () => {
      citizen.look[part] = choices[next];
      if (citizen.look.floweringHem && citizen.basinOriginal)
        citizen.basinOriginal[part] = choices[next];
    });
  }
  const dyes = [null, ...Object.keys(clothDyes)];
  const dye = dyes[(dyes.indexOf(citizen.look.dye) + 1) % dyes.length];
  offer("dye", dye ? `Dye clothes ${dye}` : "Restore original colours", () => {
    citizen.look.dye = dye;
    if (citizen.look.floweringHem && citizen.basinOriginal) citizen.basinOriginal.dye = dye;
  });
  if (citizen.mantle && !citizen.laurel?.worn)
    offer(
      "mantle",
      citizen.collarOnly ? "Wear the full mantle" : "Wear just the fur collar",
      () => {
        citizen.collarOnly = !citizen.collarOnly;
      },
    );
  const jewels = world.expedition ? [] : Object.keys(citizen.jewels ?? {});
  const locked = orchardRules.jewels.locked(citizen);
  if (!world.expedition && citizen.jewel && !locked) {
    const bare =
      world.phase === "travel" && !world.expedition && !citizen.jewel.amber && !citizen.jewel.opal;
    if (bare && world.stores?.Opal >= 6 && world.stores.Silver >= 2) {
      offer("setOpal", "Set 6 opal, 2 silver · " + opalBenefit(citizen.jewel), () => {
        world.stores.Opal -= 6;
        world.stores.Silver -= 2;
        citizen.jewel.opal = true;
      });
    }
    if (bare && world.stores?.Amber >= 2 && world.stores.Silver >= 1) {
      offer("setAmber", "Set 2 amber, 1 silver · " + amberBenefit(citizen.jewel), () => {
        world.stores.Amber -= 2;
        world.stores.Silver--;
        citizen.jewel.amber = true;
      });
    }
    const { kind, rank } = citizen.jewel;
    offer("storeJewel", `Remove ${bankGuards[kind].loot[rank - 1].toLowerCase()}`, () => {
      orchardRules.jewels.setWorn(citizen, null);
    });
  }
  if (!locked && (jewels.length > 1 || (!citizen.jewel && jewels.length))) {
    const kind =
      citizen.jewelStored ?? jewels[(jewels.indexOf(citizen.jewel?.kind) + 1) % jewels.length];
    const { rank } = citizen.jewels[kind];
    offer("jewel", `Wear ${bankGuards[kind].loot[rank - 1].toLowerCase()}`, () => {
      orchardRules.jewels.setWorn(citizen, kind);
    });
  }
  if (citizen.role < 5 || citizen.rescue) return choices;
  if (
    canCloseValve(world, citizen) &&
    citizen.road.length - citizen.progress > valveDistance + 40
  ) {
    const pack = world.packs[2];
    if (!pack.valve)
      offer("valve", "Cool the ford · stop for 1.8 s", () => {
        pack.valve = { by: citizen.name };
      });
    else if (pack.valve.by === citizen.name && pack.valve.started == null)
      offer("valve", "Leave the valve open", () => {
        delete pack.valve;
      });
  }
  if (
    atSluice(world, citizen) &&
    !citizen.seal &&
    !world.packs[1].donor &&
    !world.packs[1].released &&
    citizen.direction > 0
  ) {
    const divert = !(citizen.divert ?? citizen.offer);
    offer(
      "abbey",
      !divert
        ? "Keep the sluice glass"
        : stopAt(world).id === "steps"
          ? "Spend 1 glass to raise the road and fill the spring"
          : `Spend 1 glass to raise the ${shortcutName(world)}`,
      () => {
        citizen.divert = divert;
      },
    );
  }
  if (citizen.role !== 6) {
    const paired = citizen.huntPlan !== "pair";
    offer("plan", paired ? "Stay with help · over 15 s left" : "Stay alone · over 15 s left", () =>
      tactics.configure(citizen, paired ? "hunt pair" : "hunt timed"),
    );
    const call = !(citizen.callHawk ?? citizen.send);
    offer("hawk", call ? "Call hawk after first kill" : "Carry glass home", () => {
      citizen.callHawk = call;
    });
  }
  if (citizen.role === 6 && world.journeys % 2) {
    if (world.packs[1].operator || citizen.direction < 0) return choices;
    const tow = !(citizen.tow ?? citizen.offer);
    const geared = stopAt(world).event !== "bell" && !!world.capstan;
    const use =
      stopAt(world).event === "bell"
        ? "Light the ice and clear the fog · 1 glass"
        : geared
          ? "Run the tow with the capstan"
          : "Give glass for the tow";
    offer("tow", tow ? use : geared ? "Leave the tow idle" : "Keep the river glass", () => {
      citizen.tow = tow;
    });
  } else {
    offer(
      "risk",
      citizen.huntPlan && citizen.role !== 6
        ? citizen.huntPlan === "first"
          ? "Stay for the leader"
          : "Return after one kill"
        : citizen.deep
          ? "Return with one glass"
          : atSluice(world, citizen)
            ? "Drain the channel"
            : "Stay for a second glass",
      () => {
        citizen.divert = false;
        if (citizen.role !== 6 && citizen.huntPlan)
          tactics.configure(citizen, citizen.huntPlan === "first" ? "hunt second" : "hunt first");
        else citizen.deep = !citizen.deep;
      },
    );
  }
  if (
    citizen.progress > 0 &&
    citizen.direction > 0 &&
    !citizen.recall &&
    world.phase === "landing"
  ) {
    const valve = world.packs[2].valve;
    const turning = valve?.by === citizen.name && world.tick - valve.started < valveTicks;
    offer("home", turning ? "Return after closing the valve" : "Return now", () => {
      if (valve?.by === citizen.name && valve.started == null) delete world.packs[2].valve;
      citizen.recall = true;
    });
  }
  return choices;
}

function issueOrder(world, name, id) {
  const citizen = world.crew.find((member) => member.name === name);
  if (!citizen) return false;
  if (/^(?:hoist|bind|starch|reel|fletch) /.test(id)) return loot.rig(world, citizen, id);
  if (id.startsWith("reforge ")) return loot.reforge(world, citizen, id);
  if (id.startsWith("temper ")) return loot.temper(world, citizen, id);
  if (/^(ready|wear|store|stash|take|salvage|discard|give|accept) /.test(id))
    return loot.order(world, citizen, id);
  if (id.startsWith("fit ")) return tactics.configureFit(citizen, id.slice(4));
  if (id.startsWith("hunt ") || id.startsWith("stay ")) {
    if (!tactics.configure(citizen, id)) return false;
    world.notice = [name, tactics.intention(citizen)];
    return true;
  }
  const style = Object.keys(basinStyles).find((key) => key.toLowerCase() === id);
  if (style && !world.hunt) {
    if (!availableOrders(world, citizen).some((choice) => choice.id === "style")) return false;
    citizen.basinStyle = style;
    world.notice = [name, "Equipped " + id];
    return true;
  }
  const order = availableOrders(world, citizen).find((choice) => choice.id === id);
  if (!order) return false;
  order.apply();
  const next = !world.hunt && (id === "trail" || id === "duty");
  world.notice = [
    name,
    next
      ? `${order.label} next landing`
      : id === "borrow" && citizen.requestFit
        ? "Requested fitting · repay next glass"
        : order.label,
  ];
  return true;
}
