// The owner broadcasts names and snapshots. Everything here belongs to the viewer.
function routeFraction(world, member) {
  const { work, rescue, transfer } = member;
  if (work?.drive) return work.at / work.path.length;
  if (rescue)
    return world.ferry.returning
      ? 0.75 + (0.25 * rescue.at) / rescue.path.length
      : (0.25 * rescue.at) / rescue.path.length + (0.5 * world.ferry.slide) / world.ferry.duration;
  if (world.phase === "travel") return world.travel / journeyTicks;
  if (transfer) return transfer.at / transfer.path.length;
  return member.progress / member.road.length;
}

// A delivery later in the tick can change what the lift is waiting for.
function liftSupply(world) {
  if (!world.fuel) return world.parts ? "Waiting for fuel" : "Waiting for fuel and fittings";
  if (!world.parts) return "Waiting for fittings";
  return world.parts === 1 ? "Fuel and fitting ready" : "Fuel and fittings ready";
}

function workshopSupply(world, member) {
  const still = member.role === 2;
  if ((still ? world.fuel : world.parts) >= 3)
    return still ? "Fuel store full" : "Fittings store full";
  const input = still ? "oil" : "iron";
  const batch = world.crew.length < 10 ? 1 : 2;
  let available = world[input];
  // Earlier hands get the first complete batches. A partial batch stays in store.
  for (const other of world.crew) {
    if (other === member || available < batch) break;
    if (other.role === member.role && other.action === member.action) available -= batch;
  }
  if (available >= batch) return still ? "Oil ready" : "Iron ready";
  if (batch === 1) return "Waiting for " + input;
  return (available ? "Waiting for 1 more " : "Waiting for 2 ") + input;
}

function workerActivity(world, member) {
  if (
    world.phase === "landing" &&
    ((member.role === 2 && member.action === "Tending the still") ||
      (member.role === 3 && member.action === "Tending the forge"))
  )
    return workshopSupply(world, member);
  if (member.action === "Waiting for parts" && member.role === 4 && world.phase === "landing")
    return liftSupply(world);
  if (member.action === "Refining oil") return "Refining oil into fuel";
  if (member.action === "Forging fittings") return "Forging iron fittings";
  return activityLabel(member.action);
}

function crewReport(world, member, field, exposed) {
  const ward = field && tendingWard(member, world.tick);
  const danger =
    dangerFor(world, member, field) ||
    (field
      ? member.state === "stranded"
        ? "Left behind"
        : member.run &&
            world.tick + Math.ceil(member.run / (member.bundle ? basinPace * 0.85 : basinPace)) >=
              basinDeadline
          ? "Departure"
          : ""
      : exposed?.includes(member)
        ? "Floodplain"
        : "");
  let action, progress;
  if (field) {
    action = ward ? "At the shield" : fieldActivity(member, world);
    progress = ward
      ? wardStroke(member, world.tick) / wardCycle
      : member.deckAt
        ? member.deckAt / member.deckPath.length
        : member.run / member.site.road.length;
  } else {
    action = returnReasons[member.action] ? "Returning" : workerActivity(world, member);
    progress = routeFraction(world, member);
  }
  return { ward, danger, action, progress: Math.max(0, Math.min(1, progress || 0)) };
}

