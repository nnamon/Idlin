function lynxLeap(pose, beat) {
  if (pose === 1) return smoothUnit((beat - 6) / 2.8) - smoothUnit((beat - 9) / 2.5);
  if (pose === 4) return smoothUnit(beat / 7) - smoothUnit((beat - 7) / 6);
  return 0;
}
function smoothUnit(value) {
  const part = Math.min(1, Math.max(0, value));
  return part * part * (3 - 2 * part);
}
let horizon;
function passCountry(miles, west, east, fraction) {
  pen.save();
  pen.resetTransform();
  pen.drawImage(passLayer, 26 + miles * 0.16, 0, 1920, 1080, 0, 0, canvas.width, canvas.height);
  const blend = smoothUnit((miles - roadLength / 2 + 800) / 1600);
  const dusk = terrainIndex(0) === 3 ? 1 - blend : terrainIndex(1) === 3 ? blend : 0;
  if (dusk) {
    pen.globalAlpha = dusk * 0.82;
    pen.fillStyle = "#15233c";
    pen.fillRect(0, 0, canvas.width, canvas.height);
  }
  pen.restore();
  for (const [ahead, x] of groundSpans.entries()) {
    if (east > x && west < x + 3840) pen.drawImage(country[terrainIndex(ahead)], x, 0, 3840, 1080);
  }
  const { ahead, left, opacity } = outskirts(miles, west, east);
  if (!opacity) return;
  // Fade the landing as one painting. Individual water and smoke passes
  // set their own opacity, so fading each draw would leave a ghost boat.
  if (opacity < 1) {
    if (horizon?.width !== canvas.width || horizon.height !== canvas.height)
      horizon = new OffscreenCanvas(canvas.width, canvas.height);
    horizon.getContext("2d", { alpha: false }).drawImage(canvas, 0, 0);
  }
  pen.save();
  pen.translate(left, 0);
  const terrain = terrainIndex(ahead);
  pen.drawImage(background[terrain], 0, 0, 1920, 1080);
  if (!ahead) drawShelfBreak(town, fraction);
  const packs = ahead ? town.ahead : town.packs;
  const clock = town.tick + fraction;
  const paths = regionTrails(terrain);
  const winter = (town.journeys + ahead) % 2;
  if (winter) winterWorks(fraction, false, regionIndex(town, ahead));
  else oilWorks(fraction, false, regionIndex(town, ahead));
  if (terrain === 0) {
    crossing(clock);
    lighter(clock, false);
    lighter(clock, true);
  }
  bankWeather(terrain, clock, packs);
  if (!town.hunt) {
    if (winter) snowMill(packs[1], clock, true, terrain);
    else gateWater(packs[1], clock, paths === slagTrails, paths === hillTrails);
    if (terrain === 1) pen.translate(0, ridgeRise);
    if (paths === lakeTrails) pen.translate(mereBerth, 0);
    if (paths === hillTrails) pen.translate(...stepsBerth);
    if (paths === slagTrails) pen.translate(calderBerth, 0);
    for (const index of [0, 2])
      clearing(packs[index], index, ...paths[index].points.at(-1), clock, winter);
  }
  if (opacity < 1) {
    pen.resetTransform();
    pen.globalAlpha = 1 - opacity;
    pen.drawImage(horizon, 0, 0);
  }
  pen.restore();
}
function winchTurns(age) {
  const turns =
    3 * smoothUnit((age + 69) / 56) -
    3 * smoothUnit(age / 47) -
    2 * smoothUnit((age - 38) / 38) +
    smoothUnit((age - 73) / 22);
  return turns - Math.floor(turns);
}
function rivetingBeat(age) {
  const elapsed = age - 95;
  return elapsed < 16 ? elapsed / 16 : 1 + (elapsed - 16) / 14;
}
function drumGrip(age, scale) {
  // Match the socket at (944,306) from the fitter's feet at (927,332).
  const cell = Math.round(Math.max(0, Math.min(9, age - 86)) * 4);
  const t = smoothUnit(cell / 36);
  const unit = 1 / ((0.7 + 332 * 0.00034) * scale * 1.08);
  return { key: "drum:" + cell, t, unit };
}
function bridgeWinch(fraction) {
  const age = town.tick + fraction;
  const job = town.freight;
  const fitted = town.winchDrum === "installed";
  const lift = smoothUnit(liftProgress(age));
  const stage = job?.drum ? town.travel - 1 + fraction - job.ready : 200;
  const test = fitted ? smoothUnit((age - town.drumTick) / 16) : 0;
  const turn = 2 * Math.PI * test + (68 * lift) / 7.6;
  pen.save();
  pen.translate(944, 306);
  winchHousing(pen, false);
  if (fitted) {
    // The short arm feeds the line over the edge of the quay.
    const slack = 1 - lift;
    winchLine(pen, 4, -7, 17, -14, 28, -8);
    if (town.phase !== "travel") {
      const keeper = town.crew.find((m) => m.role === 4);
      const priming = keeper?.load && keeper.direction > 0 && keeper.progress > 0;
      const reach = town.open
        ? 1
        : priming
          ? smoothUnit(keeper.progress / keeper.road.length)
          : 1 - smoothUnit((age - (town.floodTick ?? -100) - 12) / 14);
      if (reach > 0) {
        const x = 33 + 51 * reach,
          y = -3 + 204 * reach;
        winchLine(
          pen,
          33,
          -3,
          (x + 33) / 2 - 11 * reach * slack,
          (y - 3) / 2 + 8 * slack * reach,
          x,
          y,
        );
        bearing(pen, x, y, 3.5, turn);
      }
    }
  }
  bearing(pen, 28, -3, 6.8, turn * 1.4, 6);
  if (fitted || job?.state === "seated") {
    pen.save();
    pen.scale(0.76, 0.76);
    castPart(pen, salvageParts.get("Winch drum"), turn);
    pen.restore();
  }
  winchHousing(pen, true);
  // The two blows meet the top of the retaining strap at pose 28 of 48.
  const beat = rivetingBeat(stage);
  const sunk = Number(beat >= 28 / 48) + Number(beat >= 1 + 28 / 48);
  strut(pen, 3, 5 + sunk, 3, 10, 3);
  bearing(pen, 3, 5 + sunk, 2.3);
  pen.restore();
}
function quayLift(fraction) {
  const job = town.freight;
  if (job?.drum || town.winchDrum === "installed") bridgeWinch(fraction);
  const age = job && !job.retrofit ? town.travel - 1 + fraction - job.ready : -1000;
  const ratio =
    (0.7 + 252 * 0.00034) * 0.7 * 1.08 * (job ? atlas.scale[costumes.get(job.driver.name)] : 1);
  pen.save();
  pen.translate(923, 252);
  pen.scale(ratio, ratio);
  for (const side of [-1, 1]) {
    strut(pen, 16 + side * 9, 0, 16, -50, 5, "oak");
  }
  pen.translate(16, -50);
  const rotation = (Math.floor(winchTurns(age) * 32) * Math.PI) / 16;
  bearing(pen, 0, 0, 10, rotation, 6);
  pen.rotate(rotation);
  bearing(pen, 7, 0, 2.8);
  pen.restore();
  ellipse(946, 237, 19, 3, "#23171d9c");
  strut(pen, 929, 236, 961, 236, 5, "oak");
  const lower = smoothUnit((age + 69) / 56),
    raise = smoothUnit(age / 47),
    slide = smoothUnit((age - 38) / 38),
    settle = smoothUnit((age - 73) / 22),
    release = smoothUnit((age - 125) / 30);
  const across = 988 - 42 * slide * (1 - release),
    top = 148 + (988 - across) * 0.39;
  const hook = 185 + 88 * lower - 103 * raise + 29 * settle - 14 * release;

  const swing =
    slide * (1 - slide) * 12 -
    Math.sin((age - 76) * 0.32) *
      Math.exp(-Math.max(0, age - 76) * 0.14) *
      settle *
      (1 - release) *
      1.4;
  const left = across + swing;
  for (const side of [-2, 2]) {
    winchLine(
      pen,
      across + side,
      top,
      (across + left) / 2 + side,
      (top + hook) / 2,
      left + side,
      hook,
    );
  }
  for (const [level, center] of [
    [top, across],
    [hook, left],
  ]) {
    bearing(pen, center, level, 5.5);
  }
  const claw = casting("quayHook", (ink, dab, noise) => {
    dab("M-13 -56 Q50 -44 44 10 Q41 47 4 53 L-24 47 -37 8 Q-9 42 11 25 Q38 -4 -11 -24Z", "#383039");
    const pull = rake(ink, noise);
    pull(-8, -47, 30, -27, 15, "#96755a");
    pull(33, -24, 32, 19, 12, "#566461");
    pull(-18, 37, 21, 34, 9, "#ad7042");
    pull(-32, 12, -18, 34, 6, "#ebce97");
  });
  pen.drawImage(claw, left - 5, hook + 3, 10, 10);
  if (job?.state === "lifting" || job?.state === "loaded" || town.counterweight) {
    const carried = job?.state === "lifting",
      loaded = job?.state === "loaded";
    const center = carried ? left : loaded ? 988 : 946,
      base = carried ? hook + 36 : loaded ? 309 : 235;
    if (carried || loaded)
      for (const side of [-1, 1]) {
        winchLine(
          pen,
          center,
          hook + 8,
          center + side * 6.5,
          (hook + base - 6) / 2,
          center + side * 13,
          base - 14,
        );
      }
    pen.drawImage(ironBundle(), center - 17, base - 20, 34, 22);
    const fittingGovernor = job?.retrofit && !job.drum;
    if (fittingGovernor || town.governor === "installed") {
      const reach = fittingGovernor
        ? smoothUnit((town.travel - 1 + fraction - job.ready - 88) / 7)
        : 1;
      const edge = 932 + reach * 8;
      const seat = 228 - reach * 10 - 12 * reach * (1 - reach);
      strut(pen, 949, 223, edge, seat, 5);
      bearing(pen, 949, 223, 3);
      strut(pen, edge - 5, seat, edge + 5, seat, 4);
    }
    if ((fittingGovernor && job.state === "seated") || town.governor === "installed") {
      pen.save();
      pen.translate(940, 210);
      pen.scale(0.5, 0.5);
      castPart(
        pen,
        salvageParts.get("Governor"),
        town.governor === "installed" ? town.tick - town.governorTick + fraction : 0,
      );
      pen.restore();
    }
    const bolt = center - 4,
      level = base - 3;
    const beat = rivetingBeat(age);
    const seated = town.counterweight || beat >= 1 + 28 / 48 ? 2 : beat >= 28 / 48 ? 1 : 0;
    strut(pen, center - 11, base, bolt, level + 2, 5);
    pen.save();
    pen.translate(bolt, level + seated * 0.5);
    pen.scale(1, 0.84 - seated * 0.14);
    bearing(pen, 0, 0, 3.8);
    pen.restore();
  }
}
function ironBundle() {
  return casting("counterweight", (ink, _dab, noise) => {
    ink.scale(3.65, 5.6);
    const pull = rake(ink, noise);
    pull(-16, 2, 12, 2, 15, "#342931");
    pull(-12, -8, 16, -8, 3, "#a49479");
    for (const y of [-5, 0, 5]) {
      pull(-16, y, 12, y, 4.4, "#46525a");
      pull(10, y + 1, 16, y - 2, 4.8, "#403438");
      pull(10, y - 1, 16, y - 4, 1, "#97674a");
      pull(-15, y - 1, 5, y - 1.4, 2, "#819088");
      pull(-13, y - 1.9, -2, y - 2, 0.55, "#e2cf9e");
      pull(1, y, 9, y + 0.6, 1.8, "#343344");
      pull(-8, y + 1, -2, y, 1, "#805443");
    }
    for (const x of [-10, 6]) {
      pull(x, -6, x + 5, -9, 2.5, "#ca995a");
      pull(x, -7, x, 8, 4, "#57332a");
      pull(x - 0.5, -7, x - 0.3, 7, 2.4, "#ad693a");
      pull(x - 1, -6, x - 1, 2, 0.78, "#ffdd96");
      pull(x - 1, 4, x + 1, 4, 1, "#dead69");
    }
    pull(-16, 8, 12, 8, 2.5, "#744530");
    pull(-15, 7, 7, 7, 0.8, "#d4a566");
  });
}
function mereWorks(fraction, active) {
  const { path, disc, rod } = ironwork(pen);
  const clock = town.tick + fraction;
  let reach = 0,
    flow = 0,
    cargo = 0;
  if (active)
    for (const member of town.crew) {
      if (member.role > 1 || member.transfer || !member.road) continue;
      const gap = member.road.length - member.prior - (member.progress - member.prior) * fraction;
      if (member.role === 1 && member.direction === 1) {
        const age = member.hold ? 22 - member.hold + fraction : 0;
        const lift = Math.max(0, 1 - gap / 42) * Math.min(1, (22 - age) / 10);
        reach = Math.max(reach, lift);
        if (lift > 0) cargo = Math.max(cargo, 1 - smoothUnit((age - 7) / 6));
      }
      if (member.direction !== 1 || !member.hold || member.progress !== member.road.length)
        continue;
      const age = 22 - member.hold + fraction;
      const draw = smoothUnit((age - 1) / 4) * (1 - smoothUnit((age - 11) / 5));
      if (member.role === 0) flow = Math.max(flow, draw);
    }
  pen.save();
  pen.save();
  pen.translate(...mereStations[0]);
  for (const [left, level] of [
    [382, 826],
    [412, 808],
    [443, 833],
  ]) {
    const sway = Math.sin(clock * 0.51 + left) * 0.75 + Math.cos(clock * 0.23 + left);
    const peak = level - 7 + sway + flow * 2;
    disc(left, level - 3, 6, 6, "#ffad5557");
    path(
      `M${left - 2} ${level}Q${left - 3} ${level - 3} ${left + sway} ${peak - 2}Q${left + 4} ${level - 2} ${left + 1} ${level}Z`,
      "#fff3b6",
    );
  }
  if (flow) {
    pen.globalAlpha = flow;
    rod(523, 887, 523, 897, 2.3, "#bb7636");
    rod(522.5, 887, 522.5, 897, 0.85, "#ffd987");
    disc(523, 897, 4, 1, "#e8b46c");
    pen.globalAlpha = 1;
  }
  pen.restore();
  pen.translate(...mereStations[1]);
  const haul = smoothUnit(reach / 0.48),
    swing = smoothUnit((reach - 0.43) / 0.4);
  const across = 170 + swing * 41,
    level = 684 - 49 * haul + 11 * smoothUnit((reach - 0.81) / 0.19);
  pen.save();
  pen.beginPath();
  pen.rect(145, 577, 93, 81);
  pen.clip();
  for (const side of [-1, 1]) {
    const x = across + side * 4;
    winchLine(pen, x, 588, x, (588 + level - 25) / 2, x, level - 25);
    winchLine(pen, x, level - 26, across + side * 10, level - 16, across + side * 16, level - 7);
  }
  bearing(pen, across, 588, 9, haul * 6.2, 5);
  pen.translate(across, level);
  if (reach > 0 && cargo) {
    const scrap = casting("mere salvage", (ink, _dab, noise) => {
      const pull = rake(ink, noise);
      for (let i = 0; i < 9; i++) {
        const x = i * 6 - 24,
          y = -22 - noise() * 9;
        pull(x - 7, -8, x + 3, y, 13, "#322c36");
        pull(x - 8, -10, x + 2, y, 9, ["#705147", "#8c5940", "#4d6168"][i % 3]);
        pull(x - 4, y + 2, x + 6, y, 4, i % 2 ? "#bc8961" : "#9cb3b9");
      }
    });
    pen.save();
    pen.globalAlpha *= cargo;
    pen.drawImage(scrap, -32, -32, 64, 64);
    pen.restore();
  }
  const basket = casting("mere basket", (ink, _dab, noise) => {
    const pull = rake(ink, noise);
    for (let i = 0; i < 11; i++) {
      const x = i * 7 - 35;
      pull(x, -20, x * 0.8, 9, 10, "#342934");
      pull(x - 1, -19, x * 0.8 - 1, 6, 7, ["#765447", "#916044", "#654843", "#714737"][i % 4]);
      pull(x - 3, -18, x * 0.8 - 3, -5 + noise() * 10, 2, "#ac8665");
    }
    for (const y of [-16, 1]) {
      const w = y < 0 ? 40 : 34;
      pull(-w, y, w, y + 1, 6, "#302c35");
      pull(-w, y - 2, w - 2, y, 2.5, y < 0 ? "#bb9573" : "#687e89");
    }
    for (const x of [-30, 29]) {
      pull(x, -20, x * 0.8, 7, 6, "#383941");
      pull(x - 2, -20, x * 0.8 - 2, -7, 2, "#95a3a0");
    }
    pull(-37, -21, -9, -20, 3, "#dcc197");
    pull(-30, 6, 16, 7, 3, "#517285");
  });
  pen.drawImage(basket, -32, -32, 64, 64);
  pen.restore();
  if (haul > 0 && haul < 1) {
    pen.globalAlpha = Math.sin(haul * Math.PI) * 0.85;
    for (let drop = 0; drop < 6; drop++) {
      const phase = (clock * 0.31 + drop * 0.39) % 1;
      const base = level + 5 + phase * phase * 22;
      if (base < 660) disc(across - 13 + drop * 5, base, 0.8, 2, "#c4ecfa");
    }
    disc(170, 661, 13 + haul * 12, 2, "#aacbdb82");
  }
  pen.restore();
}
function rescueSled(front) {
  const sled = casting(front ? "sled rail" : "sled bed", (ink, dab, noise) => {
    const pull = rake(ink, noise);
    if (!front) {
      dab("M-53 1L-39 -9L55 -8L47 9L-53 10Z", "#453733");
      for (let i = 0; i < 6; i++) {
        const y = i * 3 - 8;
        pull(-43 - i * 2, y, 57 - i * 2, y + 1, 4, ["#875639", "#b58259", "#624638"][i % 3]);
      }
      pull(-46, -9, 54, -10, 4, "#624334");
      pull(-44, -11, 54, -12, 1.8, "#b2bbbe");
      return;
    }
    pull(-55, 15, 47, 15, 4, "#332c30");
    pull(42, 16, 60, 4, 5, "#52413a");
    pull(49, 13, 60, 3, 2, "#cdb7a0");
    for (const x of [-42, -22, 15, 39]) {
      pull(x, 15, x + 3, 0, 5, "#43312a");
      pull(x + 1, 12, x + 4, 1, 2, "#986745");
    }
    pull(-55, 7, 51, 7, 7, "#462e26");
    pull(-55, 5, 51, 5, 4, "#885238");
    pull(-55, 3, 51, 3, 2, "#c79d71");
    for (const x of [-45, -25, 18, 41]) {
      pull(x, 10, x + 1, 1, 4, "#3c3939");
      pull(x, 5, x + 1, 1, 2, "#b1aaa0");
    }
    pull(-53, 16, 43, 17, 2, "#a5b5bb");
  });
  if (!front) ellipse(-4, 18, 87, 9, "#2533496b");
  pen.drawImage(sled, -96, -96, 192, 192);
}
function winterWorks(fraction, active, region) {
  pen.save();
  if (region !== 3) pen.translate(0, ridgeRise);
  drawWinterWorks(fraction, active, region);
  pen.restore();
}
function drawWinterWorks(fraction, active, region) {
  if (region === 3) {
    pen.save();
    pen.translate(mereBerth, 0);
    mereWorks(fraction, active);
    pen.restore();
    return;
  }
  let reach = 0,
    heat = 0,
    loaded = false;
  if (active)
    for (const member of town.crew) {
      if (member.role > 1 || member.transfer) continue;
      const gap = member.road.length - member.prior - (member.progress - member.prior) * fraction;
      const amount = 1 - smoothUnit(gap / (member.direction === 1 ? 97 : 80));
      if (!member.role) heat = Math.max(heat, amount);
      else if (amount > reach) {
        reach = amount;
        loaded = member.direction === 1;
      }
    }
  if (heat)
    for (let index = 0; index < 25; index++) {
      const age = ((town.tick + fraction) * 0.034 + index / 25) % 1;
      pen.globalAlpha = heat * (1 - age) * 0.17;
      ellipse(
        485 - age * 57 + Math.sin(age * 7) * 6,
        637 - age * 86,
        5 + age * 26,
        4 + age * 10,
        "#eff3f7",
      );
    }
  pen.globalAlpha = 1;
  pen.save();
  pen.translate(165 + 48 * reach, 656 + 12.76 * reach);
  pen.transform(1, 0.266, 0, 1, 0, 0);
  ellipse(0, 1, 24, 3, "#191a29a1");
  pen.save();
  pen.transform(1, -0.266, 0, 1, 0, 0);
  for (const x of [-13, 13]) bearing(pen, x, x * 0.266 - 5, 6, reach * 8.28, 6);
  pen.restore();
  const hopper = casting("ridge hopper", (ink, dab, noise) => {
    const pull = rake(ink, noise);
    // The far lip catches the mine lamps. The near rim faces the snow.
    dab("M-58 -18L-38 -32L55 -31L45 12L32 20L-44 19Z", "#392f30");
    pull(-45, -32, 59, -32, 6, "#c49662");
    pull(-51, -17, -33, -31, 6, "#947658");
    for (let i = 0; i < 10; i++) {
      const x = i * 10 - 49;
      pull(x, -18, x * 0.84, 19, 12, ["#815039", "#604337", "#754731", "#946342"][i % 4]);
      pull(x - 4, -15, x * 0.84 - 4, 13, 2, "#c28a51");
    }
    for (let i = 0; i < 5; i++)
      pull(46 + i * 2, -17 - i * 3, 36 + i * 2, 18 - i * 2, 5, i % 2 ? "#624c42" : "#4b3836");
    pull(-54, 18, 52, 18, 10, "#302f37");
    pull(-56, 14, 50, 14, 4, "#8c7e6e");
    for (const x of [-44, -6, 36]) {
      pull(x, -21, x * 0.85, 18, 8, "#34353a");
      pull(x - 2, -20, x * 0.85 - 2, 10, 3, "#827e72");
      pull(x - 3, 8, x + 1, 8, 4, "#d7ac72");
    }
    pull(-59, -17, 51, -18, 9, "#454144");
    pull(-59, -21, 51, -22, 4, "#a1b2b2");
    pull(45, -20, 59, -33, 6, "#d1be96");
    pull(-49, -21, -22, -22, 3, "#f1e7c9");
  });
  pen.drawImage(hopper, -27, -41, 54, 54);
  if (loaded) {
    const ore = casting("ridge ore", (ink, _dab, noise) => {
      const pull = rake(ink, noise);
      for (let row = 0; row < 3; row++) {
        for (let i = -row - 1; i <= row + 1; i++) {
          const x = i * 13 + noise() * 5,
            y = row * 10 - 15 + noise() * 6;
          pull(x - 9, y + 5, x + 6, y - 3, 19, "#382c30");
          pull(
            x - 9,
            y + 3,
            x + 2,
            y - 6,
            10,
            ["#93503c", "#bd7041", "#764438"][(i + 4 + row) % 3],
          );
          pull(x - 6, y - 4, x + 3, y - 7, 4, "#e7a765");
        }
      }
    });
    pen.drawImage(ore, -26, -58, 52, 52);
  }
  pen.restore();
}
function pressAge(member, fraction) {
  return member?.role === 0 &&
    member.direction === 1 &&
    member.hold > 0 &&
    member.progress === member.road.length
    ? 22 - member.hold + fraction
    : -1;
}
function terraceSpring(clock) {
  pen.save();
  pen.translate(1842, 441);
  const age = springAge(town) + (clock - town.tick);
  const pressure = smoothUnit(age / 9);
  const fill = smoothUnit(age / springFillTicks);
  const spill = smoothUnit((age - springFillTicks) / 4);
  if (pressure) {
    pen.save();
    pen.globalAlpha = fill;
    ellipse(-6, -14, 36, 5.3, "#67998b82");
    for (let i = 0; i < 19; i++) {
      const x = -6 + 31 * Math.sin(i * 9.6);
      const y = -14 + 3.4 * Math.cos(i * 9.6) * Math.sin(i + clock * 0.44);
      ellipse(x, y, 1.8 + Math.cos(i), 0.48, i % 3 ? "#e5f5d8bb" : "#15434d99");
    }
    pen.globalAlpha = pressure;
    pen.beginPath();
    pen.moveTo(-26, -36);
    pen.quadraticCurveTo(-37, -33, -32, -14);
    pen.lineTo(-27, -14);
    pen.quadraticCurveTo(-33, -30, -26, -36);
    pen.fillStyle = "#92d4d3a8";
    pen.fill();
    ellipse(-30, -14, 7, 1.8, "#effff0ab");
    for (let i = 0; i < 13; i++) {
      const t = (clock * 0.19 + i * 0.382) % 1;
      ellipse(
        -30 + t * (i - 5) * 1.68,
        -14 - t * (1 - t) * (11 + i) + Math.sin(i) * 1.4,
        0.7,
        0.86,
        "#fcfff1c4",
      );
    }
    if (spill) {
      pen.globalAlpha = spill;
      ellipse(-28, 8, 15, 2.2, "#233c35ab");
      ellipse(6, 7, 7, 1.7, "#243930a1");
      for (const x of [-29, -26, -24, -23, 6, 7]) {
        const end = 7 + Math.sin(x) * 1.6;
        const drift = x < 0 ? -3 : 0.6;
        pen.beginPath();
        pen.moveTo(x - 1, -9);
        pen.quadraticCurveTo(x + drift, -7, x + drift, end);
        pen.strokeStyle = "#91c9c595";
        pen.lineWidth = 1.8;
        pen.stroke();
        const y = -7 + (end + 7) * ((clock * 0.21 + x + 30) % 1) ** 2;
        line(x + drift, y, x + drift, y + 2, "#ebfff1d9", 1.1);
        ellipse(x + drift, end, 2.6, 0.7, "#bde5d7b7");
      }
    }
    pen.restore();
  }
  pen.beginPath();
  pen.moveTo(-26, -36);
  pen.quadraticCurveTo(-32, -31, -31, -14);
  pen.strokeStyle = "#c2e6dfad";
  pen.lineWidth = 1.6;
  pen.stroke();
  for (let drop = 0; drop < 5; drop++) {
    const phase = (clock * 0.26 + drop * 0.2) % 1;
    ellipse(
      -26 - 12 * phase + 7 * phase * phase,
      -36 + 10 * phase + 12 * phase * phase,
      0.65,
      1.4,
      "#fffae1ca",
    );
  }
  for (const offset of [0, 0.5]) {
    const age = (clock / 8 + offset) % 1;
    pen.globalAlpha = 0.72 * (1 - age);
    pen.beginPath();
    pen.ellipse(-31, -14, 2 + age * 9, 0.6 + age * 2.5, 0, 0, Math.PI * 2);
    pen.lineWidth = 0.95;
    pen.stroke();
  }
  pen.restore();
}
function calderDrive(fraction, active, age) {
  const pressure = smoothUnit(age / 10) * (1 - smoothUnit((age - 13) / 7));
  const turn = Math.PI * 2 * Math.max(0, Math.min(1, age / 13));
  const lift = 8 * (1 - Math.cos(turn));
  strut(pen, 156, 689, 156, 709 + lift, 10);
  strut(pen, 140, 703 + lift, 172, 703 + lift, 9);
  const gauge = casting("pressure dial", (ink, _dab, noise) => {
    const pull = rake(ink, noise);
    for (let i = 0; i < 42; i++) {
      ink.rotate(Math.PI / 21);
      pull(-12, -49, 13, -50, 17, ["#584039", "#aa7146", "#78827b"][i % 3]);
      pull(-9, -41, 12, -42, 7, "#332928");
    }
    for (let y = -37; y < 39; y += 3) {
      const w = Math.sqrt(1600 - y * y);
      pull(-w - 3, y, w + 3, y - 1, 7, y < 12 ? "#d4bd90" : "#b69c73");
    }
    for (let i = 0; i < 11; i++) {
      ink.save();
      ink.rotate(-1.65 + i * 0.34);
      pull(0, -35, 0, i % 2 ? -29 : -24, 5, i > 7 ? "#9a3d26" : "#533930");
      ink.restore();
    }
    pull(-28, -15, -9, -30, 6, "#fff4cd99");
  });
  pen.drawImage(gauge, 175, 664, 28, 28);
  const angle = pressure * 3.6 - 3.3;
  strut(pen, 189, 678, 189 + 8 * Math.cos(angle), 678 + 8 * Math.sin(angle), 2.5);
  bearing(pen, 189, 678, 2.5);
  let opening = 0;
  if (active)
    for (const member of town.crew) {
      if (
        member.role !== 1 ||
        !member.hold ||
        member.direction !== 1 ||
        member.progress !== member.road.length
      )
        continue;
      const sorting = 22 - member.hold + fraction;
      opening = Math.max(
        opening,
        smoothUnit((sorting - 2) / 4) * (1 - smoothUnit((sorting - 10) / 4)),
      );
      dropOre(sorting);
    }
  for (let slat = 0; slat < 3; slat++) {
    const level = 830 - slat * 5 - opening * 14;
    strut(pen, 826, level, 888, level - 10, 7, "oak");
  }
}
function dropOre(sorting) {
  for (let chip = 0; chip < 22; chip++) {
    const fall = (sorting - 5 - chip * 0.36) / 4;
    if (fall < 0 || fall > 1) continue;
    const left = 851 + Math.sin(chip * 4.6) * 16 - 8 * fall;
    const base = 830 + 27 * fall * fall - (left - 851) * 0.16;
    ellipse(left, base, 3, 2, "#48312a");
    line(left - 2, base - 1, left + 1, base - 2, "#ce8856", 1.4);
  }
}
function pitHoist(region, stroke) {
  pen.save();
  if (region === 4) pen.translate(-461, 30);
  facePit(pen, region);
  const travel = 37 * stroke,
    lip = 813 - travel;
  strut(pen, 827, 817, 853, 744, 3);
  strut(pen, 855, 744, 912, 738, 3);
  strut(pen, 920, 746, 920, lip - 12, 3);
  for (const x of [903, 935]) strut(pen, 920, lip - 14, x, lip + 2, 2.5);
  bearing(pen, 827, 817, 24, -travel / 20, 9);
  bearing(pen, 912, 747, 9, -travel / 8, 6);
  const skip = casting("ore skip", (ink, _dab, noise) => {
    const pull = rake(ink, noise);
    for (let i = 0; i < 16; i++) {
      const x = i * 6 - 45;
      pull(x, -10, x * 0.74, 38 + noise() * 4, 11, "#35292a");
      pull(x, -9, x * 0.72, 33, 8, ["#79513a", "#654131", "#8c6643", "#514041"][i % 4]);
    }
    for (let i = 0; i < 26; i++) {
      const x = noise() * 78 - 39,
        y = -10 - noise() * (23 - Math.abs(x) * 0.5);
      pull(x - 8, y + 6, x + 4, y - 3, 11, ["#47363b", "#87523b", "#b47856", "#685751"][i % 4]);
    }
    for (const [y, w] of [
      [-9, 53],
      [4, 47],
      [29, 39],
    ]) {
      pull(-w, y, w, y - 2, 10, "#362d31");
      pull(-w, y - 4, w - 1, y - 6, 5, "#857565");
      pull(-w + 2, y - 6, 5, y - 8, 3, "#d1a36d");
    }
    for (const x of [-32, 29]) pull(x, -12, x * 0.75, 36, 6, "#463638");
  });
  pen.drawImage(skip, 920 - 26, lip - 21, 52, 52);
  pen.restore();
}
function oilWorks(fraction, active, region) {
  if (region === 0 || region === 4) pitHoist(region, active ? pitStroke(town.crew, fraction) : 0);
  const operator = active && town.crew.find((member) => pressAge(member, fraction) >= 0);
  const age = operator ? pressAge(operator, fraction) : -1;
  const turn = Math.max(0, Math.min(1, age / 13)) * Math.PI * 2;
  const push = smoothUnit(age / 12) * (1 - smoothUnit((age - 14) / 8));
  const axle = 226.45,
    level = 711;
  ellipse(225, 750, 17, 3, "#1d232695");
  strut(pen, 205, 750, 225, 729, 8, "oak");
  strut(pen, 225, 751, 225, 703, 12, "oak");
  for (const height of [706, 720, 744]) strut(pen, 218, height, 232, height - 1, 5);
  if (region === 2) calderDrive(fraction, active, age);
  else {
    const platen = 719 + 12 * push;
    strut(pen, 156, 677, 156, platen, 10);
    for (let y = 679 + 12 * push; y < platen - 2; y += 4)
      strut(pen, 151, y + 2, 161, y - 1, 2.5, "oak");
    strut(pen, 133, platen, 180, platen, 10, "oak");
    strut(pen, 133, platen + 4, 180, platen + 4, 3);
    strut(pen, 128, 702, 185, 702, 9, "oak");
    for (const x of [136, 176]) strut(pen, x, 696, x, 708, 5);
  }
  for (const side of [-1, 1]) strut(pen, 156, 687 + side * 12, axle, level + side * 6, 2.6);
  bearing(pen, 156, 687, 14, -turn / 2, 6);
  bearing(pen, axle, level, 8, -turn, 5);
  bearing(pen, axle - 5.04 * Math.cos(turn), level + 5.04 * Math.sin(turn), 2.5);
  strut(pen, 183, 741, 221, 736, 7, "oak");
  if (age > 6 && age < 16) {
    line(219, 735, 219, 742, "#f6be4c", 1.8);
    ellipse(219, 743, 4, 1.4, "#e69823");
  }
  if (age < 17.32) {
    const pot = casting("oil firkin", (ink, _dab, noise) => {
      const pull = rake(ink, noise);
      for (let x = -37; x <= 37; x += 7)
        pull(x, -30, x * 0.8, 32, 14, x < 0 ? "#9e6239" : "#54352a");
      for (const y of [-25, -12, 22]) {
        pull(-41, y, 42, y - 2, 11, "#423732");
        pull(-39, y - 4, 19, y - 5, 5, "#cf9b57");
      }
    });
    pen.drawImage(pot, 207, 731, 24, 24);
  }
}
function soundTide(fraction) {
  const remaining = town.open ? Math.min(town.duration, town.open + 1 - fraction) : 0;
  const turn = remaining ? (-Math.PI * 2 * remaining) / town.duration : 0;
  const strike =
    remaining > 0 && remaining < 90
      ? (90 - remaining) % 30
      : town.tick - 1 + fraction - town.floodTick;
  pen.save();
  pen.translate(749, 126);
  if (remaining > 0) {
    pen.beginPath();
    pen.arc(0, 0, 18, -Math.PI / 2, -Math.PI / 2 + turn, true);
    pen.lineWidth = 2.8;
    pen.strokeStyle = remaining > 90 ? "#79d6c5" : "#ffa573";
    pen.stroke();
  }
  pen.save();
  pen.rotate(turn);
  const hand = casting("tideHand", (ink, _dab, noise) => {
    const pull = rake(ink, noise);
    pull(0, 33, 0, -56, 13, "#663d2a");
    pull(-2, 29, -2, -53, 7, "#ebae5b");
    pull(0, -57, 0, -23, 18, "#d69d51");
    pull(-5, -37, 0, -58, 8, "#fff2be");
  });
  pen.drawImage(hand, -24, -24, 48, 48);
  bearing(pen, 0, 0, 4);
  pen.restore();
  pen.translate(0, -64);
  const ringing = strike >= 0 && strike < 30;
  if (ringing)
    pen.rotate(
      0.81 *
        Math.sin(strike * 0.62) *
        Math.exp(-strike * 0.1) *
        (1 - smoothUnit((strike - 20) / 10)),
    );
  pen.save();
  if (ringing) pen.rotate(-0.45 * Math.sin(strike * 0.62 - 0.4) * Math.exp(-strike * 0.14));
  strut(pen, 0, 6, 0, 18, 2);
  bearing(pen, 0, 18, 2.5);
  pen.restore();
  const bell = casting("tideBell", (ink, dab, noise) => {
    const pull = rake(ink, noise);
    dab(
      "M-55 29 Q-37 18 -34 -7 Q-31 -36 -5 -36 Q29 -38 34 -7 Q38 18 55 29 L37 35 -36 36Z",
      "#573637",
    );
    // Follow the flare down from the crown. Verdigris collects above the lip.
    for (const [x, colour] of [
      [23, "#75442f"],
      [9, "#9a562e"],
      [-4, "#b67839"],
      [-23, "#a36b3a"],
      [-15, "#dba453"],
    ]) {
      pull(x * 0.6, -31, x, -6, 20, colour);
      pull(x, -12, x * 1.55, 29, 21, colour);
    }
    pull(-20, -24, -8, -32, 7, "#f7cd7d");
    pull(-17, -19, -19, 4, 9, "#ffe293");
    pull(-24, 1, -32, 20, 5, "#eab358");
    pull(27, -8, 35, 16, 9, "#514346");
    pull(-39, 15, 28, 14, 6, "#603f30");
    pull(1, 11, 36, 12, 5, "#507268");
    pull(-39, 17, -9, 18, 4, "#eeb963");
    pull(-56, 30, 56, 29, 12, "#67382b");
    pull(-57, 26, 46, 25, 8, "#b98043");
    pull(-52, 25, -6, 24, 5, "#ffe199");
    pull(14, 24, 46, 25, 4, "#82805d");
    pull(-33, 31, 20, 32, 3, "#ca9151");
  });
  pen.drawImage(bell, -15, -7, 30, 30);
  pen.restore();
}
function gangwayExtension(travel) {
  return smoothUnit((Math.abs(travel - journeyTicks / 2) - journeyTicks / 2 + 16) / 16);
}
const gangwayPlates = [];
function gangway(travel) {
  const reach = gangwayExtension(travel);
  if (reach !== 0 && reach !== 1) {
    drawGangway(reach, pen);
    return;
  }
  if (!gangwayPlates[reach]) {
    const board = new OffscreenCanvas(280, 272),
      brush = board.getContext("2d");
    brush.scale(2, 2);
    brush.translate(62 - 827, 38 - 447);
    drawGangway(reach, brush);
    gangwayPlates[reach] = board.transferToImageBitmap();
  }
  pen.drawImage(gangwayPlates[reach], 765, 409, 140, 136);
}
function drawGangway(reach, pen) {
  pen.save();
  pen.translate(827, 447);
  if (reach) {
    pen.save();
    pen.globalAlpha = reach;
    const shade = casting("gangwayShade", (ink, dab, noise) => {
      const pull = rake(ink, noise);
      pull(-61, 0, 64, 1, 19, "#22243744");
      pull(-52, 0, 30, -1, 7, "#211e2b85");
    });
    pen.drawImage(shade, -19, 65, 89, 28);
    pen.restore();
    pen.save();
    pen.beginPath();
    pen.rect(-65, -4, 133, 94);
    pen.clip();
    for (let section = 2; section >= 0; section--) {
      const depth = 26 * (section + 1) * reach,
        level = depth - 26;
      const left = -46 + level * 0.61 + section * 3,
        right = 17 + level * 0.25 - section * 2;
      for (let plank = 0; plank < 4; plank++) {
        const rise = plank * 6.5,
          top = level + rise,
          near = left + 0.61 * rise,
          far = right + 0.25 * rise;
        gangwayBoard(pen, near, far, top, 6.5, section * 4 + plank);
      }
      for (const [start, rate] of [
        [left, 0.61],
        [right, 0.25],
      ]) {
        const end = start + rate * 26;
        strut(pen, start, level - 3, end, depth + 1, 6);
        bearing(pen, end, depth - 1, 3.7);
      }
    }
    pen.restore();
    for (const [start, rate] of [
      [-46, 0.61],
      [17, 0.25],
    ]) {
      let last = start,
        high = -25;
      for (let post = 1; post <= 3; post++) {
        const depth = post * 26 * reach,
          end = start + rate * depth + (start < 0 ? 3 : -2) * (post - 1) * reach,
          top = depth - 25 + post * 2;
        strut(pen, end, top, end, depth, 4);
        strut(pen, last, high, end, top, 3.8, "oak");
        bearing(pen, end, top, 3);
        last = end;
        high = top;
      }
    }
  }
  for (let plank = 0; plank < 5; plank++) {
    const top = -20 + plank * 5;
    gangwayBoard(pen, -45 + top * 0.5, 17 + top * 0.55, top - 1, 5, 12 + plank);
  }
  for (const post of [-46, 17]) {
    strut(pen, post, -27, post, 2, 7);
    bearing(pen, post, -27, 4);
    bearing(pen, post, 0, 6);
  }
  pen.restore();
}
let steamArt;
function steamBrush() {
  const sheet = new OffscreenCanvas(128, 112),
    brush = sheet.getContext("2d");
  for (let knot = 0; knot < 43; knot++) {
    const across = 65 + 32 * Math.sin(knot * 37),
      top = 56 + 22 * Math.cos(knot * 65),
      radius = 13 + ((knot * 11) % 18);
    const light = brush.createRadialGradient(across, top, 0, across, top, radius);
    light.addColorStop(0, knot % 4 ? "#fef4df64" : "#a2bbca45");
    light.addColorStop(1, "#e9f1ec00");
    brush.fillStyle = light;
    brush.fillRect(across - radius, top - radius, radius * 2, radius * 2);
  }
  return sheet.transferToImageBitmap();
}
const crawlers = [223, 442, 661];
let undercarriage;
function paintUndercarriage() {
  const sheet = new OffscreenCanvas(1040, 180);
  const ink = sheet.getContext("2d");
  ink.translate(0, -360);
  function shade(left, base, width, height, color, tilt = 0) {
    ink.save();
    ink.translate(left, base);
    ink.rotate(tilt);
    ink.scale(width, height);
    const wash = ink.createRadialGradient(0, 0, 0, 0, 0, 1);
    wash.addColorStop(0, color);
    wash.addColorStop(0.59, color);
    wash.addColorStop(1, "#10152200");
    ink.fillStyle = wash;
    ink.fillRect(-1, -1, 2, 2);
    ink.restore();
  }
  shade(458, 461, 448, 64, "#17182874");
  shade(798, 448, 213, 47, "#10192877", -0.41);
  for (const center of crawlers) {
    shade(center, 498, 157, 22, "#16121f8a");
    shade(center, 505, 107, 6, "#100f17dc");
    for (const offset of [-67, 0, 67]) shade(center + offset, 506, 37, 3, "#100e16bb");
  }
  for (let index = 0; index < 3; index++) {
    const across = 797 + 69 * index,
      base = 478 - 32 * index;
    shade(across, base, 75, 13, "#100e16a1", -0.38);
    shade(across, base, 32, 5, "#100e16d9");
  }
  return sheet.transferToImageBitmap();
}

