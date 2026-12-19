const get = (id) => document.getElementById(id),
  canvas = document.querySelector("canvas");
const pen = canvas.getContext("2d", { alpha: false });
const basinMode = new URLSearchParams(location.search).has("basin");
const stream = !basinMode && !lockCircuit && window.orchardStream;
const local = stream || basinMode ? null : openWorld(viewers, voyageMode);
const checkpoint = local?.checkpoint ?? (() => {});
const streamNames = stream?.names ?? viewers;
const broadcastCrew = stream ? createBand() : null;
const crewLabels = new Map(stream?.labels);
function citizenLabel(key) {
  return crewLabels.get(key) ?? key;
}
// Older snapshots embed citizen keys in a few already-written sentences.
function activityLabel(text) {
  if (!crewLabels.size || !text) return text;
  return text.replace(
    /^(Fitting |First fitting by |Weaving for |Runoff cooled by |Fog lifted · Bell rung by |Steps cleared by |Broke the .+ for |Made .+ for |Wove a .+ for |Bottled pear cordial for |Repaid one glass to |Turned the .+ away from |Used |Earned an abbey seal · )(\S+?)(’s boot resin| brought back \d+ glass)?$/,
    (_, start, key, end) => start + citizenLabel(key) + (end ?? ""),
  );
}
// Resolve the key again at selection time. Broadcast snapshots replace the crew.
function bindFinder() {
  const button = get("find"),
    panel = get("lookup"),
    input = get("query"),
    list = get("matches");
  const crew = () => (circuitControls?.field ?? town).crew;
  let index = 0;
  function refreshPin() {
    if ((selected || broadcastCrew) && (basinMode || town.expedition)) draw();
  }
  function close(redraw = true) {
    panel.hidden = true;
    button.setAttribute("aria-expanded", "false");
    input.blur();
    if (redraw) refreshPin();
  }
  function choose(key) {
    const member = crew().find((m) => m.name === key);
    if (!member) return;
    close(false);
    surveying = showingSites = false;
    selected = member;
    const field = basinMode ? town : circuitControls?.field;
    if (field?.zoom > 1) {
      const unit = visible.find((item) => item.member === member);
      if (unit) field.focus = [unit.left, unit.base];
    }
    draw();
  }
  function highlight() {
    for (const row of list.children)
      row.setAttribute("aria-selected", String(row === list.children[index]));
    const active = list.children[index];
    if (active) {
      input.setAttribute("aria-activedescendant", active.id);
      active.scrollIntoView({ block: "nearest" });
    } else input.removeAttribute("aria-activedescendant");
  }
  function filter() {
    const query = input.value.trim().toLowerCase();
    list.replaceChildren();
    index = 0;
    for (const { name } of crew()) {
      const label = citizenLabel(name);
      if (!label.toLowerCase().includes(query)) continue;
      const row = document.createElement("span");
      row.id = "citizen-" + list.children.length;
      row.setAttribute("role", "option");
      row.textContent = label;
      row.onclick = () => choose(name);
      list.append(row);
    }
    if (!list.children.length) list.textContent = "No matches";
    highlight();
    refreshPin();
  }
  function open() {
    if (!window.built) return;
    if (!orders.hidden) toggleOrders(inspecting);
    if (showingSites) {
      showingSites = false;
      draw();
    }
    panel.hidden = false;
    button.setAttribute("aria-expanded", "true");
    input.value = "";
    input.focus();
    filter();
  }
  button.onclick = () => (panel.hidden ? open() : close());
  input.oninput = filter;
  document.addEventListener("pointerdown", (event) => {
    if (!panel.hidden && !get("finder").contains(event.target)) close();
  });
  window.addEventListener(
    "keydown",
    (event) => {
      if (panel.hidden) {
        if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        open();
        return;
      }
      event.stopImmediatePropagation();
      if (event.isComposing) return;
      const count = list.children.length;
      if (event.key === "Escape" || event.key === "Tab") {
        close();
        button.focus({ preventScroll: true });
      } else if (event.key === "Enter") list.children[index]?.click();
      else if (count && ["ArrowUp", "ArrowDown"].includes(event.key)) {
        index = (index + (event.key === "ArrowUp" ? -1 : 1) + count) % count;
        highlight();
      } else return;
      event.preventDefault();
    },
    true,
  );
}
bindFinder();
// Tab advances an existing follow on a crowded broadcast. Leave normal
// keyboard navigation alone when a control or the finder owns focus.
function nextSeatKey(event) {
  if (
    event.key === "Tab" &&
    stream &&
    town.crew.length > 20 &&
    selected &&
    orders.hidden &&
    event.target === document.body &&
    !event.shiftKey
  ) {
    event.preventDefault();
    return "f";
  }
  return event.key.toLowerCase();
}

function lifePips(node, member) {
  const active =
    member &&
    (member.state === "fight" ||
      member.state === "hurt" ||
      (member.state === "back" && (member.wounds || member.site.danger)));
  const old = node.querySelector(".life");
  if (!active) {
    old?.remove();
    return;
  }
  const hp = 5 - member.wounds;
  const fatal =
    hp === 1 &&
    (fleeingDrake(member) ||
      (["fight", "hurt"].includes(member.state) &&
        (member.push || (member.site.springDrake && member.style === "Sword"))));
  const label = hp + "/5 life" + (fatal ? ", next hit fatal" : hp === 1 ? ", safety limit" : "");
  if (old?.getAttribute("aria-label") === label) return;
  const strip = document.createElement("u");
  strip.className = "life" + (fatal ? " fatal" : "");
  strip.setAttribute("role", "img");
  strip.setAttribute("aria-label", label);
  for (let i = 0; i < 5; i++) {
    const pip = document.createElement("s");
    if (i < hp) pip.className = "filled";
    strip.append(pip);
  }
  old?.remove();
  node.append(strip);
}

function fieldTag(member, world) {
  return orchardRules.follow.fieldTag(member, world, town);
}
function fieldDetail(member, world) {
  return orchardRules.follow.fieldDetail(member, world, town);
}
const { shortDanger } = orchardRules.follow;
function dangerFor(world, member, field) {
  return field
    ? orchardRules.follow.fieldDanger(world, member, town)
    : orchardRules.follow.trailDanger(world, member);
}
function drawWarnings(world, field = false, zoom = 1) {
  for (const { member, left, base, size } of visible) {
    if (member !== selected) continue;
    const danger = dangerFor(world, member, field);
    const label = citizenLabel(member.name);
    if (get("current-name").textContent !== label) get("current-name").textContent = label;
    const warning = shortDanger(danger);
    if (get("danger").textContent !== warning) get("danger").textContent = warning;
    lifePips(get("danger"), field && member);
    if (!danger || (field && danger !== "Targeted" && danger !== "Incoming strike")) continue;
    pen.save();
    pen.translate(left, base - (field ? 36 : size * 72));
    pen.scale(1 / zoom, 1 / zoom);
    pen.beginPath();
    pen.moveTo(-6, -6);
    pen.lineTo(0, -1);
    pen.lineTo(6, -6);
    pen.lineJoin = "round";
    pen.lineWidth = 5;
    pen.strokeStyle = "#301d1b";
    pen.stroke();
    pen.lineWidth = 2.5;
    pen.strokeStyle = danger === "Targeted" ? "#f7ca78" : "#ff9675";
    pen.stroke();
    pen.restore();
  }
}
let town = stream
  ? unpackWorld(stream.initial, streamNames, stream.arrivals, true)
  : (local?.world ?? valley(viewers, true));
if (stream) delete stream.initial;
if (basinMode) startBasin(town);
if (stream && Boolean(town.voyage) !== voyageMode) throw Error("Viewer and owner routes differ");
if (voyageMode && !stream) {
  town.voyage = true;
  if (town.tick === 1 && !town.enterHunt)
    for (const m of town.crew) if (m.index % 3 === 0) m.school = "sun";
  orchardRules.breach.prepare(town.crew);
  if (!town.hunt) town.enterHunt = true;
}
if (voyageMode) loadBasinGround();
const costumes = new Map(town.crew.map((member) => [member.name, member.look.face]));
const people = atlas.rows.map((rows, index) => get("people" + index));
let beasts, cats;
function terrainIndex(ahead) {
  const index = regionIndex(town, ahead);
  return index === 5 ? 1 : index;
}
let selected = null,
  elapsed = 0,
  last = 0,
  playing = !matchMedia("(prefers-reduced-motion:reduce)").matches,
  background,
  visible = [],
  request = 0;
