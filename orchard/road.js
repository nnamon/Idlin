function lynxLeap(pose, beat) {
  if (pose === 1) return smoothUnit((beat - 6) / 2.8) - smoothUnit((beat - 9) / 2.5);
  if (pose === 4) return smoothUnit(beat / 7) - smoothUnit((beat - 7) / 6);
  return 0;
}
function smoothUnit(value) {
  const part = Math.min(1, Math.max(0, value));
  return part * part * (3 - 2 * part);
}
function roadbed(west, east, miles) {
  for (const center of [1920, 3920])
    if (west < center + 280 && east > center - 280) {
      pen.save();
      pen.globalAlpha = smoothUnit((center === 1920 ? miles : 3920 - miles) / 120);
      pen.drawImage(toll, 0, 0, 560, 524, center - 280, 0, 560, 524);
      pen.restore();
    }
  if (east > 1920 && west < 3920) pen.drawImage(viaduct, 1920, 360, 2000, 720);
  if (miles > 0 && west < 1920) {
    const nose = Math.min(
      1920,
      790 + Math.max(0, miles - 19) + 931 * smoothUnit((miles - 19) / 241),
    );
    approach(790, nose, west, east);
  }
  if (east > 3920 && miles < 3920) {
    const reach = smoothUnit((3920 - miles) / 210);
    approach(3920, 3920 + Math.max(0, Math.min(1008, miles + 1510 - 3920)) * reach, west, east);
  }
  for (const center of [1920, 3920])
    if (west < center + 280 && east > center - 280) {
      pen.save();
      pen.globalAlpha = smoothUnit((center === 1920 ? miles : 3920 - miles) / 120);
      pen.drawImage(toll, 0, 520, 560, 560, center - 280, 520, 560, 560);
      pen.restore();
    }
}
function approach(left, right, west, east) {
  const span = right - left;
  if (span <= 0 || west > right + 36 || east < left - 8) return;
  pen.save();
  pen.beginPath();
  pen.rect(left, 362, span, 208);
  pen.clip();
  for (const pier of [870, 978, 1391, 1680, 4210, 4520, 4830]) {
    if (pier < left - 60 || pier > right + 60 || pier < west - 86 || pier > east + 86) continue;
    for (const side of [-1, 1]) {
      line(pier, 549, pier + side * 73, 512, "#342829", 10);
      line(pier, 548, pier + side * 73, 511, "#976b45", 5);
    }
    ellipse(pier, 559, 45, 7, "#26342477");
    for (const [width, tone] of [
      [47, "#423a32"],
      [40, "#92785a"],
      [33, "#705c49"],
    ])
      line(pier, 519, pier, 558, tone, width);
    for (const level of [537, 547, 556]) line(pier - 19, level, pier + 19, level, "#43342c", 1.5);
    line(pier - 35, 561, pier + 35, 561, "#3e312a", 9);
    line(pier - 35, 559, pier + 35, 559, "#baa47a", 2);
  }
  const across = Math.floor(left / 1300) * 1300;
  for (let start = across; start < right; start += 1300)
    pen.drawImage(viaduct, 0, 0, 1950, 239, start, 360, 1300, 159.33);
  for (const start of [left, right]) {
    if (start < west - 50 || start > east + 50) continue;
    const inside = start === left ? 1 : -1;
    line(start, 392, start + inside * 4, 552, "#4a372a", 9);
    line(start, 393, start + inside * 4, 551, "#cf9a55", 2);
    line(start + inside * 4, 552, start + inside * 42, 517, "#563b2c", 7);
    line(start + inside * 4, 550, start + inside * 42, 515, "#c09055", 2);
  }
  for (let beam = Math.floor(left / 80) * 80; beam < right; beam += 80) {
    if (beam + 90 < west || beam > east + 10) continue;
    for (const [tone, wide] of [
      ["#30292a", 9],
      ["#87533a", 5],
      ["#c5985e", 1.6],
    ]) {
      line(beam, 515, beam + 40, 552, tone, wide);
      line(beam + 40, 552, beam + 80, 515, tone, wide);
      line(beam, 552, beam + 80, 552, tone, wide);
    }
    ellipse(beam + 40, 552, 5, 5, "#3d2d27");
    ellipse(beam + 40, 551, 3, 3, "#b99151");
  }
  pen.restore();
  if (left === 790 && west < left + 106) {
    const extension = smoothUnit(span / 67),
      center = left + 30,
      foot = 457 + 106 * extension;
    ellipse(center, 565, 42 * extension, 6 * extension, "#1e252953");
    for (const side of [-1, 1]) {
      const start = center + side * 23,
        end = center + side * 13;
      line(start, 453, end, foot, "#28232a", 11);
      line(start, 451, end, foot, "#795139", 7);
      line(start - 2, 451, end - 2, foot, "#ca985d", 1.5);
    }
    line(left, foot, left + 60, foot, "#28232a", 9);
    line(left, foot - 3, left + 60, foot - 3, "#c68c54", 2);
  }
}
function passCountry(miles, west, east) {
  const scale = canvas.width / (east - west);
  const left = Math.max(0, Math.floor((1440 - west) * scale) - 2),
    right = Math.min(canvas.width, Math.ceil((4400 - west) * scale) + 2);
  if (right > left) {
    pen.save();
    pen.resetTransform();
    if (left || right < canvas.width) {
      pen.beginPath();
      pen.rect(left, 0, right - left, canvas.height);
      pen.clip();
    }
    pen.drawImage(passLayer, 26 + miles * 0.16, 0, 1920, 1080, 0, 0, canvas.width, canvas.height);
    pen.restore();
  }
  for (const start of [0, 3920])
    if (west < start + 1920 && east > start) {
      const winter = (town.journeys + Number(start > 0)) % 2;
      const distance = start ? 3920 - miles : miles;
      const margin = start ? 0 : 1440;
      pen.save();
      pen.translate(start, 0);
      const terrain = terrainIndex(Number(start > 0));
      const bank = background[terrain],
        width = bank.width * 0.75;
      pen.drawImage(
        bank,
        start ? bank.width - width : 0,
        0,
        width,
        bank.height,
        start ? 480 : 0,
        0,
        1440,
        1080,
      );
      const edge = banks[terrain][Number(start > 0)];
      pen.drawImage(edge, margin, 0, 480, 1080);
      if (distance < 148) {
        pen.globalAlpha = 1 - smoothUnit(distance / 148);
        pen.drawImage(bank, start ? 0 : width, 0, edge.width, bank.height, margin, 0, 480, 1080);
        pen.globalAlpha = 1;
      }
      if (east > start + 1200 && west < start + 1920) {
        const packs = start ? town.ahead : town.packs;
        const paths = regionTrails(terrain);
        const clock = town.tick + elapsed / 100;
        bankWeather(terrain, clock, packs);
        if (winter) snowMill(packs[1], clock, true, terrain);
        else gateWater(packs[1], clock);
        for (const index of [0, 2])
          clearing(packs[index], index, ...paths[index].points.at(-1), clock, winter);
      }
      pen.restore();
    }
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
  const { path, rod, disc, wash } = ironwork(pen);
  const bronze = wash(-8, -12, 7, 18, "#deb479", "#a96436", "#674039", "#281e28");
  const frame = wash(0, -3, 0, 19, "#a1b9ab", "#385356", "#1b2d34");
  disc(6, 17, 28, 4, "#22182791");
  path("M-17 14L-7 8H23L17 16H-17Z", "#201924");
  path("M-17 14L-9 9H24L16 14Z", bronze);
  path("M-13 11L-11 -4L-6 -6H9L13 -3L17 12Z", frame);
  path("M-12 4L-9 -5H10L15 4", "#c6ad82", 1.3);
  rod(4, 11, 27, -2, 5, "#2c2527");
  rod(4, 10, 27, -3, 2, bronze);
  if (fitted) {
    // The short arm feeds the line over the edge of the quay.
    const slack = 1 - lift;
    path("M4 -7Q17 -13 28 -8", "#2a2027", 3);
    path("M4 -8Q17 -14 28 -9", "#cfac7e", 1);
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
        const cable = `M33 -3Q${(x + 33) / 2 - 11 * reach * slack} ${(y - 3) / 2 + 8 * slack * reach} ${x} ${y}`;
        path(cable, "#1b2028", 2.5);
        path(cable, "#b69362", 0.9);
        disc(x, y, 3.3, 3.3, "#473330");
        disc(x - 0.7, y - 0.8, 2, 1.9, "#cd9c5d");
      }
    }
  }
  disc(28, -3, 6.8, 6.8, "#211f26");
  disc(28, -3, 5.5, 5.5, bronze);
  for (let spoke = 0; spoke < 3; spoke++) {
    const a = turn * 1.4 + (spoke * Math.PI) / 3;
    const x = 4.7 * Math.cos(a),
      y = 4.7 * Math.sin(a);
    rod(28 - x, -3 - y, 28 + x, -3 + y, 1.4, "#30262b");
  }
  disc(28, -3, 1.9, 1.9, "#e6c182");
  if (fitted || job?.state === "seated") {
    pen.save();
    pen.scale(0.76, 0.76);
    castPart(pen, salvageParts.get("Winch drum"), turn);
    pen.restore();
  }
  path("M-17 14L-12 1Q-10 -4 -6 0L-3 13Z", "#251f25", 1.7);
  path("M-17 14L-12 1Q-10 -4 -6 0L-3 13Z", frame);
  path("M-16 13L-11 1L-8 -1", "#a6b7a6", 0.9);
  disc(-9, 1, 3.5, 3.5, "#261e22");
  disc(-9, 1, 2.5, 2.5, bronze);
  // The two blows meet the top of the retaining strap at pose 28 of 48.
  const beat = rivetingBeat(stage);
  const sunk = Number(beat >= 28 / 48) + Number(beat >= 1 + 28 / 48);
  path("M-3 14L-1 8H7L10 14Z", "#2e2527", 2);
  path("M-3 14L-1 8H7L10 14Z", bronze);
  rod(3, 5 + sunk, 3, 10, 2.8, "#39282a");
  disc(3, 5 + sunk, 2.4, 1.45, "#4c3125");
  disc(2.8, 4.6 + sunk, 1.95, 1, "#e3bb7a");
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
    line(16 + side * 9, 0, 16, -50, "#29222a", 5);
    line(15 + side * 9, 0, 15, -50, "#b78251", 1.6);
  }
  pen.translate(16, -50);
  pen.rotate((Math.floor(winchTurns(age) * 32) * Math.PI) / 16);
  ellipse(0, 0, 10, 10, "#2b2025");
  ellipse(0, 0, 8, 8, "#ba8751");
  ellipse(0, 0, 6.4, 6.4, "#2c3639");
  for (let spoke = 0; spoke < 6; spoke++) {
    pen.rotate(Math.PI / 3);
    line(0, 0, 7, 0, "#cb9757", 1.6);
  }
  ellipse(0, 0, 3, 3, "#deba7f");
  ellipse(7, 0, 2.6, 2.6, "#eec288");
  pen.restore();
  ellipse(946, 237, 19, 3, "#23171d9c");
  line(929, 236, 961, 236, "#342129", 4);
  line(930, 235, 961, 235, "#b69059", 1.2);
  const lower = smoothUnit((age + 69) / 56),
    raise = smoothUnit(age / 47),
    slide = smoothUnit((age - 38) / 38),
    settle = smoothUnit((age - 73) / 22),
    release = smoothUnit((age - 125) / 30);
  const across = 988 - 42 * slide * (1 - release),
    top = 148 + (988 - across) * 0.39;
  const hook = 185 + 88 * lower - 103 * raise + 29 * settle - 14 * release;
  const length = hook - top;
  const swing =
    slide * (1 - slide) * 12 -
    Math.sin((age - 76) * 0.32) *
      Math.exp(-Math.max(0, age - 76) * 0.14) *
      settle *
      (1 - release) *
      1.4;
  const left = across + swing;
  for (const side of [-2, 2]) {
    line(across + side, top, left + side, top + length, "#2f2729", 1.4);
    line(across + side - 0.5, top, left + side - 0.5, top + length, "#a48b6e", 0.5);
  }
  for (const [level, center] of [
    [top, across],
    [hook, left],
  ]) {
    ellipse(center, level, 5, 6, "#352830");
    ellipse(center, level, 3.9, 4.6, "#99673d");
    ellipse(center - 0.5, level - 0.8, 3.2, 3.5, "#e2b370");
    ellipse(center, level, 2.6, 3, "#452e2e");
    ellipse(center, level, 1.1, 1.3, "#e8be79");
  }
  pen.beginPath();
  pen.arc(left, hook + 8, 3.8, -1.6, 0.44, false);
  pen.strokeStyle = "#302831";
  pen.lineWidth = 2.3;
  pen.stroke();
  if (job?.state === "lifting" || job?.state === "loaded" || town.counterweight) {
    const carried = job?.state === "lifting",
      loaded = job?.state === "loaded";
    const center = carried ? left : loaded ? 988 : 946,
      base = carried ? hook + 36 : loaded ? 309 : 235;
    if (carried || loaded)
      for (const side of [-1, 1]) {
        line(center, hook + 8, center + side * 13, base - 14, "#35282a", 1.8);
        line(center - 0.4, hook + 8, center + side * 13 - 0.4, base - 14, "#ce9556", 0.65);
      }
    pen.drawImage(ironBundle, center - 17, base - 20, 34, 22);
    const fittingGovernor = job?.retrofit && !job.drum;
    if (fittingGovernor || town.governor === "installed") {
      const reach = fittingGovernor
        ? smoothUnit((town.travel - 1 + fraction - job.ready - 88) / 7)
        : 1;
      const edge = 932 + reach * 8;
      const seat = 228 - reach * 10 - 12 * reach * (1 - reach);
      line(949, 223, edge, seat, "#281c23", 4);
      line(949, 222, edge, seat - 1, "#ac7544", 1.7);
      ellipse(949, 223, 2.6, 2.6, "#432528");
      ellipse(948.6, 222.5, 1.3, 1.3, "#d1ab77");
      ellipse(edge, seat, 5, 1.8, "#2e2026");
      ellipse(edge, seat - 1, 4.7, 1, "#b49665");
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
    line(center - 11, base, bolt, level + 2, "#32212a", 4);
    line(center - 11, base - 1, bolt, level + 1, "#bd8954", 1.5);
    ellipse(bolt, level + 1, 3.7, 2.4, "#44292a");
    ellipse(bolt, level - 1 + seated * 0.5, 2.6, 1.9 - seated * 0.4, "#e0ae67");
    ellipse(bolt - 0.6, level - 1.4 + seated * 0.5, 1.35, 0.52, "#fff2ba");
  }
}
function paintBundle() {
  const layer = document.createElement("canvas");
  layer.width = 102;
  layer.height = 66;
  const pen = layer.getContext("2d");
  pen.scale(3, 3);
  pen.translate(17, 20);
  function line(left, base, right, top, tone, width) {
    pen.beginPath();
    pen.moveTo(left, base);
    pen.lineTo(right, top);
    pen.strokeStyle = tone;
    pen.lineWidth = width;
    pen.stroke();
  }
  function ellipse(left, base, wide, high, tone) {
    pen.beginPath();
    pen.ellipse(left, base, wide, high, 0, 0, Math.PI * 2);
    pen.fillStyle = tone;
    pen.fill();
  }
  const ingot = pen.createLinearGradient(-14, 0, 14, 0);
  for (const [stop, tone] of [
    [0, "#434750"],
    [0.23, "#7a8683"],
    [0.4, "#535f61"],
    [0.77, "#2b3843"],
    [1, "#423737"],
  ])
    ingot.addColorStop(stop, tone);
  pen.fillStyle = "#33272a";
  pen.fill(new Path2D("M-15 0V-15L-10 -18H15V-4L10 0Z"));
  pen.fillStyle = "#aea189";
  pen.fill(new Path2D("M-15 -15L-10 -18H15L10 -15Z"));
  for (let layer = 0; layer < 3; layer++) {
    const level = -3 - layer * 5;
    pen.fillStyle = ingot;
    pen.fillRect(-14, level - 1.8, 24, 3.6);
    line(-14, level - 1.7, 9, level - 1.7, "#cad0b597", 0.7);
    line(10, level - 1.7, 15, level - 4.7, "#805a42", 1);
    for (let pit = 0; pit < 7; pit++)
      ellipse(
        -12 + pit * 3.2 + Math.sin(pit * 7 + layer),
        level + Math.cos(pit + layer),
        0.74,
        0.36,
        "#271b268a",
      );
  }
  for (const side of [-10, 6]) {
    line(side, -15, side, -1, "#4d3025", 3.5);
    line(side, -15, side, -1, "#b87942", 2);
    line(side - 1, -15, side - 1, -1, "#f9d28f", 0.7);
    line(side, -15, side + 5, -18, "#ca975e", 2.4);
    for (const level of [-12, -4]) ellipse(side, level, 0.7, 0.7, "#ffdaa0");
  }
  line(-15, -1, 10, -1, "#75432e", 2.4);
  line(-15, -2, 10, -2, "#dba55d", 0.85);
  return layer;
}
const ironBundle = paintBundle();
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
  const haul = smoothUnit(reach / 0.48),
    swing = smoothUnit((reach - 0.43) / 0.4);
  const across = 170 + swing * 41,
    level = 684 - 49 * haul + 11 * smoothUnit((reach - 0.81) / 0.19);
  rod(137, 589, 221, 590, 3, "#221f27");
  pen.save();
  pen.beginPath();
  pen.rect(145, 577, 93, 81);
  pen.clip();
  for (const side of [-1, 1]) {
    rod(across + side * 3, 588, across + side * 3, level - 25, 1.6, "#1c1925");
    rod(across + side * 3, level - 25, across + side * 16, level - 7, 1.6, "#a28060");
  }
  disc(across, 588, 7, 7, "#261f28");
  disc(across, 588, 5.5, 5.5, "#9d7052");
  disc(across, 588, 3.6, 3.6, "#31252a");
  const angle = haul * 6.2;
  rod(across, 588, across + 5 * Math.cos(angle), 588 + 5 * Math.sin(angle), 1.8, "#e8be81");
  pen.translate(across, level);
  if (reach > 0) {
    pen.save();
    pen.globalAlpha = cargo;
    for (const [left, base, tilt] of [
      [-8, -11, -0.45],
      [3, -9, 0.28],
      [8, -12, 0.74],
    ]) {
      pen.save();
      pen.translate(left, base);
      pen.rotate(tilt);
      path("M-5 -4H5L6 4L-6 4Z", "#382a2a");
      rod(-5, -4, 5, -4, 2.2, "#b07252");
      rod(-4, -2, -3, 3, 1.4, "#768490");
      pen.restore();
    }
    pen.restore();
  }
  path("M-19 -9H19L15 4H-14Z", "#352529");
  for (const row of [-8, -3, 2]) rod(-17 - row * 0.3, row, 17 + row * 0.3, row, 2, "#a16e52");
  for (const brace of [-10, 10]) rod(brace, -9, brace, 4, 2.4, "#24212b");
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
function winterWorks(fraction, active, region) {
  if (region === 3) return mereWorks(fraction, active);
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
        737 - age * 86,
        5 + age * 26,
        4 + age * 10,
        "#eff3f7",
      );
    }
  pen.globalAlpha = 1;
  pen.save();
  pen.translate(165 + 48 * reach, 656 + 12.76 * reach);
  ellipse(1, 2, 25, 5, "#0c0c19aa");
  for (const wheel of [-12, 12]) {
    const level = wheel * 0.266 - 4;
    ellipse(wheel, level, 5, 5, "#171521");
    ellipse(wheel, level, 3.6, 3.6, "#9a7653");
    const angle = reach * 9.94,
      across = Math.cos(angle) * 3,
      rise = Math.sin(angle) * 3;
    line(wheel - across, level - rise, wheel + across, level + rise, "#392124", 1.8);
  }
  pen.transform(1, 0.266, 0, 1, 0, 0);
  if (loaded)
    for (let index = 0; index < 19; index++) {
      const across = index * 2 - 18,
        base = -19 - Math.sin(index * 13) * 3 - Math.sin(index * 0.17) * 4;
      ellipse(across, base, 5, 5, "#301e23");
      ellipse(across, base - 2, 3, 2, index % 3 ? "#a35437" : "#753a30");
    }
  for (let plank = 0; plank < 3; plank++) {
    const level = -20 + plank * 5;
    line(-21 + plank, level, 21 - plank, level, "#3f2623", 6);
    line(-21 + plank, level - 1, 21 - plank, level - 1, "#975a36", 3);
  }
  for (const brace of [-15, 15]) line(brace, -22, brace, -8, "#241d26", 3);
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
  line(156, 689, 156, 709 + lift, "#20191b", 8);
  line(154, 689, 154, 709 + lift, "#c3ae89", 2);
  line(143, 703 + lift, 169, 703 + lift, "#1f2527", 7);
  line(143, 701 + lift, 169, 701 + lift, "#bf7f49", 2);
  ellipse(189, 678, 12, 12, "#191a20");
  ellipse(189, 678, 10, 10, "#a87449");
  ellipse(189, 678, 8, 8, "#dbca9f");
  const angle = pressure * 3.6 - 3.3;
  line(189, 678, 189 + 6 * Math.cos(angle), 678 + 6 * Math.sin(angle), "#522620", 1.6);
  ellipse(189, 678, 1.7, 1.7, "#2e2724");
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
    line(828, level, 886, level - 10, "#241f23", 5);
    line(828, level - 1, 886, level - 11, "#aa734e", 1.5);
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
function oilWorks(fraction, active, region) {
  const operator = active && town.crew.find((member) => pressAge(member, fraction) >= 0);
  const age = operator ? pressAge(operator, fraction) : -1;
  const turn = Math.max(0, Math.min(1, age / 13)) * Math.PI * 2;
  const push = smoothUnit(age / 12) * (1 - smoothUnit((age - 14) / 8));
  const axle = 226.45,
    level = 711;
  ellipse(225, 750, 17, 3, "#1d232695");
  line(225, 749, 225, 706, "#302520", 7);
  line(223, 747, 223, 706, "#ad7746", 1.6);
  line(225, 738, 208, 748, "#583e2e", 4);
  line(223, 738, 209, 746, "#ba8957", 1);
  for (const height of [706, 720, 744]) line(221, height, 229, height, "#342925", 2.3);
  if (region === 2) calderDrive(fraction, active, age);
  else {
    line(156, 682, 156, 718 + 12 * push, "#2c201d", 7);
    for (let index = 0; index < 12; index++) {
      const height = 682 + index * 4 + 12 * push;
      if (height <= 718 + 12 * push) line(153, height + 2, 159, height, "#c89055", 1.5);
    }
    line(135, 719 + 12 * push, 178, 719 + 12 * push, "#362421", 8);
    line(135, 717 + 12 * push, 178, 717 + 12 * push, "#b57b4d", 3);
    line(130, 702, 183, 702, "#593b29", 8);
    line(129, 699, 183, 699, "#d5a970", 2);
  }
  for (const side of [-1, 1]) line(156, 687 + side * 8, axle, level + side * 5, "#352727", 1.7);
  for (const [across, base, radius, rotation] of [
    [156, 687, 10, turn * 0.4],
    [axle, level, 5.04, turn],
  ]) {
    ellipse(across, base, radius + 2, radius + 2, "#291f1e");
    ellipse(across, base, radius, radius, "#ab7945");
    ellipse(across, base, radius - 1.3, radius - 1.3, "#322729");
    for (let spoke = 0; spoke < 5; spoke++) {
      const angle = rotation + spoke * Math.PI * 0.4;
      line(
        across,
        base,
        across - radius * Math.cos(angle),
        base + radius * Math.sin(angle),
        "#d5a35e",
        1.4,
      );
    }
  }
  ellipse(axle - 5.04 * Math.cos(turn), level + 5.04 * Math.sin(turn), 1.6, 1.6, "#ffdaa0");
  line(184, 741, 221, 736, "#392524", 5);
  line(184, 739, 221, 734, "#ba8050", 1.6);
  if (age > 6 && age < 16) {
    line(219, 735, 219, 742, "#f6be4c", 1.8);
    ellipse(219, 743, 4, 1.4, "#e69823");
  }
  if (age < 17.32) {
    ellipse(219, 746, 8, 2, "#2723279e");
    ellipse(219, 743, 6, 4, "#703c24");
    for (let row = 0; row < 3; row++) line(214, 745 - row * 2, 224, 745 - row * 2, "#cf9453", 1);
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
  line(0, 7, 0, -22, "#39252b", 3.5);
  line(0, 7, 0, -22, "#ffdf94", 1.9);
  ellipse(0, -16, 2.6, 4, "#fff2c2");
  ellipse(0, 0, 4, 4, "#342629");
  ellipse(0, 0, 2.7, 2.7, "#ffd697");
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
  line(0, 6, 0, 18, "#583624", 1.5);
  ellipse(0, 18, 2.1, 2.3, "#e5a652");
  pen.restore();
  const cast = pen.createLinearGradient(-12, 0, 12, 0);
  ["#64392d", "#ffdc8d", "#c48a44", "#613827", "#392533"].forEach((tone, index) => {
    cast.addColorStop(index / 4, tone);
  });
  pen.fillStyle = cast;
  pen.fill(new Path2D("M-13 15Q-8 13 -8 6Q-7 0 0 0Q7 0 8 6Q8 13 13 15Z"));
  line(-13, 15, 13, 15, "#ffdf9a", 1.5);
  line(-8, 11, 8, 11, "#723f2e", 1);
  pen.restore();
}
function gangwayExtension(travel) {
  return smoothUnit((Math.abs(travel - journeyTicks / 2) - journeyTicks / 2 + 16) / 16);
}
const gangwayPlates = [];
function gangway(travel) {
  const reach = gangwayExtension(travel);
  if (reach !== 0 && reach !== 1) {
    drawGangway(reach, pen, line, ellipse);
    return;
  }
  if (!gangwayPlates[reach]) {
    const board = new OffscreenCanvas(280, 272),
      brush = board.getContext("2d");
    brush.scale(2, 2);
    brush.translate(62 - 827, 38 - 447);
    const bar = (left, top, right, base, tone, width) => {
      brush.strokeStyle = tone;
      brush.lineWidth = width;
      brush.beginPath();
      brush.moveTo(left, top);
      brush.lineTo(right, base);
      brush.stroke();
    };
    const oval = (left, top, wide, high, tone) => {
      brush.fillStyle = tone;
      brush.beginPath();
      brush.ellipse(left, top, wide, high, 0, 0, Math.PI * 2);
      brush.fill();
    };
    drawGangway(reach, brush, bar, oval);
    gangwayPlates[reach] = board.transferToImageBitmap();
  }
  pen.drawImage(gangwayPlates[reach], 765, 409, 140, 136);
}
function drawGangway(reach, pen, line, ellipse) {
  pen.save();
  pen.translate(827, 447);
  if (reach) {
    pen.save();
    pen.globalAlpha = reach;
    for (let layer = 0; layer < 8; layer++)
      ellipse(23 + layer * 1.3, 79, 14 + layer * 5, 2 + layer * 0.96, "#1620301b");
    ellipse(20, 79, 18, 2.3, "#1b192588");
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
        line(near + 3, top + 5, far + 1, top + 5, "#2d242a", 7);
        line(near, top, far, top, ["#734c3c", "#8c684d", "#704f44", "#795444"][plank], 6.4);
        line(near, top - 2, far, top - 2, "#c29a6e", 1.1);
        for (let knot = 0; knot < 11; knot++) {
          const grain = ((knot * 37 + plank * 19 + section * 13) % 53) / 53,
            level = top + (((knot * 23) % 11) - 5) * 0.45;
          const start = near + 3 + grain * (far - near - 10);
          line(
            start,
            level,
            Math.min(far - 2, start + 2 + (knot % 6) * 1.9),
            level + 0.19,
            knot % 3 ? "#402b295c" : "#edd6a877",
            0.93,
          );
        }
        for (const bolt of [near + 4, far - 4]) ellipse(bolt, top, 1.2, 0.77, "#31242a");
      }
      for (const [start, rate] of [
        [left, 0.61],
        [right, 0.25],
      ]) {
        const end = start + rate * 26;
        line(start, level - 2, end, depth, "#181e28", 6);
        line(start, level - 3, end, depth - 1, "#b17d48", 2);
        ellipse(end, depth - 1, 3.4, 3.4, "#362632");
        ellipse(end, depth - 2, 1.8, 1.8, "#d3a464");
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
        line(end, depth, end, top, "#231f26", 3.7);
        line(end - 1, depth - 3, end - 1, top, "#ac7a47", 1.2);
        line(last, high, end, top, "#241f28", 3);
        line(last, high - 1, end, top - 1, "#e1b66d", 1.15);
        ellipse(end, top, 2.6, 2.7, "#c08a50");
        ellipse(end - 1, top - 1, 1, 1, "#ffde8b");
        last = end;
        high = top;
      }
    }
  }
  for (let plank = 0; plank < 5; plank++) {
    const top = -20 + plank * 5;
    line(-45 + top * 0.5, top, 17 + top * 0.55, top, "#38262a", 6);
    line(-45 + top * 0.5, top - 1, 17 + top * 0.55, top - 1, "#77503f", 4);
    line(-45 + top * 0.5, top - 2, 17 + top * 0.55, top - 2, "#b38a60", 0.95);
    for (let mark = 0; mark < 14; mark++)
      ellipse(
        -42 + top * 0.5 + ((mark * 23 + plank * 9) % 54),
        top - (mark % 3),
        1 + (mark % 4),
        0.52,
        mark % 2 ? "#361e224d" : "#d4af7c5e",
      );
  }
  for (const post of [-46, 17]) {
    line(post, 2, post, -27, "#1d2028", 6);
    line(post - 1, 1, post - 1, -25, "#bd874f", 1.8);
    ellipse(post, -27, 4, 4, "#32222a");
    ellipse(post, -28, 2.8, 2.8, "#efbf71");
    ellipse(post, 0, 6, 6, "#23212a");
    ellipse(post, 0, 4, 4, "#aa743b");
    ellipse(post, 0, 2, 2, "#422825");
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

function trackWake(odometer, speed) {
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
      const age = travel / (interval * 5);
      const scatter = Math.sin(mark * 71);
      const width = 46 + 76 * age + 13 * scatter;
      const left = heel - travel;
      const lift = (20 + 8 * scatter) * age;
      const grit = exposure * (0.74 + 0.26 * Math.sin(mark * 5));
      pen.globalAlpha = speed * grit * 0.21 * smoothUnit(age * 7) * (1 - smoothUnit(age));
      pen.drawImage(steamArt, left - width * 0.5, 502 - lift - width * 0.14, width, width * 0.29);
      if (travel > 56) continue;
      for (let grain = 0; grain < 5; grain++) {
        const seed = mark * 13 + grain * 7;
        const progress = Math.min(1, travel / (35 + 17 * Math.cos(seed)));
        const across = left - progress * (12 + 11 * Math.sin(seed));
        const base = 506 + Math.sin(seed * 4) * 2;
        const height = (9 + 5 * Math.sin(seed * 3)) * 4 * progress * (1 - progress);
        pen.globalAlpha = speed * grit * smoothUnit(progress * 9) * (1 - progress);
        line(
          across,
          base - height,
          across + 2,
          base - height + progress - 0.5,
          grain % 2 ? "#e1c19a" : "#85644b",
          1.3,
        );
      }
    }
  }
  pen.restore();
}