function trackWake(odometer, speed, miles) {
  if (!speed) return;
  steamArt ??= steamBrush();
  pen.save();
  for (const center of crawlers) {
    const heel = center - 67;
    const distance = odometer + heel;
    const interval = 31;
    const last = Math.floor(distance / interval);
    const exposure = center === crawlers[0] ? 1 : 0.42;
    for (let mark = last; mark >= last - 5; mark--) {
      const patch = mark * interval + 11 + 10 * Math.sin(mark * 13);
      const travel = distance - patch;
      if (travel <= 0 || travel >= interval * 5) continue;
      // Each cloud keeps the material at its point of contact, even after
      // the next bogie has moved on to a different surface.
      const ground = miles + heel - travel;
      const snow = terrainIndex(Number(groundMix(ground) > 0.5)) === 1;
      const age = travel / (interval * 5);
      const scatter = Math.sin(mark * 71);
      const width = 46 + 76 * age + 13 * scatter;
      const left = heel - travel;
      const lift = (20 + 8 * scatter) * age;
      const grit = exposure * (0.74 + 0.26 * Math.sin(mark * 5));
      pen.globalAlpha =
        speed * grit * (snow ? 0.43 : 0.31) * smoothUnit(age * 7) * (1 - smoothUnit(age));
      pen.drawImage(steamArt, left - width * 0.5, 502 - lift - width * 0.14, width, width * 0.29);
      if (travel > 56) continue;
      for (let grain = 0; grain < 5; grain++) {
        const seed = mark * 13 + grain * 7;
        const progress = Math.min(1, travel / (35 + 17 * Math.cos(seed)));
        const across = left - progress * (12 + 11 * Math.sin(seed));
        const base = 506 + Math.sin(seed * 4) * 2;
        const height = ((snow ? 14 : 9) + 5 * Math.sin(seed * 3)) * 4 * progress * (1 - progress);
        pen.globalAlpha = speed * grit * smoothUnit(progress * 9) * (1 - progress);
        line(
          across,
          base - height,
          across + 2,
          base - height + progress - 0.5,
          snow ? (grain % 2 ? "#a9c8d4" : "#e9f3f7") : grain % 2 ? "#85644b" : "#e1c19a",
          1.3,
        );
      }
    }
  }
  pen.restore();
}