function line(left, base, right, top, color, width) {
  pen.strokeStyle = color;
  pen.lineWidth = width;
  pen.beginPath();
  pen.moveTo(left, base);
  pen.lineTo(right, top);
  pen.stroke();
}
function ellipse(left, base, wide, high, color) {
  pen.beginPath();
  pen.ellipse(left, base, wide, high, 0, 0, Math.PI * 2);
  pen.fillStyle = color;
  pen.fill();
}
function crossing(clock) {
  for (let index = 0; index < 94; index++) {
    const level = 257 + ((index * 97) % 680),
      across = 1125 + Math.sin(index * 78) * 78 + Math.sin(clock * 0.055 + index) * 8;
    if (
      level > 317 &&
      level < 463 &&
      (town.journeys + Number(roadProgress(town, clock - town.tick) > 0.5)) % 2
    )
      continue;
    ellipse(across, level, 9 + 8 * Math.cos(clock * 0.046 + index), 0.7, "#fff4cd66");
  }
  const approaching = roadProgress(town, clock - town.tick) > 0.5;
  if (!town.hunt && !((town.journeys + Number(approaching)) % 2))
    showAbbey((approaching ? town.ahead : town.packs)[1], clock, terrainIndex(Number(approaching)));
  drawLift(clock, liftProgress(clock));
}
function liftProgress(clock) {
  return town.open
    ? Math.min(1, (town.duration - town.open + clock - town.tick) / liftTicks(town))
    : Math.max(0, 1 - (clock - (town.floodTick ?? -30)) / 12);
}
function drawLift(clock, amount) {
  const lift = smoothUnit(amount),
    base = 566 + 68 * (1 - lift);
  const surface =
    base - 20 + 103 * smoothUnit((lift - 0.065) / 0.405) + 28 * smoothUnit((lift - 0.47) / 0.45);
  const motion = Math.sin(Math.PI * lift),
    foam = Math.max(0, 1 - Math.abs(lift - 0.38) * 2.35);
  const daylight = town.open ? smoothUnit((amount - 0.82) / 0.18) : 0;
  for (let glint = 0; glint < 34; glint++) {
    const level = 669 + (glint % 14) * 2.6,
      across = 1175 + Math.sin(glint * 51) * 126 + Math.sin(clock * 0.12 + glint * 3) * 5;
    ellipse(
      across,
      level,
      10 + 8 * Math.sin(glint + clock * 0.07),
      0.86,
      glint % 3 ? "#b68c594d" : "#161f2880",
    );
  }
  if (lift < 0.92) {
    pen.save();
    pen.globalAlpha = 0.085;
    pen.drawImage(get("bridge"), 0, 0, 540, 256, 1041, base - 19, 270, 128);
    pen.restore();
  }
  if (lift > 0.065) {
    pen.save();
    if (lift < 0.92) {
      pen.beginPath();
      pen.moveTo(1040, base - 20);
      pen.lineTo(1312, base - 20);
      for (let offset = 272; offset >= 0; offset -= 4)
        pen.lineTo(
          1040 + offset,
          surface +
            1.4 * Math.sin(offset * 0.17 + clock * 0.37) +
            0.7 * Math.cos(offset * 0.41 - clock * 0.29),
        );
      pen.closePath();
      pen.clip();
    }
    pen.drawImage(get("bridge"), 0, 0, 540, 256, 1041, base - 19, 270, 128);
    pen.restore();
  }
  if (foam > 0) {
    pen.save();
    pen.globalAlpha = foam;
    for (let crest = 0; crest < 110; crest++) {
      const left = 1042 + ((crest * 73) % 268),
        level = surface + Math.sin(clock * 0.46 + crest) * 4;
      ellipse(
        left,
        level,
        3 + Math.sin(crest * 19 + clock * 0.21) * 2.4,
        1.3,
        crest % 5 ? "#d4e7deab" : "#f7fff9",
      );
    }
    pen.restore();
  }
  if (motion > 0.01) {
    pen.save();
    pen.globalAlpha = motion;
    for (let drain = 0; drain < 37; drain++) {
      const left = 1047 + ((drain * 37) % 261),
        level = base + 96 + ((clock * 3.8 + drain * 7) % 14);
      if (level > 691 || level > surface + 8) continue;
      line(
        left,
        level,
        left - 0.5,
        Math.min(694, level + 5 + Math.sin(drain) * 4),
        "#d4e8e3ac",
        1.3,
      );
    }
    pen.restore();
  }
  for (const left of [1029, 1323]) {
    const side = left < 1176 ? -1 : 1,
      anchor = left - side * 14,
      guide = left + side * 14,
      weight = 515 + lift * 39;

    strut(pen, anchor, 506, anchor, base, 3);
    strut(pen, guide, 506, guide, weight + 3, 3);
    const ballast = casting("lock ballast", (ink, _dab, noise) => {
      const pull = rake(ink, noise);
      pull(-1, -47, 1, 49, 55, "#392c29");
      for (let i = 0; i < 4; i++) {
        const y = i * 20 - 27;
        pull(-31, y, 32, y - 2, 22, "#282831");
        pull(-30, y - 3, 27, y - 6, 14, "#766151");
        pull(-31, y - 7, 12, y - 9, 6, "#c09763");
        pull(10, y - 5, 27, y - 7, 9, "#53615b");
      }
      pull(-14, -39, -12, 41, 8, "#554033");
      pull(-17, -37, -16, 28, 3, "#bb8b57");
    });
    pen.drawImage(ballast, guide - 13, weight - 6, 26, 26);
    bearing(pen, left, 506, 15, (side * lift * 68) / 14, 7);
    if (daylight) {
      pen.save();
      pen.globalAlpha = daylight;
      const pool = pen.createRadialGradient(left, 481, 0, left, 481, 23);
      pool.addColorStop(0, "#ffe6a5d9");
      pool.addColorStop(0.44, "#ffab4f61");
      pool.addColorStop(1, "#ffa35600");
      ellipse(left, 481, 23, 23, pool);
      ellipse(left, 481, 3.5, 5.7, "#fff8cb");
      pen.restore();
    }
    if (daylight) lampTrail(left - side * 10, 679, clock, daylight * 0.62);
  }
}
function lampTrail(left, top, clock, strength) {
  pen.save();
  const phase = clock * 0.11 + left * 0.05;
  for (let row = 0; row < 14; row++) {
    const drift = Math.sin(phase + row * 1.3) * (2 + row * 0.39),
      spread = 5 + 3 * Math.sin(row * 17 + phase * 0.7);
    pen.globalAlpha = strength * (1 - row / 14);
    const level = top + row * 2.4 + 0.6 * Math.cos(row * 5);
    ellipse(left + drift, level, spread * 1.6, 1.58, "#ed8b4361");
    ellipse(left + drift, level, spread * 0.73, 0.85, "#ffdc91db");
  }
  pen.restore();
}
function ferryPosition(fraction) {
  const ferry = town.ferry;
  const part = ferry
    ? (ferry.previous + (ferry.slide - ferry.previous) * fraction) / ferry.duration
    : 1 - (town.tick + fraction - (town.docked ?? -100)) / 60;
  return 1260 - 174 * smoothUnit(part);
}
const ferryChannel = new Path2D("M1010 767H1338L1320 799L1300 841H1124L1101 799L1052 780H1010Z");
function hullWater(clock, center, water) {
  pen.save();
  pen.clip(ferryChannel);
  pen.translate(center, water);
  ellipse(0, 20, 81, 11, "#0e1d29ac");
  const bridge = get("bridge");
  for (let row = 0; row < 18; row++) {
    const wave = Math.sin(row * 4.7 + clock * 0.1),
      drift = (2 + row * 0.42) * wave + 2 * Math.cos(row * 7 + clock * 0.19);
    pen.globalAlpha = (1 - row / 18) * (0.53 + 0.14 * wave);
    pen.drawImage(bridge, 88, 596 - row * 5, 364, 5, -91 + drift, 21 + row * 2, 182, 2.1);
  }
  pen.globalAlpha = 1;
  for (const side of [-1, 1]) lampTrail(side * 80, 16, clock, 0.84);
  const velocity = center - ferryPosition(clock - town.tick - 1),
    pressure = Math.min(1, Math.abs(velocity) / 4.35);
  if (pressure) {
    pen.scale(Math.sign(velocity), 1);
    for (let crest = 0; crest < 3; crest++) {
      const drift = Math.sin(clock * 0.31 + crest * 2) * 2;
      pen.globalAlpha = pressure * (0.65 - crest * 0.18);
      pen.beginPath();
      pen.moveTo(84 - crest * 6, 12);
      pen.quadraticCurveTo(74, 24 + crest * 2, 20 - crest * 20, 26 + drift + crest * 4);
      pen.moveTo(-58, 17 + crest);
      pen.quadraticCurveTo(-72, 23 + drift, -76 - pressure * (52 + crest * 12), 26 + crest * 5);
      pen.strokeStyle = "#cde2d6";
      pen.lineWidth = 1.6;
      pen.stroke();
    }
  }
  pen.restore();
}
function lighter(clock, front) {
  if (town.ferry && trails(town) === lakeTrails) {
    const x = mereBerth + 510 + 1260 - ferryPosition(clock - town.tick);
    if (!front) for (const side of [-1, 1]) bearing(pen, x + side * 62, 757, 13, x / 13, 5);
    strut(pen, x - 85, front ? 761 : 747, x + 85, front ? 761 : 747, 10, "oak");
    return;
  }
  const center = ferryPosition(clock - town.tick),
    water = 755 + Math.sin(clock * 0.19) * 1.3;
  const roads = town.ferry && trails(town);
  if (roads && [hillTrails, slagTrails, ridgeTrails, eastRidge, winterTrails].includes(roads)) {
    pen.save();
    if (roads === hillTrails) pen.translate(stepsBerth[0] - calderBerth, stepsBerth[1] - 130);
    else if (roads !== slagTrails) pen.translate(-calderBerth, ridgeRise);
    if (denRescue(town)) {
      pen.translate(denPickup[0] + calderBerth + 1260 - center, denPickup[1]);
      rescueSled(front);
      pen.restore();
      return;
    }
    const x = center + calderBerth;
    if (!front) {
      for (const y of [749, 767]) strut(pen, 1470, y, 1810, y, 6);
      for (const side of [-1, 1]) bearing(pen, x + side * 61, 757, 13, center / 13, 5);
      strut(pen, x - 85, 747, x + 85, 747, 13, "oak");
    } else strut(pen, x - 85, 760, x + 85, 760, 8, "oak");
    pen.restore();
    return;
  }
  if (!front && town.ferry?.weighted) {
    const base = 664 + (64 * (1260 - center)) / 174;
    strut(pen, 959, 746, 959, 637, 12, "oak");
    strut(pen, 939, 649, 979, 649, 9);
    winchLine(pen, 946, 649, 946, (649 + base) / 2, 946, base);
    winchLine(pen, 972, 649, 981, 686, 990, 723);
    bearing(pen, 959, 649, 14, (664 - base) / 13, 5);
    for (let layer = 0; layer < 3; layer++) {
      const y = base + layer * 5;
      strut(pen, 931, y, 961, y, 7);
    }
    for (const x of [938, 954]) strut(pen, x, base + 14, x, base - 4, 4, "oak");
  }
  pen.save();
  if (!front) {
    hullWater(clock, center, water);
    pen.translate(center, 755);
    for (const bank of [990, 1353]) {
      const post = bank - center;
      strut(pen, post, 22, post, -51, 12, "oak");
      bearing(pen, post, -32, 5);
      // The longer run sags further as the ferry draws away from its post.
      winchLine(pen, post, -32, post / 2, -28 + Math.abs(post) * 0.055, 0, water - 778);
    }
    pen.translate(0, water - 755);
    pen.drawImage(get("bridge"), 0, 256, 540, 180, -135, -60, 270, 90);
  } else {
    pen.translate(center, water);
    pen.drawImage(get("bridge"), 0, 436, 540, 180, -135, -60, 270, 90);
    for (let foam = 0; foam < 11; foam++)
      ellipse(
        (foam - 5) * 13 + 4 * Math.sin(clock * 0.1 + foam),
        22 - 0.17 * (foam - 5) ** 2 + Math.sin(foam * 4 + clock * 0.13),
        5 + 3 * Math.cos(clock * 0.14 + foam * 7),
        0.78,
        "#c9e3db88",
      );
  }
  pen.restore();
}
function gateWater(
  gate,
  clock,
  yard = trails(town) === slagTrails,
  uphill = trails(town) === hillTrails,
) {
  const turns = gate.previous + (gate.turns - gate.previous) * (clock - town.tick) || 0;
  const lift = Math.min(1, turns / 69),
    flow = gate.donor
      ? smoothUnit((clock - 1 - gate.raised) / 12) *
        (gate.sinking ? 1 - smoothUnit((clock - gate.sinking) / 20) : 1)
      : smoothUnit((turns - 69) / 145);
  if (yard || uphill) {
    pen.save();
    if (uphill) pen.translate(66, -125);
    const level = 675 - lift * 51;
    for (const x of [1728, 1770]) strut(pen, x, 595, x, level, 3);
    for (let i = 0; i < 5; i++) strut(pen, 1718, level - i * 6, 1780, level - i * 6, 7, "oak");
    bearing(pen, 1749, 594, 15, turns * 0.045, 6);
    strut(pen, 1671, 673, 1671, 623, 8);
    bearing(pen, 1671, 623, 18, turns * 0.16, 5);
    pen.restore();
    return;
  }
  const level = 683 - lift * 49 - flow * 21;
  for (const x of [1728, 1770]) strut(pen, x, 604, x, level, 3);
  glassCage(pen, level, lift >= 1);
  if (flow)
    for (let drop = 0; drop < 170; drop++) {
      const part = (clock * 0.079 + drop * 0.617) % 1,
        across = 1749 + Math.sin(drop * 17) * 24 + part * 6;
      ellipse(
        across,
        663 + part * part * 42,
        1.1,
        flow * (2 + part * 6),
        drop % 3 ? "#94c9c490" : "#fafbdca2",
      );
      ellipse(
        across - part * part * 47,
        701 + part * 21 + Math.sin(drop * 73) * 6,
        2 + part * 3,
        flow * 0.75,
        "#f7f7d99a",
      );
    }
  const crew = town.crew.filter((at) => atSluice(town, at));
  const shared = crew.length > 4;
  if (shared) {
    // The capstan winds the cage cable. Extra hands fit their cranks
    // only for the part of the lift they actually work.
    pen.save();
    pen.translate(1685, 629);
    const turn = (49 * lift + 21 * flow) / 10;
    strut(pen, -17, 40, 21, 40, 9, "oak");
    strut(pen, -14, 39, -10, 9, 8, "oak");
    strut(pen, 15, 39, 10, 9, 9, "oak");
    strut(pen, -14, 38, 10, 12, 5);
    winchLine(pen, 3, -9, 25, -11 - lift * 6, 43, -25);
    winchHousing(pen, false);
    windingDrum(pen, turn);
    winchHousing(pen, true);
    bearing(pen, 28, -3, 7, turn, 5);
    pen.restore();
  }
  for (const member of crew) {
    if (shared && !member.winding) continue;
    const [left, base] = shorePoint(member, member.road.length);
    const scale = (0.7 + base * 0.00034) * atlas.scale[costumes.get(member.name)] * 0.7 * 1.08;
    const phase = (((member.turns || 0) + (member.winding ? clock - town.tick - 1 : 0)) % 18) / 18;
    const x = left + 16 * scale,
      y = base - 50 * scale;
    if (!shared) winchLine(pen, x, y, (1728 + x) / 2, (604 + y) / 2 + 3, 1728, 604);
    pen.save();
    pen.translate(left, base);
    pen.scale(scale, scale);
    strut(pen, 16, 0, 16, -50, 8, "oak");
    strut(pen, 8, 0, 24, 0, 5);
    strut(pen, 10, -35, 22, -35, 4);
    bearing(pen, 16, -50, 12, phase * Math.PI * 2, 6);
    pen.restore();
  }
}
function snowStance(level) {
  return smoothUnit((level - winterTrails[2].points.at(-1)[1]) / 10);
}
function iceThorns(x, y, hart, clock) {
  const age = clock - (hart.cast ?? -100);
  const burst = smoothUnit(age / 8);
  if (!hart.health && age >= 8) return;
  pen.save();
  pen.translate(x, y - 27);
  if (!hart.health) pen.globalAlpha *= 1 - burst;
  const frost = pen.createRadialGradient(0, -8, 1, 0, -8, 30);
  frost.addColorStop(0, "#cbf7ffcf");
  frost.addColorStop(1, "#0c89db00");
  pen.fillStyle = frost;
  pen.fillRect(-30, -38, 60, 60);
  for (let i = -3; i <= 3; i++) {
    pen.save();
    pen.translate(i * 5, -4 + Math.abs(i));
    pen.rotate(i * 0.39);
    const tip = -16 - (i % 2 === 0 ? 9 : 0);
    for (const distance of age < 8 ? [0, 55 * burst] : [0]) {
      pen.save();
      pen.translate(0, -distance);
      if (distance) pen.globalAlpha *= 1 - burst;
      pen.fillStyle = "#328fc2";
      pen.beginPath();
      pen.moveTo(-4, 1);
      pen.lineTo(1, tip);
      pen.lineTo(4, -3);
      pen.fill();
      pen.fillStyle = "#e4ffff";
      pen.beginPath();
      pen.moveTo(-4, 1);
      pen.lineTo(1, tip);
      pen.lineTo(-1, -4);
      pen.fill();
      pen.restore();
    }
    pen.restore();
  }
  pen.restore();
}
function ridgeNova(x, y, hart, clock) {
  const age = clock - (hart.cast ?? -100);
  const warning = hart.windup && hart.health ? smoothUnit((20 - hart.windup) / 19) : 0;
  if (!warning && age >= 10) return;
  const wave = smoothUnit(age / 7);
  pen.save();
  pen.translate(x, y);
  pen.globalAlpha *= warning || 1 - smoothUnit((age - 4) / 6);
  const ice = pen.createRadialGradient(-16, -34, 1, -16, -34, 32);
  ice.addColorStop(0, "#dcffff");
  ice.addColorStop(0.38, "#30d7ffb8");
  ice.addColorStop(1, "#145cc600");
  pen.fillStyle = ice;
  pen.fillRect(-48, -66, 64, 64);
  pen.scale(1, 0.46);
  const radius = warning ? 50 - 32 * warning : 18 + 164 * wave;
  const ring = pen.createRadialGradient(0, 0, 0, 0, 0, radius);
  ring.addColorStop(0, "#b5faff00");
  ring.addColorStop(0.65, "#1777bb45");
  ring.addColorStop(0.88, "#1689c9c2");
  ring.addColorStop(0.94, "#e5ffff");
  ring.addColorStop(1, "#94fcff00");
  pen.fillStyle = ring;
  pen.fillRect(-radius, -radius, 2 * radius, 2 * radius);
  for (let i = 0; i < 18; i++) {
    pen.rotate(Math.PI / 9);
    const edge = radius * (0.72 + 0.1 * Math.sin(i * 32));
    pen.fillStyle = i % 3 ? "#eaffff" : "#43c7ff";
    pen.beginPath();
    pen.moveTo(edge, -2);
    pen.lineTo(radius + 6 + (i % 5), 0);
    pen.lineTo(edge, 2);
    pen.fill();
  }
  pen.restore();
}
function westClearing(index, left, base) {
  return (
    index === 2 &&
    [hillTrails, ridgeTrails].some((paths) => {
      const [x, y] = paths[2].points.at(-1);
      return left === x && base === y;
    })
  );
}
function clearing(pack, index, left, base, clock, winter = town.journeys % 2, targets) {
  if (index === 1 || (left >= 0 && !westClearing(index, left, base)))
    return drawClearing(pack, index, left, base, clock, winter, targets, 1);
  pen.save();
  pen.scale(-1, 1);
  drawClearing(pack, index, -left, base, clock, winter, targets, -1);
  pen.restore();
  targets?.forEach((point) => {
    point[0] = -point[0];
  });
}
const denPositions = [
  [-2, 58],
  [62, 48],
  [-69, 38],
  [51, 104],
  [-16, 111],
  [-83, 95],
];
function leaderWake(pack, x, y, clock) {
  if (!pack.rank || pack.spent || pack.entry == null) return;
  const grade = orchardRules.frost.leaderGrade(pack);
  const age = clock - pack.entry;
  if (!grade || age < 0 || age > 16) return;
  const rare = grade === "rare";
  const armed = orchardRules.frost.shockwave(pack);
  const delay = orchardRules.frost.shockDelay;
  const wave = age - delay;
  const radius = armed ? (wave < 0 ? 158 - 10 * age : 78 + 40 * wave) : 68;
  const corona = casting(rare ? "rare aura" : "magic aura", (ink, _dab, noise) => {
    const pull = rake(ink, noise);
    for (let i = 0; i < 80; i++) {
      ink.rotate(Math.PI / 40);
      const edge = -49 + noise() * 4;
      pull(-5, edge, 8, edge + 1, 10, rare ? "#a33e13bf" : "#214579b0");
      pull(-4, edge, 5, edge, 3, rare ? "#ffdc78" : "#7edcff");
      if (i % 3 === 0) pull(-2, edge, 1, edge - 6, 2, "#fff2cb");
    }
  });
  pen.save();
  pen.translate(x, y);
  pen.scale(1, 0.38);
  pen.globalAlpha *= armed
    ? wave < 0
      ? 0.55 + age * 0.05
      : 1 - smoothUnit(wave / 6)
    : 0.5 * (1 - smoothUnit(age / 16));
  pen.rotate(clock * 0.07);
  pen.drawImage(corona, -radius, -radius, 2 * radius, 2 * radius);
  pen.restore();
}
function shockSparks(member, age) {
  if (age < 0 || age >= 6 || huntStyle(member)) return;
  const pack = town.packs[member.role - 5];
  if (
    !pack ||
    member.knock !== pack.entry + orchardRules.frost.shockDelay ||
    !orchardRules.frost.shockwave(pack)
  )
    return;
  const tile = casting("shock embers", (ink, _dab, noise) => {
    const pull = rake(ink, noise);
    for (let i = 0; i < 6; i++) {
      const end = noise() * 92 - 46;
      const y = -noise() * 63;
      pull(end * 0.45, 36, end, y, 9, "#e06a1adc");
      pull(end * 0.65, 18, end, y, 4, "#fff5aa");
    }
  });
  pen.save();
  pen.globalAlpha *= 1 - smoothUnit(age / 6);
  const spread = 22 + age * 6;
  pen.drawImage(tile, -spread / 2, -spread - age * 2, spread, spread);
  pen.restore();
}
function drawClearing(pack, index, left, base, clock, winter, targets, facing) {
  if (index === 1) {
    if (winter) snowMill(pack, clock);
    else gateWater(pack, clock);
    return;
  }
  const moving = index === 0 && pack.before > pack.range;
  const lynx = winter && index === 2;
  const distanceLeft =
    index === 0 ? pack.before + (pack.range - pack.before) * (clock - town.tick) : 0;
  left += distanceLeft;
  base += distanceLeft * 0.075;
  // As the road gets harder both ranks grow. Keep the leader larger
  // and use the same size for hoof travel, shadows and shot targets.
  const age = town.journeys + Number(pack === town.ahead?.[index]);
  const growth = 1 + loot.huntTier(age) / 40;
  if (pack.guard) {
    const drake = pack.guard === "drake";
    const west = drake && (pack === town.ahead?.[index] || trails(town) === slagTrails);
    if (west) pack = { ...pack, west: true };
    const aim = pack.target ? shorePoint(pack.target, pack.target.progress) : null;
    if (facing < 0) {
      if (aim) aim[0] *= -1;
      if (pack.landing) pack = { ...pack, landing: [-pack.landing[0], pack.landing[1]] };
      if (pack.lastShove?.target) {
        const [x, y] = pack.lastShove.target;
        pack = { ...pack, lastShove: { ...pack.lastShove, target: [-x, y] } };
      }
    }
    const guardX = left + (west ? -69 : drake ? 69 : 58);
    leaderWake(pack, guardX, base, clock);
    drawGuard(pen, pack, guardX, base, clock, aim, targets, growth);
    if (drake && pack.spirits) drakeBrood(pack, left, base, clock, targets, facing);
    else if (pack.spirits) frostHost(pack, left, base, clock, targets, facing);
    return;
  }
  if (pack.engine) {
    if (targets) {
      const { size, sway, height } = enginePose(pack, clock, distanceLeft);
      targets[0] = targets[1] = [left + (99 + sway) * size, base - 3 + height * size];
    }
    if (pack.rank)
      leaderWake(pack, left + 99 * enginePose(pack, clock, distanceLeft).size, base - 3, clock);
    drawEngine(pen, pack, left, base, clock, distanceLeft);
    if (pack.flankers) engineEscorts(pack, left, base, clock, distanceLeft, targets, facing);
    return;
  }
  const stopping = moving && pack.alert != null;
  const leaderDepth = winter ? -25 + distanceLeft * 0.19 : -34 + distanceLeft * 0.2;
  function track(rank) {
    const scale =
      (0.7 + ((winter ? 336 : 384) + (rank ? (winter ? -8 : -24) : 0)) * 0.00034) *
      (rank ? 1.04 : 0.86) *
      growth;
    return (10 + rank * 0.36 - distanceLeft / (42.2 * scale)) % 1;
  }
  function animal(rank, pose, part, across, level, fall = 0, slot = rank, flight = 0) {
    const cell = Math.max(0, Math.min(31, Math.round(part * 31)));
    const size =
      (0.7 + level * 0.00034) *
      (rank
        ? 1.04
        : index === 2 && (!lynx || pack.flankers?.length > 2) && slot >= 2
          ? 0.68
          : 0.86) *
      growth;
    const lift = lynx ? lynxLeap(pose, (cell * 16) / 31) : 0;
    if (targets)
      targets[slot] = [across, level - size * ((lynx ? 20 : 34) * (1 - fall * 0.7) + lift * 25)];
    const shadow = size * (1 - 0.24 * lift);
    const opacity = pen.globalAlpha;
    if (fall) pen.globalAlpha *= 1 - smoothUnit((fall - 0.65) / 0.35);
    if (lift) pen.globalAlpha *= 1 - 0.62 * lift;
    ellipse(across + 2, level + flight, 32 * shadow, 5.4 * shadow, "#18182867");
    ellipse(across, level + flight, 19 * shadow, 3.5 * shadow, "#1916234a");
    if (lift || lynx) pen.globalAlpha = opacity;
    if (lynx) {
      const ratio = size * (rank ? 1.18 : 1.04);
      pen.save();
      pen.globalAlpha = 1 - smoothUnit((fall - 0.56) / 0.37);
      pen.drawImage(
        cats,
        (cell % 16) * 172,
        (rank * 10 + pose * 2 + (cell >> 4)) * 122,
        172,
        122,
        across - 89 * ratio,
        level - 99 * ratio,
        172 * ratio,
        122 * ratio,
      );
      pen.restore();
      if (fall > 0.33) {
        const age = (fall - 0.33) * 12;
        pen.save();
        pen.globalAlpha = 0.84 * smoothUnit(age / 3) * (1 - smoothUnit((age - 4) / 4));
        pen.drawImage(
          snowCloud,
          across - 78 * ratio + age * 1.2,
          level - (31 + age * 2) * ratio,
          150 * ratio,
          56 * ratio,
        );
        pen.restore();
        powder(across - 5, level, age, rank ? 34 : 28);
      }
      return;
    }
    const kind = index === 2 ? 4 + rank : winter * 2 + rank;
    const brakeRow = 34 + kind + (winter && pack.stand > 30 ? 2 : 0);
    const frames = atlas.harts[stopping ? brakeRow : pose === 5 ? 30 + kind : kind * 5 + pose];
    const image = stopping
      ? Math.floor(((clock - pack.alert) * frames.length) / 12)
      : pose === 5
        ? Math.floor(part * frames.length)
        : Math.round(part * (frames.length - 1));
    const [sourceLeft, sourceTop, width, height, dx, dy] = frames[image];
    pen.drawImage(
      beasts,
      sourceLeft,
      sourceTop,
      width,
      height,
      across + dx * size,
      level + dy * size,
      width * size,
      height * size,
    );
    if (fall) pen.globalAlpha = opacity;
  }
  function powder(origin, level, age, spread) {
    if (age < 0 || age > 10) return;
    pen.save();
    for (let index = 0; index < 18; index++) {
      const elapsed = age - (index % 6) * 0.38;
      if (elapsed <= 0 || elapsed > 7) continue;
      const side = index % 2 ? 1 : -1;
      const across = origin + side * (spread * (index % 5) * 0.21 + elapsed * (1.5 + (index % 4)));
      const high = level - elapsed * (7 - elapsed) * (0.45 + (index % 7) * 0.28);
      pen.globalAlpha = 0.87 * (1 - smoothUnit((elapsed - 2) / 5));
      ellipse(across, high, 3 + (index % 5), 1 + (index % 3), index % 3 ? "#fbffff" : "#8ea9c6");
    }
    pen.restore();
  }
  const since = clock - (pack.lastHit ?? -100),
    fallAge = clock - (pack.fall ?? -100);
  if (lynx && pack.landing && pack.rush != null) {
    const near = snowStance(pack.landing[1]);
    powder(
      facing * pack.landing[0] + 14 - 15 * near,
      pack.landing[1] + 10 * near,
      clock - pack.rush - 0.7,
      13,
    );
  }
  const brokenAge = clock - (pack.broken ?? -100);
  if (brokenAge >= 0 && brokenAge < 27)
    for (let quill = 0; quill < 7; quill++) {
      const age = brokenAge - quill * 0.45;
      if (age < 0 || age > 23) continue;
      pen.save();
      pen.translate(
        left + 52 + quill * 6 + age * (quill - 2) * 0.78 + 6 * Math.sin(age * 0.57 + quill),
        base -
          55 -
          (12 + quill * 3) * Math.sin(Math.min(age / 10, 1) * Math.PI) +
          55 * (age / 23) ** 2,
      );
      pen.rotate(quill + age * 0.44 + Math.sin(age * 0.45));
      pen.globalAlpha = 1 - smoothUnit((age - 18) / 5);
      if (lynx) ellipse(0, 0, 3.4, 2.1, quill % 2 ? "#fffaf4" : "#88b2c6");
      else {
        ellipse(0, 0, 6, 1.9, quill % 2 ? "#ffeace" : "#8f2a23");
        ellipse(-2, 0, 5, 0.5, "#eebd7d");
      }
      pen.restore();
    }
  const rankOffset = lynx ? 21 : 7;
  if (!pack.spent) {
    const rank = pack.rank,
      arrival = rank ? smoothUnit((clock - pack.entry) / leaderApproach) : 1;
    const preparation = lynx ? 10 : index === 2 && rank ? 15 : 10;
    const charge =
      clock - (pack.rush ?? -100) < (lynx ? 6 : 4)
        ? 10 + clock - pack.rush
        : pack.charge
          ? 10 * (1 - (pack.charge + town.tick - clock) / preparation)
          : -1;
    const surge =
      charge < 0
        ? 0
        : smoothUnit((charge - 5) / 5) * (1 - smoothUnit((charge - 10) / (lynx ? 6 : 4)));
    const recoil =
      since < 6 && since !== fallAge
        ? smoothUnit(since / 1.7) * (1 - smoothUnit((since - 1.7) / 4.3))
        : 0;
    const pose =
      arrival < 1 ? 4 : recoil && charge < (index === 2 ? 0 : 5) ? 2 : charge >= 0 ? 1 : 0;
    const recoilTicks =
      index === 2 && !lynx && pack.charge
        ? Math.min(6, since + pack.charge - preparation - (clock - town.tick))
        : 6;
    const part =
      pose === 4
        ? (clock - pack.entry) / leaderApproach
        : pose === 1
          ? charge / (lynx ? 16 : 14)
          : pose === 2
            ? since / recoilTicks
            : ((clock + index * 9) % 41) / 41;
    const retreat = index === 0 ? [winter ? 4 : -6, leaderDepth] : winter ? [-12, -49] : [-23, -29];
    const depth = 1 - arrival;
    if (!rank)
      animal(
        1,
        moving ? 5 : 0,
        moving ? track(1) : ((clock + index * 9 + 17) % 41) / 41,
        left + 137 + retreat[0],
        base + retreat[1],
      );
    if (orchardRules.frost.haste(pack)) {
      const pulse = 0.5 + 0.5 * Math.cos(((pack.charge || clock) * Math.PI) / 8);
      pen.save();
      pen.globalCompositeOperation = "lighter";
      for (const [x, y] of [
        [57, 0],
        [131, leaderDepth],
      ]) {
        const ember = pen.createRadialGradient(
          left + x - 22,
          base + y - 47,
          0,
          left + x - 22,
          base + y - 47,
          43,
        );
        ember.addColorStop(0, "#ff8725");
        ember.addColorStop(1, "#c83c0000");
        pen.globalAlpha = 0.25 + pulse * 0.5;
        pen.fillStyle = ember;
        pen.fillRect(left + x - 65, base + y - 90, 86, 86);
      }
      pen.restore();
    }
    const home = left + 57 + rank * rankOffset;
    let across = home + depth * (80 - rankOffset + retreat[0]) + recoil * 9,
      level = base + depth * retreat[1];
    if (lynx && charge >= 0) {
      const aim =
        charge >= 10 ? pack.landing : pack.target && shorePoint(pack.target, pack.target.progress);
      if (aim) {
        const near = snowStance(aim[1]);
        const landing = facing * aim[0] - 15 * near + (rank ? 67 : 54);
        across += (landing - across) * surge;
        level += (aim[1] + 10 * near - level) * surge;
      }
    } else if (!lynx) across += surge * (index === 2 ? 9 : -23);
    leaderWake(pack, across, level, clock);
    animal(rank, moving ? 5 : pose, moving ? track(rank) : part, across, level);
  }
  for (const [i, hart] of pack.flankers?.entries() ?? []) {
    const age = clock - (hart.fall ?? Infinity);
    const beat = Math.min(clock, hart.fall ?? Infinity);
    const rush = beat - (hart.cast ?? -100);
    const hit = clock - (hart.hit ?? -100);
    const wind = hart.windup ? 10 - hart.windup + beat - (hart.fall ?? town.tick) : -1;
    const push = rush < 8 ? 10 + rush : wind;
    const step =
      pack.nova || pack.thorns ? 0 : smoothUnit(push / 10) * (1 - smoothUnit((push - 10) / 8));
    const victim = town.crew[hart.aim];
    const bird = index === 2 && !lynx;
    const den = lynx && pack.flankers.length > 2 ? denPositions[i] : null;
    // Leave room for the full nova around the outer heron at the eastern edge.
    const perch = bird
      ? Math.min(i ? 190 : 106, 1810 - left)
      : lynx
        ? i
          ? 132
          : 30
        : i
          ? 196
          : 112;
    const start = left + (den?.[0] ?? perch);
    const level = base + (den?.[1] ?? (bird ? (i ? -45 : 56) : lynx ? (i ? 37 : 61) : i ? 4 : 38));
    const aim = step && victim?.fighting ? shorePoint(victim, victim.progress) : null;
    const run = aim ? step * (start - facing * aim[0] - 36) : 0;
    const x = start - run;
    const flight = bird ? 104 * step * (1 - step) : 0;
    const offset = lynx ? (i % 2 ? 6 : -6) * (1 + Math.floor(i / 2)) : i ? 6 : -6;
    const y = level + (aim ? step * (aim[1] + offset - level) : 0) - flight;
    if (age >= 12) {
      if (targets) targets[i + 2] = [x, y - 9];
      continue;
    }
    if (pack.thorns) iceThorns(x, y, hart, clock);
    if (pack.nova) ridgeNova(x, y, hart, clock);
    if (pack.leech && age < 0) {
      const feed = clock - (hart.fed ?? -100);
      const glow = pen.createRadialGradient(x, y - 12, 1, x, y - 12, 41);
      glow.addColorStop(0, "#a50934bd");
      glow.addColorStop(1, "#ae0e3000");
      pen.save();
      pen.globalAlpha = 0.42 + step * 0.55;
      pen.fillStyle = glow;
      pen.fillRect(x - 42, y - 54, 84, 84);
      pen.restore();
      if (feed < 9) {
        const t = feed / 9;
        for (let j = 0; j < 8; j++) {
          const angle = j * 2.4 + t * 3;
          ellipse(
            x + Math.cos(angle) * (44 - 32 * t),
            y - 14 + Math.sin(angle) * (25 - 16 * t),
            3 - t,
            3 - t,
            j % 2 ? "#a11437" : "#ff5361",
          );
        }
      }
    }
    const pose = age >= 0 ? 3 : push >= 0 ? 1 : hit < 6 ? 2 : 0;
    const part =
      pose === 3
        ? age / 7
        : pose === 1
          ? push / 14
          : pose === 2
            ? hit / 6
            : ((clock + 13 * i) % 41) / 41;
    animal(
      0,
      lynx || bird ? pose : moving || (pose !== 3 && step > 0 && push < 8) ? 5 : pose,
      moving
        ? track(i)
        : !lynx && !bird && pose !== 3 && step > 0 && push < 8
          ? Math.abs(run / 36) % 1
          : Math.min(1, Math.max(0, part)),
      x,
      y,
      Math.max(0, age / 12),
      i + 2,
      flight,
    );
  }
  if (fallAge < 19) {
    const rank = pack.fallenRank;
    const home = left + 57 + rank * rankOffset;
    const slide = lynx ? 24 * smoothUnit(fallAge / 5) : 13 * smoothUnit(fallAge / 4.5);
    const floor = base + (lynx ? 19 * smoothUnit(fallAge / 6) : 0);
    if (fallAge < 12) animal(rank, 3, Math.min(1, fallAge / 7), home + slide, floor, fallAge / 12);
    if (!lynx) {
      const landing = fallAge - (index === 0 ? 4.5 : 5.5);
      if (winter) powder(home + 10, floor, landing, 20);
      else if (landing > 0 && landing < 9) {
        pen.save();
        for (let seed = 0; seed < 24; seed++) {
          const age = landing - (seed % 5) * 0.33;
          if (age < 0 || age > 7) continue;
          const side = seed % 2 ? 1 : -1;
          const drift = side * (9 + (seed % 7) * 2 + age * (1.5 + (seed % 3)));
          const rise = age * (7 - age) * (0.21 + (seed % 4) * 0.18);
          pen.globalAlpha = 0.62 * (1 - smoothUnit((age - 1) / 6));
          ellipse(
            home + 10 + drift,
            floor - rise + (seed % 3),
            1.9 + (seed % 4),
            1.4,
            seed % 3 ? "#e1c285" : "#736039",
          );
        }
        pen.restore();
      }
      if (index === 0 && rank) {
        pen.save();
        const scale = (0.7 + floor * 0.00034) * 1.04;
        for (const [release, tip, height] of atlas.blossoms[Number(winter)]) {
          const age = fallAge - release;
          if (age < 0) continue;
          const drift = age * (1.9 + Math.sin(tip)) + 4 * Math.sin(age * 0.62);
          const rise = age * (3 + Math.cos(tip)) - age * age * 0.53;
          const origin = home + 13 * smoothUnit(release / 4.5) + tip * scale;
          pen.globalAlpha = 1 - smoothUnit((age - 12) / 5);
          pen.beginPath();
          pen.ellipse(
            origin + drift,
            Math.min(floor, floor + height * scale - rise),
            3.6,
            0.65 + Math.abs(Math.cos(age + tip)),
            tip + age * 0.48,
            0,
            Math.PI * 2,
          );
          pen.fillStyle = winter ? "#c1f6fb" : Math.round(tip) % 2 ? "#cc483d" : "#f09271";
          pen.fill();
        }
        pen.restore();
      }
    }
  }
  if (since < 5 && !pack.shots?.some((shot) => shot.hit && shot.arrival === pack.lastHit)) {
    const striker =
      pack === town.packs[index] &&
      visible.find(({ member }) => member.role === index + 5 && member.contact === pack.lastHit);
    const impactX = striker ? striker.left + 46 * striker.size : left + 35;
    const impactY = striker ? striker.base - 36 * striker.size : base - 32;
    for (let fleck = 0; fleck < 8; fleck++) {
      const time = since - (fleck % 3) * 0.16;
      if (time < 0) continue;
      const across = impactX + time * (2.9 + Math.sin(fleck * 7) * 4);
      const level = impactY - time * (4 + (fleck % 7)) + time * time * 1.09;
      if (level > base + 12) continue;
      const color = winter ? ["#a0d3d7", "#f0ffff", "#648592"] : ["#ffe0a2", "#ac4b34", "#efd1ac"];
      pen.beginPath();
      pen.ellipse(across, level, 1.8, 1.2, time * 0.87 + fleck * 13, 0, Math.PI * 2);
      pen.fillStyle = color[fleck % 3];
      pen.fill();
    }
  }
}
function kilnView(camera, fraction) {
  const job = town.kiln,
    age = town.travel - 1 + fraction;
  const power = job
    ? smoothUnit((age - job.lit) / 12) * (1 - smoothUnit((age - job.cast) / 22))
    : 0;
  const [left, base] = camera.project(450, 354);
  pen.save();
  pen.translate(left, base);
  pen.scale(camera.zoom, camera.zoom);
  if (power) {
    pen.save();
    pen.globalAlpha = power;
    const glow = pen.createRadialGradient(0, -6, 1, 0, -6, 76);
    glow.addColorStop(0, "#ffcc65");
    glow.addColorStop(0.38, "#ff702d95");
    glow.addColorStop(1, "#f95c1800");
    ellipse(0, -6, 76, 65, glow);
    for (let index = 0; index < 27; index++) {
      const across = index * 1.85 - 25,
        flame =
          3 +
          (1 - Math.abs(across) / 29) *
            (10 + 6 * Math.sin(age * 0.43 + index * 9) + 4 * Math.sin(age * 0.74 + index));
      pen.beginPath();
      pen.moveTo(across - 3, -2);
      pen.quadraticCurveTo(across, -6, across + Math.cos(index + age * 0.22) * 5, -flame);
      pen.lineTo(across + 3, -2);
      pen.fillStyle = ["#ffb139ad", "#ffdf6ab2", "#fff1ad98"][index % 3];
      pen.fill();
    }
    for (let index = 0; index < 26; index++)
      ellipse(Math.sin(9 * index) * 23, 8 + index * 1.7, 2 + (index % 6), 0.65, "#ffba4b62");
    pen.restore();
  }
  const turn = job ? Math.max(0, Math.min(54, age - job.turn)) : 0;
  pen.imageSmoothingQuality = "high";
  strut(pen, 13, 15, 13, -14, 5);
  bearing(pen, 13, -13, 11, -(turn * Math.PI) / 9, 6);
  if (turn > 0 && turn < 54) {
    line(-12, 7, 5, 7, "#2f2028", 5);
    line(-10, 5, 4, 5, "#a07b57", 2);
    ellipse(-4, 2, 6, 3, turn < 41 ? "#ffe089" : "#79e9d9");
    ellipse(-6, 1, 2, 0.9, "#fff7cd");
  }
  pen.restore();
}
function fittingPiece(boots) {
  if (!boots) {
    line(-10, -1, 10, -1, "#493330", 4);
    line(-10, -2, 10, -2, "#dcf1e3", 1.8);
    line(-7, -5, -7, 1, "#e4a748", 2);
    line(-3, -2, 4, -2, "#48c0bc", 2);
    return;
  }
  const leather = pen.createLinearGradient(-6, 0, 6, 0);
  ["#2d1c22", "#6c3826", "#ae633c", "#422529"].forEach((tone, index) => {
    leather.addColorStop(index / 3, tone);
  });
  pen.fillStyle = leather;
  pen.fill(new Path2D("M-6 -12L2 -13L1 -7Q1 -5 6 -4Q9 -3 8 -1H-6L-5 -6Z"));
  line(-6, -11, 2, -12, "#e0ae71", 1.5);
  line(-4, -9, -4, -4, "#bc7f50", 0.8);
  line(-5, -6, 2, -7, "#352027", 2);
  line(-1, -6, 1, -6, "#ffd88b", 1.6);
  line(-6, 0, 8, 0, "#17232d", 2.7);
  line(-5, -0.5, 8, -0.5, "#9de3da", 1.4);
  for (const tooth of [-4, 2, 6]) line(tooth, 0, tooth - 0.5, 2, "#549495", 1.6);
}
function glassShops(camera, fraction) {
  kilnView(camera, fraction);
  for (const [index, [left, base]] of shops.entries()) {
    const [across, floor] = camera.project(left, base);
    const commission = index === 3 ? town.commission : null;
    const transfer = commission?.client.work?.laceAge;
    const waiting = commission?.client.work?.lacing && transfer < 8;
    const reserved =
      commission && town.travel >= commission.begin - 14 && town.travel < commission.begin + 78;
    const owner = commission?.maker.work?.setting
      ? commission.maker
      : town.crew.find((member) => member.booking?.index === index && member.work?.setting);
    const maker = town.post?.makers.find(
      (member) =>
        member.work?.post === "maker" &&
        [4, 2, 3, 1][member.work.slot] === index &&
        !member.work.carrying &&
        !member.work.handoff,
    );
    pen.save();
    pen.translate(across, floor);
    pen.scale(camera.zoom, camera.zoom);
    if (index === 3 && town.commission) {
      const age = town.travel - town.commission.begin + fraction;
      const light = pen.createRadialGradient(0, -26, 1, 0, -26, 56);
      light.addColorStop(0, "#ffe7ad91");
      light.addColorStop(0.45, "#f9aa5647");
      light.addColorStop(1, "#f89a4500");
      pen.save();
      pen.globalAlpha = smoothUnit((age + 16) / 16) * smoothUnit((68 - age) / 12);
      pen.fillStyle = light;
      pen.fillRect(-56, -82, 112, 112);
      pen.restore();
    }
    ellipse(2, 0, 22, 3.3, "#13152677");
    pen.scale(reserved ? 1 : shops[index][2], 1);
    if (index === 4) {
      line(0, -2, 0, -14, "#382524", 18);
      line(-5, -2, -5, -14, "#815136", 5);
      for (const level of [-3, -11]) line(-11, level, 10, level, "#1f202a", 2);
      pen.fillStyle = "#1a2630";
      pen.fill(new Path2D("M-11 -12L-6 -17L-12 -21H20Q17 -17 6 -17L11 -12Z"));
      line(-12, -21, 19, -21, "#d3c7a8", 1.4);
      const smith = town.freight?.smith;
      if (smith?.work?.setting) {
        const beat = smith.work.beat + fraction;
        const heat = 1 - smoothUnit((beat - 7.5) / 5);
        const glow = pen.createRadialGradient(-2, -23, 1, -2, -23, 25);
        glow.addColorStop(0, "#ffb051a8");
        glow.addColorStop(1, "#f26a2600");
        pen.save();
        pen.globalAlpha = heat;
        ellipse(-2, -23, 25, 22, glow);
        pen.restore();
        pen.drawImage(ironBundle(), -8, -30, 16, 10);
        pen.save();
        pen.globalAlpha = heat;
        line(-7, -24, 4, -24, "#cd5429", 5);
        line(-7, -26, 4, -26, "#ffdf8a", 1.7);
        pen.restore();
        const age = beat - (13 * 28) / 48;
        if (age > 0 && age < 4) {
          for (let flake = 0; flake < 7; flake++) {
            const across = age * (2 + flake * 0.85);
            const level = -26 - age * (3 + ((flake * 7) % 6)) + age * age * 2;
            if (level < -21)
              line(
                across - 1,
                level,
                across + 1,
                level + age - 2,
                flake % 2 ? "#fed47a" : "#ff983a",
                1.2,
              );
          }
        }
      }
    } else if (index < 2) {
      for (const [height, width, tone] of [
        [0, 13, "#513332"],
        [-2, 12, "#dac297"],
        [-5, 9, "#7c563e"],
        [-8, 6, "#ceb481"],
        [-11, 5, "#b48a5b"],
        [-14, 7, "#8b644c"],
        [-17, 15, "#593933"],
        [-19, 15, "#efd8ab"],
      ])
        ellipse(0, height, width, 3, tone);
      line(12, -19, 12, -39, "#5f4333", 2);
      line(12, -38, 5, -38, "#b7864e", 2);
      ellipse(6, -34, 4, 6, "#3c3032");
      ellipse(6, -34, 2.6, 4, "#ffe59f");
    } else {
      for (const post of [-10, 10]) {
        line(post, 0, post, -16, "#312226", 5);
        line(post - 1, -1, post - 1, -16, "#bd8554", 1.5);
        line(post - 3, 0, post + 3, 0, "#39262a", 3);
      }
      line(-11, -6, 11, -6, "#64402c", 3);
      line(-15, -16, 15, -16, "#332328", 6);
      line(-15, -18, 15, -18, "#dfa866", 2);
      if (index === 2) {
        pen.save();
        if (maker) {
          const reach = (0.7 + base * 0.00034) * 0.756 * atlas.scale[costumes.get(maker.name)];
          line(0, -18, -20 + 16 * reach, -50 * reach, "#553327", 4);
          pen.translate(-32 + 16 * reach, 13 - 50 * reach);
          line(12, -22, 31, -18, "#f6dfac", 1.2);
        }
        const rotation = maker?.work.spinning
          ? ((maker.work.beat + fraction) * Math.PI * 2) / 13
          : owner
            ? (owner.work.beat + fraction) * 0.25
            : 0;
        pen.imageSmoothingQuality = "high";
        bearing(pen, 12, -13, 11, rotation, 6);
        pen.restore();
      } else if (!maker && !owner && !reserved)
        for (const offset of [5, 9]) {
          ellipse(offset, -22, 2.4, 4, "#286563");
          line(offset, -27, offset, -25, "#f1bf76", 2);
        }
    }
    if (maker && (!maker.work.lacing || maker.work.laceAge < 11)) {
      const { slot, beat } = maker.work;
      const stage = Math.min(
        postTrades[slot].beats,
        Math.floor(((beat ?? 0) + fraction + 5.6) / 13),
      );
      showPostPiece(pen, slot, index === 4 ? -4 : 3, index === 4 ? -21 : -19, 0.94, stage);
    }
    if (owner || maker?.work.setting || waiting) {
      const beat = waiting ? 0 : ((owner || maker).work.beat + fraction) % 13,
        age = beat - 7.4;
      if (!maker) {
        pen.save();
        pen.translate(waiting ? 2 : 0, -21);
        pen.scale(0.72, 0.72);
        fittingPiece(
          (waiting || owner === commission?.maker ? commission.client : owner).bootsFirst,
        );
        pen.restore();
      }
      if (age >= 0 && age < 4)
        for (let spark = 0; spark < 9; spark++) {
          const side = Math.cos(spark * 5) * age * 3.6,
            height = -24 - age * (3 + (spark % 5)) + age * age * 1.3;
          if (height < -22) ellipse(side, height, 1, 0.7, spark % 2 ? "#f9da92" : "#e4fffa");
        }
    }
    pen.restore();
  }
}
const steps = new WeakMap();
function huntPhase(member, clock, finish) {
  const attack = basinStyles[huntStyle(member)];
  const fraction = clock - town.tick;
  const pack = town.packs[member.role - 5];
  if (!finish && waitingForLeader(pack, member.strike, town.tick, attack.release + attack.flight))
    return attackPhase(member, attack, member.strike);
  const beat = member.strike + (finish ? clock - member.contact : fraction);
  return attackPhase(member, attack, beat);
}
function swingPhase(member, clock) {
  const contact = clock - (member.contact ?? -100);
  if (contact >= 0 && contact < 5 && !member.stun)
    return 0.625 + (0.375 * Math.max(0, contact - 0.55)) / 4.45;
  const fraction = clock - town.tick;
  if (member.fighting && !member.stun) {
    const pack = town.packs[member.role - 5];
    const remaining = pack?.entry + leaderApproach - town.tick;
    if (member.strike < 8 && remaining >= 8 - member.strike) {
      const advancing = remaining === 8 - member.strike;
      const start = member.strike + (advancing ? fraction : 0);
      const gather = smoothUnit((clock - pack.entry) / (leaderApproach - 2));
      const release = smoothUnit(remaining - fraction - 1);
      return (start + (6 - start) * gather * release) / 13;
    }
  }
  return (member.strike + (member.stun ? 0 : fraction)) / 13;
}
// The same stair is used by the boarding queue, couriers and workshop
// routes. Locate it before camera projection, including the zoom in transit.
function deckPosition(left, base, member) {
  const { transfer, work } = member;
  const path = transfer?.path ?? (work?.post && (work.leave || work.path));
  for (const flight of deckFlights) {
    const at = (flight.x - left) / flight.run;
    const on = at >= 0 && at <= flight.count && Math.abs(base - flight.y + at * flight.rise) < 0.01;
    let lane = 0,
      weight = 1;
    if (path) {
      const start = path.points.findIndex(([x, y]) => x === flight.x && y === flight.y);
      const top = path.points.findIndex(
        ([x, y]) =>
          x === flight.x - flight.run * flight.count && y === flight.y - flight.rise * flight.count,
      );
      if (start < 0 || top < 0 || Math.abs(start - top) !== 1) continue;
      const sign = transfer && town.phase === "unloading" ? -1 : 1;
      if (!transfer || flight.x !== 827 || !orchardRules.deck.rampFile(transfer, town.crew.length))
        lane = Math.sign(top - start) * sign * 6;
      if (!on) {
        const outside = Math.min(
          distance([left, base], path.points[start]),
          distance([left, base], path.points[top]),
        );
        if (outside >= 22) continue;
        weight = smoothUnit(1 - outside / 22);
      }
    } else if (!on) continue;
    return { flight, at, x: left + lane, y: base - 1, depth: flight.depth, weight, on };
  }
  return null;
}
function stairPosition(member, travel) {
  const path = member.road.trail ?? member.road;
  if (
    path.stairStart == null ||
    member.work ||
    member.transfer ||
    member.rescue ||
    member.returnRoad ||
    regionIndex(town) !== 4
  )
    return null;
  if (member.partySize) travel = orchardRules.formations.stairTravel(member, travel);
  let nearest = null;
  for (const flight of trails(town) === hillTrails ? hillFlights : sunFlights) {
    if (flight.role !== member.role) continue;
    const at = (travel - path.stairStart - flight.offset) / flight.pitch;
    const outside = Math.max(0, -at, at - flight.count) * flight.pitch;
    if (outside >= 18) continue;
    const lane = member.lane * 0.54;
    const [centre, level] = position(path, travel);
    const x = centre + lane;
    const y = level + lane * flight.edge - 1;
    const depth = flight.depth;
    const step = { flight, at, x, y, depth, weight: smoothUnit(1 - outside / 18), on: !outside };
    if (step.on) return step;
    if (!nearest || step.weight > nearest.weight) nearest = step;
  }
  return nearest;
}
// Locate both boots on the moving character's path. Across a bend the free
// foot reaches into the new bearing before the support foot releases.
const railStride = 26;
function railPoint(member, travel) {
  const point = shorePoint(member, travel);
  const valve = town.packs[2]?.valve;
  if (member.role !== 5 || valve?.by !== member.name || member.direction < 0 || member.returnRoad)
    return point;
  const stop = member.road.length - valveDistance;
  const shift = trails(town) === slagTrails ? calderBerth - 90 : 0;
  const weight = smoothUnit(1 - Math.abs(travel - stop) / 40);
  if (!weight) return point;
  const [x, y] = shorePoint(member, stop);
  const size = atlas.scale[costumes.get(member.name)] * 0.756;
  const base = (429 + 35 * size) / (1 - 0.017 * size);
  const unit = size * (0.7 + 0.00034 * base);
  return [point[0] + weight * (1434 - shift - 16 * unit - x), point[1] + weight * (base - y)];
}
function railFooting(member, travel, stride, unit) {
  const [x, y] = railPoint(member, travel);
  const step = Math.round(stride * 24) % 12;
  const fraction = stride * 2 - Math.floor(Math.round(stride * 24) / 12);
  const swing = footSwing[step];
  const feet = [1, -1 + 4 * swing].map((advance) => {
    const along = ((advance - 2 * fraction) * railStride) / 4;
    const [target, base] = railPoint(member, travel + along * member.direction);
    const snap = (n) => Math.round(n * 4) / 4;
    return [snap(((target - x) * member.face) / unit), snap((base - y) / unit)];
  });
  return { key: "rail:" + feet.join(","), feet };
}
function quayPoint(member, travel, point) {
  if (member.partySize || travel >= 240 || !waitingOnQuay(town, member)) return point;
  const [x, y] = orchardRules.deck.quayPlace(member.quaySlot ?? member.index);
  const weight = smoothUnit(1 - travel / 240);
  return [point[0] + (x - point[0]) * weight, point[1] + (y - point[1]) * weight];
}
function gait(member, work, trip, laden, scale, fraction) {
  let step = steps.get(member);
  if (step?.tick !== town.tick) {
    const point = (travel) =>
      quayPoint(
        member,
        travel,
        member.role >= 5
          ? railPoint(member, travel)
          : member.role < 2
            ? bankPoint(member, travel)
            : position(member.road, travel),
      );
    const tripPoint = member.transfer ? deckPoint : position;
    const before = work
      ? [work.prior, work.previous]
      : trip
        ? tripPoint(trip.path, trip.previous)
        : point(member.prior);
    const after = work
      ? [work.left, work.level]
      : trip
        ? tripPoint(trip.path, trip.at)
        : point(member.progress);
    const slope = after[1] - before[1],
      across = Math.abs(after[0] - before[0]);
    const angle = Math.abs(slope) > across * 0.66 ? Math.sign(slope) : 0;
    const depth = 0.7 + (before[1] + after[1]) * 0.00017;
    const distance = angle ? Math.hypot(across, slope) / Math.hypot(0.58, 0.36) : across;
    const length = (laden ? 52 : 64) * depth * scale * 1.08;
    const rail =
      !work &&
      !trip &&
      member.role === 5 &&
      !member.returnRoad &&
      regionIndex(town) === 2 &&
      angle &&
      member.road.stairStart != null &&
      member.progress >= member.road.stairStart &&
      member.progress <= member.road.stairEnd;
    // Batch and bench work record distance, so a fresh viewer can recover
    // the leading foot. Other jobs such as fruit pressing leave walk unchanged.
    const seed = (member.identity % 29) / 29;
    const batch = stream && work && (work.batch || member.booking) && town.phase === "travel";
    const strideLength = batch ? 64 * (0.7 + berth(member)[1] * 0.00034) * scale * 1.08 : length;
    const strideDistance = batch ? Math.hypot(across, slope) : distance;
    // At the bank the load has already changed. Begin the unloading hold
    // on the same foot even when the viewer missed the inbound walk.
    const banking = !work && !trip && member.role >= 5 && member.progress === 0 && member.hold;
    // Plant the operator's feet as the load goes into the lift.
    const lifting =
      !work &&
      !trip &&
      member.role === 4 &&
      member.hold &&
      town.open === town.duration &&
      town.open > 0;
    const start = batch
      ? seed + (member.walk - strideDistance) / strideLength
      : !banking && !lifting && step?.tick === town.tick - 1
        ? step.end
        : seed;
    const prior = step;
    const pace = rail
      ? Math.abs(member.progress - member.prior) / railStride
      : strideDistance / strideLength;
    step = { tick: town.tick, start, end: start + pace, angle, rail };
    const stair =
      work || member.transfer
        ? deckPosition(...after, member)
        : member.role >= 5 && !trip && stairPosition(member, member.progress);
    if (stair && (stair.on || !stair.flight.deck) && (distance || stair.flight.deck)) {
      const { flight, at } = stair;
      const uphill = flight.deck ? member.face < 0 : member.face * flight.run > 0;
      const count = uphill ? at : flight.count - at;
      const run = flight.deck
        ? Math.hypot(across, slope) / flight.pitch
        : Math.abs(member.progress - member.prior) / flight.pitch;
      if (count <= flight.count + run) {
        // Keep the nearer leading foot, then meet the first tread in phase.
        const previous = (count - run) / 4;
        const lead =
          prior?.flight === flight && prior.tick === town.tick - 1
            ? prior.lead
            : Math.round((start - previous) * 2) / 2;
        step.flight = flight;
        step.lead = lead;
        if (count >= 0) {
          step.start = previous + lead;
          step.end = count / 4 + lead;
        } else {
          const target = count / 4 + lead;
          step.end += (target - step.end) * stair.weight;
        }
      }
    }
    steps.set(member, step);
  }
  const phase = step.start + (step.end - step.start) * fraction;
  return [step.angle, phase - Math.floor(phase), step.rail];
}
function paintBristles() {
  const sheet = new OffscreenCanvas(152, 126),
    brush = sheet.getContext("2d");
  brush.scale(2, 2);
  brush.translate(38, 74);
  const fur = brush.createLinearGradient(0, -73, 9, -9);
  ["#eee4c5", "#9f9078", "#654a3d", "#382931", "#211f29"].forEach((tone, index) => {
    fur.addColorStop(index / 4, tone);
  });
  brush.fillStyle = fur;
  brush.fill(
    new Path2D(
      "M-37 -33Q-39 -49 -30 -59L-34 -64L-23 -61L-26 -68L-16 -64L-17 -71L-4 -64L-3 -68Q11 -57 26 -54C46 -47 38 -28 31 -18L26 -13L20 -22L13 -19L14 -23L-5 -18L-12 -13L-13 -18L-24 -11L-25 -18L-30 -15Z",
    ),
  );
  brush.lineWidth = 0.86;
  for (let tuft = 0; tuft < 156; tuft++) {
    const along = -30 + (tuft * 61) / 156,
      top = -57 + Math.abs(along + 14) * 0.26 + 7 * Math.sin(tuft * 13.3) + (tuft % 6) * 4;
    brush.strokeStyle = ["#f5ddae46", "#39233370", "#c6936756", "#ffe9bd26", "#3c2d334f"][tuft % 5];
    brush.beginPath();
    brush.moveTo(along, top);
    brush.lineTo(along + 1 + (tuft % 4), top + 3 + (tuft % 5));
    brush.stroke();
  }
  return sheet;
}
const bristles = paintBristles();
function winterBoar(beast, clock) {
  if (beast.otter) {
    pen.save();
    if (trails(town) === lakeTrails) pen.translate(mereBerth, 0);
    mereOtter(beast, clock);
    pen.restore();
    return;
  }
  const age = clock - (beast.fall ?? Infinity);
  if (age > 20) return;
  const impact = clock - beast.rush,
    wind = beast.target ? clock - beast.impact : impact;
  const brace = smoothUnit((wind + 17) / 11) * (1 - smoothUnit((wind + 5) / 4));
  const surge = smoothUnit((wind + 5) / 5) * (1 - smoothUnit(wind / 9));
  const recoil =
    smoothUnit((clock - beast.hit) / 1.6) * (1 - smoothUnit((clock - beast.hit - 1.6) / 4));
  const broken =
    smoothUnit((clock - beast.breakAt) / 2) * (1 - smoothUnit((clock - beast.breakAt - 2) / 7));
  const side = beast.side ?? -1,
    fall = smoothUnit(age / 7),
    breath = Math.sin(clock * 0.23);
  const left =
    812 + side * (surge * 17 - brace * 7 - broken * 9) - (beast.hitSide || 0) * recoil * 3;
  const base = 828 + ridgeRise + fall * 9;
  pen.save();
  pen.translate(left, base);
  pen.scale(-side, 1);
  const shape = (path, tone) => {
    pen.fillStyle = tone;
    pen.fill(new Path2D(path));
  };
  const coat = pen.createLinearGradient(0, -73, 9, -9);
  ["#eee4c5", "#9f9078", "#654a3d", "#382931", "#211f29"].forEach((tone, index) => {
    coat.addColorStop(index / 4, tone);
  });
  pen.globalAlpha = 1 - smoothUnit((age - 11) / 8);
  ellipse(1, 0, 49, 8, "#22334549");
  ellipse(4, -1, 32, 5, "#2a202673");
  pen.save();
  pen.translate(0, fall * 23 + brace * 4 + breath);
  pen.rotate(-fall * 0.28 + brace * -0.07 + surge * 0.08);
  for (const [hip, far] of [
    [-18, true],
    [25, true],
    [-19, false],
    [25, false],
  ]) {
    const kick = (far ? -1 : 1) * (surge * 9 + brace * 4),
      hoof = hip + (far ? -9 : 6) + kick;
    const joint = hip + (hip < 0 ? 8 : 6) + kick * 0.55;
    const floor = -fall * 29 - brace * 4 - breath - (far ? 5 : 1);
    const hide = far ? "#221d29" : "#443439";
    line(hip, -33, joint, floor - 12, hide, 11);
    line(joint, floor - 12, hoof, floor - 1, hide, 6);
    line(hoof - 4, floor, hoof + 2, floor - 1, "#171720", 4);
    if (!far) line(joint - 3, floor - 12, hoof - 2, floor - 4, "#987255", 1.6);
  }
  shape("M27 -46Q43 -53 44 -35Q45 -28 51 -27L48 -22Q40 -25 41 -36Q40 -45 31 -41Z", "#46333a");
  pen.drawImage(bristles, -38, -74, 76, 63);
  shape("M-24 -61Q-14 -56 -10 -42L-16 -46L-8 -32L-13 -36L-10 -22L-25 -20Z", "#2c202b7a");
  pen.translate(-30, -41 + brace * 8 - surge * 6);
  pen.rotate(-0.38 * brace + 0.36 * surge + 0.15 * recoil);
  shape("M-9 -6L-16 -20L-2 -15L9 -9L6 4L9 8L4 7L-5 19L-18 23L-26 21L-32 14L-18 7Z", coat);
  shape("M-2 -4Q-3 -15 12 -17L6 -5L1 -2Z", "#372331");
  shape("M0 -6L8 -14L4 -6Z", "#b57963");
  shape("M-28 14L-14 4L-3 2L-11 8L-16 16L-25 18Z", "#a67855");
  ellipse(-12, 3, 4, 2.7, "#140f19");
  ellipse(-13, 3, 1.6, 1.45, "#ffc468");
  line(-18, 1, -7, -2, "#e2c595", 1.7);
  ellipse(-30, 16, 4.2, 5.4, "#492e32");
  ellipse(-31, 15, 1.6, 2, "#100f18");
  shape("M-13 19Q-29 21 -30 3Q-26 15 -12 13Z", "#bba47e");
  shape("M-16 17Q-28 18 -30 3Q-25 14 -13 13Z", "#fff6d7");
  pen.restore();
  for (const since of [impact, age, clock - beast.breakAt])
    if (since >= 0 && since < 10) {
      pen.globalAlpha = 1 - smoothUnit(since / 10);
      pen.drawImage(snowCloud, -88 - since * 2, -16 - since * 2, 112, 33);
      for (let speck = 0; speck < 26; speck++)
        ellipse(
          -35 + Math.sin(speck * 11) * since * 6,
          -since * (4 + (speck % 7)) + since * since * 0.69,
          2,
          1.6,
          "#f9ffff",
        );
    }
  pen.restore();
}
const outfits = new WeakMap();
let handoff;
function lookId({ face, dye, hair, garment, floweringHem, wornCoat, wornCharm, weapon }) {
  const base =
    dye || hair || garment || wornCoat || wornCharm || weapon
      ? `${face}:${dye}:${hair}:${garment}${floweringHem ? ":vine" : ""}`
      : "";
  return (
    base +
    (wornCoat ? ":coat" : "") +
    (wornCharm ? ":charm" : "") +
    (weapon ? ":" + weapon.base + (weapon.rare ? ":rare" : "") : "")
  );
}
function receivePose(outfit, phase, look) {
  const cell = Math.min(43, Math.floor(phase * 44));
  const key = lookId(look);
  if (handoff?.outfit === outfit && handoff.cell === cell && handoff.key === key)
    return handoff.pose;
  const layer = handoff?.layer ?? new OffscreenCanvas(216, 240),
    brush = layer.getContext("2d");
  brush.resetTransform();
  brush.clearRect(0, 0, 216, 240);
  brush.translate(108, 216);
  brush.scale(2.16, 2.16);
  const anchors = [];
  miniature(brush, outfit, 13, cell / 44, 0, anchors, clothDyes[look.dye], look);
  const pose = [-1, 0, 0, 108, 120, -54, -108, ...anchors];
  handoff = { layer, cell, outfit, pose, key };
  return pose;
}
// A fixed pixel budget covers the shared walks and a full winch stroke.
// Preserve the smaller cache for the original twenty-seat broadcast.
const crowdLimit = town.crew.length > 20 ? (256 * 1024 * 1024) / 4 : 640 * 160 * 128;
let crowdPixels = 0;
const detailFrames = new Map();
const crowdFrames = new Map();
// Trim only transparent pixels. Reuse one drawing surface so a cycle of
// poses doesn't keep hundreds of canvas contexts and command lists alive.
const poseSurface = new OffscreenCanvas(160, 128);
function trimPose(brush) {
  const source = brush.canvas;
  const pixels = brush.getImageData(0, 0, 160, 128).data;
  let left = 160,
    right = -1,
    top = 128,
    bottom = -1;
  for (let y = 0; y < 128; y++) {
    for (let x = 0, i = y * 640 + 3; x < 160; x++, i += 4) {
      if (!pixels[i]) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
    }
  }
  if (right < 0) left = right = top = bottom = 0;
  const w = right - left + 1,
    h = bottom - top + 1;
  const tile = new OffscreenCanvas(w, h);
  tile.getContext("2d").drawImage(source, left, top, w, h, 0, 0, w, h);
  return { layer: tile.transferToImageBitmap(), x: left, y: top };
}
function detailedFigure(
  outfit,
  pose,
  mode,
  cycle,
  look,
  fine,
  cargo = "",
  style = "",
  footing = null,
) {
  const cache = fine ? detailFrames : crowdFrames;
  const phase = cycle.indexOf(pose) / cycle.length;
  const key = `${mode}:${outfit}:${lookId(look)}:${pose[0]}:${pose[1]}:${pose[2]}:${cargo.key ?? cargo}:${style}:${style || footing ? phase : ""}:${footing?.key ?? footing?.x ?? ""}`;
  if (cache.has(key)) return cache.get(key);
  const compact = !fine && town.crew.length > 20;
  const layer = compact ? poseSurface : new OffscreenCanvas(fine ? 320 : 160, fine ? 256 : 128);
  const brush = layer.getContext("2d", { willReadFrequently: compact });
  if (compact) brush.reset();
  brush.translate(layer.width / 2, fine ? 208 : 104);
  const density = fine ? 2.16 : 1.08;
  brush.scale(density, density);
  const anchors = pose.slice(0, 7);
  const flight = footing?.feet ? null : footing;
  const unit = flight && flight.depth * atlas.scale[outfit] * 0.7 * 1.08;
  miniature(
    brush,
    outfit,
    mode >= 10 ? mode + 1 : mode,
    phase,
    pose[17],
    anchors,
    clothDyes[look.dye],
    look,
    cargo,
    false,
    style,
    flight && {
      run: Math.abs(flight.run) / unit,
      rise: flight.rise / unit,
      edge: flight.run < 0 ? -flight.edge : flight.edge,
    },
    footing?.feet,
  );
  const frame = compact
    ? town.hunt
      ? { layer: layer.transferToImageBitmap(), anchors, x: 0, y: 0 }
      : { ...trimPose(brush), anchors }
    : { layer, anchors, x: 0, y: 0 };
  if (fine) {
    if (cache.size >= 56) {
      const oldest = cache.keys().next().value;
      cache.get(oldest).layer.close?.();
      cache.delete(oldest);
    }
  } else {
    if (!cache.size) crowdPixels = 0;
    crowdPixels += frame.layer.width * frame.layer.height;
    while (crowdPixels > crowdLimit) {
      const oldest = cache.keys().next().value;
      const evicted = cache.get(oldest).layer;
      crowdPixels -= evicted.width * evicted.height;
      cache.delete(oldest);
      evicted.close?.();
    }
  }
  cache.set(key, frame);
  return frame;
}
// Prepare the common cycles between draws. A changed outfit always uses
// its own key, even if the previous cycle is still being painted.
function* prepareCrew() {
  if (town.hunt) return;
  for (const [mode, direction, flight] of [
    [3, 0],
    [3, -1],
    [9, 0],
    [3, -1, deckFlights[1]],
    [6, 0],
    [3, 1],
    [6, -1],
    [6, 1],
  ]) {
    for (const member of town.crew) {
      const look = dressedLook(member);
      if (!lookId(look)) continue;
      const site = basinDefinitions[member.index % basinDefinitions.length];
      const cargo = mode === 6 ? site.name : "";
      const poses = atlas.frames[look.face][mode + atlas.modes * (direction + 1)];
      for (const pose of poses) {
        if (crowdPixels > crowdLimit - 160 * 128) return;
        detailedFigure(look.face, pose, mode, poses, look, false, cargo, "", flight);
        yield;
      }
    }
  }
}

