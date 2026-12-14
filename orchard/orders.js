function availableOrders(world, citizen) {
  const choices = [];
  function offer(id, label, apply) {
    choices.push({ id, label, apply });
  }
  const duty = citizen.preference === 1 ? -1 : citizen.preference + 1;
  offer("duty", ["Prefer quay work", "Take turns", "Prefer expeditions"][duty + 1], () => {
    citizen.destination = null;
    citizen.preference = duty;
  });
  const destination = ((citizen.destination ?? -1) + 1) % 3;
  const trail = ["hart trail", "waterworks", world.journeys % 2 ? "heron trail" : "lynx trail"][
    destination
  ];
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
  if (citizen.role < 5 || citizen.rescue) return choices;
  if (
    atSluice(world, citizen) &&
    !citizen.seal &&
    !world.packs[1].donor &&
    !world.packs[1].released &&
    citizen.direction > 0
  ) {
    const divert = !(citizen.divert ?? citizen.offer);
    offer("abbey", divert ? "Give glass to the abbey" : "Keep the sluice glass", () => {
      citizen.divert = divert;
    });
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
    offer("tow", tow ? "Give glass for the tow" : "Keep the river glass", () => {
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