function createBand() {
  const band = get("crew-band");
  const layer = get("locators");
  new ResizeObserver(([entry]) =>
    band.style.setProperty("--log-height", entry.contentRect.height + "px"),
  ).observe(get("log"));
  const slots = [];
  function add(parent, tag) {
    const child = document.createElement(tag);
    parent.append(child);
    return child;
  }
  const group = add(layer, "span");
  group.hidden = true;
  function set(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }
  function slot(index) {
    if (slots[index]) return slots[index];
    const row = add(band, "li");
    const mark = add(layer, "span");
    const number = add(row, "small");
    number.textContent = String(index + 1).padStart(2, "0");
    const entry = { row, mark, number, label: add(row, "strong"), job: add(row, "span") };
    slots.push(entry);
    return entry;
  }
  let lastWorld, lastTick, lastSelection, lastZoom;
  function refresh(world, field, exposed) {
    band.classList.toggle(
      "packed",
      !field &&
        world.phase === "travel" &&
        world.crew.length > 15 &&
        world.crew.some((m) => citizenLabel(m.name).length > 15),
    );
    const ashore = !field && (world.phase === "landing" || world.phase === "boarding");
    const press = ashore && world.crew.length > 5 && workplace(world, 0) === snowRoads[0];
    band.classList.toggle("press", press);
    band.classList.toggle("mere", press && stopAt(world).id === "mere");
    band.classList.toggle(
      "mine",
      ashore && world.crew.length > 10 && workplace(world, 1) === roads[1],
    );
    band.classList.toggle("valley", field && world.zoom === 1);
    for (const member of world.crew) {
      const entry = slot(member.index);
      const { row, mark, label, job, number } = entry;
      const status = crewReport(world, member, field, exposed);
      const { ward, danger, action, progress } = status;
      entry.grouped = ward && !danger;
      const dye = clothDyes[member.look.dye]?.[2] ?? "#e2cea0";
      for (const element of [row, mark]) {
        element.style.setProperty("--cloth", dye);
        element.classList.toggle("threat", !!danger);
      }
      row.classList.toggle("tracked", member === selected);
      row.style.setProperty("--done", Math.round(progress * 100) + "%");
      set(label, citizenLabel(member.name));
      row.classList.toggle("long-name", label.textContent.length > 20);
      const hurt =
        field && member.wounds && member.run && !danger.includes("/5") && member.state !== "fallen"
          ? " · " + member.wounds + "/5 wounds"
          : "";
      const task = member.state === "fight" || member.fighting ? "Fighting" : action;
      set(job, (danger && danger !== action ? task + " · " + danger : action) + hurt);
      set(mark, number.textContent + (danger === "Floodplain" ? " !" : danger ? " " + danger : ""));
    }
  }
  return function show(world, camera, exposed) {
    const field = !!camera;
    const { west = 0, north = 0, zoom = 1 } = camera ?? {};
    if (
      world !== lastWorld ||
      world.tick !== lastTick ||
      selected !== lastSelection ||
      world.zoom !== lastZoom
    ) {
      refresh(world, field, exposed);
      lastWorld = world;
      lastTick = world.tick;
      lastSelection = selected;
      lastZoom = world.zoom;
    }
    const count = field && world.zoom === 1 ? slots.filter((s) => s.grouped).length : 0;
    group.hidden = count < 3;
    const points = visible.map((unit) => ({
      member: unit.member,
      x: (unit.left - west) * zoom,
      y: (unit.base - north) * zoom,
      height: field ? 36 * zoom : unit.size * 73,
    }));
    const occupied = [];
    // Reserve bodies before placing chips in stable seat order.
    for (const { x, y, height } of points)
      occupied.push({ x, y: y - height / 2, w: height * 0.24, h: height / 2 });
    // Read bounds together before positioning. Avoid a layout pass per marker.
    if (!group.hidden) set(group, "Shield ×" + count);
    for (const { member, x, y } of points) {
      const { mark, grouped } = slots[member.index];
      const hidden =
        member === selected || (count >= 3 && grouped) || x < 0 || x > 1920 || y < 0 || y > 1080;
      if (mark.hidden !== hidden) mark.hidden = hidden;
    }
    const rect = layer.getBoundingClientRect();
    let pinLift;
    if (!rect.width) return;
    const scale = 1920 / rect.width;
    const hud = [
      ...slots.map((s) => s.row),
      get("follow"),
      get("orders"),
      get("log"),
      get("finder"),
      document.querySelector(".where"),
      document.querySelector(".party"),
    ];
    const rows = [];
    for (const el of hud) {
      if (!el || el.hidden) continue;
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      if (el.parentElement === band) rows.push(box);
      occupied.push({
        x: ((box.left + box.right) / 2 - rect.left) * scale,
        y: ((box.top + box.bottom) / 2 - rect.top) * scale,
        w: (box.width * scale) / 2,
        h: (box.height * scale) / 2,
      });
    }
    if (selected) {
      const anchor = get("pin");
      const pin = anchor.getBoundingClientRect();
      const bottom = pin.bottom + (parseFloat(anchor.style.getPropertyValue("--lift")) || 0);
      const followEl = get("follow");
      const followBox = followEl.hidden ? null : followEl.getBoundingClientRect();
      let floor = Infinity;
      for (const row of rows)
        if (pin.right > row.left && pin.left < row.right) floor = Math.min(floor, row.top);
      if (followBox && pin.right > followBox.left && pin.left < followBox.right)
        floor = Math.min(floor, followBox.top);
      const lift = Math.max(0, bottom - floor + 14);
      pinLift = lift + "px";
      occupied.push({
        x: ((pin.left + pin.right) / 2 - rect.left) * scale,
        y: (bottom - lift - pin.height / 2 - rect.top) * scale,
        w: (pin.width * scale) / 2 + 9,
        h: (pin.height * scale) / 2 + 12,
      });
    }
    const placements = [];
    function place(mark, x, y) {
      const w = (mark.offsetWidth * scale) / 2 + 4,
        h = (mark.offsetHeight * scale) / 2 + 2;
      // Search the free intervals beside the head before climbing over another deck.
      let best = Infinity;
      let left, top;
      const base = Math.min(1080 - h, Math.max(h, y - h));
      for (let rise = 0; rise <= 1080 && rise < best; rise += 8) {
        for (const level of rise ? [base - rise, base + rise] : [base]) {
          if (level < h || level > 1080 - h) continue;
          const blocked = occupied.filter((p) => Math.abs(level - p.y) < h + p.h);
          let lo = Math.max(w, Math.min(1920 - w, x)),
            hi = lo;
          for (const p of blocked.sort((a, b) => b.x + b.w - a.x - a.w)) {
            if (Math.abs(lo - p.x) < w + p.w) lo = p.x - p.w - w - 1;
          }
          for (const p of blocked.sort((a, b) => a.x - a.w - b.x + b.w)) {
            if (Math.abs(hi - p.x) < w + p.w) hi = p.x + p.w + w + 1;
          }
          for (const edge of [lo, hi]) {
            if (edge < w || edge > 1920 - w) continue;
            const cost =
              Math.abs(edge - x) * 1.15 +
              rise * (level > base ? 1.35 : 1) +
              Math.max(0, rise - 48) * 3;
            if (cost < best) {
              best = cost;
              left = edge;
              top = level;
            }
          }
        }
      }
      if (!Number.isFinite(best)) return;
      occupied.push({ x: left, y: top, w, h });
      placements.push({ mark, x: left, top });
    }
    if (!group.hidden) {
      place(group, (canopy.left - west) * zoom, (canopy.base - canopy.rise - north) * zoom - 10);
    }
    for (const { member, x, y, height } of points.sort((a, b) => a.member.index - b.member.index)) {
      const { mark } = slots[member.index];
      if (!mark.hidden) place(mark, x, y - height - 9);
    }
    if (pinLift && get("pin").style.getPropertyValue("--lift") !== pinLift)
      get("pin").style.setProperty("--lift", pinLift);
    for (const { mark, x, top } of placements) {
      mark.style.transform =
        "translate(-50%,-50%) translate(" + x / 19.2 + "cqw," + top / 19.2 + "cqw)";
    }
  };
}