function* prepareFittings(crew) {
  for (const m of crew.filter((m) => m.booking).sort((a, b) => a.booking.begin - b.booking.begin)) {
    const look = dressedLook(m);
    if (!lookId(look)) continue;
    const poses = atlas.frames[look.face][5 + atlas.modes];
    for (const pose of poses) {
      detailedFigure(look.face, pose, 5, poses, look, false);
      yield;
    }
  }
}
let nextCrossing, pendingFittings;
function warmFittings() {
  if (
    !stream ||
    town.crew.length <= 20 ||
    town.phase !== "travel" ||
    town.journeys === nextCrossing
  )
    return;
  nextCrossing = town.journeys;
  pendingFittings = prepareFittings(town.crew);
}
function prepareBetweenFrames(work) {
  if (town.crew.length <= 20 || !stream || !voyageMode || !window.requestIdleCallback) return;

  function paint(deadline) {
    const end = performance.now() + 4;
    while (deadline.timeRemaining() > 3 && performance.now() < end) {
      if (work.next().done) return;
    }
    requestIdleCallback(paint);
  }
  requestIdleCallback(paint);
}

function dressedPose(member, pose, mode, cycle, cargo = "", style = "", footing = null) {
  const fine = member === selected || pose[0] === -1;
  const density = fine ? 2.16 : 1.08;
  let entry = outfits.get(member);
  if (!entry || entry.fine !== fine) {
    const layer = new OffscreenCanvas(fine ? 320 : 160, fine ? 256 : 128);
    entry = { layer, brush: layer.getContext("2d"), fine };
    outfits.set(member, entry);
  }
  const look = dressedLook(member);
  const gear = outfitKey(member, mode, cargo, style, look);
  if (entry.pose !== pose || entry.gear !== gear || entry.footing !== footing) {
    const [sheet, across, top, width, height, dx, dy] = pose,
      { brush } = entry;
    brush.resetTransform();
    brush.clearRect(0, 0, 320, 256);
    brush.translate(entry.layer.width / 2, fine ? 208 : 104);
    brush.scale(density, density);
    brush.save();
    const walking = mode === 0 || mode === 3 || mode === 6;
    const index = walking || mode === 1 ? cycle.indexOf(pose) : -1;
    const delayed = (lag) => {
      if (index < 0) return pose[16];
      const frame = walking
        ? (index + cycle.length - lag) % cycle.length
        : Math.max(0, index - lag);
      return cycle[frame][16];
    };
    const frame =
      sheet !== -1 && (footing || mode === 13 || fine || cargo || style || lookId(look))
        ? detailedFigure(
            costumes.get(member.name),
            pose,
            mode,
            cycle,
            look,
            fine,
            cargo,
            style,
            footing,
          )
        : null;
    const mounts = frame?.anchors ?? pose;
    attire(brush, mounts, member, true, false, delayed(2), delayed(4));
    brush.restore();
    if (sheet === -1) brush.drawImage(handoff.layer, -50, -100, 100, 240 / 2.16);
    else if (frame) {
      brush.save();
      brush.resetTransform();
      brush.drawImage(frame.layer, frame.x, frame.y);
      brush.restore();
    } else
      brush.drawImage(
        people[sheet],
        across,
        top,
        width,
        height,
        dx / 1.08,
        dy / 1.08,
        width / 1.08,
        height / 1.08,
      );
    brush.save();
    attire(brush, mounts, member, false, false, delayed(2), delayed(4));
    brush.restore();
    entry.mounts = mounts;
    entry.footing = footing;
    entry.pose = pose;
    entry.gear = gear;
  }
  if (footing) contactShade(pen, entry.mounts, 1, cycle.indexOf(pose) < 12 ? 1 : -1);
  pen.drawImage(entry.layer, -160 / 2.16, -208 / 2.16, 320 / 2.16, 256 / 2.16);
}
const silks = [];
function courtColours(camera, clock) {
  silks.length = 0;
  if (!town.colours) return;
  for (const [slot, flag] of town.colours.entries()) {
    if (!flag) continue;
    const across = colourPosition(slot),
      [left, top] = camera.project(across, 460 - (across - 432) ** 2 * 0.00145);
    const [shadow, dye, light, trim] = clothDyes[flag.dye] ?? atlas.dyes[costumes.get(flag.name)];
    const drop = smoothUnit((clock - flag.at) / 6),
      length = (flag.runner ? 29 : 24) * drop;
    if (length > 2) silks.push({ name: flag.name, left, top, zoom: camera.zoom, length });
    pen.save();
    pen.translate(left, top);
    pen.scale(camera.zoom, camera.zoom);
    pen.rotate((across - 432) * -0.003);
    line(-9, -1, 9, -1, "#251e26", 3);
    line(-9, -2, 9, -2, "#efc885", 1.2);
    if (length > 1) {
      const edge = flag.runner ? "L7 28 0 23 -7 28" : "L7 18 0 25 -7 18";
      const silk = new Path2D(`M-8 0Q0 2 8 0${edge}Z`);
      pen.beginPath();
      pen.rect(-11, -2, 22, length + 2);
      pen.clip();
      const folds = pen.createLinearGradient(-8, 0, 8, 0);
      [shadow, dye, light, dye, shadow, dye, shadow].forEach((tone, index) => {
        folds.addColorStop(index / 6, tone);
      });
      pen.globalAlpha = 0.92;
      pen.strokeStyle = "#1e1825";
      pen.lineWidth = 2.6;
      pen.stroke(silk);
      pen.fillStyle = folds;
      pen.fill(silk);
      pen.strokeStyle = trim;
      pen.lineWidth = 0.81;
      pen.stroke(silk);
      line(-6, 3, 6, 3, trim, 0.9);
      if (flag.brocade) {
        pen.save();
        pen.clip(silk);
        wovenBorder();
        pen.restore();
      }
      pen.fillStyle = selected?.name === flag.name ? "#fffbdd" : "#e4bc82";
      pen.fill(
        new Path2D(
          flag.runner
            ? "M-4 16Q-5 7 5 6Q5 10 1 10L4 10Q2 14 -2 14L-4 18Z"
            : "M0 5Q-3 9 0 12Q3 9 0 5M0 13Q-3 9 -5 11Q-4 15 0 14Q4 15 5 11Q3 9 0 13M-1 15H1L0 19Z",
        ),
      );
    }
    pen.restore();
  }
}
const survey = document.querySelector("#reed .party");
let surveying = false,
  marks = [];