function roadProgress(world, fraction) {
  if (world.phase !== "travel") return 0;
  if (world.hunt) return (world.travel + fraction) / 200;
  const time = (world.travel + fraction) / journeyTicks;
  // The detour already left the previous quay. Resume in open country.
  return world.lastBasin?.at === world.tick - world.travel ? (1 + time) / 2 : time;
}
function roadView(fraction) {
  const rolling = town.phase === "travel",
    time = roadProgress(town, fraction);
  const { miles, odometer, speed, pitch, heave } = roadMotion(time, town.journeys);
  const suspension = heave - 460 * pitch;
  const { focus, zoom, offset, west, east } = countryCamera(miles);
  const approach =
    rolling && town.hunt
      ? town.hunt.basin
        ? 1 - smoothUnit(time * 5)
        : regionIndex(town, 1) === 5
          ? smoothUnit((time - 0.8) * 5)
          : 0
      : 0;
  const cityZoom = zoom * (1 - approach) + 0.36 * approach;
  const paths = miles < roadLength / 2 ? trails(town) : regionTrails(regionIndex(town, 1));
  const berth =
    (paths === lakeTrails
      ? mereBerth
      : paths === hillTrails
        ? stepsBerth[0]
        : paths === slagTrails
          ? calderBerth
          : 0) *
    (1 - focus);
  const rise =
    (paths === hillTrails
      ? stepsBerth[1]
      : paths === ridgeTrails || paths === eastRidge || paths === winterTrails
        ? ridgeRise
        : 0) *
    (1 - focus);
  const top = 539 * (1 - 1 / zoom);
  const projectRoad = (across, level) => [
    960 + (across + berth + offset - 960) * zoom,
    540 + (level + rise + top - 540 + suspension + pitch * across) * zoom,
  ];
  const project = (across, level) => {
    const [x, y] = projectRoad(across, level);
    if (!approach) return [x, y];
    return [
      x * (1 - approach) + (valleyCamps[0][0] + (across - 847) * 0.36) * approach,
      y * (1 - approach) + (valleyCamps[0][1] + (level - 526) * 0.36) * approach,
    ];
  };
  pen.resetTransform();
  pen.scale(canvas.width / 1920, canvas.width / 1920);
  pen.save();
  pen.translate(960, 540);
  pen.scale(zoom, zoom);
  pen.translate(offset - miles - 960, top - 540);
  if (!rolling) {
    pen.save();
    pen.resetTransform();
    pen.drawImage(background[terrainIndex(0)], 0, 0, canvas.width, canvas.height);
    pen.restore();
    drawShelfBreak(town, fraction);
    if (terrainIndex(0) === 0) crossing(town.tick + fraction);
    if (terrainIndex(0) === 0 || town.ferry) lighter(town.tick + fraction, false);
  }
  if (!rolling && town.journeys % 2) winterWorks(fraction, true, regionIndex(town));
  if (!rolling && town.journeys % 2 === 0) oilWorks(fraction, true, regionIndex(town));
  if (rolling) passCountry(miles, west, east, fraction);
  if (approach) {
    const scale = canvas.width / 1920;
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    pen.globalAlpha = smoothUnit((approach - 0.2) / 0.37);
    const [x, y] = project(847, 526);
    pen.save();
    pen.translate(x, y);
    pen.scale(cityZoom / 0.36, cityZoom / 0.36);
    pen.drawImage(get("basinGround"), -valleyCamps[0][0], -valleyCamps[0][1], 1920, 1080);
    pen.restore();
    pen.globalAlpha = 1;
    pen.translate(x, y);
    pen.scale(cityZoom, cityZoom);
    pen.translate(-847, -526);
  } else pen.translate(miles + berth, rise);
  undercarriage ??= paintUndercarriage();
  pen.drawImage(undercarriage, 0, 360);
  pen.save();
  pen.transform(1, pitch, 0, 1, 0, suspension);
  if (approach) {
    pen.imageSmoothingQuality = "high";
    pen.drawImage(cityArt, 0, 0, 1040, 560);
  } else if (speed && focus === 1) pen.drawImage(cityLayers[1], 0, 0, 1040, 560);
  else if (focus === 0 || focus === 1) {
    const transform = pen.getTransform();
    pen.save();
    pen.resetTransform();
    pen.drawImage(cityLayers[focus], Math.round(transform.e), Math.round(transform.f));
    pen.restore();
  } else pen.drawImage(cityArt, 0, 0, 1040, 560);
  soundTide(fraction);
  quayLift(fraction);
  gangway(time * journeyTicks);
  const rotation = odometer / 108;
  bearing(pen, 738, 348, 32, rotation, 10);
  const wrist = 738 + 15 * Math.cos(rotation),
    drop = 15 * Math.sin(rotation),
    slide = wrist - Math.sqrt(40 * 40 - drop * drop);
  strut(pen, 682, 348, slide, 348, 6);
  strut(pen, slide, 348, wrist, 348 + drop, 6);
  bearing(pen, slide, 348, 4.4);
  bearing(pen, wrist, 348 + drop, 4.4, rotation);
  {
    for (let index = 0; index < 3; index++) {
      pen.save();
      pen.translate(797 + index * 69, 448 - index * 32);
      if (!index) {
        pen.beginPath();
        pen.moveTo(-26, 26);
        pen.lineTo(-26, -36);
        pen.lineTo(26, 16);
        pen.lineTo(26, 26);
        pen.clip();
      }
      bearing(pen, 0, 0, 24, odometer / 30, 11);
      pen.restore();
    }
    pen.save();
    pen.beginPath();
    pen.rect(0, 0, 1040, 560);
    pen.moveTo(272, 410);
    pen.bezierCurveTo(285, 480, 580, 480, 592, 410);
    pen.closePath();
    pen.clip("evenodd");
    for (const center of crawlers) {
      const revolution = odometer / 35 + center * 0.016;
      for (const wheel of [center - 67, center, center + 67]) {
        pen.save();
        pen.translate(wheel, 467.5);
        bearing(pen, 0, 0, 31, revolution, 8);
        pen.restore();
      }
      const wrist = center + 13 * Math.cos(revolution),
        piston = 467.5 + 13 * Math.sin(revolution);
      strut(pen, wrist - 67, piston, wrist + 67, piston, 6);
      for (const axle of [wrist - 67, wrist, wrist + 67])
        bearing(pen, axle, piston, 4.7, revolution);
      pen.save();
      pen.transform(1, -pitch, 0, 1, 0, -suspension);
      for (let index = 0; index < 52; index++) {
        const along = ((index * treadLength) / 52 + odometer) % treadLength;
        const [across, base, angle] = treadPose(along);
        if (base < -7) continue;
        pen.save();
        pen.globalAlpha = smoothUnit((base + 7) / 13);
        pen.translate(center + across, 467.5 + base);
        pen.rotate(angle);
        treadShoe(pen, index);
        pen.restore();
      }
      pen.restore();
    }
    pen.restore();
    pen.restore();
    trackWake(odometer, speed, miles);
    if (rolling)
      for (const [across, level] of [
        [645, 184],
        [673, 155],
        [708, 180],
      ])
        for (let index = 0; index < 12; index++) {
          const phase = odometer / (108 * Math.PI) + across * 0.07;
          const age = (phase / 2 + Math.floor(index / 6) * 0.5 + (index % 6) * 0.026) % 1;
          const left = across - age * age * 161 + age * 8 * Math.sin(index * 4 + age * 5),
            top =
              level +
              suspension +
              pitch * across -
              age * 110 +
              age * 10 * Math.cos(index * 7 + age * 3);
          const width = 16 + age * 103;
          pen.globalAlpha = 0.44 * speed * (1 - age) * smoothUnit(age * 16);
          steamArt ??= steamBrush();
          pen.drawImage(steamArt, left - width * 0.5, top - width * 0.4375, width, width * 0.875);
        }
    pen.globalAlpha = 1;
  }
  pen.restore();
  return { project, zoom: cityZoom, pitch, berth, rise };
}