function roadProgress(world, fraction) {
  if (world.phase !== "travel") return 0;
  const time = (world.travel + fraction) / journeyTicks;
  // The detour already left the previous quay. Resume out on the viaduct.
  return world.lastBasin?.at === world.tick - world.travel ? (1 + time) / 2 : time;
}
function roadView(fraction) {
  const rolling = town.phase === "travel",
    time = roadProgress(town, fraction);
  const miles =
    (3920 *
      (time < 0.125
        ? time * time * 4
        : time > 0.875
          ? 0.875 - (1 - time) ** 2 * 4
          : time - 0.0625)) /
    0.875;
  const odometer = town.journeys * 3920 + miles;
  const focus = smoothUnit(miles / 950) * smoothUnit((3920 - miles) / 950),
    zoom = 1 + focus * 0.62,
    offset = focus * 452,
    top = 539 * (1 - 1 / zoom);
  const project = (across, level) => [
    960 + (across + offset - 960) * zoom,
    540 + (level + top - 540) * zoom,
  ];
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
    crossing(town.tick + fraction);
    lighter(town.tick + fraction, false);
  }
  if (!rolling && town.journeys % 2) winterWorks(fraction, true, regionIndex(town));
  if (!rolling && town.journeys % 2 === 0) oilWorks(fraction, true, regionIndex(town));
  if (rolling) {
    const west = miles + 960 - offset - 960 / zoom,
      east = west + 1920 / zoom;
    passCountry(miles, west, east);
    if (west < 1360) drawShelfBreak(town, fraction);
    for (const start of [0, 3920])
      if (west < start + 1920 && east > start) {
        pen.save();
        pen.translate(start, 0);
        if ((town.journeys + start / 3920) % 2)
          winterWorks(fraction, false, regionIndex(town, start / 3920));
        else oilWorks(fraction, false, regionIndex(town, start / 3920));
        if (west < start + 1350 && east > start + 946) {
          crossing(town.tick + fraction);
          lighter(town.tick + fraction, false);
          lighter(town.tick + fraction, true);
        }
        pen.restore();
      }
    roadbed(west, east, miles);
  }
  pen.translate(miles, 0);
  undercarriage ??= paintUndercarriage();
  pen.drawImage(undercarriage, 0, 360);
  if (focus === 0 || focus === 1) {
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
  pen.save();
  pen.translate(738, 348);
  pen.rotate(rotation);
  for (let index = 0; index < 10; index++) {
    pen.rotate(Math.PI / 5);
    line(6, 0, 25, 0, "#905c39", 3.4);
    line(7, -1, 25, -1, "#d59352", 1);
    ellipse(28, 0, 1.2, 1.2, "#e5b773");
  }
  ellipse(0, 0, 10, 10, "#432c25");
  ellipse(0, 0, 7, 7, "#c38441");
  ellipse(0, 0, 4, 4, "#34242a");
  pen.restore();
  const wrist = 738 + 15 * Math.cos(rotation),
    drop = 15 * Math.sin(rotation),
    slide = wrist - Math.sqrt(40 * 40 - drop * drop);
  line(682, 348, slide, 348, "#322129", 6);
  line(682, 347, slide, 347, "#c29363", 2.5);
  line(slide, 348, wrist, 348 + drop, "#1d1620", 6);
  line(slide, 348, wrist, 348 + drop, "#99613e", 3.5);
  line(slide, 347, wrist, 347 + drop, "#e2b978", 0.85);
  for (const [across, level] of [
    [slide, 348],
    [wrist, 348 + drop],
  ]) {
    ellipse(across, level, 4.4, 4.4, "#362229");
    ellipse(across, level, 3, 3, "#e2a45f");
    ellipse(across, level, 1.5, 1.5, "#6c3c30");
  }
  {
    const speed = Math.min(1, time * 8, (1 - time) * 8);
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
      pen.rotate(odometer / 30);
      for (let spoke = 0; spoke < 11; spoke++) {
        pen.rotate((Math.PI * 2) / 11);
        line(10, 0, 22, 0, "#71533c", 2);
      }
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
        pen.rotate(revolution);
        for (let spoke = 0; spoke < 8; spoke++) {
          pen.rotate(Math.PI / 4);
          line(11, 0, 26, 0, "#73553c", 2.6);
        }
        pen.restore();
      }
      const wrist = center + 13 * Math.cos(revolution),
        piston = 467.5 + 13 * Math.sin(revolution);
      line(wrist - 67, piston + 1, wrist + 67, piston + 1, "#121721", 6);
      line(wrist - 67, piston, wrist + 67, piston, "#6f5947", 3.6);
      line(wrist - 67, piston - 1, wrist + 67, piston - 1, "#bc9461", 0.95);
      for (const axle of [wrist - 67, wrist, wrist + 67]) {
        ellipse(axle, piston, 4.7, 4.7, "#251f24");
        ellipse(axle, piston, 3.4, 3.4, "#ba8955");
        ellipse(axle, piston, 2, 2, "#484148");
      }
      const length = 2 * 134 + 2 * Math.PI * 35;
      for (let index = 0; index < 52; index++) {
        const along = ((index * length) / 52 + odometer) % length,
          curve = (along - 134) / 35,
          back = along - 134 - Math.PI * 35;
        let across, base, angle;
        if (along < 134) {
          across = along - 67;
          base = -35;
          angle = 0;
        } else if (curve < Math.PI) {
          across = 67 + 35 * Math.sin(curve);
          base = -35 * Math.cos(curve);
          angle = curve;
        } else if (back < 134) {
          across = 67 - back;
          base = 35;
          angle = Math.PI;
        } else {
          angle = Math.PI + (back - 134) / 35;
          across = -67 + 35 * Math.sin(angle);
          base = -35 * Math.cos(angle);
        }
        if (base < -7) continue;
        pen.save();
        pen.globalAlpha = smoothUnit((base + 7) / 13);
        pen.translate(center + across, 467.5 + base);
        pen.rotate(angle);
        pen.fillStyle = "#444b49";
        pen.fillRect(-4, -3.5, 8, 7);
        pen.fillStyle = "#968164";
        pen.fillRect(-4, -3, 8, 1.6);
        pen.restore();
      }
    }
    pen.restore();
    trackWake(odometer, speed);
    if (rolling)
      for (const [across, level] of [
        [645, 184],
        [673, 155],
        [708, 180],
      ])
        for (let index = 0; index < 12; index++) {
          const age = ((town.travel + fraction) * 0.017 + index / 12 + across * 0.07) % 1;
          const left = across - age * age * 161 + age * 8 * Math.sin(index * 4 + age * 5),
            top = level - age * 92 + age * 10 * Math.cos(index * 7 + age * 3);
          const width = 16 + age * 103;
          pen.globalAlpha = 0.34 * speed * (1 - age) * smoothUnit(age * 16);
          steamArt ??= steamBrush();
          pen.drawImage(steamArt, left - width * 0.5, top - width * 0.4375, width, width * 0.875);
        }
    pen.globalAlpha = 1;
  }
  pen.restore();
  return { project, zoom };
}