function toggleSurvey() {
  if (!town.open) return;
  surveying = !surveying;
  if (surveying) selected = null;
  draw();
}
survey.onclick = toggleSurvey;
function chartLoss(risk) {
  const prior = marks;
  marks = [];
  if (!risk?.crew?.length || selected) surveying = false;
  if (!surveying || (broadcastCrew && town.crew.length > 20)) return;
  pen.save();
  pen.textAlign = "center";
  pen.lineJoin = "round";
  const boxes = visible.map((unit) => [unit.left, unit.base - 32, 27, 39]);
  for (const member of risk.crew) {
    const unit = visible.find((person) => person.member === member),
      old = prior.find((mark) => mark.member === member);
    const glass = risk.exposed(member),
      goods = [];
    if (glass) goods.push(`${glass} glass`);
    if (member.pelt) goods.push("pelt");
    if (member.quill) goods.push("feather");
    if (member.find) goods.push(bankGuards[member.find.kind].loot[member.find.rank - 1]);
    if (member.scrap?.length) goods.push(...member.scrap);
    const flown = town.hawk?.owner === member && town.hawk.carrying;
    const detail = goods.join(" · ") || (flown ? "With hawk" : member.load ? "Secured" : "Empty");
    pen.font = "23px Georgia,serif";
    const width = Math.max(48, pen.measureText(citizenLabel(member.name)).width / 2 + 8);
    const anchor = unit.base - 31;
    const clock = town.tick + elapsed / 100;
    let best = Infinity,
      mark;
    if (old && clock >= old.clock && clock - old.clock <= 2) {
      const step = Math.min(13, (clock - old.clock) * 24);
      const home = unit.left + old.offset * (width + 39),
        level = anchor + old.rise;
      for (const horizontal of [-1, -0.5, 0, 0.5, 1])
        for (const vertical of [-1, -0.5, 0, 0.5, 1]) {
          const left = old.left + unit.left - old.unit.left + horizontal * step,
            base = old.base + unit.base - old.unit.base + vertical * step;
          if (left < width || left > 1917 - width || base < 122 || base > 935) continue;
          let score =
            Math.hypot(left - home, base - level) +
            0.3 * step * (Math.abs(horizontal) + Math.abs(vertical));
          for (const [center, top, wide, high] of boxes) {
            const horizontalGap = width + wide + 6 - Math.abs(left - center),
              verticalGap = high + 33 - Math.abs(base - top);
            score += (high === 30 ? 150 : 5) * Math.max(0, Math.min(horizontalGap, verticalGap));
          }
          if (score < best) {
            best = score;
            mark = {
              member,
              left,
              base,
              width,
              offset: old.offset,
              rise: old.rise,
              detail,
              unit,
              clock,
            };
          }
        }
    }
    if (!mark) {
      for (const [offset, rise] of [
        [0, -77],
        [-1, -54],
        [1, -54],
        [0, 72],
        [-1, 53],
        [1, 53],
        [-1, -123],
        [1, -123],
        [0, -153],
        [0, 148],
        [-2, -45],
        [2, -45],
      ]) {
        const left = unit.left + offset * (width + 39),
          base = anchor + rise;
        if (left < width || left > 1917 - width || base < 122 || base > 935) continue;
        let score = Math.hypot(left - unit.left, rise);
        for (const [center, level, wide, high] of boxes)
          score +=
            Math.max(0, width + wide + 6 - Math.abs(left - center)) *
            Math.max(0, high + 33 - Math.abs(base - level));
        if (score < best) {
          best = score;
          mark = { member, left, base, width, offset, rise, detail, unit, clock };
        }
      }
    }
    if (!mark) continue;
    marks.push(mark);
    boxes.push([mark.left, mark.base, width, 30]);
  }
  for (const { left, base, unit, width } of marks) {
    const across = unit.left - left,
      down = unit.base - 31 - base;
    const from = 1 / Math.max(Math.abs(across) / width, Math.abs(down) / 25, 1);
    const to = 1 - 1 / Math.max(Math.abs(across) / 21, Math.abs(down) / 37, 1);
    const edge = left + across * from,
      start = base + down * from,
      tip = left + across * to,
      end = base + down * to;
    if (to > from) {
      line(edge, start, tip, end, "#102133bf", 3.5);
      line(edge, start, tip, end, "#f7dea5", 1.5);
    }
    ellipse(tip, end, 4, 4, "#182730");
    ellipse(tip, end, 2.7, 2.7, "#ffe9aa");
  }
  for (const { member, left, base, width, detail } of marks) {
    const wash = pen.createRadialGradient(left, base, 0, left, base, width + 24);
    wash.addColorStop(0, "#091e2b59");
    wash.addColorStop(1, "#091e2b00");
    pen.save();
    pen.translate(left, base);
    pen.scale(1, 44 / (width + 24));
    pen.translate(-left, -base);
    ellipse(left, base, width + 24, width + 24, wash);
    pen.restore();
    pen.lineWidth = 4;
    pen.strokeStyle = "#132532ed";
    for (const [text, level, font, tone] of [
      [citizenLabel(member.name), base - 3, "23px Georgia,serif", "#fffcf3"],
      [detail, base + 18, "500 17px system-ui", "#ffdf9e"],
    ]) {
      pen.font = font;
      pen.strokeText(text, left, level);
      pen.fillStyle = tone;
      pen.fillText(text, left, level);
    }
  }
  pen.restore();
}
function showLikeness(member) {
  const portrait = get("likeness");
  const look = dressedLook(member);
  const slot = costumes.get(member.name);
  const gear = [
    member.inlay,
    member.grip,
    member.harness,
    member.mantle,
    !!member.seal,
    member.plume,
    member.jewel?.kind,
    member.jewel?.rank,
    member.jewel?.amber,
    member.jewel?.opal,
    tradeDress(member),
    member.laurel?.worn,
    member.sash?.worn,
    look.wornCharm,
  ];
  const key = lookId(look);
  const lookKey = [member.name, slot, key, member.collarOnly, ...gear].join(":");
  if (portrait.dataset.appearance === lookKey) return;
  const brush = portrait.getContext("2d");
  if (key) {
    if (!dyedFaces.has(key)) {
      const fittings = [];
      const panel = cameo(slot, fittings, null, clothDyes[look.dye], { ...look, portrait: true });
      if (dyedFaces.size >= 24) dyedFaces.delete(dyedFaces.keys().next().value);
      dyedFaces.set(key, { panel, ...fittings[0] });
    }
    brush.drawImage(dyedFaces.get(key).panel, 0, 0, 144, 172);
  } else brush.drawImage(get("portraits"), slot * 144, 0, 144, 172, 0, 0, 144, 172);
  if (gear.some(Boolean)) {
    if (!paintedFittings.has(lookKey)) {
      const { pose, transform } = dyedFaces.get(key) ?? atlas.portraits[slot];
      const panel = new OffscreenCanvas(288, 344);
      const ink = panel.getContext("2d", { willReadFrequently: true });
      ink.setTransform(...transform.map((n) => n * 2));
      attire(ink, pose, member, false, true);
      ink.resetTransform();
      let seed = 1291 + slot * 23;
      paintOils(
        ink,
        () => {
          seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
          return seed / 4294967296;
        },
        true,
      );
      if (paintedFittings.size >= 24) {
        const oldest = paintedFittings.keys().next().value;
        paintedFittings.get(oldest).close();
        paintedFittings.delete(oldest);
      }
      paintedFittings.set(lookKey, panel.transferToImageBitmap());
    }
    brush.drawImage(paintedFittings.get(lookKey), 0, 0, 144, 172);
  }
  portrait.dataset.appearance = lookKey;
}
let circuitControls;
function switchExpedition() {
  const field = town.expedition;
  if (Boolean(field) === Boolean(circuitControls)) return;
  if (field) {
    if (!orders.hidden) toggleOrders(inspecting);
    surveying = false;
    survey.classList.remove("available");
    circuitControls = {
      key: window.onkeydown,
      click: canvas.onclick,
      wheel: canvas.onwheel,
      portrait: portraitButton.onclick,
      title: portraitButton.title,
      survey: survey.onclick,
    };
    survey.onclick = null;
    if (selected) selected = field.crew[selected.index];
    circuitControls.field = stream ? { ...field } : field;
    bindBasin(circuitControls.field, true);
  } else {
    if (!orders.hidden) toggleOrders(true);
    if (selected) selected = town.crew[selected.index];
    window.onkeydown = circuitControls.key;
    canvas.onclick = circuitControls.click;
    canvas.onwheel = circuitControls.wheel;
    portraitButton.onclick = circuitControls.portrait;
    portraitButton.title = circuitControls.title;
    portraitButton.setAttribute("aria-label", stream ? "Inventory" : "Citizen orders");
    portraitButton.setAttribute("aria-controls", "orders");
    portraitButton.setAttribute("aria-expanded", "false");
    survey.onclick = circuitControls.survey;
    circuitControls = null;
    delete get("pin").dataset.position;
  }
}
const combatBounds = [];
function reserveCombatMark(y, w, h) {
  const transform = pen.getTransform();
  const unit = 1920 / canvas.width;
  combatBounds.push({ x: transform.e * unit, y: (transform.f + transform.d * y) * unit, w, h });
}
// Contact positions are world coordinates. Keep the brush widths and
// minimum spell radius in broadcast pixels even at the valley overview.
function paintHeroCast(c, age, x, y, zoom, targets, blend = "lighter") {
  const at = (i) => {
    const p = targets?.[2 + i];
    return p ? [(p[0] - x) * zoom, (p[1] - y) * zoom] : [0, 0];
  };
  const [cx, cy] = c.spirit === undefined ? [0, 0] : at(c.spirit);
  const phase = age / 9;
  const fade = 1 - phase * phase;
  pen.save();
  pen.globalAlpha *= fade;
  pen.globalCompositeOperation = blend;
  function flare(a, b, r, shade) {
    const glow = pen.createRadialGradient(a, b, 0, a, b, r);
    glow.addColorStop(0, shade);
    glow.addColorStop(1, "#00112300");
    pen.fillStyle = glow;
    pen.fillRect(a - r, b - r, 2 * r, 2 * r);
  }
  function shard(a, b, d, e, width, colour) {
    const dx = d - a,
      dy = e - b,
      k = width / (Math.hypot(dx, dy) || 1);
    pen.fillStyle = colour;
    pen.beginPath();
    pen.moveTo(a, b);
    pen.lineTo(a + dx * 0.32 - dy * k, b + dy * 0.32 + dx * k);
    pen.lineTo(d, e);
    pen.lineTo(a + dx * 0.5 + dy * k * 0.5, b + dy * 0.5 - dx * k * 0.5);
    pen.fill();
  }
  if (c.ember) {
    const heat = c.ember === 2;
    const r = (heat ? 84 : 43) * Math.sqrt(phase + 0.05);
    flare(cx, cy, r, heat ? "#ff4400ad" : "#ff782478");
    for (let i = 0; i < (heat ? 23 : 11); i++) {
      const a = i * 2.4 + c.at;
      const u = Math.cos(a) * r,
        v = Math.sin(a) * r * 0.66 - 36 * phase;
      shard(cx + u * 0.6, cy + v * 0.6, cx + u, cy + v, 4, "#ff5122be");
      shard(cx + u * 0.84, cy + v * 0.84, cx + u, cy + v, 1.8, "#ffda72");
    }
  }
  if (c.spell === "sun") {
    function sweep(turn, t) {
      if (t < 0 || t > 1) return;
      pen.save();
      pen.translate(cx, cy);
      pen.rotate(turn * 0.34);
      pen.scale(turn, 0.48);
      const reach = 68 + 43 * t;
      const end = 0.3 + 4.6 * t;
      for (let i = 0; i < 46; i++) {
        const s = i / 46;
        const angle = end - s * 3.9;
        const width = (1 - s) * (1 - s) * 16 + 1;
        const ax = Math.cos(angle) * reach,
          ay = Math.sin(angle) * reach;
        const bx = Math.cos(angle - 0.13) * reach,
          by = Math.sin(angle - 0.13) * reach;
        shard(ax, ay, bx, by, width * 2, "#ff5e187b");
        shard(ax, ay, bx, by, width, "#ffb331");
        shard(ax, ay, bx, by, width * 0.52, "#fffac2");
        if (i % 5 === 0) shard(ax, ay, ax * 1.13, ay * 1.13, width * 0.45, "#ffdd81");
      }
      flare(Math.cos(end) * reach, Math.sin(end) * reach, 40, "#ffc55b");
      pen.restore();
    }
    sweep(1, phase);
    if (c.twin) sweep(-1, (phase - 0.16) / 0.84);
  } else if (c.spell === "frost") {
    pen.translate(cx, cy + 10);
    const r = (1 - (1 - phase) ** 3) * 66 + 20;
    pen.drawImage(groundBrush(true, false), -1.28 * r, -0.64 * r, 2.56 * r, 1.28 * r);
  } else {
    function bolt(a, b, d, e, seed) {
      const dx = d - a,
        dy = e - b;
      const length = Math.hypot(dx, dy);
      if (length < 1) return;
      let u = a,
        v = b;
      for (let i = 1; i <= 9; i++) {
        const offset =
          i === 9 ? 0 : Math.sin(seed + i * 59 + Math.floor(age) * 7) * Math.min(13, length * 0.15);
        const j = a + (dx * i) / 9 - (dy * offset) / length,
          k = b + (dy * i) / 9 + (dx * offset) / length;
        shard(u, v, j, k, 7, "#643bea89");
        shard(u, v, j, k, 2.4, "#ecfaff");
        if (i % 3 === 1) shard(j, k, j + offset * 2, k + 11, 1.3, "#a384ff");
        u = j;
        v = k;
      }
      flare(d, e, 36, "#805bf5c0");
      shard(d - 23, e + 2, d + 28, e - 3, 3, "#fffacf");
    }
    bolt(cx + 33, cy - 135 + phase * 45, cx, cy, c.at);
    let a = cx,
      b = cy;
    for (let i = 0; i < 7; i++)
      if (c.arcs & (1 << i)) {
        const [d, e] = at(i);
        bolt(a, b, d, e, c.at + i);
        a = d;
        b = e;
      }
  }
  pen.restore();
}
// Paint at screen scale even when the Basin camera follows a scout.
function combatMark(enemy, clock, x, y, ground, maximum, zoom, engaged, shell = false, targets) {
  const contacts = enemy.contacts ?? [];
  if (!engaged && !contacts.length) return;
  let hp = enemy.hp ?? enemy.health;
  const escorts = enemy.flankers ?? (enemy.guard !== "veil" && enemy.spirits);
  if (escorts && !enemy.rank)
    for (const hart of escorts) {
      hp += hart.health;
      maximum += hart.max;
    }
  pen.save();
  pen.translate(x, y);
  pen.scale(1 / zoom, 1 / zoom);
  const shown = new Set();
  for (let i = contacts.length - 1; i >= 0; i--) {
    const c = contacts[i],
      age = clock - c.at;
    if (age >= 9) break;
    const key = c.spell + (c.ember ?? 0) + (c.twin ? "t" : "");
    if (!c.spell || age < 0 || shown.has(key)) continue;
    shown.add(key);
    paintHeroCast(c, age, x, y, zoom, targets);
  }
  const ink = "#182022";
  const width = Math.min(110, Math.round((enemy.engine ? 94 : 70) * zoom));
  const top = Math.round((ground - y) * zoom) + 8;
  if (hp > 0 && engaged) {
    reserveCombatMark(top + 2, width / 2 + 4, 7);
    pen.fillStyle = ink;
    pen.fillRect(-width / 2 - 2, top - 2, width + 4, 9);
    const fill = Math.max(1, Math.round(width * Math.min(1, hp / maximum)));
    pen.fillStyle = shell ? "#e2cb94" : "#e8916c";
    pen.fillRect(-width / 2, top, fill, 5);
    if (shell) {
      pen.strokeStyle = "#675340";
      pen.lineWidth = 1.5;
      pen.beginPath();
      for (let i = 4; i < fill; i += 6) {
        pen.moveTo(i - width / 2, top);
        pen.lineTo(i - width / 2 - 4, top + 5);
      }
      pen.stroke();
    }
  }
  let drops = 0,
    hit = 0;
  for (const c of contacts) {
    if (c.serial) {
      const pose = orchardRules.combat.dropPose(c, clock, drops++);
      if (pose) drawDrop(c.rare, pose, (ground - y) * zoom);
      continue;
    }
    const age = clock - c.at;
    if (age >= (c.crit ? 8 : 4)) continue;
    const slot = hit++;
    pen.save();
    const spirit = c.spirit !== undefined && targets?.[2 + c.spirit];
    if (spirit) pen.translate((spirit[0] - x) * zoom, (spirit[1] - y) * zoom);
    pen.translate((slot % 2 ? 1 : -1) * (9 + 14 * (slot >> 1)), -age * 2 + ((slot % 3) - 1) * 7);
    pen.scale(1 + age * 0.09, 1 + age * 0.09);
    pen.globalAlpha = 1 - smoothUnit(age / (c.crit ? 8 : 4));
    pen.strokeStyle = ink;
    pen.lineWidth = 1.4;
    pen.fillStyle = c.crit ? "#ffba49" : "#fff1bf";
    const flash = new Path2D(
      c.crit
        ? "M-3 -14 L7 -14 L1 -3 L9 -3 L-6 15 L-2 3 L-10 3 Z"
        : "M0 -10 L2 -2 L8 0 L2 2 L0 10 L-2 2 L-8 0 L-2 -2 Z",
    );
    pen.stroke(flash);
    pen.fill(flash);
    pen.restore();
  }
  const own = selected && orchardRules.combat.followedHit(enemy, selected.name, clock);
  if (own) {
    pen.save();
    const age = clock - own.at;
    // A first kill can move the health bar to the second rank on this very tick.
    const first = enemy.rank === 0 || (enemy.entry != null && own.at <= enemy.entry);
    const victim = targets?.[own.spirit !== undefined ? 2 + own.spirit : first ? 0 : 1];
    if (victim) pen.translate(victim[0] - x, victim[1] - y);
    let level = -40 - Math.round(age * 1.5);
    const text =
      (own.crit ? "Crit " : "") +
      (own.finish ? (enemy.engine && enemy.entry === own.at ? "Break " : "Kill ") : "") +
      "−" +
      own.damage +
      (own.burst ? " · Burst −" + own.burst : "");
    pen.font = "bold 23px Georgia";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    const half = pen.measureText(text).width / 2 + 4;
    // A Basin guard can stand behind the Follow card at overview zoom.
    const transform = pen.getTransform();
    const screen = canvas.getBoundingClientRect();
    const scale = screen.width / 1920;
    const center = screen.left + (transform.e * screen.width) / canvas.width;
    const origin = screen.top + (transform.f * screen.height) / canvas.height;
    const card = get("follow");
    if (!card.hidden) {
      const box = card.getBoundingClientRect();
      if (box.height && center + half * scale > box.left && center - half * scale < box.right)
        level = Math.min(level, Math.floor((box.top - origin) / scale) - 22);
    }
    reserveCombatMark(level, half, 15);
    pen.lineJoin = "round";
    pen.lineWidth = 5;
    pen.strokeStyle = ink;
    pen.fillStyle = own.crit ? "#ffba49" : "#fff1bf";
    pen.strokeText(text, 0, level);
    pen.fillText(text, 0, level);
    pen.restore();
  }
  pen.restore();
}
function drawDrop(rare, pose, ground) {
  const gem = casting(rare ? "gold drop" : "blue drop", (ink, _dab, noise) => {
    const pull = rake(ink, noise);
    const bright = rare ? "#ffda5b" : "#75deff";
    const shade = rare ? "#b65419" : "#3255a0";
    for (let i = -4; i <= 4; i++) {
      const x = i * 10;
      const top = -46 + Math.abs(i) * 6;
      const bottom = 51 - Math.abs(i) * 15;
      pull(x, top - 12, x, bottom + 11, 18, "#302133");
      pull(x, top, x, bottom, 14, i < 1 ? bright : shade);
    }
    pull(-39, -8, 42, -15, 10, "#fff5c9");
    pull(-23, -16, 0, -48, 12, "#fffce8");
    pull(-26, -5, 0, 48, 8, shade);
    pull(1, 43, 20, -11, 7, bright);
  });
  pen.save();
  pen.globalAlpha *= pose.alpha;
  pen.translate(pose.x, ground + 9 + pose.y);
  const size = rare ? 25 : 18;
  ellipse(0, 3, size * 0.45, 3, "#271d2980");
  pen.translate(0, -pose.rise);
  reserveCombatMark(0, size / 2, size / 2);
  pen.rotate(pose.rise * 0.047);
  pen.drawImage(gem, -size / 2, -size / 2, size, size);
  if (rare) {
    const glow = 4 + pose.rise * 0.17;
    ellipse(-4, -4, glow, 1, "#ffed9e");
    ellipse(-4, -4, 1, glow, "#ffffea");
  }
  pen.restore();
}
function trailWarnings(clock) {
  for (const { member: m, left, base, size } of visible) {
    if (m.life === undefined) continue;
    const age = clock - m.fallenAt;
    if (age >= 0 && age < 18) {
      const p = age / 18;
      pen.save();
      pen.globalAlpha = 1 - p;
      pen.globalCompositeOperation = "lighter";
      breachLight(left, base - 10 - 65 * p, 24, "#ff4818");
      for (let i = 0; i < 5; i++)
        breachLight(left + Math.sin(i * 13) * p * 24, base - p * (i * 12 + 25), 6, "#ff9f49");
      pen.restore();
    }
    if (!m.fighting) continue;
    const block = m.blockAt >= town.tick;
    const y = base - 64 * size;
    if (block || clock - m.woundedAt < 5) {
      breachLight(left, y + 18, 24, block ? "#2cbffff0" : "#fe2316df");
    }
    const life = m.life / orchardRules.breach.vitality(m);
    if (life >= 1 && !block) continue;
    const width = m.partySize > 20 ? 13 : 22;
    pen.fillStyle = "#160d19";
    pen.fillRect(left - width / 2, y, width, 4);
    pen.fillStyle = block ? "#6eeeff" : life < 0.4 ? "#ff613b" : "#a9d99b";
    pen.fillRect(left - width / 2 + 1, y + 1, (width - 2) * life, 2);
  }
}
function roadCombat(clock, targets) {
  for (const [index, road] of trails(town).entries()) {
    const pack = town.packs[index];
    if (!pack || index === 1) continue;
    const engaged = !pack.spent && town.crew.some((m) => m.role === index + 5 && m.fighting);
    const wave =
      pack.hunters &&
      pack.rank &&
      town.crew.some((m) => m.role === index + 5 && clock - m.woundedAt < 9);
    if (!engaged && !pack.contacts && !wave) continue;
    const [left, base] = road.points.at(-1);
    const center =
      left +
      (road === slagTrails[2] ? -69 : left < 0 || westClearing(index, left, base) ? -72 : 72);
    const [x, y] = targets[index]?.[pack.rank] ?? [center, base - 30];
    if ((engaged || wave) && pack.hunters && pack.rank) {
      const remaining = orchardRules.breach.pulse(pack.entry, clock);
      const age = 64 - remaining;
      const rare = clock - pack.entry < 73 && orchardRules.frost.shockwave(pack);
      if (remaining <= 14) {
        const p = 1 - remaining / 14;
        if (rare) breachRing(x, base, 154 - 72 * p, 2, clock, 0.6 + 0.4 * p);
        breachRing(x, base, 98 - 62 * p, pack.engine ? 2 : 1, clock, 0.38 + 0.55 * p);
      } else if (wave && age < 9 && clock - pack.entry >= 64) {
        if (rare) breachRing(x, base, 67 + age * 18, 2, clock, 1 - age / 9);
        breachRing(x, base, 21 + age * 18, pack.engine ? 2 : 1, clock, 1 - age / 9);
      }
    }
    combatMark(
      pack,
      clock,
      pack.spent ? center : x,
      y,
      base +
        (((index === 2 && pack.flankers && town.journeys % 2) ||
          (pack.guard !== "veil" && pack.spirits) ||
          (pack.engine && pack.flankers)) &&
        !pack.rank
          ? pack.flankers?.length > 2
            ? 130
            : 68
          : ((pack.nova || pack.thorns) && !pack.rank) || orchardRules.frost.haste(pack)
            ? 42
            : 0),
      packCapacity(pack, index, town.journeys),
      1,
      engaged,
      pack.engine && !pack.rank,
      targets[index],
    );
  }
  const beast = town.boar;
  if (beast)
    combatMark(
      beast,
      clock,
      812,
      792,
      828,
      beastCapacity,
      1,
      beast.group.some((m) => m.work?.engaged),
    );
}
function huntFlights(clock, targets) {
  for (const [index, pack] of town.packs.entries()) {
    if (!pack.shots?.length) continue;
    if (!targets[index]) continue;
    for (const shot of pack.shots) {
      const member = town.crew[shot.index];
      const size = (0.7 + shot.base * 0.00034) * atlas.scale[costumes.get(member.name)] * 0.756;
      const scale = size / basinScale;
      const target = targets[index][shot.spirit === undefined ? shot.rank : 2 + shot.spirit];
      if (!target) continue;
      const [end, level] = target;
      pen.save();
      pen.translate(shot.left, shot.base);
      pen.scale(scale, scale);
      drawFlight(
        pen,
        { ...shot, left: 0, base: 0 },
        clock,
        [(end - shot.left) / scale, (level - shot.base) / scale],
        1,
        shot.hit,
      );
      pen.restore();
    }
  }
}
function draw() {
  voyageSound(town.expedition ?? town);
  combatBounds.length = 0;
  if (basinMode) return drawBasin(town, elapsed / 100);
  if (voyageMode) {
    switchExpedition();
    if (town.expedition) return drawBasin(circuitControls.field, elapsed / 100);
  }
  const fraction = elapsed / 100,
    clock = town.tick + fraction;
  if (town.hunt) {
    pen.globalCompositeOperation = "source-over";
    pen.globalAlpha = 1;
  }
  const valley = town.hunt?.basin && town.phase !== "travel";
  const camera = valley ? valleyView(fraction) : roadView(fraction);
  if (town.hunt) {
    if (!valley && town.phase !== "travel") bankWeather(regionIndex(town), clock);
    pen.save();
    const slam = town.hunt.foes.find((e) => e.boss && clock - e.swing < 3);
    if (slam && town.phase !== "travel") {
      const t = clock - slam.swing;
      pen.translate(2 * Math.sin(10 * t) * (1 - t / 3), 5 * Math.sin(7 * t) * (1 - t / 3));
    }
    paintHunt(camera, fraction);
    pen.restore();
    return;
  }
  if (town.phase !== "travel") bankWeather(regionIndex(town), clock);
  for (const member of town.crew) {
    if (!member.icePoint || member.fighting || member.chilled !== member.knock) continue;
    const age = clock - member.chilled;
    if (age < 0 || age >= member.stagger - 1) continue;
    const [left, base] = member.icePoint;
    const near = snowStance(base);
    pen.save();
    pen.translate(left + camera.berth - 15 * near, base + camera.rise + 10 * near);
    rimeAtFeet(pen, age, member.stagger);
    pen.restore();
  }
  const targets = [];
  visible = [];
  for (const member of town.crew) {
    const travel = member.prior + (member.progress - member.prior) * fraction,
      scout = member.role >= 5;
    let [left, base] = position(member.road, travel);
    if (scout) [left, base] = railPoint(member, travel);
    const recovery = clock - (member.contact ?? -100);
    if (
      scout &&
      !member.partySize &&
      !member.fighting &&
      !member.rescue &&
      recovery < 11 &&
      !(member.road.trail ?? member.road).split
    ) {
      const wait = 1 - smoothUnit((recovery - 4.5) / 6.5),
        [end, floor] = shorePoint(member, huntEnd(member));
      left += (end - left) * wait;
      base += (floor - base) * wait;
    } else if (member.role < 2) [left, base] = bankPoint(member, travel);
    if (!member.transfer && !member.work && !member.rescue)
      [left, base] = quayPoint(member, travel, [left, base]);
    if (member.transfer) {
      const { path, previous, at } = member.transfer;
      [left, base] = deckPoint(path, previous + (at - previous) * fraction);
    }
    if (member.rescue) {
      const { path, previous, at } = member.rescue;
      [left, base] = position(path, previous + (at - previous) * fraction);
      if (!town.ferry.returning)
        left +=
          (denRescue(town) || trails(town) === lakeTrails ? -1 : 1) *
          (ferryPosition(fraction) - 1260);
    }
    if (member.work) {
      const work = member.work;
      left = work.prior + (work.left - work.prior) * fraction;
      base = work.previous + (work.level - work.previous) * fraction;
    }
    if (member.role === 0 && town.journeys % 2 === 0 && !member.transfer && !member.work) {
      const reach = atlas.scale[costumes.get(member.name)] * 0.756;
      const foot = (711 + 35 * reach) / (1 - 0.017 * reach);
      const settle = smoothUnit(1 - (member.road.length - travel) / 49);
      left += (226.45 + (foot - 711) * 0.32 - 238) * settle;
      base += (foot - 747) * settle;
    }
    let guard = 0;
    if (
      (member.role === 5 || member.role === 7) &&
      !member.transfer &&
      !member.rescue &&
      !member.work
    ) {
      const approach = smoothUnit(1 - (member.road.length - travel) / 62);
      const followThrough = 1 - smoothUnit((recovery - 4.5) / 6.5);
      guard = Math.max(approach, followThrough);
      if (huntStyle(member)) guard = 0;
      if (member.role === 5 && !member.partySize)
        left -=
          (camera.berth === mereBerth ? -1 : 1) * guard * Math.min(16, Math.max(0, member.lane));
      else if (!member.partySize && town.journeys % 2) {
        const near = guard * snowStance(base);
        left -= (camera.berth === mereBerth ? -1 : 1) * 15 * near;
        base += 10 * near;
      }
    }
    const stair =
      member.work || member.transfer
        ? deckPosition(left, base, member)
        : scout
          ? stairPosition(member, travel)
          : null;
    if (
      camera.berth === mereBerth &&
      member.role < 2 &&
      !member.work &&
      !member.transfer &&
      !member.rescue &&
      town.phase !== "travel"
    ) {
      const [dx, dy] = mereStations[member.role];
      const amount = smoothUnit(travel / member.road.length);
      left += dx * amount;
      base += dy * amount;
    }
    let depth = 0.7 + (base + (scout ? camera.rise : 0)) * 0.00034;
    if (stair) {
      if (!member.partySize || stair.flight.deck) {
        left += (stair.x - left) * stair.weight;
        base += (stair.y - base) * stair.weight;
      }
      depth += (stair.depth - depth) * stair.weight;
    }
    if (
      camera.berth &&
      camera.berth !== mereBerth &&
      member.role < 2 &&
      !member.transfer &&
      !member.work &&
      !member.rescue &&
      town.phase !== "travel"
    ) {
      const part = travel / member.road.length;
      left -= camera.berth * smoothUnit(part);
      if (camera.rise) {
        const [px, py] = position(member.road, travel);
        const lane = base - py;
        const end = member.role === 0 ? 767 : 879;
        const blend = smoothUnit(part / 0.16);
        if (member.role === 1) left += (866 - (866 - 321) * part - px) * blend;
        base +=
          (943 + lane + (end - 943) * smoothUnit((part - 0.65) / 0.35) - base - camera.rise) *
          blend;
      }
    }
    if (
      terrainIndex(0) === 1 &&
      member.role === 0 &&
      !member.transfer &&
      !member.work &&
      town.phase !== "travel"
    )
      base -= 100 * smoothUnit((travel / member.road.length - 0.3) / 0.7);
    if (member.transfer) {
      const { previous, at } = member.transfer;
      left += orchardRules.deck.rampShift(
        member.transfer,
        previous + (at - previous) * fraction,
        town.crew.length,
      );
    }
    const size = depth * camera.zoom;
    [left, base] = camera.project(left, base);
    visible.push({ member, left, base, size, travel, guard, stair });
  }
  if (town.phase !== "travel")
    for (const [index, road] of trails(town).entries()) {
      const [left, base] = road.points.at(-1),
        pack = town.packs[index];
      if (pack) {
        if (index !== 1) targets[index] = [];
        pen.save();
        if (index !== 1) pen.translate(camera.berth, camera.rise);
        clearing(pack, index, left, base, clock, town.journeys % 2, targets[index]);
        pen.restore();
      } else if (index === 1 && town.journeys % 2 && town.phase !== "travel") snowMill({}, clock);
    }
  glassShops(camera, fraction);
  showGarden(camera, fraction);
  deckTrades(camera, clock);
  mewsCourt(camera);
  if (town.post?.build != null) mewsCourt(camera, fieldPost, town.tick - town.post.build);
  for (const { member, travel } of visible) {
    if (!member.returnRoad || member.road.refuge) continue;
    const covered = member.road.length - travel;
    for (
      let step = Math.max(3, Math.ceil((covered - 140) / 26));
      step * 26 < Math.min(covered, 417);
      step++
    ) {
      const [left, base] = shorePoint(member, member.road.length - step * 26);
      const level = base + camera.rise + (step % 2 ? 3 : -3);
      pen.globalAlpha = 0.68 * (1 - smoothUnit((covered - step * 26) / 140));
      ellipse(left + camera.berth, level, 4.6, 1.7, "#324963");
      ellipse(left + camera.berth - 1, level + 1, 4, 0.8, "#f2ffff");
    }
    pen.globalAlpha = 1;
  }
  // Keep the followed hunter's swing visible through the ranks in a large party.
  const focus = selected?.partySize && selected.fighting ? selected : null;
  visible.sort(
    (first, second) =>
      Number(first.member === focus) - Number(second.member === focus) || first.base - second.base,
  );
  courierSocket = null;
  let pending = town.boar;
  for (const { member, left, base, size, travel, stair } of visible) {
    if (pending && base >= 828 + (pending.otter ? 0 : ridgeRise)) {
      winterBoar(pending, clock);
      pending = null;
    }
    const { role, load, hold, direction, face, work } = member,
      scout = role >= 5,
      trip = member.rescue || member.transfer,
      walking =
        (stair?.on && stair.flight.deck) ||
        (work
          ? work.left !== work.prior || work.level !== work.previous
          : trip
            ? trip.at !== trip.previous
            : member.progress !== member.prior);
    pen.save();
    pen.translate(left, base);
    pen.scale(size, size);
    // Separate the lower-deck silhouette from the lit copper stills.
    if (stream) {
      const [vatX, vatY] = camera.project(...berths[8]);
      const opacity = smoothUnit(1 - Math.hypot(left - vatX, base - vatY) / (95 * camera.zoom));
      if (opacity) {
        pen.save();
        pen.globalAlpha *= opacity;
        const shade = pen.createRadialGradient(0, -30, 4, 0, -30, 39);
        shade.addColorStop(0, "#071924bf");
        shade.addColorStop(1, "#07192400");
        pen.fillStyle = shade;
        pen.fillRect(-40, -70, 80, 80);
        pen.restore();
      }
    }
    ellipse(3, 0, 18, 4, "#12132742");
    if (member === selected) {
      pen.lineWidth = 1.5;
      pen.strokeStyle = "#fce0a3";
      pen.stroke();
    }
    const contact = clock - (member.contact ?? -100),
      finish = scout && !member.fighting && !member.rescue && contact < 5;
    const garden = role === 7 && camera.berth === stepsBerth[0];
    const strikeFace = camera.berth === mereBerth || garden ? -1 : 1;
    pen.scale(finish || (garden && member.fighting) ? strikeFace : face, 1);
    const outfit = costumes.get(member.name),
      scale = atlas.scale[outfit] * 0.7;
    const style = scout && role !== 6 && !work && !trip ? huntStyle(member) : "";
    const armed =
        work?.drive || (scout && !work && role !== 6 && !member.transfer && !member.rescue),
      fighting = work?.engaged || member.fighting || finish;
    const submerged = trip?.swept
      ? smoothUnit(trip.at / 38) * smoothUnit((trip.path.length - trip.at) / 38)
      : 0;
    if (submerged) {
      ellipse(0, 0, 22, 3, "#e3efddbb");
      pen.beginPath();
      pen.rect(-90, -120, 180, 120);
      pen.clip();
      pen.translate(0, submerged * 41);
    }
    const laden = (!scout && load) || work?.carrying;
    const collecting =
      work?.lacing || (!scout && !member.transfer && direction === 1 && hold > 0 && role < 2);
    const hammer =
      work?.setting ||
      work?.riveting ||
      (!scout && role === 3 && hold && direction === 1 && !member.transfer);
    const driveAge =
      member === town.freight?.driver ? town.travel - 1 + fraction - town.freight.ready : -1000;
    const pressing = town.journeys % 2 || trip || work ? -1 : pressAge(member, fraction);
    const valve = town.packs[2]?.valve;
    const valveAge = valve?.by === member.name ? clock - valve.started - 1 : -1;
    const turningValve = valveAge >= 0 && valveAge < valveTicks && !trip;
    const winching =
      turningValve ||
      (pressing >= 0 && pressing < 13) ||
      member.winding ||
      work?.tending ||
      work?.tendingResin ||
      (driveAge >= -69 && driveAge < 95 && !walking && !town.freight?.retrofit);
    const falling = clock - member.fallenAt < 18;
    const mode = falling
      ? 10
      : work?.stitching
        ? 11
        : work?.spinning || winching
          ? 9
          : hammer
            ? 5
            : collecting
              ? 7
              : fighting && member.stun
                ? 10
                : fighting
                  ? 1
                  : laden
                    ? walking
                      ? 6
                      : 8
                    : armed
                      ? walking
                        ? 0
                        : 2
                      : walking
                        ? 3
                        : 4;
    const [bearing, groundStride, rail] = gait(member, work, trip, laden, scale, fraction);
    const flight = stair?.on && walking && [0, 3, 6].includes(mode) ? stair.flight : null;
    const angle = flight ? (flight.deck || flight.run < 0 ? face : -face) : bearing;
    let stride = groundStride;
    if (flight?.deck) {
      // A transfer can cross the landing in the middle of a simulation tick.
      const count = angle < 0 ? stair.at : flight.count - stair.at;
      const step = steps.get(member);
      const lead =
        step.flight === flight ? step.lead : Math.round((groundStride - count / 4) * 2) / 2;
      const phase = count / 4 + lead;
      stride = phase - Math.floor(phase);
    }
    const phase = work?.lacing
      ? (work.laceAge + fraction) / 22
      : work?.tending
        ? ((town.travel - 1 + fraction - town.kiln.turn) % 18) / 18
        : member.winding
          ? ((member.turns - 1 + fraction) % 18) / 18
          : winching
            ? winchTurns(driveAge)
            : work?.setting
              ? ((work.beat + fraction) % 13) / 13
              : work?.riveting && member === town.freight?.driver
                ? rivetingBeat(driveAge) % 1
                : hammer
                  ? (clock % 13) / 13
                  : collecting
                    ? (22 - hold + fraction) / 22
                    : mode === 10
                      ? Math.min(1, (clock - member.knock) / (member.stagger - 1))
                      : fighting
                        ? style
                          ? huntPhase(member, clock, finish)
                          : swingPhase(member, clock)
                        : stride % 1;
    const poses =
      atlas.frames[outfit][mode + atlas.modes * (angle + 1)] ||
      atlas.frames[outfit][mode + atlas.modes];
    const cycle = style && mode === 1 ? sortieCycle(poses, style) : poses;
    const beat = falling
      ? Math.min(0.999, (clock - member.fallenAt) / 12)
      : turningValve
        ? valveTurn(valveAge)
        : work?.spinning || work?.stitching
          ? ((work.beat + fraction) % 13) / 13
          : pressing >= 0
            ? pressing < 13
              ? pressing / 13
              : (pressing - 13) / 9
            : work?.tendingResin
              ? pressBeat(work, fraction)
              : phase;
    const stepCycle = mode === 0 || mode === 3 || mode === 6;
    const receiving = work?.lacing && town.commission?.client === member;
    const pose = receiving
      ? receivePose(outfit, beat, dressedLook(member))
      : cycle[
          stepCycle
            ? Math.round(beat * cycle.length) % cycle.length
            : Math.min(cycle.length - 1, Math.floor(beat * cycle.length))
        ];
    const footing =
      rail && mode === 0 && walking
        ? railFooting(member, travel, stride, (size * scale * 1.08) / camera.zoom)
        : flight;
    const painted =
      !submerged &&
      !work &&
      !trip &&
      !receiving &&
      !footing &&
      paintedWalk(pen, member, mode, angle, style, stride, scale * 1.08);
    if (!submerged && !painted && !footing) contactShade(pen, pose, scale * 1.08);
    pen.save();
    if (fighting && member.stun) {
      const age = clock - member.knock;
      pen.translate(
        -member.stagger *
          1.8 *
          smoothUnit(age / 1.3) *
          (1 - smoothUnit((age - 1.3) / (member.stagger - 2.3))),
        0,
      );
      if (member.chilled === member.knock) rimeAtFeet(pen, age, member.stagger);
      else shockSparks(member, age);
    }
    pen.save();
    pen.scale(scale * 1.08, scale * 1.08);
    const fittingDrum = member === town.freight?.driver && town.freight.drum && work?.carrying;
    const drum = fittingDrum ? drumGrip(driveAge, scale) : "";
    const parcel =
      work?.post === "maker" && (work.carrying || (work.lacing && work.laceAge >= 11))
        ? { key: "post-" + work.slot, postSlot: work.slot }
        : "";
    if (!painted) dressedPose(member, pose, mode, cycle, parcel || drum, style, footing);
    if (member === town.freight?.porter && work?.carrying) {
      pen.drawImage(ironBundle(), (angle ? 9 : 15) - 10, pose[19] - 13, 20, 12);
    }
    if (member === town.freight?.driver && work?.carrying && !fittingDrum) {
      const reach = smoothUnit((driveAge - 88) / 7);
      const unit = camera.zoom / (size * scale * 1.08);
      const grip = smoothUnit((driveAge - 84) / 4);
      pen.translate(
        (angle ? 9 : 15) * (1 - grip) + (9 + 8 * reach) * unit * grip,
        (pose[19] - 12) * (1 - grip) - unit * grip * (32 + 10 * reach + 12 * reach * (1 - reach)),
      );
      pen.scale(unit * 0.5, unit * 0.5);
      pen.rotate(0.18 * (1 - reach));
      castPart(pen, salvageParts.get("Governor"), 0);
    }
    pen.restore();
    if (receiving && work.laceAge >= 8 && work.laceAge < 21) {
      pen.save();
      pen.translate((pose[23] + 3) * scale * 1.08, pose[24] * scale * 1.08);
      pen.rotate(pose[25]);
      pen.scale(-0.72 / (0.7 + shops[3][1] * 0.00034), 0.72 / (0.7 + shops[3][1] * 0.00034));
      fittingPiece(member.bootsFirst);
      pen.restore();
    }
    const courier =
      town.hawk?.owner === member && clock - town.hawk.start >= 32 && clock - town.hawk.start < 47;
    const fitting = salvageParts.get(member.scrap?.at(-1));
    if (courier || (scout && load) || fitting) {
      const level = pose[19] * scale * 1.08;
      pen.translate(pose[18] * scale * 1.08, 0);
      if (courier) {
        const transform = pen.getTransform(),
          ratio = 1920 / canvas.width;
        const slot = Math.max(0, load - Number(!town.hawk.carrying));
        courierSocket = [
          (transform.e + transform.a * (-10 + slot * 6)) * ratio,
          (transform.f + transform.d * (level - 3)) * ratio,
        ];
      }
      if (load || fitting) {
        const shoulder = (pose[13] - pose[18] - 4) * scale * 1.08,
          neck = (pose[14] + 3) * scale * 1.08;
        line(shoulder, neck, -10, level + 1, "#43282a", 3);
        line(shoulder - 1, neck, -10, level, "#cb9554", 1);
        ellipse(-9, level + 1, 7, 6, "#35252a");
        ellipse(-9, level, 6, 5, "#87573a");
        for (let slot = 0; slot < load; slot++) {
          const center = -10 + slot * 6;
          riverGlass(center, level - 3);
        }
        line(-15, level, -4, level + 2, "#39211d", 3);
        line(-15, level, -4, level + 2, "#c99656", 1);
        if (fitting) {
          line(-14, level, -11, level + 7, "#422d24", 2);
          line(-5, level + 1, -9, level + 7, "#422d24", 2);
          pen.translate(-10, level + 8);
          pen.scale(0.42, 0.42);
          paintSalvage(pen, fitting);
        }
      }
    }
    pen.restore();
    if (work?.prize && work.returning) {
      pen.save();
      pen.scale(scale * 1.08, scale * 1.08);
      pen.translate(pose[18] - 8, pose[19]);
      pen.fillStyle = "#462f2d";
      pen.fill(new Path2D("M3 -5Q-10 -2 -19 -18Q-18 1 2 5Z"));
      pen.fillStyle = "#fff2cc";
      pen.fill(new Path2D("M2 -4Q-12 -2 -19 -18Q-16 1 1 3Z"));
      line(-3, -5, -5, 2, "#a86836", 2.5);
      line(-2, -5, -4, 2, "#ffda8e", 1);
      pen.restore();
    }
    if (member.garden && work?.carrying) {
      pen.scale(scale * 1.08, scale * 1.08);
      pen.translate(angle ? 8.7 : 15, pose[19] - 12);
      for (const [across, top] of [
        [-4, 0],
        [0, -1],
        [4, 0],
      ]) {
        ellipse(across, top, 2.4, 2.4, "#d86a24");
        ellipse(across - 0.7, top - 0.8, 1, 1, "#ffbc4a");
      }
    }
    pen.restore();
  }
  if (town.phase !== "travel") {
    pen.save();
    pen.translate(camera.berth, camera.rise);
    huntFlights(clock, targets);
    pen.restore();
  }
  if (pending) winterBoar(pending, clock);
  if (town.phase !== "travel" && (terrainIndex(0) === 0 || town.ferry)) lighter(clock, true);
  const [origin, roof] = camera.project(0, 0);
  const foreground =
    camera.zoom === 1 ? railLayers[0] : camera.zoom === 1.62 ? railLayers[1] : null;
  pen.save();
  pen.transform(1, camera.pitch, 0, 1, 0, -origin * camera.pitch);
  if (foreground && !camera.pitch) {
    const ratio = canvas.width / 1920;
    pen.save();
    pen.resetTransform();
    pen.drawImage(
      foreground,
      Math.round((origin + 72 * camera.zoom) * ratio),
      Math.round((roof + 219 * camera.zoom) * ratio),
    );
    pen.restore();
  } else
    pen.drawImage(
      railArt,
      144,
      438,
      1450,
      540,
      origin + 72 * camera.zoom,
      roof + 219 * camera.zoom,
      725 * camera.zoom,
      270 * camera.zoom,
    );
  pen.restore();
  courtColours(camera, clock);
  courtHawk(camera, fraction);
  if (town.phase !== "travel") {
    pen.save();
    pen.translate(camera.berth, camera.rise);
    roadCombat(clock, targets);
    pen.restore();
  }
  trailWarnings(clock);
  drawWarnings(town);
  const pin = get("pin");
  pin.hidden = !selected;
  const follow = get("follow");
  follow.hidden = !selected;
  if (!orders.hidden) refreshOrders();
  const update = (id, text) => {
    if (get(id).textContent !== text) get(id).textContent = text;
  };
  if (selected) {
    const unit = visible.find((item) => item.member === selected);
    if (showingLoot && !orders.hidden) placeReward(unit);
    const clearance = 79 + 17 * unit.guard;
    const placement = `translate(-50%,-100%) translate(${unit.left / 19.2}cqw,${(unit.base - clearance * unit.size) / 19.2}cqw)`;
    if (pin.dataset.position !== placement) {
      pin.dataset.position = placement;
      pin.style.transform = placement;
    }
    update("name", citizenLabel(selected.name));

    const rescue = selected.rescue;
    const routeProgress = routeFraction(town, selected);
    showLikeness(selected);
    const entrusted = town.hawk?.owner === selected && town.hawk.carrying;
    const reason = returnReasons[selected.action];
    const job =
      selected.fallenAt && town.phase === "landing"
        ? "Fallen"
        : selected.fighting && selected.blockAt >= town.tick
          ? "Guarding"
          : !rescue && !selected.transfer && skirtingIce(selected)
            ? "Detour"
            : reason
              ? selected.progress === selected.prior
                ? "Preparing"
                : "Returning"
              : roadTag(workerActivity(town, selected));
    activityTag(get("activity"), job);
    const receipt = selected.receipt,
      delivery = receipt && town.tick - receipt.at < 50;
    const crossing = selected.abbeyReceipt;
    const footing = activityLabel(footingNote(town, selected));
    const context =
      selected.fighting && selected.life !== undefined
        ? selected.life + " HP"
        : selected.stun
          ? selected.stun + " t"
          : selected.drinking
            ? citizenLabel(selected.drinking) + "  +20%"
            : footing
              ? footing
                  .replace(/^Runoff cooled by /, "Cooled  ")
                  .replace(/^Fog lifted · Bell rung by /, "Bell  ")
                  .replace(/^Steps cleared by /, "Clear  ")
                  .replace(" · cleats fitted", "  Cleats")
                  .replace(" · slowed", "  Slowed")
              : town.packs[2]?.valve?.by === selected.name && canCloseValve(town, selected)
                ? "Cooling ford"
                : (reason ??
                  (entrusted
                    ? "Hawk  +1"
                    : town.tick - selected.sealUsed < 55
                      ? "Seal  +1"
                      : selected.seal && town.tick - selected.seal.at < 55
                        ? "Seal  " + citizenLabel(selected.seal.carrier)
                        : crossing && town.tick - crossing.at < 55
                          ? "+" + crossing.amount + "  " + citizenLabel(crossing.donor)
                          : delivery
                            ? "+" +
                              receipt.amount +
                              "  " +
                              citizenLabel(
                                receipt.carrier === selected.name ? receipt.maker : receipt.carrier,
                              )
                            : selected.creditor
                              ? "−1 → " + citizenLabel(selected.creditor)
                              : selected.client
                                ? "+1 ← " + citizenLabel(selected.client)
                                : town.phase === "travel" && selected.destination != null
                                  ? requestedTrail(town, selected.destination)
                                  : iceDrag(town, selected)
                                    ? "Slowed"
                                    : selected.load
                                      ? selected.load + " carried"
                                      : ""));
    const luring =
      selected.fighting &&
      town.packs[selected.role - 5]?.target === selected &&
      loot.rattles(selected);
    const detail = selected.dash
      ? "Dash −1 glass · +" + progression.dashBonus + "%"
      : luring && !selected.stun
        ? "Rattle · Drawing attacks"
        : context;
    update("haul", detail);
    get("haul").hidden = !detail;
    follow.style.setProperty("--route", routeProgress * 100 + "%");
  }
  const risk = town.open && floodRisk(town);
  roadCounters(town, risk);
  if (town.brace)
    counter(
      "brace",
      [null, citizenLabel(town.crew[town.brace.by].name)],
      ["glass", "−1"],
      [null, "Brace +" + progression.braceTicks / 10 + " s"],
    );
  else if (get("brace").firstChild) counter("brace");
  for (const place of [0, 2]) {
    const pack = town.packs[place];
    const left = pack?.entry + progression.snareTicks - town.tick;
    const id = "snare" + place;
    if (pack?.snare != null && left >= 0)
      counter(
        id,
        [null, citizenLabel(town.crew[pack.snare].name)],
        ["glass", "−1"],
        [null, "Snare " + Math.max(1, Math.ceil(left / 10)) + " s"],
      );
    else if (get(id).firstChild) counter(id);
  }
  broadcastCrew?.(town, null);
  chartLoss(risk);
  const available = !!risk?.crew?.length;
  if (survey.classList.contains("available") !== available) {
    survey.classList.toggle("available", available);
    survey.title = available ? "Show exposed citizens (Tab)" : "";
  }
  const arrival = town.lastBasin;
  if (arrival && town.tick - arrival.at < 65) {
    const cargo = [arrival.stock + " unloaded"];
    if (arrival.iron) cargo.push(arrival.iron + " iron");
    if (arrival.fuel) cargo.push(arrival.fuel + " fuel");
    if (arrival.spoiled) cargo.push(arrival.spoiled + " spoiled");
    if (arrival.fallen?.length) cargo.push(arrival.fallen.length + " fallen");
    if (arrival.missing.length) cargo.push(arrival.missing.length + " stranded");
    if (arrival.lost) cargo.push(arrival.lost + " lost");
    counter("subject", ["sites", "Alder Basin"]);
    counter("job", ...cargo.map((text) => [null, text]));
    return;
  }
  const flightAge = town.tick - town.hawk?.start;
  const award = town.award;
  const credit =
    award && town.tick - Math.max(award.at, town.docked ?? 0) < 51 && town.tick - award.at < 400;
  const request = town.commission,
    age = town.travel - request?.begin;
  const fitting = age >= -27 && age < 95 ? [request.maker.name, ""] : null;
  const notice =
    fitting ??
    (credit
      ? award.notice
      : town.tick - (town.packs[1]?.released ?? town.packs[1]?.raised) < 36
        ? town.gateNotice
        : town.tick - town.packs[2]?.broken < 30
          ? town.breakNotice
          : flightAge < 109 && town.hawk.notice
            ? town.hawk.notice
            : town.notice);
  const job =
    notice[2] !== "lift"
      ? notice[1]
      : !town.open
        ? "Crossing closed"
        : town.duration - town.open < liftTicks(town)
          ? "Raising the crossing"
          : "Crossing open";
  const courier = notice === town.hawk?.notice && town.hawk?.keeper;
  if (town.ferry) {
    const ferry = town.ferry;
    counter("subject", ["crew", ferry.riders.length + " stranded"]);
    counter("job", ["glass", ferry.lost + " lost"], ["shield", ferry.secured + " secured"]);
  } else {
    counter("subject", [null, notice[0].split(" & ").map(citizenLabel).join(" & ")]);
    if (fitting)
      counter(
        "job",
        [
          age < 61 ? "tool" : "glass",
          age < 61 ? (request.client.bootsFirst ? "Cleats" : "Inlay") : "−1",
        ],
        [null, citizenLabel(request.client.name)],
      );
    else if (courier)
      counter(
        "job",
        ["feather", citizenLabel(courier.name)],
        ["glass", town.hawk.carrying ? "1 carried" : "+1"],
      );
    else if (/^\d+ (?:ashore|stranded) · /.test(job)) {
      const [people, amount] = job.split(" · ");
      counter("job", ["crew", people], ["glass", amount.replace(" glass", "")]);
    } else
      counter(
        "job",
        tickerTag(job === "Waiting for iron and lamp oil" ? liftSupply(town) : activityLabel(job)),
      );
  }
}
let receivedAt = 0;
function receiveWorld(snapshot) {
  const next = unpackWorld(snapshot, streamNames, stream.arrivals, true);
  if (next.tick <= town.tick || next.lockCircuit || Boolean(next.voyage) !== voyageMode)
    return false;
  for (const member of next.crew) {
    const prior = town.crew[member.index];
    const gaitState = steps.get(prior);
    if (gaitState) steps.set(member, gaitState);
    const outfit = outfits.get(prior);
    if (outfit) outfits.set(member, outfit);
  }
  if (circuitControls && next.expedition) {
    const view = circuitControls.field;
    // Expedition members are separate objects from their city counterparts.
    for (const member of next.expedition.crew) {
      const outfit = outfits.get(view.crew[member.index]);
      if (outfit) outfits.set(member, outfit);
    }
    const { focus, zoom } = view;
    Object.assign(view, next.expedition, { focus, zoom });
    if (selected) selected = view.crew[selected.index];
  } else if (selected) selected = next.crew[selected.index];
  if (orderOwner) orderOwner = (next.expedition ?? next).crew[orderOwner.index];
  town = next;
  warmFittings();
  receivedAt = performance.now();
  elapsed = 0;
  if (!playing) draw();
  return true;
}
function frame(now) {
  if (!playing) return;
  if (stream) {
    elapsed = Math.min(99.99, Math.max(0, now - receivedAt));
    draw();
    if (pendingFittings && performance.now() - now < 13 && pendingFittings.next().done)
      pendingFittings = null;
    request = requestAnimationFrame(frame);
    return;
  }
  const period = orchardRules.deck.stepMillis();
  let budget = elapsed + (last ? Math.min(200, now - last) : 0);
  last = now;
  while (budget >= period) {
    budget -= period;
    if (basinMode) stepBasin(town);
    else if (voyageMode) {
      const field = town.expedition;
      stepVoyage(town);
      if (field !== town.expedition) checkpoint();
    } else stepTown(town);
    if (town.tick % 100 === 0) checkpoint();
  }
  elapsed = budget;
  draw();
  if (basinMode && town.tick >= basinDeadline) playing = false;
  else request = requestAnimationFrame(frame);
}
let cityLayers, railLayers, passLayer, country, cityArt, railArt, snowCloud;
function snowDrift() {
  const sheet = new OffscreenCanvas(300, 112),
    brush = sheet.getContext("2d");
  for (let puff = 0; puff < 34; puff++) {
    const left = 48 + ((puff * 73) % 202),
      base = 44 + ((puff * 17) % 40),
      size = 20 + ((puff * 13) % 27);
    const wash = brush.createRadialGradient(left, base, 0, left, base, size);
    wash.addColorStop(0, puff % 3 ? "#f9fbffe6" : "#b8ceddd8");
    wash.addColorStop(1, "#dbeaff00");
    brush.fillStyle = wash;
    brush.fillRect(left - size, base - size, size * 2, size * 2);
  }
  return sheet.transferToImageBitmap();
}
function resize() {
  const limit = terrainWidth;
  canvas.width = Math.min(
    limit,
    Math.max(1280, Math.round((canvas.clientWidth * devicePixelRatio) / 16) * 16),
  );
  canvas.height = (canvas.width * 9) / 16;
  if (basinMode) return draw();
  if (
    cityLayers?.[0].width === Math.round((1040 * canvas.width) / 1920) &&
    railLayers[0].width === Math.round((725 * canvas.width) / 1920)
  ) {
    draw();
    return;
  }
  for (const layer of [...(railLayers || []), ...(cityLayers || [])]) layer?.close();
  railLayers = [1, 1.62].map((zoom) => {
    const ratio = (canvas.width / 1920) * zoom,
      layer = new OffscreenCanvas(Math.round(725 * ratio), Math.round(270 * ratio));
    const context = layer.getContext("2d");
    context.imageSmoothingQuality = "high";
    context.drawImage(railArt, 144, 438, 1450, 540, 0, 0, layer.width, layer.height);
    return layer.transferToImageBitmap();
  });
  cityLayers = [1, 1.62].map((zoom) => {
    const ratio = (zoom * canvas.width) / 1920,
      layer = new OffscreenCanvas(Math.round(1040 * ratio), Math.round(560 * ratio));
    const context = layer.getContext("2d");
    context.imageSmoothingQuality = "high";
    context.drawImage(cityArt, 0, 0, layer.width, layer.height);
    return layer.transferToImageBitmap();
  });
  draw();
}
// Prepare each bank once at the maximum broadcast resolution. Releasing
// the original 2880px images keeps landing and resize free of terrain bakes.
const terrainWidth = 1600;
function prepareTerrain() {
  background = [];
  for (const [index, id] of ["valley", "winter", "works", "mere", "steps"].entries()) {
    const image = get(id);
    if (basinMode || (town.lockCircuit && index > 1)) {
      image.remove();
      image.removeAttribute("src");
      continue;
    }
    const layer = new OffscreenCanvas(terrainWidth, (terrainWidth * 9) / 16);
    const context = layer.getContext("2d");
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, layer.width, layer.height);
    image.remove();
    image.removeAttribute("src");
    const bank = layer.transferToImageBitmap();
    background[index] = bank;
  }
}
canvas.onclick = (event) => {
  const bounds = canvas.getBoundingClientRect(),
    across = ((event.clientX - bounds.left) * 1920) / bounds.width,
    level = ((event.clientY - bounds.top) * 1080) / bounds.height;
  const label = marks.find(
    (mark) => Math.abs(mark.left - across) < mark.width && Math.abs(mark.base - level) < 26,
  );
  surveying = false;
  if (label) {
    selected = label.member;
    draw();
    return;
  }
  const flag = silks.find(
    (item) =>
      Math.abs(across - item.left) < 10 * item.zoom &&
      level >= item.top - 3 * item.zoom &&
      level <= item.top + item.length * item.zoom,
  );
  if (flag) {
    selected = town.crew.find((member) => member.name === flag.name);
    draw();
    return;
  }
  selected = null;
  let best = 37;
  for (const unit of visible) {
    const gap = Math.hypot(unit.left - across, unit.base - 25 - level);
    if (gap < best) {
      best = gap;
      selected = unit.member;
    }
  }
  draw();
};
const orders = get("orders");
const returnReasons = {
  "Driven back by powder": "Chain blast",
  "return:recall": "Recalled",
  "return:first": "First kill",
  "return:heron": "Heron cleared",
  "return:lynx": "Lynx cleared",
  "return:hart": "Hart cleared",
  "return:salvage": "Salvage",
  "return:find": "Jewellery",
  "return:spent": "Hunt over",
};
function inventoryGroups(member) {
  const carried = [],
    equipped = [],
    stored = [];
  const pelt = (rank) => (rank === 2 ? "Silver lynx pelt" : "Tawny lynx pelt");
  const feather = (rank) => (rank === 2 ? "Red heron feather" : "Silver heron feather");
  if (member.load)
    carried.push([member.role >= 5 ? "River glass" : cargo[member.role], member.load]);
  if (member.quill) carried.push([feather(member.quill), 1]);
  if (member.find) carried.push([bankGuards[member.find.kind].loot[member.find.rank - 1], 1]);
  for (const part of member.scrap ?? []) carried.push([part, 1]);
  if (member === town.freight?.driver && town.freight.retrofit && member.work?.carrying)
    carried.push([town.freight.drum ? "Winch drum" : "Governor", 1]);
  if (member.pelt) carried.push([pelt(member.pelt), 1]);
  if (member.basinStyle || loot.weapon(member)) equipped.push([loot.styleOf(member), 1]);
  for (const piece of member.loot ?? []) {
    if (piece.state === "stashed") continue;
    if (piece.item.rarity === "guard" || piece.item.rarity === "glass") {
      (piece.state === "worn" ? equipped : stored).push([
        "#" + piece.id + " " + loot.describe(piece).name,
        1,
        piece.item.rarity === "guard" ? piece.item : null,
      ]);
      continue;
    }
    if (!loot.weaponStyle(piece) && !loot.rank(piece) && piece.item.rarity !== "court") continue;
    const group = piece.state === "worn" ? equipped : piece.state === "stored" ? stored : carried;
    group.push(["#" + piece.id + " " + loot.describe(piece).name, 1, null, piece.item.base]);
  }
  if (!orchardRules.glass.find(member)) {
    if (member.inlay) equipped.push(["Glass inlay", member.inlay]);
    if (member.grip) equipped.push(["Ice cleats", 1]);
    if (member.harness) equipped.push(["Pack harness", 1]);
  }
  if (member.plume) equipped.push([feather(member.plume), 1]);
  if (member.seal) equipped.push(["Abbey seal", 1]);
  if (member.cordial) stored.push(["Pear cordial", 1]);
  if (member.rosin) equipped.push([`Boot resin by ${citizenLabel(member.rosin)}`, 1]);
  if (member.tusk)
    equipped.push([
      member.otterFang ? "Otter fang · +6 on next elite" : "Winter tusk · +6 on next elite",
      1,
    ]);
  if (member.stash) stored.push(["River glass", member.stash]);
  if (member.fur) stored.push([pelt(member.fur), 1]);
  const basin = Object.entries(member.basinReceipt ?? {});
  const stores = Object.entries(town.stores ?? {}).filter(([, count]) => count > 0);

  const grower = !member.cordial && town.crew.find((m) => m.bottling === member);
  const receipt = member.partsReceipt;
  const delivered = member.action === "Unloading" && receipt && town.tick - receipt.at < 20;
  return [
    delivered
      ? ["Delivered", receipt.names.map((name) => [name, 1])]
      : [member.rescue ? "Secured" : "Carried", carried],
    ["Equipped", equipped],
    ["Stored", stored],
    ...(member.rescue?.lostGear ? [["Lost gear", Object.entries(member.rescue.lostGear)]] : []),
    ...(member.destination != null ||
    member.preference ||
    member.makeRosin ||
    member.huntPlan ||
    member.fitDecision
      ? [
          [
            "Plan",
            [
              ...(member.huntPlan
                ? [[member.huntPlan === "custom" ? "Hunt rule" : tactics.intention(member), 1]]
                : []),
              [
                member.destination != null
                  ? "Requested " + requestedTrail(town, member.destination)
                  : ["Prefer quay work", "Take turns", "Prefer expeditions"][member.preference + 1],
                1,
              ],
              [member.bootsFirst ? "Runner’s kit first" : "Glass blade first", 1],
              ...(member.fitDecision
                ? [
                    [
                      "Fit rule · " +
                        (member.fitDecision === "fault" ? "fault, held" : member.fitDecision),
                      1,
                    ],
                  ]
                : []),
              ...(member.makeRosin ? [["Winter press rota", 1]] : []),
            ],
          ],
        ]
      : []),
    ...(grower
      ? [
          [
            "Glasshouse",
            [
              [
                (pressTime(town, grower) > 127 ? "Filling · " : "Ordered · ") +
                  citizenLabel(grower.name),
                1,
              ],
            ],
          ],
        ]
      : []),
    ...(member.loomOrder
      ? [
          [
            "Court",
            [
              [
                member.loomOrder.maker
                  ? "Weaving  " + citizenLabel(member.loomOrder.maker)
                  : member.loomOrder.kind === "laurel"
                    ? "Cloak ordered"
                    : "Sash ordered",
                1,
              ],
            ],
          ],
        ]
      : []),
    ...(member.lastKitLoss ? [["Lost gear", Object.entries(member.lastKitLoss)]] : []),
    ...(basin.length ? [["Last Basin", basin]] : []),
    ...(stores.length ? [["City stores", stores]] : []),
  ];
}
let inspecting = false,
  lootPage = 0,
  showingLoot = false,
  showingSkills = false;
