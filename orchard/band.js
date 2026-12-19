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

function workshopSupply(world, member, recipe) {
  const { input, output, stopAt } = recipe;
  const still = output === "fuel";
  if (world[output] >= stopAt) return still ? "Fuel store full" : "Fittings store full";
  const batch = recipes.batchCost(recipe, world.crew.length);
  let available = world[input];
  // Earlier hands get the first complete batches. A partial batch stays in store.
  for (const other of world.crew) {
    if (other === member || available < batch) break;
    if (other.role === member.role && other.action === member.action) available -= batch;
  }
  if (available >= batch) return still ? "Oil ready" : "Iron ready";
  if (batch === 1) return "Waiting for " + input;
  return "Waiting for " + (batch - available) + (available ? " more " : " ") + input;
}

function workerActivity(world, member) {
  const recipe = recipes.landingRecipe(member.role);
  if (world.phase === "landing" && recipe && member.action === recipe.idle)
    return workshopSupply(world, member, recipe);
  if (member.action === "Waiting for parts" && member.role === 4 && world.phase === "landing")
    return liftSupply(world);
  if (member.action === "Refining oil") return "Refining oil into fuel";
  if (member.action === "Forging fittings") return "Forging iron fittings";
  return activityLabel(member.action);
}

function createBand() {
  const layer = get("locators");
  const { callLimit, callTicks, active } = orchardRules.spotlight;
  const tags = Array.from({ length: callLimit + 1 }, () => {
    const mark = document.createElement("span");
    mark.hidden = true;
    layer.append(mark);
    return mark;
  });
  let pointer;
  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") return;
    const rect = canvas.getBoundingClientRect();
    pointer = [
      ((event.clientX - rect.left) * 1920) / rect.width,
      ((event.clientY - rect.top) * 1080) / rect.height,
    ];
    if (!playing) draw();
  });
  canvas.addEventListener("pointerleave", () => {
    pointer = null;
    if (!playing) draw();
  });
  return function show(world, camera) {
    const calls = active(town);
    for (const mark of tags) mark.hidden = true;
    if (!pointer && !calls.length && !selected) return;
    const { west = 0, north = 0, zoom = 1 } = camera ?? {};
    const points = visible.map((unit) => ({
      member: unit.member,
      x: (unit.left - west) * zoom,
      y: (unit.base - north) * zoom,
      height: camera ? (unit.height ?? 36) * zoom : unit.size * 73,
    }));
    let hover,
      best = Infinity;
    if (pointer)
      for (const p of points) {
        const d = Math.hypot(p.x - pointer[0], p.y - p.height / 2 - pointer[1]);
        if (d < best && d <= Math.max(12, p.height * 0.55)) {
          best = d;
          hover = p.member.name;
        }
      }
    const labels = [];
    const keys = new Set(calls.map((c) => c.name));
    if (hover) keys.add(hover);
    keys.delete(selected?.name);
    for (const key of keys) {
      const p = points.find((p) => p.member.name === key);
      if (!p || p.x < 0 || p.y < 0 || p.x > 1920 || p.y > 1080) continue;
      const call = calls.find((c) => c.name === key);
      const mark = tags[labels.length];
      mark.hidden = false;
      mark.dataset.key = key;
      mark.className = call ? "called" : "hover";
      mark.style.opacity =
        call && key !== hover
          ? String(Math.min(1, (call.start + callTicks - town.tick) / 10))
          : "1";
      const name = citizenLabel(key);
      if (mark.textContent !== name) mark.textContent = name;
      labels.push({ ...p, mark });
    }
    const occupied = combatBounds.slice();
    for (const { x, y, height } of points)
      occupied.push({ x, y: y - height / 2, w: height * 0.24, h: height / 2 });
    const rect = layer.getBoundingClientRect();
    let pinLift;
    if (!rect.width) return;
    const scale = 1920 / rect.width;
    const hud = [
      get("follow"),
      get("orders"),
      get("log"),
      get("finder"),
      document.querySelector(".where"),
      document.querySelector(".party"),
    ];

    for (const el of hud) {
      if (!el || el.hidden) continue;
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height) continue;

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
      if (followBox && pin.right > followBox.left && pin.left < followBox.right)
        floor = Math.min(floor, followBox.top);
      for (const mark of combatBounds) {
        const left = (pin.left - rect.left) * scale;
        const right = (pin.right - rect.left) * scale;
        const top = rect.top + (mark.y - mark.h) / scale;
        if (
          left < mark.x + mark.w &&
          right > mark.x - mark.w &&
          bottom - pin.height < top + (2 * mark.h) / scale
        )
          floor = Math.min(floor, top);
      }
      const lift = Math.max(0, bottom - floor + 14);
      pinLift = lift + "px";
      occupied.push({
        x: ((pin.left + pin.right) / 2 - rect.left) * scale,
        y: (bottom - lift - pin.height / 2 - rect.top) * scale,
        w: (pin.width * scale) / 2 + 9,
        h: (pin.height * scale) / 2 + 12,
      });
    }
    // Keep the two sweep orders for the entire frame. A packed deck can
    // probe dozens of heights for each label before finding a free gap.
    const byRight = (a, b) => b.x + b.w - a.x - a.w;
    const byLeft = (a, b) => a.x - a.w - b.x + b.w;
    const westward = occupied.slice().sort(byRight);
    const eastward = occupied.sort(byLeft);
    function insert(list, compare, box) {
      let low = 0,
        high = list.length;
      while (low < high) {
        const middle = (low + high) >> 1;
        if (compare(list[middle], box) <= 0) low = middle + 1;
        else high = middle;
      }
      list.splice(low, 0, box);
    }
    const placements = [];
    const leaders = new Path2D();
    function place(mark, x, y, height) {
      const w = (mark.offsetWidth * scale) / 2 + 1,
        h = (mark.offsetHeight * scale) / 2 + 1;
      // Search the free intervals beside the head before climbing over another deck.
      let best = Infinity;
      let left, top;
      const base = Math.min(1080 - h, Math.max(h, y - h));
      for (let rise = 0; rise <= 1080 && rise < best + height + 2 * h + 12; rise += 8) {
        for (const level of rise ? [base - rise, base + rise] : [base]) {
          if (level < h || level > 1080 - h) continue;

          let lo = Math.max(w, Math.min(1920 - w, x)),
            hi = lo;
          for (const p of westward) {
            if (Math.abs(level - p.y) >= h + p.h) continue;
            if (Math.abs(lo - p.x) < w + p.w) lo = p.x - p.w - w - 1;
          }
          for (const p of eastward) {
            if (Math.abs(level - p.y) >= h + p.h) continue;
            if (Math.abs(hi - p.x) < w + p.w) hi = p.x + p.w + w + 1;
          }
          for (const edge of [lo, hi]) {
            if (edge < w || edge > 1920 - w) continue;
            // In a crowd, try either end of the same figure before moving sideways.
            const cost = Math.hypot(
              (edge - x) * 1.6,
              Math.min(
                Math.abs(level - base),
                Math.abs(level - y - height - h - 10) + height * 0.4,
              ),
            );
            if (cost < best) {
              best = cost;
              left = edge;
              top = level;
            }
          }
        }
      }
      if (!Number.isFinite(best)) return;
      const box = { x: left, y: top, w, h };
      insert(westward, byRight, box);
      insert(eastward, byLeft, box);
      placements.push({ mark, x: left, top });
      if (Math.abs(x - left) > 6 || top > y) {
        const dx = x - left;
        const feet = top > y + height / 2 + 9;
        const dy = (feet ? y + height + 9 : y + 9) - top;
        const start = Math.min(1, w / Math.abs(dx), h / Math.abs(dy));
        leaders.moveTo(left + dx * start, top + dy * start);
        leaders.lineTo(x, top + dy);
      }
    }
    for (const { mark, x, y, height } of labels) place(mark, x, y - height - 9, height);
    if (pinLift && get("pin").style.getPropertyValue("--lift") !== pinLift)
      get("pin").style.setProperty("--lift", pinLift);
    // One stroke beneath the labels avoids relaying out the page for
    // each change of leader length and angle.
    if (leaders) {
      pen.save();
      const ratio = canvas.width / 1920;
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      pen.lineWidth = 2.5;
      pen.strokeStyle = "#08151b99";
      pen.stroke(leaders);
      pen.lineWidth = 1.2;
      pen.strokeStyle = "#f6e6bdde";
      pen.stroke(leaders);
      pen.restore();
    }
    for (const { mark, x, top } of placements) {
      mark.style.transform =
        "translate(-50%,-50%) translate(" + x / 19.2 + "cqw," + top / 19.2 + "cqw)";
    }
  };
}
