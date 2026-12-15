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
  if (citizen.sash) {
    offer("sash", citizen.sash.worn ? "Put away silver sash" : "Wear silver sash", () => {
      citizen.sash.worn = !citizen.sash.worn;
    });
  } else if (citizen.sashOrder && !citizen.sashOrder.maker) {
    offer("sash", "Cancel silver sash order", () => {
      world.stores.Flax += 3;
      world.stores.Silver += 2;
      citizen.sashOrder = null;
    });
  } else if (!citizen.sashOrder && world.stores?.Flax >= 3 && world.stores.Silver >= 2) {
    offer("sash", "Order sash · 3 flax, 2 silver", () => {
      world.stores.Flax -= 3;
      world.stores.Silver -= 2;
      citizen.sashOrder = { at: world.tick };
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
    });
  }
  const dyes = [null, ...Object.keys(clothDyes)];
  const dye = dyes[(dyes.indexOf(citizen.look.dye) + 1) % dyes.length];
  offer("dye", dye ? `Dye clothes ${dye}` : "Restore original colours", () => {
    citizen.look.dye = dye;
  });
  if (citizen.mantle)
    offer(
      "mantle",
      citizen.collarOnly ? "Wear the full mantle" : "Wear just the fur collar",
      () => {
        citizen.collarOnly = !citizen.collarOnly;
      },
    );
  const jewels = Object.keys(citizen.jewels ?? {});
  if (citizen.jewel) {
    const { kind, rank } = citizen.jewel;
    offer("storeJewel", `Remove ${bankGuards[kind].loot[rank - 1].toLowerCase()}`, () => {
      citizen.jewelStored = kind;
      citizen.jewel = null;
    });
  }
  if (jewels.length > 1 || citizen.jewelStored) {
    const kind =
      citizen.jewelStored ?? jewels[(jewels.indexOf(citizen.jewel?.kind) + 1) % jewels.length];
    const { rank } = citizen.jewels[kind];
    offer("jewel", `Wear ${bankGuards[kind].loot[rank - 1].toLowerCase()}`, () => {
      citizen.jewel = citizen.jewels[kind];
      citizen.jewelStored = null;
    });
  }
  if (citizen.role < 5 || citizen.rescue) return choices;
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
        : regionIndex(world) === 4
          ? "Spend 1 glass to raise the road and fill the spring"
          : `Spend 1 glass to raise the ${shortcutName(world)}`,
      () => {
        citizen.divert = divert;
      },
    );
  }
  if (citizen.role !== 6) {
    const call = !(citizen.callHawk ?? citizen.send);
    offer("hawk", call ? "Call hawk after first kill" : "Carry glass home", () => {
      citizen.callHawk = call;
    });
  }
  if (citizen.role === 6 && world.journeys % 2) {
    if (world.packs[1].operator || citizen.direction < 0) return choices;
    const tow = !(citizen.tow ?? citizen.offer);
    const geared = regionIndex(world) !== 3 && !!world.capstan;
    const use =
      regionIndex(world) === 3
        ? "Ring the bell for 1 glass"
        : geared
          ? "Run the tow with the capstan"
          : "Give glass for the tow";
    offer("tow", tow ? use : geared ? "Leave the tow idle" : "Keep the river glass", () => {
      citizen.tow = tow;
    });
  } else {
    offer(
      "risk",
      citizen.deep
        ? "Return with one glass"
        : atSluice(world, citizen)
          ? "Drain the channel"
          : "Stay for a second glass",
      () => {
        citizen.divert = false;
        citizen.deep = !citizen.deep;
      },
    );
  }
  if (
    citizen.progress > 0 &&
    citizen.direction > 0 &&
    !citizen.recall &&
    world.phase === "landing"
  ) {
    offer("home", "Return now", () => {
      citizen.recall = true;
    });
  }
  return choices;
}

function issueOrder(world, name, id) {
  const citizen = world.crew.find((member) => member.name === name);
  if (!citizen) return false;
  const style = Object.keys(basinStyles).find((key) => key.toLowerCase() === id);
  if (style) {
    if (!availableOrders(world, citizen).some((choice) => choice.id === "style")) return false;
    citizen.basinStyle = style;
    world.notice = [name, "Equipped " + id];
    return true;
  }
  const order = availableOrders(world, citizen).find((choice) => choice.id === id);
  if (!order) return false;
  order.apply();
  const next = id === "trail" || id === "duty";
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