const portraitButton = get("cameo");
const dyedFaces = new Map();
const paintedFittings = new Map();
const orderKeys = {
  plan: "1",
  mantle: "m",
  garment: "w",
  hair: "a",
  dye: "y",
  jewel: "j",
  setAmber: "e",
  setOpal: "q",
  storeJewel: "u",
  duty: "r",
  trail: "t",
  kit: "b",
  style: "k",
  sash: "v",
  laurel: "n",
  valve: "x",
  cordial: "z",
  press: "p",
  lend: "l",
  borrow: "l",
  salvage: "s",
  abbey: "d",
  hawk: "c",
  home: "h",
  tow: "g",
  risk: "g",
};
let orderOwner, orderTick, orderSignature;
function sendOrder(id) {
  if (stream) return;
  if (!issueOrder(town, selected.name, id)) return;
  orderTick = null;
  checkpoint();
}
function toggleOrders(inventory = false) {
  showingLoot = false;
  showingSkills = false;
  if (stream) inventory = true;
  orders.hidden = !orders.hidden && inspecting === inventory;
  inspecting = !orders.hidden && inventory;
  orders.classList.toggle("inventory", inspecting);
  orders.setAttribute("aria-label", inspecting ? "Inventory" : "Orders");
  portraitButton.setAttribute("aria-expanded", String(!orders.hidden));
  orderOwner = orders.hidden ? null : selected;
  const unit = visible.find((item) => item.member === orderOwner);
  const field = basinMode ? town : circuitControls?.field;
  const camera = field && basinCamera(field);
  const left = camera && unit ? (unit.left - camera.west) * camera.zoom : unit?.left;
  const base = camera && unit ? (unit.base - camera.north) * camera.zoom : unit?.base;
  orders.classList.toggle(
    "inward",
    Boolean(unit && left > 1400 && base > (inspecting ? 650 : 410)),
  );
  if (orders.hidden) portraitButton.blur();
  orderTick = null;
  if (!orders.hidden) refreshOrders();
  if (unit && showingLoot && !orders.hidden) placeReward(unit);
}
// Keep the default corner unless it hides the selected figure or a fight.
function placeReward(unit) {
  const bottom = 154 + (orders.offsetHeight * 1920) / canvas.clientWidth;
  const blocked = (left) =>
    [...combatBounds, { x: unit.left, y: unit.base - 48, w: 52, h: 84 }].some(
      ({ x, y, w, h }) => x + w > left && x - w < left + 420 && y + h > 128 && y - h < bottom,
    );
  orders.classList.toggle("opposite", blocked(42) && !blocked(1458));
}
function showRewards(ledger, pieces, aboard) {
  ledger.classList.add("rewards-page");
  lootPage = Math.min(lootPage, pieces.length - 1);
  const piece = pieces[pieces.length - 1 - lootPage];
  const detail = loot.describe(piece);
  const kit = piece.item.rarity === "glass" ? piece.item : null;
  const jewel = piece.item.rarity === "guard" ? piece.item : null;
  const row = document.createElement("article");
  row.className = "reward " + detail.rarity;
  const title = document.createElement("h4");
  title.textContent = detail.name;
  const preview = loot.inspection(selected, piece, huntBlow(selected), basinStyles.Musket.cycle);
  const info = document.createElement("small");
  const serial = document.createElement("strong");
  serial.textContent = "#" + piece.id + " ";
  info.append(serial);
  for (const value of [
    detail.rarity,
    !kit && preview.slot,
    jewel && "Rank " + jewel.rank,
    jewel?.amber ? "amber" : jewel?.opal ? "opal" : null,
    detail.level && "Lv " + detail.level,
    piece.offer ? "offered" : detail.state,
  ]) {
    if (!value) continue;
    const badge = document.createElement("span");
    badge.textContent = value;
    info.append(badge);
  }
  row.append(
    jewel || kit ? itemStudy(detail.name, jewel) : itemStudy(piece.item.base),
    title,
    info,
  );
  function note(message, icon) {
    const text = document.createElement("p");
    text.className = "item-note";
    if (icon) text.append(glyph(icon));
    text.append(message);
    row.append(text);
    return text;
  }
  if (kit) {
    if (kit.edge) note("Glass inlay ×" + kit.edge, "gear");
    if (kit.feet)
      note("Ice cleats", "gear").setAttribute(
        "aria-label",
        "Ice cleats allow the ice shelf route and prevent tow drag",
      );
    if (kit.back) note("Pack harness", "gear");
  }
  if (jewel) {
    const finder = citizenLabel(jewel.finder);
    note(finder, "fight").setAttribute("aria-label", "Found by " + finder);
  }
  if (piece.item.rarity === "court") {
    note(citizenLabel(piece.item.maker), "loom");
    if (piece.item.base === "laurel") {
      note("Cosmetic");
      const shoulder = loot.shoulder(selected);
      if (shoulder && piece.state === "worn") note("Covers #" + shoulder.id, "covered");
    } else {
      const before = roadStagger(selected, 9, "fire", false);
      const after = roadStagger(selected, 9, "fire", true);
      preview.stats.push({
        label: "Stagger",
        value: after,
        previous: before,
        unit: "",
        benefit: before - after,
      });
    }
  }
  if (piece.item.unique === "reel") note("Gather in " + loot.reelTicks + " ticks instead of 26.");
  if (piece.item.unique === "buckram")
    note("Trail stagger −" + loot.buckramGain + " ticks (min 3).");
  if (piece.item.unique === "kestrel") note(loot.coverEffect);
  if (piece.item.unique === "bindweed")
    note("Briar · Hold a charge for " + loot.bindHold + " ticks.");
  if (piece.item.unique === "hoist")
    note("Basin · Tears on a lethal hit. Return with 1 HP. Pursuit can still kill.");
  if (piece.item.unique === "rattle")
    note("Draw trail charges. Finish as the target for a second rare roll for everyone fighting.");
  if (piece.item.unique === "blot")
    note("Sword · Kill the first trail rank to halve the next rank’s health.");
  if (preview.inactive) note("Off-style");
  for (const stat of preview.stats) {
    const line = document.createElement("p");
    const elite = jewel && stat.label.startsWith("Elite");
    const inactive = (elite || kit) && !!town.expedition;
    line.className = preview.inactive || inactive ? "stat inactive" : "stat";
    const label = document.createElement("span");
    label.textContent = stat.label;
    if (kit || elite || stat.label === "Basin stagger") {
      const tag = document.createElement("sup");
      const [scope, effect] = stat.label.split(" ");
      tag.textContent = scope;
      label.replaceChildren(tag);
      if (inactive) {
        const status = document.createElement("sup");
        status.textContent = "Inactive";
        label.append(status);
      }
      label.append(" " + effect);
    }
    if (stat.tier) {
      const tier = document.createElement("sup");
      tier.textContent = "T" + stat.tier;
      label.append(tier);
    }
    const amount = document.createElement("span");
    const number = (n) => (n === 0.5 ? "½" : String(n).replace("-", "−"));
    const format = (n) =>
      ((elite || (kit && stat.label !== "Ice slow")) && n > 0 ? "+" : "") + number(n) + stat.unit;
    amount.textContent =
      (stat.previous === undefined ? "" : format(stat.previous) + " → ") + format(stat.value);
    line.append(label, amount);
    if (stat.previous !== undefined) {
      const d = stat.value - stat.previous;
      const change = document.createElement("strong");
      change.className = stat.benefit > 0 ? "gain" : stat.benefit < 0 ? "loss" : "";
      change.textContent =
        d === 0
          ? "="
          : (d > 0 ? "+" : "−") + number(Math.abs(d)) + (stat.benefit > 0 ? " ▲" : " ▼");
      line.append(change);
    }
    row.append(line);
  }
  if (loot.rank(piece) && piece.state === "worn") {
    const cloak = pieces.find((p) => p.item.base === "laurel" && p.state === "worn");
    if (cloak) note("Covered #" + cloak.id, "covered");
  }
  if (preview.replaces) note("Replaces #" + preview.replaces);
  if (piece.offer) note("Offered  " + citizenLabel(piece.offer));
  if (jewel && piece.offer) {
    const recipient = town.crew.find((m) => m.name === piece.offer);
    if (recipient && !loot.canReceive(recipient, piece)) note("Duplicate");
  }
  if (!town.expedition && !basinMode) {
    note(
      "Bag " +
        loot.load(pieces) +
        "/" +
        loot.capacity +
        " · Stash " +
        loot.stashed(pieces) +
        "/" +
        loot.stashCapacity,
    );
  }
  if (piece.state !== "stashed" && loot.giftsFull(pieces, piece)) note("Gifts Full");
  const controls = document.createElement("footer");
  if (pieces.length > 1) {
    const flip = document.createElement("button");
    flip.textContent = lootPage + 1 + " / " + pieces.length + "  ›";
    flip.setAttribute("aria-label", "Next item");
    flip.onclick = () => {
      lootPage = (lootPage + 1) % pieces.length;
      orderTick = null;
      refreshOrders();
    };
    controls.append(flip);
  }
  if (
    aboard &&
    !stream &&
    !(kit && orchardRules.glass.locked(town, selected)) &&
    !(jewel && orchardRules.jewels.locked(selected))
  ) {
    function button(verb) {
      const action = document.createElement("button");
      action.textContent = verb[0].toUpperCase() + verb.slice(1);
      action.onclick = () => {
        if (orderOwner !== selected || !orders.contains(action)) return;
        sendOrder(verb + " " + piece.id);
        refreshOrders();
      };
      controls.append(action);
    }
    if (piece.state !== "stashed") button(piece.state === "worn" ? "store" : "wear");
    const transfer = loot.transfer(pieces, piece);
    if (transfer) button(transfer);
    if (!kit && piece.state === "stored") {
      const discard = document.createElement("button");
      discard.textContent = "Discard";
      discard.onclick = () => {
        if (orderOwner !== selected || !orders.contains(discard)) return;
        if (discard.textContent === "Discard") {
          discard.textContent = "Confirm discard";
          return;
        }
        sendOrder("discard " + piece.id);
        refreshOrders();
      };
      discard.onblur = () => {
        discard.textContent = "Discard";
      };
      controls.append(discard);
    }
  }

  if (aboard && !orchardRules.glass.locked(town, selected)) {
    function craft(menu, command, label, price, preview, affordable) {
      const line = document.createElement("section");
      const choice = document.createElement(stream ? "span" : "button");
      choice.textContent = stream ? "!" + command : label;
      if (!stream) {
        choice.disabled = !affordable;
        choice.onblur = () => {
          choice.textContent = label;
        };
        choice.onclick = () => {
          if (orderOwner !== selected || !orders.contains(choice)) return;
          if (choice.textContent === label) {
            choice.textContent = "Spend " + price + "?";
            return;
          }
          sendOrder(command);
          refreshOrders();
        };
      }
      line.append(choice, document.createElement("br"), preview);
      menu.append(line);
      return choice;
    }
    const menu = document.createElement("details");
    menu.name = "craft";
    menu.className = "craft temper";
    const heading = document.createElement("summary");
    heading.textContent = "Temper · " + selected.stash + " glass available";
    menu.append(heading);
    piece.item.lines.forEach((_, i) => {
      const recipe = loot.tempering(piece, i + 1);
      if (!recipe) return;
      const price = recipe.cost + " glass";
      const choice = craft(
        menu,
        "temper " + piece.id + " " + (i + 1),
        "Line " + (i + 1) + " · " + price,
        price,
        recipe.before + " → " + recipe.after,
        selected.stash >= recipe.cost,
      );
      if (stream) choice.textContent += " · " + price;
      const silver = loot.tempering(piece, i + 1, selected);
      if (!silver) return;
      const materials = loot.silverCost + " Silver + " + loot.silverCost + " Salt";
      const fee = price + " + " + materials;
      const option = craft(
        menu,
        "temper " + piece.id + " " + (i + 1) + " silver",
        "Silver · Line " + (i + 1),
        fee,
        silver.before + " → " + silver.after + " · " + (stream ? materials : fee),
        selected.stash >= silver.cost && loot.silverReady(town.stores),
      );
      if (stream) option.textContent += " · " + price;
    });
    if (menu.childElementCount > 1) row.append(menu);
    for (const starch of [false, true]) {
      const rigs = loot.fittings(piece, starch);
      if (!rigs.length) continue;
      const rig = document.createElement("details");
      rig.className = starch ? "craft starch" : "craft hoist";
      rig.name = "craft";
      const summary = document.createElement("summary");
      const { glass, materials, name, effect } = rigs[0];
      const stock = Object.entries(materials);
      const price = [glass + " glass", ...stock.map(([key, n]) => n + " " + key)].join(" + ");
      summary.textContent = name + " · " + price;
      rig.append(summary, effect);
      for (const r of rigs)
        craft(
          rig,
          r.command,
          "Rig line " + r.index,
          price,
          "Keep " + r.keep + (r.lose ? " · Lose " + r.lose : ""),
          selected.stash >= glass && stock.every(([key, n]) => town.stores?.[key] >= n),
        );
      row.append(rig);
    }
    const recipes = loot.reforging(piece, town.stores);
    if (recipes.length) {
      const forge = document.createElement("details");
      forge.className = "craft reforge";
      forge.name = "craft";
      const summary = document.createElement("summary");
      summary.textContent = "Reforge · 1 glass (" + selected.stash + ") + city stock";
      forge.append(summary);
      for (const r of recipes) {
        const bill = r.cost + " " + r.material;
        craft(
          forge,
          r.command,
          "Line " + r.index + " · " + r.element,
          "1 glass + " + bill,
          r.value + "% " + r.from + " → " + r.element + " · " + bill + " (" + r.stock + ")",
          selected.stash >= 1 && r.stock >= r.cost,
        );
      }
      row.append(forge);
    }
  }
  if (controls.childElementCount) row.append(controls);
  ledger.append(row);
}
function refreshOrders() {
  if (selected !== orderOwner) return toggleOrders(inspecting);
  const field = basinMode ? town : circuitControls?.field;
  if (!field && orderTick === town.tick) return;
  orderTick = town.tick;
  const choices = inspecting ? [] : availableOrders(town, selected);
  const groups = field
    ? fieldInventory(town, field, selected)
    : inspecting
      ? inventoryGroups(selected)
      : [];
  const owner = field && !basinMode ? town.crew[selected.index] : selected;
  const pieces = !inspecting
    ? []
    : field
      ? (selected.loot ?? []).filter((p) => p.item.rarity === "guard" || p.item.rarity === "glass")
      : (selected.loot ?? []);
  if (!pieces.length) showingLoot = false;
  if (showingLoot) groups.length = 0;
  if (showingSkills && !field)
    groups.splice(0, groups.length, ["Skills", progression.ledger(owner)]);
  const pending = field ? selected.pendingHunting : 0;
  const deaths = (owner.deaths ?? 0) + (field ? selected.casualties : 0);
  const signature = JSON.stringify([
    selected.name,
    !!field,
    inspecting && pending,
    inspecting && progression.huntingLevel(owner),
    inspecting && progression.damage(owner),
    inspecting && deaths,
    pieces,
    showingLoot,
    showingLoot && town.phase,
    showingLoot && loot.styleOf(selected),
    showingLoot && huntBlow(selected),
    showingLoot && lootPage,
    inspecting && citizenLabel(selected.name),
    inspecting &&
      pieces.map((p) => [
        p.offer && citizenLabel(p.offer),
        p.item.maker && citizenLabel(p.item.maker),
        p.item.finder && citizenLabel(p.item.finder),
        p.offer && !!town.crew.find((m) => m.name === p.offer)?.jewels?.[p.item.kind],
      ]),
    showingLoot && selected.jewel,
    showingLoot && selected.stash,
    showingLoot && town.stores,
    showingLoot && orchardRules.glass.locked(town, selected),
    groups,
    choices.map((choice) => choice.label),
  ]);
  if (orderSignature === signature) return;
  orderSignature = signature;
  const heading = document.createElement("header");
  heading.textContent = citizenLabel(selected.name);
  if (inspecting && !basinMode) {
    const badge = document.createElement(field ? "span" : "button");
    badge.title = field
      ? pending
        ? "+" + pending + " Hunting XP pending"
        : ""
      : "Hunting " +
        progression.huntingLevel(owner) +
        " · +" +
        progression.damage(owner) +
        " damage";
    badge.setAttribute("aria-label", badge.title);
    if (!field || pending)
      badge.append(
        itemStudy("Skill"),
        field ? "+" + pending + " Hunting XP" : showingSkills ? "Kit" : "Skills",
      );
    if (!field) {
      badge.className = "skills";
      badge.setAttribute("aria-label", showingSkills ? "Show equipment" : "Show skills");
      badge.onclick = () => {
        showingLoot = false;
        showingSkills = !showingSkills;
        orderTick = null;
        refreshOrders();
        orders.querySelector(".skills")?.focus({ preventScroll: true });
      };
    }
    if (!field || pending) heading.append(badge);
    if (deaths) {
      const losses = document.createElement("span");
      losses.title = "Deaths: " + deaths;
      losses.setAttribute("aria-label", losses.title);
      losses.textContent = deaths + (deaths === 1 ? " death" : " deaths");
      heading.append(losses);
    }
    if (pieces.length) {
      const open = document.createElement("button");
      open.className = "rewards";
      open.textContent = showingLoot ? "Kit" : "Loot " + pieces.length;
      open.setAttribute("aria-label", showingLoot ? "Close loot" : "Inspect loot");
      open.onclick = () => {
        lootPage = 0;
        showingSkills = false;
        showingLoot = !showingLoot;
        orderTick = null;
        refreshOrders();
        orders.querySelector("section").scrollTop = 0;
        orders.querySelector(".rewards").focus({ preventScroll: true });
      };
      heading.append(open);
    }
  }
  const previousOffset = orders.querySelector("section")?.scrollTop ?? 0;
  orders.replaceChildren(heading);
  orders.scrollTop = 0;
  const ledger = inspecting ? document.createElement("section") : null;
  if (ledger) orders.append(ledger);
  if (showingLoot) showRewards(ledger, pieces, !field && town.phase === "travel");
  for (const [title, items] of groups) {
    if (!items.length && groups.length > 3) continue;
    const list = document.createElement("dl");
    const category = document.createElement("dt");
    if (title === "Skills") list.className = "trades";
    category.textContent = title;
    list.append(category);
    if (!items.length) items.push(["—", ""]);
    for (const item of items) {
      const [name, quantity, piece, base] = item;
      const entry = document.createElement("dd");
      const count = document.createElement("span");
      const cargoRow = field && (title === "Carried" || title === "Banked");
      count.textContent = quantity > 1 || cargoRow ? "×" + quantity : "";
      if (title === "Skills") {
        count.textContent = quantity;
        const detail = document.createElement("small");
        detail.textContent = piece;
        entry.append(name, count, detail);
        const [, , , ability, example] = item;
        const skill = document.createElement("small");
        skill.className = "snare";
        skill.textContent = ability;
        const command = document.createElement("code");
        command.textContent = example;
        skill.append(command);
        entry.append(skill);
        list.append(entry);
        continue;
      }
      if (title === "Plan") {
        entry.textContent = name;
        list.append(entry);
        continue;
      }
      if (name === "Pear cordial")
        entry.title =
          "Bottled by " + citizenLabel(selected.cordial) + " · Next loaded return 20% faster";
      if (title !== "Lost gear" && /^#\d+ (Silver sash|Laurel cloak)$/.test(name)) {
        const work = selected[name.endsWith("sash") ? "sash" : "laurel"];
        if (work) entry.title = "Woven by " + citizenLabel(work.maker);
      }
      if (piece) {
        entry.append(itemStudy(orchardRules.jewels.name(piece), piece));
        const label = document.createElement("span");
        label.className = "jewel-name";
        label.textContent = name;
        const detail = document.createElement("small");
        detail.textContent = piece.opal ? "Opal" : piece.amber ? "Amber" : "";
        if (detail.textContent) label.append(detail);
        entry.setAttribute(
          "aria-label",
          name +
            " " +
            (piece.opal
              ? "Opal setting · Basin recovery reduced by " +
                piece.rank +
                (piece.rank === 1 ? " tick" : " ticks")
              : piece.amber
                ? "Amber setting · Hunts only · Base stagger reduction " + piece.rank
                : "Set amber or opal during travel · " +
                  amberBenefit(piece) +
                  " or " +
                  opalBenefit(piece)),
        );
        entry.append(label);
        list.append(entry);
        continue;
      }
      if (title === "Glasshouse") {
        entry.title = "Pear cordial · Next loaded return 20% faster";
        entry.append(itemStudy("Pear cordial"));
      } else if (title === "Court")
        entry.append(
          itemStudy(selected.loomOrder.kind === "laurel" ? "Laurel cloak" : "Silver sash"),
        );
      else if (cargoRow || title === "Last Basin" || title === "City stores") {
        if (name === "Flour" || basinSites.some(([site]) => site === name)) {
          const study = document.createElement("canvas");
          study.width = study.height = 80;
          study.setAttribute("aria-hidden", "true");
          study.getContext("2d").drawImage(harvestLoad(name), 0, 0, 80, 80);
          entry.append(study);
        }
        if (cargoRow)
          entry.title =
            title === "Banked"
              ? "Delivered before spending and spoilage"
              : "Lost on death or missed departure";
        else if (title === "Last Basin")
          entry.title = "Delivered before city spending and spoilage";
        else if (Object.hasOwn(orchardRules.ward.nextWheel(town)?.cost ?? {}, name)) {
          const wheel = orchardRules.ward.nextWheel(town);
          entry.title =
            wheel.name + " · " + wheel.cost[name] + " " + name.toLowerCase() + " needed";
        } else if (["Pears", "Salt", "Reeds"].includes(name))
          entry.title = "Pear cordial · 3 pears, 1 salt and 2 reeds";
        else if (name === "Wool" || name === "Hemp")
          entry.title = "Laurel cloak · 4 wool and 2 hemp";
        else if (name === "Silver" || name === "Flax")
          entry.title = "Court sash · 3 flax and 2 silver";
        else entry.title = "In the city hold after spending and spoilage";
      } else if (name !== "—") entry.append(itemStudy(base ?? name));
      entry.append(name, count);
      list.append(entry);
    }
    ledger.append(list);
  }
  if (ledger) ledger.scrollTop = previousOffset;
  for (const { id, label } of choices) {
    const button = document.createElement("button");
    const key = document.createElement("kbd");
    key.textContent = orderKeys[id].toUpperCase();
    button.append(key, label);
    button.onclick = () => {
      if (orderOwner !== selected || !orders.contains(button)) return;
      sendOrder(id);
      draw();
    };
    orders.append(button);
  }
  if (stream || field) return;
  const switchView = document.createElement("button");
  const shortcut = document.createElement("kbd");
  shortcut.textContent = inspecting ? "O" : "I";
  switchView.append(shortcut, inspecting ? "Orders" : "Inventory");
  switchView.onclick = () => toggleOrders(!inspecting);
  (ledger ? heading : orders).append(switchView);
}
portraitButton.onclick = () => toggleOrders(inspecting);
window.onkeydown = (event) => {
  if (!window.built) return;
  if (event.metaKey || event.altKey || event.ctrlKey) return;
  if (event.repeat) return;
  const key = nextSeatKey(event);
  if (key === "s" && (stream || event.shiftKey)) return toggleSound();
  if (key === "escape" && !orders.hidden) return toggleOrders(inspecting);
  if (key === " " && event.target instanceof HTMLButtonElement) return;
  if (key === " " && !stream) {
    event.preventDefault();
    playing = !playing;
    last = 0;
    cancelAnimationFrame(request);
    if (playing) request = requestAnimationFrame(frame);
  }
  if (
    key === "tab" &&
    orders.hidden &&
    !event.shiftKey &&
    town.open &&
    floodRisk(town).crew.length
  ) {
    event.preventDefault();
    toggleSurvey();
    return;
  }
  if (key === "escape") {
    selected = null;
    surveying = false;
  }
  if (key === "f") selected = town.crew[selected ? (selected.index + 1) % town.crew.length : 0];
  if (key === " ") checkpoint();
  if (selected && key === "o") toggleOrders();
  if (selected && key === "i") toggleOrders(true);
  if (!stream && selected && Object.values(orderKeys).includes(key)) {
    const choice = availableOrders(town, selected).find((order) => orderKeys[order.id] === key);
    if (choice) sendOrder(choice.id);
  }
  draw();
};
Promise.all([...document.images].map((image) => image.decode())).then(() => {
  function raster(image) {
    const surface = new OffscreenCanvas(image.naturalWidth, image.naturalHeight);
    surface.getContext("2d", { willReadFrequently: true }).drawImage(image, 0, 0);
    image.remove();
    image.removeAttribute("src");
    return surface.transferToImageBitmap();
  }
  snowCloud = snowDrift();
  abbey = paintAbbey();
  beasts = raster(get("harts"));
  cats = raster(get("lynx"));
  cityArt = raster(get("ship"));
  railArt = raster(get("edge"));
  passLayer = raster(get("ridges"));
  country = ["grove", "snowfield", "scree", "fen", "chalk"].map((id) => raster(get(id)));
  if (!town.lockCircuit)
    for (const kind of Object.keys(fieldEngines)) {
      engineShell(kind, 0);
      engineShell(kind, 1);
    }
  for (const [index, image] of people.entries()) people[index] = raster(image);
  if (basinMode) bindBasin(town);
  else {
    const key = stream ? "idlin.stream.following" : saveKey + ".following";
    try {
      const name = sessionStorage.getItem(key);
      if (name && get("save-status").hidden && (stream || localStorage.getItem(saveKey)))
        selected = town.crew.find((member) => member.name === name) ?? null;
    } catch {
      // Following still works for this visit when browser storage is disabled.
    }
    window.addEventListener("pagehide", () => {
      try {
        if (selected) sessionStorage.setItem(key, selected.name);
        else sessionStorage.removeItem(key);
      } catch {
        // A viewer preference must never block the world checkpoint.
      }
    });
  }
  prepareTerrain();
  if (voyageMode && !town.expedition) prepareValley();
  resize();
  if (stream) {
    if (circuitControls) circuitControls.title = "Inventory (I)";
    else {
      portraitButton.title = "Inventory (I)";
      portraitButton.setAttribute("aria-label", "Inventory");
    }
    stream.receive = receiveWorld;
    receivedAt = performance.now();
  }
  window.addEventListener("pagehide", checkpoint);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) checkpoint();
  });
  window.onresize = resize;
  window.built = true;
  prepareBetweenFrames(prepareCrew());
  warmFittings();
  if (playing) request = requestAnimationFrame(frame);
});
function valleyView(fraction) {
  const scale = canvas.width / 1920;
  pen.setTransform(scale, 0, 0, scale, 0, 0);
  pen.drawImage(get("basinGround"), 0, 0, 1920, 1080);
  pen.save();
  pen.translate(640, 360);
  pen.scale(1 / 3, 1 / 3);
  pierWake(town.tick + fraction);
  pen.restore();
  pen.save();
  pen.imageSmoothingQuality = "high";
  drawBasinCity(valleyCamps[0], 0.36);
  pen.restore();
  return {
    zoom: 0.56,
    project: (u, v) => [valleyCamps[0][0] + (u - 847) * 0.36, valleyCamps[0][1] + (v - 526) * 0.36],
  };
}
// Small drakes share the resting wing cycle. Keep the full pose for
// every windup, recoil and death, and for the boss at all times.
const drakeRest = new Map();
function restingDrake(pose, right) {
  const sway = Math.round(pose.sway * 8);
  const key = (right ? 17 : 0) + 8 + sway;
  let frame = drakeRest.get(key);
  if (!frame) {
    const layer = new OffscreenCanvas(256, 192);
    const ctx = layer.getContext("2d");
    ctx.translate(128, 153);
    paintDrake(ctx, { ...pose, sway: sway / 8 }, false, right);
    frame = layer.transferToImageBitmap();
    drakeRest.set(key, frame);
  }
  pen.drawImage(frame, -128, -153);
}
// Build a broken edge from overlapping dabs. The centre of the outer
// brush band marks the last dangerous step. Leave the Basin eye bare.
const groundPaint = new Map();
function groundBrush(cold, eye, lane = 0) {
  const key = lane || Number(cold) + 2 * Number(eye);
  if (groundPaint.has(key)) return groundPaint.get(key);
  const tile = document.createElement("canvas");
  // Work in ground units. Only the final blit foreshortens the paint.
  const [rx, ry] = lane ? reaperAxes(lane) : [100, 50];
  tile.width = Math.ceil(rx * 2.56);
  tile.height = Math.ceil(ry * 5.12);
  const ctx = tile.getContext("2d");
  ctx.translate(tile.width / 2, tile.height / 2);
  const shade = cold ? "#233342" : "#592c24";
  const light = cold ? "#f0f5dc" : "#f5b36c";
  const stipple = (x, y, w, h, ink, opacity) => {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, ink);
    g.addColorStop(1, ink + "00");
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w, h);
    ctx.globalAlpha = opacity;
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  };
  const edge = lane ? 335 : 156;
  const body = lane ? Math.ceil((rx * ry) / 32) : 164;
  for (let k = 0; k < edge + body; k++) {
    const a = k * 2.39996;
    const r = k < edge ? 0.975 : 0.96 * Math.sqrt((k - edge) / body);
    const x = Math.cos(a) * r * rx + 6 * Math.sin(k * 32),
      y = Math.sin(a) * r * 2 * ry + 6 * Math.cos(k * 13);
    stipple(x, y, 17, 16, shade, 0.23 + 0.13 * Math.cos(a * 5));
    if (k < edge) stipple(x, y, 12, 11, light, 0.53 + 0.36 * Math.sin(k));
  }
  for (let k = 0; k < (lane ? 86 : 24); k++) {
    const a = k * 2.4;
    ctx.save();
    ctx.translate(Math.cos(a) * rx * 0.96, Math.sin(a) * 2 * ry * 0.96);
    ctx.rotate(a);
    const end = 5 * Math.cos(k * 73);
    ctx.beginPath();
    ctx.moveTo(end, 0);
    ctx.lineTo(end - 10, 4);
    ctx.lineTo(end - 14, 2);
    ctx.lineTo(end - 24 - 18 * Math.sin(k * 8), 7);
    ctx.lineTo(end - 14, 0);
    ctx.lineTo(end - 10, 2);
    ctx.globalAlpha = 0.38 + 0.24 * Math.sin(k * 13);
    ctx.fillStyle = light;
    ctx.fill();
    ctx.restore();
  }
  if (eye) {
    const cut = ctx.createRadialGradient(0, 0, 36, 0, 0, 43);
    cut.addColorStop(0, "#000");
    cut.addColorStop(1, "#0000");
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = cut;
    ctx.fillRect(-50, -50, 100, 100);
  }
  groundPaint.set(key, tile);
  return tile;
}
// Dust follows the ground, while chips and sparks leave it on short arcs.
function strikeDust(x, y, rx, ry, age, cold, count, eye = false) {
  if (age < 0 || age >= 9) return;
  const p = age / 9;
  pen.save();
  pen.translate(x, y);
  const alpha = pen.globalAlpha;
  if (!eye && p < 0.5) {
    pen.save();
    pen.scale(1, 0.46);
    pen.globalAlpha *= 1 - 2 * p;
    pen.globalCompositeOperation = "screen";
    breachLight(0, 0, Math.min(200, rx), cold ? "#e2f4eeed" : "#ffe6afef");
    pen.restore();
  }
  for (let k = 0; k < count; k++) {
    const a = k * 2.39996 + x;
    const t = Math.min(1, p * (1.05 + (k % 6) * 0.11));
    const reach =
      (eye ? 0.41 : 0.07) +
      (eye ? 0.59 : 1) * (1 - (1 - t) ** 3) * (0.86 + 0.18 * Math.cos(k * 86));
    const u = Math.cos(a) * rx * reach,
      v = Math.sin(a) * ry * reach;
    const lift = t * (1 - t) * Math.min(364, rx * 2.35) * (0.32 + (0.68 * ((k * 17) % 31)) / 31);
    pen.globalAlpha = alpha * (1 - t);
    if (k % 3 === 0) {
      pen.save();
      pen.translate(u, v - 5 * t);
      pen.scale(1, 0.45);
      breachLight(0, 0, Math.min(74, rx * 0.62) * (0.55 + t), cold ? "#cee4e8be" : "#d9b78cbf");
      pen.restore();
    } else {
      pen.fillStyle = k % 4 === 1 ? (cold ? "#637e91" : "#754736") : cold ? "#e3f7f0" : "#ffe497";
      const chip = rx > 100 ? 1.5 : 0.85;
      pen.beginPath();
      pen.moveTo(u, v - lift);
      pen.quadraticCurveTo(
        u - 2 * chip,
        v - lift + 2 * chip,
        u - 7 * chip * Math.cos(a),
        v - lift + 7 * chip - 4 * Math.sin(a),
      );
      pen.quadraticCurveTo(u, v - lift + 3 * chip, u, v - lift);
      pen.fill();
    }
  }
  pen.restore();
}
// Airborne chips cross the silhouette. Dust and burn marks stay underfoot.
function titanFragments(e, age, cold, fallen, patch = [0, 0], parts = 1) {
  if (age < 0 || age >= (fallen ? 13 : 7)) return;
  const p = age / (fallen ? 13 : 7);
  const eye = !fallen && e.blast === 2;
  pen.save();
  pen.translate(fallen ? e.x : e.tx + patch[0], fallen ? e.y : e.ty + patch[1]);
  const palette = cold ? ["#4b7592", "#a1d4dd", "#f7fff2"] : ["#8d3921", "#f49952", "#fff1b6"];
  if (!eye && p < 0.42) {
    pen.save();
    pen.globalCompositeOperation = "screen";
    pen.globalAlpha = (0.92 * (1 - p / 0.42)) / Math.sqrt(parts);
    pen.scale(1, fallen ? 0.82 : 0.49);
    breachLight(0, fallen ? -74 : -22, fallen ? 155 : 109, palette[2]);
    pen.restore();
  }
  for (let k = 0; k < (fallen ? 63 : 29 / parts); k++) {
    const t = Math.min(1, p * (1 + (k % 7) * 0.09));
    const a = k * 2.4 + e.swing + patch[0] + patch[1];
    const radius =
      (eye ? 98 : 0) + (fallen ? 194 : 123) * (0.16 + 0.84 * t) * (0.57 + 0.43 * Math.sin(k * 71));
    const height = (fallen ? 207 : 114) * (0.4 + (k % 13) / 21);
    pen.save();
    pen.translate(
      Math.cos(a) * radius,
      Math.sin(a) * radius * 0.47 - (1 - t) * ((fallen ? 46 : 0) + 4 * t * height),
    );
    pen.globalAlpha = 1 - t * t;
    pen.rotate(a + t * 6);
    const size = (fallen ? 1.3 : 1) * (0.65 + (k % 5) * 0.18);
    pen.scale(size, size);
    pen.fillStyle = palette[k % 2];
    pen.beginPath();
    pen.moveTo(-2, 1);
    pen.lineTo(1, -8);
    pen.lineTo(3, 3);
    pen.lineTo(0, 7);
    pen.fill();
    pen.fillStyle = palette[2];
    pen.fillRect(0, -6, 1.5, 9);
    pen.restore();
  }
  pen.restore();
}
function groundWarning(e, clock, fill, age, overlap) {
  const cold = (e.blast >= 10 && e.blast <= 15) || (!e.blast && [1, 3].includes(regionIndex(town)));
  const brush = groundBrush(cold, e.blast === 2, e.blast >= 4 && e.blast <= 6 ? e.blast : 0);
  const r = huntRadius(e);
  const patches = hazards[e.blast] ?? [e.blast >= 4 ? [0, 0, ...reaperAxes(e.blast)] : [0, 0, r]];
  pen.save();
  pen.translate(e.tx, e.ty);
  const alpha =
    (e.windup ? 0.62 + 0.38 * fill : (1 - age / 20) ** 2) *
    (e.boss ? 1 : 0.86 / (1 + overlap * 0.46));
  for (const [x, y, rx, ry = rx / 2] of patches) {
    pen.globalAlpha = alpha;
    pen.drawImage(brush, x - 1.28 * rx, y - 1.28 * ry, 2.56 * rx, 2.56 * ry);
    if (!e.windup) {
      pen.globalAlpha = e.boss ? 1 : 0.95 / (1 + overlap * 0.5);
      strikeDust(x, y, rx, ry, age, cold, e.boss ? 108 : e.elite ? 46 : 23, e.blast === 2);
      continue;
    }
    const count = e.boss ? 36 : 15;
    for (let k = 0; k < count; k++) {
      const a = k * 2.39996 + e.tx;
      const p = (clock * 0.078 + k * 0.38197) % 1;
      const d = (e.blast === 2 && k % 3 === 0 ? 0.41 : 0.94) + 0.04 * Math.cos(k * 9);
      const u = x + Math.cos(a) * rx * d,
        v = y + Math.sin(a) * ry * d;
      const rise = (4 + 19 * fill ** 3) * p;
      pen.globalAlpha = alpha * (1 - p);
      pen.fillStyle = cold ? "#d1e4e3" : k % 3 ? "#ffc47a" : "#dc7141";
      pen.fillRect(u + Math.sin(k + p * 4) * 3, v - rise, 2 + fill, 2 + rise * 0.24);
    }
  }
  pen.restore();
}
function contactShadow(x, y, width) {
  pen.save();
  pen.translate(x, y);
  pen.scale(width, width * 0.31);
  const shade = pen.createRadialGradient(0, 0, 0, 0, 0, 1);
  shade.addColorStop(0, "#1a1423a8");
  shade.addColorStop(0.55, "#1f1b2866");
  shade.addColorStop(1, "#251d2900");
  pen.fillStyle = shade;
  pen.fillRect(-1, -1, 2, 2);
  pen.restore();
}
let lastReport, huntReportTick;
function squall(open, clock, gate, foes) {
  const weight = smoothUnit((310 - open) / 95);
  const [x, y] = gate;
  pen.save();
  pen.globalAlpha = weight;
  const front = pen.createLinearGradient(0, 0, 430, 1050);
  front.addColorStop(0, "#1d233b9e");
  front.addColorStop(0.62, "#28344659");
  front.addColorStop(1, "#40334670");
  pen.fillStyle = front;
  pen.fillRect(0, 0, 1920, 1080);
  // Loose leaves cross in gusts, ahead of the packs.
  for (let j = 0; j < 107; j++) {
    const drift = clock * (10 + (j % 8)) + 38 * Math.sin(j + clock * 0.11);
    const u = 2010 - ((drift + j * 137.6) % 2110),
      v = ((j * 373.3 + clock * 1.7) % 1080) + 18 * Math.sin(clock * 0.28 + j);
    pen.fillStyle = ["#e3bd76a1", "#857453c9", "#c2864ab2", "#e8d9b590"][j % 4];
    pen.beginPath();
    pen.moveTo(u, v);
    pen.quadraticCurveTo(u + 4, v + 5, u + 9 + (j % 5), v - 3);
    pen.fill();
  }
  pen.globalCompositeOperation = "screen";
  const age =
    clock -
    foes.reduce((tick, e) => (e.tx === x && e.ty === y ? Math.max(tick, e.swing) : tick), -100);
  const pulse = Math.max(0, 1 - age / 7);
  breachLight(x, y - 31, 119 + 38 * pulse, "#f39a414f");
  if (pulse) {
    pen.globalAlpha *= pulse;
    const wall = pen.createLinearGradient(x, y - 124, x, y);
    wall.addColorStop(0, "#ffdda000");
    wall.addColorStop(0.81, "#ffd99695");
    wall.addColorStop(1, "#ffc78618");
    pen.fillStyle = wall;
    pen.beginPath();
    pen.moveTo(x - 80, y);
    pen.quadraticCurveTo(x, y - 240, x + 80, y);
    pen.fill();
  }
  pen.restore();
}
function paintHunt(camera, fraction) {
  const region = regionIndex(town);
  const works = regionIndex(town) === 2;
  const { party, foes, fx, drops, slain, basin } = town.hunt;
  const clock = town.tick + fraction;
  const transit = town.phase === "travel";
  const px = (a) => a.px + (a.x - a.px) * fraction;
  const py = (a) => a.py + (a.y - a.py) * fraction;
  const figures = [];
  visible = [];
  silks.length = 0;
  if (!transit) {
    if (town.open < 310)
      squall(town.open, clock, basin ? valleyCamps[0] : huntingGrounds[region][0], foes);
    const warnings = [];
    for (const [j, e] of foes.entries()) {
      const fall = clock - e.fall;
      if (!e.health && fall >= 11) continue;
      const x = px(e),
        y = py(e);
      const age = clock - e.swing;
      if (e.windup || age < 20) {
        const fill = e.windup
          ? Math.max(0, 1 - (e.windup - fraction) / (e.boss ? 18 : 10 + (j % 4)))
          : 1;
        const overlap = warnings.filter(
          (w) => groundDistance2(w.tx - e.tx, w.ty - e.ty) < huntRadius(e) ** 2,
        ).length;
        groundWarning(e, clock, fill, age, overlap);
        if (e.windup || age < 4) warnings.push(e);
      }
      if (!e.health)
        strikeDust(
          x,
          y,
          e.boss ? 185 : 43,
          e.boss ? 82 : 21,
          fall,
          region === 1 || region === 3,
          e.boss ? 145 : 17,
        );
      figures.push({ x, y, e, j });
    }
    for (const d of drops)
      if (!d.taken) {
        contactShadow(d.x, d.y, 19);
        const age = clock - d.at;
        const arc = Math.min(1, age / 5);
        const hop = 4 * arc * (1 - arc);
        if (hop > 0) {
          const u = d.x + Math.sin(d.serial * 71) * 40 * hop,
            v = d.y - 65 * hop;
          breachLight(u, v, 17, "#ffe5bba8");
          ellipse(u, v, 5, 3, "#ffeab9");
        }
        if (age > 3) breachPillar(d.x, d.y, d.kind, Math.min(23, age - 3), (d.serial % 5) * 0.64);
      }
  }
  for (const [i, h] of party.entries()) {
    const m = town.crew[i];
    const aboard = transit || h.rest > 0;
    const [home, v] = berth(m);
    const visit = transit && h.primed ? hearthVisit(m, town.travel + fraction) : null;
    const u = visit?.x ?? home;
    const [x, y] = aboard ? camera.project(u, v) : [px(h), py(h)];
    const size = (party.length > 50 ? 0.81 : 1.08) * camera.zoom;
    if (!transit && h.rest && m.life) {
      const remaining = h.rest - clock;
      const age = 12 + ((m.identity >>> 0) % 24) - remaining;
      const pulse = remaining > 0 && town.open > 164 ? Math.min(age, remaining) : age;
      if (pulse >= 0 && pulse < 6) {
        pen.save();
        pen.globalCompositeOperation = "lighter";
        pen.globalAlpha = (1 - pulse / 6) * (party.length > 50 ? 0.34 : 0.85);
        for (const [a, b] of [
          [x, y],
          [h.x, h.y],
        ]) {
          pen.save();
          pen.translate(a, b);
          pen.scale(1, 0.48);
          breachLight(0, 0, 35 + pulse * 3, "#a2d9bda8");
          pen.restore();
        }
        pen.restore();
      }
    }
    visible.push({ member: m, left: x, base: y, size, guard: 0 });
    figures.push({ x, y, m, h, size, aboard, visit });
  }
  // Keep each caster visible above the flash, even when a pack takes
  // several hits in the same tick. Let the selected hero read last.
  function casts() {
    if (!transit)
      for (const c of fx) {
        const target = foes[c.target];
        const age = clock - c.at;
        if (age >= 9) continue;
        const x = px(target),
          y = py(target) - 29;
        const start = visible[c.owner];
        const points = [null, null, ...c.links.map((i) => [px(foes[i]), py(foes[i]) - 29])];
        pen.save();
        pen.translate(x, y);
        if (age < 5) {
          pen.globalCompositeOperation = "screen";
          pen.globalAlpha = (1 - age / 5) * (party.length > 50 ? 0.48 : 0.75);
          const colour =
            c.spell === "sun"
              ? "#ff9229"
              : c.spell === "storm"
                ? "#b398ff"
                : c.spell
                  ? "#65e8ff"
                  : "#ffdd9c";
          const u = start.left - x,
            v = start.base - y - 32;
          pen.beginPath();
          pen.moveTo(u, v);
          pen.quadraticCurveTo(u / 2, v / 2 - 26, 0, 0);
          pen.strokeStyle = colour;
          pen.lineWidth = c.spell ? 3.5 : 1.3;
          pen.stroke();
          breachLight(u, v, c.spell ? 21 : 9, colour);
          pen.globalAlpha = 1;
          pen.globalCompositeOperation = "source-over";
        }
        if (c.crit && age < 5) {
          pen.save();
          pen.rotate(Math.atan2(y - start.base + 32, x - start.left));
          pen.globalAlpha = 1 - age / 5;
          pen.globalCompositeOperation = "lighter";
          breachLight(0, 0, 26, "#ffb33da1");
          for (let k = -2; k <= 2; k++) {
            pen.save();
            pen.rotate(k * 0.48);
            const tip = (k % 2 ? 23 : 31) + age * 5;
            pen.beginPath();
            pen.moveTo(age * 6, -2);
            pen.lineTo(tip, 0);
            pen.lineTo(age * 6, 2);
            pen.fillStyle = k % 2 ? "#ff9b32" : "#ffebad";
            pen.fill();
            pen.restore();
          }
          pen.restore();
        }
        if (c.forged) {
          pen.save();
          pen.translate(0, 29);
          pen.globalCompositeOperation = "lighter";
          const t = age / 9,
            r = 125 * Math.sqrt(t);
          const impacts = fx.filter((other) => other.forged && other.target === c.target).length;
          pen.globalAlpha = ((1 - t) * 0.72) / Math.sqrt(impacts);
          breachLight(0, 0, 70, "#fa490981");
          pen.scale(1, 0.65);
          for (let k = 0; k < 29; k++) {
            const angle = k * 2.39996 + c.owner;
            const reach = r * (0.65 + 0.35 * Math.sin(13 * k + c.owner));
            const x = reach * Math.cos(angle),
              y = reach * Math.sin(angle) - 47 * t * (1 - t);
            pen.strokeStyle = k % 3 ? "#ff681b" : "#ffcb58";
            pen.lineWidth = 1.5 + (k % 3);
            pen.beginPath();
            pen.moveTo(x * 0.7, y * 0.75);
            pen.quadraticCurveTo(x * 0.91, y - 6, x, y);
            pen.stroke();
            pen.fillStyle = "#ffe090";
            pen.fillRect(x, y, 2, 3);
          }
          pen.restore();
        }
        if (c.spell) {
          const overlap = fx.filter(
            (hit) => hit.spell && gap(foes[hit.target], target) < 92,
          ).length;
          pen.globalAlpha = (basin ? 0.69 : 0.81) / overlap ** 0.78;
          paintHeroCast(c, age, x, y, 1, points, "screen");
        }
        pen.restore();
      }
  }
  figures.sort((a, b) => Number(a.m === selected) - Number(b.m === selected) || a.y - b.y);
  casts();
  for (const { x, y, e, j, m, h, size, aboard, visit } of figures) {
    pen.save();
    pen.translate(x, y);
    if (e) {
      const age = clock - e.swing;
      const fall = clock - e.fall;
      const run = e.x !== e.px || e.y !== e.py;
      const pose = !e.health ? 4 : e.windup ? 2 : age < 6 ? 1 : run ? 0 : 3;
      const beat = !e.health
        ? Math.min(1, fall / 10)
        : e.windup
          ? 1 - (e.windup - fraction) / (e.boss ? 18 : 13)
          : age < 6
            ? age / 6
            : ((clock + j * 7) % 15) / 15;
      const scale =
        (e.boss ? 2.15 : e.elite ? 1.36 : 0.74 + ((j * 37) % 21) / 100) * (basin ? 0.64 : 1);
      if (!e.health) pen.globalAlpha = 1 - smoothUnit(fall / 11);
      contactShadow(0, 0, 46 * scale);
      pen.save();
      const flinch = Math.max(0, 1 - (clock - e.hit) / 3);
      pen.translate(-e.face * flinch * (e.elite ? 6 : 10), 0);
      pen.rotate(-e.face * flinch * 0.09);
      pen.scale(-e.face * scale, scale);
      const winter = region === 1 || (region === 5 && !basin);
      if (
        !e.boss &&
        ((winter && e.camp === 3) ||
          (region === 0 && e.camp === 3) ||
          (region === 4 && e.camp === 1))
      ) {
        frostHost(
          {
            guard: winter ? "veil" : "keeper",
            spirits: [
              { windup: e.windup, cast: e.swing, hit: e.hit, fall: e.health ? null : e.fall },
            ],
          },
          -41,
          65,
          clock,
        );
      } else if (region === 3 && e.camp === 1) {
        pen.translate(-812, -828);
        mereOtter(
          {
            rush: e.swing,
            hit: e.hit,
            side: -1,
            breakAt: -100,
            target: !!e.windup,
            impact: town.tick + e.windup,
            fall: e.health ? null : e.fall,
          },
          clock,
        );
      } else if (
        (works && e.camp !== 2) ||
        (region === 3 && (e.camp === 0 || e.camp === 3)) ||
        (winter && e.camp === 1) ||
        (region === 4 && e.camp === 0)
      ) {
        const ice = region === 3 || winter;
        const powder = !ice && (e.camp === 1 || region === 4);
        const ratio = (e.boss ? 0.94 : 0.93 + ((j * 41) % 26) / 100) / scale;
        pen.scale(ratio, ratio);
        const travel = run ? -clock * 5 : 0;
        if (e.boss)
          drawEngine(
            pen,
            {
              engine: ice ? "dredger" : "reaper",
              rank: e.phase > 1 ? 1 : 0,
              entry: e.hit,
              waiting: !run,
              charge: e.windup,
              rush: e.swing,
              lastHit: e.hit,
              spent: !e.health,
              fall: e.fall,
            },
            ice ? -99 * 1.08 : -99,
            0,
            clock,
            travel,
          );
        else
          engineEscorts(
            {
              engine: ice ? "dredger" : powder ? "sower" : "reaper",
              flankers: [{ windup: e.windup, cast: e.swing, fall: e.health ? null : e.fall }],
            },
            powder ? -24 : -dronePositions[0][0],
            powder ? -47 : -dronePositions[0][1],
            clock,
            travel,
          );
      } else if (
        (winter && e.camp === 3) ||
        (region === 0 && e.camp === 3) ||
        (region === 3 && e.camp === 2) ||
        (region === 4 && e.camp === 2)
      ) {
        const spirit = winter || region === 3;
        const ratio = (e.boss ? 1.84 : e.elite ? 1.24 : 0.78) / scale;
        pen.scale(ratio, ratio);
        const state = {
          rush: e.swing,
          charge: e.windup,
          lastHit: e.hit,
          fall: e.fall,
          spent: !e.health,
          rootUntil: e.rootUntil,
        };
        const down = e.health ? 0 : smoothUnit(fall / 10);
        if (spirit) {
          const pose = widowBeat(state, clock, null, 0, 0, 0, down);
          // Away from the lake the veil lifts clear of the ground.
          pose.sink = 0;
          pose.ashore = true;
          pen.translate(0, down * 3);
          pen.scale(0.89, 0.85 * (1 - down * 0.71));
          pen.rotate(-down * 0.28);
          paintWidow(pen, pose, e.elite);
        } else {
          const pose = keeperBeat(state, clock, null, 0, 0, 0, down, 1);
          if (run && e.health) {
            const step = Math.sin(clock * 0.88 + j);
            pose.front += step * 6;
            pose.rear -= step * 6;
            pose.frontLift += Math.max(0, step * 5);
            pose.rearLift += Math.max(0, -step * 5);
          }
          paintKeeper(pen, pose, e.elite);
        }
      } else if ((basin || region === 4) && e.camp === 3) {
        pen.scale(-e.face / scale, 1 / scale);
        const fallen = !e.health;
        const pose = drakeBeat(
          {
            west: e.face > 0,
            rootUntil: e.rootUntil,
            charge: e.windup,
            rush: e.swing,
            lastHit: e.hit,
          },
          clock,
          null,
          0,
          0,
          0,
          0,
          fallen ? smoothUnit(fall / 10) : 0,
          1,
        );
        const size = e.boss ? (basin ? 1.32 : 1.49) : 0.45 + (j % 4) * 0.04;
        pen.scale(size, size);
        pen.translate(0, -pose.lift);
        if (!e.boss && !fallen && !e.windup && age >= 10 && clock - e.hit >= 5)
          restingDrake(pose, e.face > 0);
        else paintDrake(pen, pose, region === 4 && e.boss, e.face > 0);
      } else if (e.boss || e.camp === 2) {
        const cell = Math.round(beat * 31);
        pen.drawImage(
          cats,
          (cell % 16) * 172,
          ((e.elite ? 10 : 0) + pose * 2 + (cell >> 4)) * 122,
          172,
          122,
          -89,
          -99,
          172,
          122,
        );
      } else {
        const kind = e.camp === 1 ? 4 + (j % 2) : 2 * (town.journeys % 2) + (j % 2);
        const cycle = atlas.harts[kind * 5 + pose];
        const [sx, sy, w, height, dx, dy] = cycle[Math.round(beat * (cycle.length - 1))];
        pen.drawImage(beasts, sx, sy, w, height, dx, dy, w, height);
      }
      pen.restore();
      if (e.rootUntil > clock) {
        pen.save();
        pen.globalCompositeOperation = "lighter";
        breachLight(0, -24, 52 * scale, "#54bdff90");
        pen.restore();
      }
      if (e.health && advancing(town.open, e, j) && run && j % 3 !== 1) {
        pen.save();
        pen.globalAlpha = 0.44;
        pen.scale(1, 0.46);
        breachLight(-e.face * 24, 0, 34, "#d4bc95a6");
        pen.restore();
      }
      if (e.health && (e.elite || e.health < e.max)) {
        const width = e.boss ? 178 : e.elite ? 79 : basin || party.length > 50 ? 27 : 45;
        pen.fillStyle = "#1d1720";
        pen.fillRect(-width / 2, 10, width, 7);
        pen.fillStyle = e.elite ? "#ffbc4e" : "#ff6550";
        pen.fillRect(2 - width / 2, 12, ((width - 4) * e.health) / e.max, 3);
      }
    } else {
      if (!m.life) {
        const elapsed = clock - m.fallenAt;
        const fade = smoothUnit((elapsed - 6) / 10);
        const ember = 1 - smoothUnit(elapsed / 26);
        pen.save();
        pen.scale(size, size);
        const marker =
          m === selected
            ? 1
            : 0.78 * (1 - smoothUnit((elapsed - (party.length > 50 ? 50 : 145)) / 36));
        pen.globalAlpha = marker;
        contactShadow(0, 0, 18);
        strikeDust(0, 0, 67, 32, elapsed - 4, false, 36);
        pen.globalAlpha = fade * marker;
        pen.rotate(0.24 * h.face);
        const { rod } = ironwork(pen);
        rod(0, -1, 0, -31, 5, "#39212c");
        rod(0, -1, 0, -20, 2, "#e1d8bc");
        rod(-7, -20, 7, -20, 3, "#d7a850");
        rod(0, -31, 0, -28, 4, "#ef5938");
        pen.restore();
        if (ember > 0) {
          pen.save();
          pen.globalCompositeOperation = "screen";
          pen.globalAlpha = ember;
          for (let k = 0; k < 10; k++) {
            const u = Math.sin(k * 13 + m.index) * elapsed * 1.5;
            breachLight(u, -16 - elapsed * (1 + (k % 5)), 5 + (k % 4), "#ff7832");
          }
          breachLight(0, -20 - elapsed * 2, 33, "#ff3626");
          pen.restore();
        }
        if (fade >= 1) {
          pen.restore();
          continue;
        }
        pen.globalAlpha = 1 - fade;
      }
      const moving = aboard ? visit?.walk : h.x !== h.px || h.y !== h.py;
      const face = visit?.face ?? h.face;
      const age = clock - h.swing;
      const smith = aboard && m.action === "Forging";
      const armed = m.life && loot.weaponLook(m);
      const practice =
        transit && armed && !moving && !smith && m.life === orchardRules.breach.vitality(m)
          ? town.travel + fraction - (66 + ((m.identity >>> 0) % 109))
          : -1;
      const testing = practice >= 0 && practice < 14;
      const mode = !m.life
        ? 10
        : testing
          ? 1
          : aboard
            ? moving
              ? 3
              : smith
                ? 5
                : 4
            : age < 7
              ? 1
              : moving
                ? 0
                : 2;
      const outfit = costumes.get(m.name);
      const scale = atlas.scale[outfit] * 0.756 * size;
      const style =
        armed || aboard
          ? armed && armed.family !== "blade"
            ? loot.styleOf(m)
            : ""
          : m.school === "storm"
            ? "Bow"
            : m.school === "frost"
              ? "Briar"
              : "";
      const frames = atlas.frames[outfit][mode + atlas.modes];
      const cycle = mode === 1 && style ? sortieCycle(frames, style) : frames;
      const phase = !m.life
        ? Math.min(0.56, (clock - m.fallenAt) / 14)
        : mode === 1
          ? testing
            ? practice / 14
            : 0.47 + age * 0.07
          : ((clock + m.index * 11) % (smith ? 10 : moving ? 8 : 25)) /
            (smith ? 10 : moving ? 8 : 25);
      const beat =
        party.length > 50 && m !== selected && m.life ? Math.round(phase * 10) / 10 : phase;
      const pose = cycle[Math.round(beat * (cycle.length - 1))];
      contactShadow(0, 0, 23 * size);
      pen.save();
      const recoil = aboard ? 0 : Math.max(0, 1 - (clock - h.hit) / 4);
      pen.rotate((Math.sign(h.x - h.px) || -face) * recoil * 0.36);
      pen.scale(scale * face, scale);
      dressedPose(m, pose, mode, cycle, "", style);
      pen.restore();
      if (m === selected && m.life) {
        pen.save();
        const rise = -80 * size - Math.sin(clock * 0.4) * 3;
        pen.beginPath();
        pen.moveTo(-8, rise - 6);
        pen.lineTo(0, rise);
        pen.lineTo(8, rise - 6);
        pen.strokeStyle = "#37251c";
        pen.lineWidth = 6;
        pen.stroke();
        pen.strokeStyle = "#ffe884";
        pen.lineWidth = 3;
        pen.stroke();
        pen.restore();
      }
      if (m.life && h.primed && (!aboard || smith)) {
        pen.save();
        pen.scale(face * size, size);
        pen.globalCompositeOperation = "lighter";
        const heat = smith ? 1 - Math.abs(phase - 0.6) : 0.5;
        breachLight(17, -27, 13 + heat * 16, "#ff7317ac");
        if (smith)
          for (let p = 0; p < 8; p++) {
            const t = (phase + 0.45 + p * 0.021) % 1;
            pen.globalAlpha = 1 - t;
            pen.fillStyle = "#ffcb68";
            pen.fillRect(16 + (p - 3) * t * 9, -24 - ((p % 4) + 2) * 27 * t * (1 - t), 2, 4);
          }
        pen.restore();
      }
      if (aboard && m.life && m.life < orchardRules.breach.vitality(m)) {
        pen.save();
        pen.globalCompositeOperation = "lighter";
        breachLight(0, -18, 33, "#5affae83");
        pen.restore();
      }
      if (!aboard && m.life) {
        const ratio = m.life / orchardRules.breach.vitality(m);
        if (ratio < 1 || h.evade > clock) {
          const width = m === selected ? 36 : basin ? 18 : party.length > 50 ? 24 : 32;
          pen.fillStyle = "#171329";
          pen.fillRect(-width / 2, -68 * size, width, 5);
          pen.fillStyle = h.evade > clock ? "#72ecff" : ratio < 0.35 ? "#ff5446" : "#b9e576";
          pen.fillRect(1 - width / 2, 1 - 68 * size, (width - 2) * ratio, 3);
        }
      }
    }
    if (!transit && clock - (e ?? h).hit < 4) {
      strikeDust(0, -25, 34, 16, clock - (e ?? h).hit, region === 1, party.length > 50 ? 8 : 17);
      pen.globalCompositeOperation = "screen";
      pen.globalAlpha *= 0.79 * (1 - (clock - (e ?? h).hit) / 4);
      breachLight(0, -31, 49, e ? "#ffc452" : "#ff342d");
    }
    pen.restore();
  }
  const wiped = !transit && party.length && !town.crew.some((m) => m.life);
  clockSlip(
    transit ? "The High Road" : basin ? "Alder Basin" : regionNames[regionIndex(town)],
    transit ? "Arrival" : wiped ? "Withdrawal" : town.open <= 300 ? "Horde" : "Lift-off",
    100 * (transit ? 200 - town.travel : wiped ? Math.min(town.open, 40) : town.open),
  );
  const report = town.notice.join("\n");
  if (report !== lastReport) {
    lastReport = report;
    huntReportTick = town.tick;
  }
  const noteworthy = /^(Found (rare|unique) |Defeated |Survived |Fallen$|Stranded$)/.test(
    town.notice[1],
  );
  get("log").style.opacity = noteworthy
    ? String(Math.min(1, Math.max(0, (huntReportTick + 54 - clock) / 9)))
    : "0";
  counter("subject", [null, town.notice[0]]);
  counter("job", [null, town.notice[1]]);
  const titan = foes.find((e) => e.boss);
  if (!transit && titan) {
    const cold = region === 1 || region === 3;
    if (!titan.health) titanFragments(titan, clock - titan.fall, cold, true);
    else if (!titan.windup && clock - titan.swing < 7) {
      const patches = hazards[titan.blast] ?? [[0, 0]];
      for (const patch of patches)
        titanFragments(titan, clock - titan.swing, cold, false, patch, patches.length);
    }
  }
  if (!transit && titan?.health) {
    const e = titan;
    pen.save();
    pen.translate(px(e), py(e));
    pen.textAlign = "center";
    pen.font = "bold 17px Georgia";
    pen.fillStyle = "#fff3c7";
    pen.strokeStyle = "#221422";
    pen.lineWidth = 4;
    const name =
      (basin
        ? "Ashwing"
        : [
            "Lock Warden",
            "Rime Widow",
            "Furnace Reaper",
            "Mere Dredger",
            "Sun Drake",
            "Rime Widow",
          ][region]) +
      "  " +
      ["", "I", "II", "III"][e.phase];
    const labelY = basin ? -188 : [-171, -259, -185, -209, -188, -259][region];
    pen.strokeText(name, 0, labelY);
    pen.fillText(name, 0, labelY);
    pen.restore();
  }
  counter("tank", ["crew", town.crew.filter((m) => m.life).length + "/" + party.length, "Alive"]);
  if (transit || !titan) counter("cost");
  else
    counter("cost", [
      null,
      titan.health ? "Titan " + Math.ceil((100 * titan.health) / titan.max) + "%" : "Titan down",
    ]);
  counter("shield-status", [
    "fight",
    wiped
      ? "Party lost"
      : !transit && town.open <= 300
        ? "Horde · " + party.filter((h, i) => town.crew[i].life && !h.rest).length + " out"
        : slain + " slain",
  ]);
  get("shield-status").hidden = false;
  get("follow").hidden = get("pin").hidden = !selected;
  if (selected) {
    const unit = visible.find((o) => o.member === selected);
    get("pin").style.transform =
      "translate(-50%,-100%) translate(" +
      unit.left / 19.2 +
      "cqw," +
      (unit.base - 78 * unit.size) / 19.2 +
      "cqw)";
    get("name").textContent = citizenLabel(selected.name);
    showLikeness(selected);
    get("haul").hidden = false;
    const hero = party[selected.index];
    const warning = !transit && selected.life && hero.wager ? "Gear at stake" : "";
    const name = citizenLabel(selected.name);
    if (get("current-name").textContent !== name) get("current-name").textContent = name;
    if (get("danger").textContent !== warning) get("danger").textContent = warning;
    activityTag(get("activity"), selected.action, transit ? "crew" : hero.home ? "back" : "fight");
    const detail =
      selected.school +
      " · " +
      selected.life +
      " HP" +
      (transit || !selected.life ? "" : " · " + hero.haul + " carried") +
      (hero.primed ? " · Burst ready" : "");
    if (get("haul").textContent !== detail) get("haul").textContent = detail;
  }
  if (!orders.hidden) refreshOrders();
  broadcastCrew?.(town, null);
}
