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
    action = fieldTag(member, world);
    progress = ward
      ? wardStroke(member, world.tick) / wardCycle
      : member.deckAt
        ? member.deckAt / member.deckPath.length
        : member.run / member.site.road.length;
  } else {
    action = returnReasons[member.action] ? "Returning" : roadTag(workerActivity(world, member));
    progress = routeFraction(world, member);
  }
  return { ward, danger, action, progress: Math.max(0, Math.min(1, progress || 0)) };
}

// The large broadcast has five rows, independent of the number of citizens.
// Only the viewer knows which citizen is followed or under the pointer.
function companyBand(band, layer, add, set) {
  band.className = layer.className = "company";
  const counts = add(band, "li");
  const totals = ["Aboard", "Ashore", "Queued", "In danger"].map(() => add(counts, "span"));
  const lines = Array.from({ length: 4 }, () => {
    const row = add(band, "li");
    return { row, label: add(row, "strong"), job: add(row, "span"), cargo: add(row, "span") };
  });
  const tags = Array.from({ length: 8 }, () => add(layer, "span"));
  const groups = ["Gangway", "Ferry", "Shield", "Lift"].map((label) => ({
    label,
    mark: add(layer, "span"),
  }));
  let pointer;
  canvas.addEventListener("pointermove", (event) => {
    const box = canvas.getBoundingClientRect();
    pointer = [
      ((event.clientX - box.left) * 1920) / box.width,
      ((event.clientY - box.top) * 1080) / box.height,
    ];
  });
  canvas.addEventListener("pointerleave", () => {
    pointer = null;
  });
  const dye = (m) => clothDyes[m.look.dye]?.[2] ?? "#e2cea0";
  const recent = (m) => town.tick - town.crew[m.index].joinedAt < 300;
  const reasons = {
    rare: "Rare gear",
    fitting: "Fitted gear",
    delivery: "Delivered supplies",
    jewel: "Jewel",
  };
  function line(slot, m, status, reason) {
    const { row, label, job, cargo } = lines[slot];
    row.className = !slot ? (m ? "tracked" : "hint") : "";
    row.classList.toggle("threat", !!status?.danger);
    row.classList.toggle("recent", !!m && recent(m));
    row.dataset.key = m?.name ?? "";
    row.style.setProperty("--cloth", m ? dye(m) : "transparent");
    set(label, m ? citizenLabel(m.name) : "");
    const drop =
      reason === "rare" &&
      m?.loot?.findLast((p) => p.state === "carried" && p.item.rarity === "rare");
    const activity = drop
      ? loot.describe(drop).name
      : reasons[reason] || (reason === "fight" && m?.fighting ? "Fighting" : "");
    const task = m
      ? (status.danger === "Floodplain" && activity) ||
        status.danger ||
        activity ||
        status.action ||
        "Aboard"
      : slot
        ? ""
        : "F  Follow     /  Find citizen     !where";
    if (m) activityTag(job, shortDanger(task) || status.action, drop ? "gear" : undefined);
    else set(job, task);
    lifePips(job, town.expedition && m);
    set(
      cargo,
      m && (!slot || surveying)
        ? town.expedition
          ? m.bundle + " carried"
          : m.load + " carried"
        : "",
    );
  }
  return function update(world, field, exposed, points) {
    let ramp;
    const lookup = new Map(points.map((p) => [p.member.name, p]));
    const reports = new Map();
    const queues = groups.map(() => []);
    let danger = 0,
      aboard = 0,
      hover,
      best = 30;
    for (const p of points) {
      const { member: m, x, y, height } = p;
      const status = crewReport(world, m, field, exposed);
      reports.set(m.name, status);
      if (status.danger) danger++;
      if (field) {
        if (status.ward) queues[2].push(p);
        if (m.state === "home" || m.deckAt > 0) aboard++;
      } else if (world.phase === "travel") aboard++;
      else if (m.rescue) queues[1].push(p);
      else if (m.transfer) {
        const boarding = world.phase === "boarding";
        const crossing = orchardRules.deck.gangway(m.transfer, boarding);
        if (crossing.aboard) aboard++;
        if (crossing.anchor && crossing.aboard !== boarding) {
          queues[0].push(p);
          ramp = crossing.anchor;
        }
      } else if (m.action === "Waiting for the lift") queues[3].push(p);
      else if (m.action === "Waiting" && m.delay > 0) queues[0].push(p);
      else if (m.role >= 2 && m.role <= 4) aboard++;
      if (pointer) {
        const distance = Math.hypot(x - pointer[0], y - height / 2 - pointer[1]);
        if (distance < best) {
          best = distance;
          hover = m;
        }
      }
    }
    const queued = queues.reduce((n, q) => n + q.length, 0);
    const values = [aboard, world.crew.length - aboard, queued, danger];
    ["Aboard", "Ashore", "Queued", "In danger"].forEach((title, i) => {
      set(totals[i], title + " " + values[i]);
    });
    totals[3].classList.toggle("alert", danger > 0);
    line(0, selected, reports.get(selected?.name));
    const calls = orchardRules.spotlight.active(town);
    const entries = [];
    if (surveying && exposed?.length) {
      const start = (Math.floor(town.tick / 30) * 3) % exposed.length;
      for (let i = 0; i < Math.min(3, exposed.length); i++)
        entries.push({ name: exposed[(start + i) % exposed.length].name, reason: "danger" });
    } else {
      for (const e of orchardRules.spotlight.rows(town))
        entries.push(e?.name === selected?.name ? undefined : e);
    }
    for (let i = 0; i < 3; i++) {
      const event = entries[i],
        m = lookup.get(event?.name)?.member;
      line(i + 1, m, reports.get(m?.name), event?.reason);
    }
    const keys = new Set([
      selected?.name,
      ...calls.map((c) => c.name),
      hover?.name,
      ...entries.map((e) => e?.name),
    ]);
    const labels = [];
    let used = 0;
    for (const key of keys) {
      const p = lookup.get(key);
      if (!p || used >= 8 || p.x < 0 || p.x > 1920 || p.y < 0 || p.y > 1080) continue;
      const mark = tags[used++],
        called = calls.some((c) => c.name === key);
      mark.hidden = false;
      mark.dataset.key = key;
      mark.className = called
        ? "called"
        : key === selected?.name
          ? "tracked"
          : reports.get(key).danger
            ? "threat"
            : "";
      mark.style.setProperty("--cloth", dye(p.member));
      set(mark, citizenLabel(key));
      lifePips(mark, field && p.member);
      criticalTag(mark, p.member, world);
      labels.push({ ...p, mark, called });
    }
    for (; used < tags.length; used++) tags[used].hidden = true;
    for (const [i, { label, mark }] of groups.entries()) {
      const q = queues[i];
      mark.hidden = q.length < 3;
      if (mark.hidden) continue;
      mark.className = "group";
      set(mark, i === 2 ? q.length + " tending" : label + " " + q.length);
      const head = i === 0 && ramp ? { x: ramp[0], y: ramp[1], height: 0 } : q[0];
      labels.push({ ...head, mark });
    }
    return labels;
  };
}
function createBand() {
  const band = get("crew-band");
  const layer = get("locators");
  new ResizeObserver(([entry]) =>
    band.style.setProperty("--log-height", entry.contentRect.height + "px"),
  ).observe(get("log"));
  let company;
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
      criticalTag(label, member, world);
      row.classList.toggle("long-name", label.textContent.length > 20);
      const warning = shortDanger(danger);
      const activity =
        warning && member.state !== "back" ? warning : member.fighting ? "Fighting" : action;
      if (job.textContent !== activity) {
        const icon = glyph(actionGlyph(activity));
        const title = document.createElementNS(icon.namespaceURI, "title");
        title.textContent = activity;
        icon.prepend(title);
        icon.removeAttribute("aria-hidden");
        icon.setAttribute("role", "img");
        job.replaceChildren(icon);
      }
      const tooltip = label.textContent + " · " + activity;
      if (row.title !== tooltip) row.title = tooltip;
      lifePips(job, field && member);
      set(
        mark,
        number.textContent + (warning === "Floodplain" ? " !" : warning ? " " + warning : ""),
      );
      lifePips(mark, field && member);
      criticalTag(mark, member, world);
    }
  }
  return function show(world, camera, exposed) {
    const field = !!camera;
    if (world.crew.length > 20 && !company) {
      // Drop the old shield group along with the individual seat rows.
      slots.length = 0;
      band.replaceChildren();
      layer.replaceChildren();
      company = companyBand(band, layer, add, set);
    }
    const { west = 0, north = 0, zoom = 1 } = camera ?? {};
    if (
      world !== lastWorld ||
      world.tick !== lastTick ||
      selected !== lastSelection ||
      world.zoom !== lastZoom
    ) {
      if (!company) refresh(world, field, exposed);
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
    const labels = company?.(world, field, exposed, points);
    const occupied = combatBounds.slice();
    // Reserve bodies before placing chips in stable seat order.
    for (const { x, y, height } of points)
      occupied.push({ x, y: y - height / 2, w: height * 0.24, h: height / 2 });
    // Read bounds together before positioning. Avoid a layout pass per marker.
    if (!group.hidden) set(group, "Shield ×" + count);
    if (!company)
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
      ...(company ? [band] : slots.map((s) => s.row)),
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
    if (selected && !company) {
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
    const leaders = company ? new Path2D() : null;
    function place(mark, x, y, height) {
      const compact = !!height && !!company;
      const w = (mark.offsetWidth * scale) / 2 + (compact ? 1 : 4),
        h = (mark.offsetHeight * scale) / 2 + (compact ? 1 : 2);
      // Search the free intervals beside the head before climbing over another deck.
      let best = Infinity;
      let left, top;
      const base = Math.min(1080 - h, Math.max(h, y - h));
      for (
        let rise = 0;
        rise <= 1080 && rise < best + (compact ? height + 2 * h + 12 : 0);
        rise += 8
      ) {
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
            const cost = compact
              ? Math.hypot(
                  (edge - x) * 1.6,
                  Math.min(
                    Math.abs(level - base),
                    Math.abs(level - y - height - h - 10) + height * 0.4,
                  ),
                )
              : Math.abs(edge - x) * 1.15 +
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
      const box = { x: left, y: top, w, h };
      insert(westward, byRight, box);
      insert(eastward, byLeft, box);
      placements.push({ mark, x: left, top });
      if (compact) {
        const dx = x - left;
        const feet = mark.classList.contains("called") || top > y + height / 2 + 9;
        const dy = (feet ? y + height + 9 : y + 9) - top;
        const start = Math.min(1, w / Math.abs(dx), h / Math.abs(dy));
        leaders.moveTo(left + dx * start, top + dy * start);
        leaders.lineTo(x, top + dy);
      }
    }
    if (!group.hidden) {
      place(group, (canopy.left - west) * zoom, (canopy.base - canopy.rise - north) * zoom - 10);
    }
    if (company) {
      for (const { mark, x, y, height } of labels) place(mark, x, y - height - 9, height);
    } else
      for (const { member, x, y, height } of points.sort(
        (a, b) => a.member.index - b.member.index,
      )) {
        const { mark } = slots[member.index];
        if (!mark.hidden) place(mark, x, y - height - 9, height);
      }
    if (pinLift && get("pin").style.getPropertyValue("--lift") !== pinLift)
      get("pin").style.setProperty("--lift", pinLift);
    // One stroke beneath the labels avoids relaying out the page for
    // each change of leader length and angle.
    if (leaders) {
      pen.save();
      const ratio = canvas.width / 1920;
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      for (const p of labels) {
        if (!p.called) continue;
        pen.beginPath();
        pen.ellipse(p.x, p.y, p.height * 0.31, p.height * 0.12, 0, 0, Math.PI * 2);
        pen.lineWidth = 5;
        pen.strokeStyle = "#08151bcc";
        pen.stroke();
        pen.lineWidth = 3;
        pen.strokeStyle = p.mark.style.getPropertyValue("--cloth");
        pen.stroke();
      }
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
