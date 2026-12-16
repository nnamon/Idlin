const musketTip = [55, -3.25];
const musketRelease = [10 / 36, 3, 37, 0.22, 13, -20, -0.02];
const musketSpan = [0.74, 1, 1.035];
function powderOrigin(left, base, facing, index = 1) {
  const [, shift, height, , grip, wrist, turn] = musketRelease;
  const x = musketTip[0] * musketSpan[index],
    y = musketTip[1];
  return [
    left + facing * basinScale * (shift + grip + x * Math.cos(turn) - y * Math.sin(turn)),
    base + basinScale * (wrist - height + x * Math.sin(turn) + y * Math.cos(turn)),
  ];
}
const basinPoses = {
  Musket: [
    [0, 0, 39, 0.1, 11, -10, 0.29],
    [0.08, -1, 37, 0.06, 12, -12, 0.24],
    [0.18, 2, 38, 0.18, 13, -19, -0.085],
    [0.24, 3, 37, 0.22, 13, -20, -0.02],
    musketRelease,
    [0.295, 0, 37, 0.14, 11, -21, -0.12],
    [0.32, -3, 36, 0.01, 9, -21, -0.23],
    [0.345, -4, 36, -0.075, 9, -20, -0.26],
    [0.38, -4, 36, -0.06, 8, -18, -0.21],
    [0.46, -2, 38, 0.02, 10, -14, 0.04],
    [0.64, 1, 37, 0.23, 13, -8, 0.39],
    [0.79, 2, 36, 0.28, 12, -9, 0.32],
    [0.93, 0, 39, 0.1, 10, -11, 0.23],
    [1, 0, 39, 0.1, 11, -10, 0.29],
  ],
  Bow: [
    [0, 0, 39, 0.14, 16, -8, 0],
    [0.13, 2, 37, 0.21, 19, -11, 0],
    [0.32, 0, 40, 0.08, 9, -20, 0],
    [0.44, -2, 40, -0.03, 1, -22, 0],
    [0.5, -2, 40, -0.04, 0, -22, 0],
    [0.56, -3, 41, -0.1, -6, -23, 0],
    [0.67, -2, 40, -0.06, -5, -19, 0],
    [0.85, 1, 38, 0.17, 10, -8, 0],
    [1, 0, 39, 0.14, 16, -8, 0],
  ],
  Briar: [
    [0, 0, 40, 0.07, 13, -9, -1.48],
    [0.15, -2, 37, 0.05, 8, -13, -1.81],
    [0.28, -4, 40, -0.16, 3, -21, -1.95],
    [0.35, -4, 41, -0.13, 6, -19, -1.76],
    [0.45, 5, 35, 0.36, 21, -15, -0.5],
    [0.52, 7, 32, 0.46, 24, -9, -0.34],
    [0.62, 6, 34, 0.4, 23, -9, -0.48],
    [0.85, 0, 39, 0.08, 14, -10, -1.37],
    [1, 0, 40, 0.07, 13, -9, -1.48],
  ],
};

function paintTravelKit(ink, style, direction, bounce, weapon) {
  const { path, rod, wash } = ironwork(ink);
  const away = direction < 0;
  ink.save();
  ink.translate(away ? -3 : direction ? -8 : -10, -12);
  ink.rotate((away ? -0.64 : direction ? -0.41 : -0.26) + bounce);
  if (style === "Bow") {
    path("M-5 -10L3 -11L2 12Q0 15 -4 13Z", wash(-5, 0, 3, 0, "#392329", "#945431", "#512c24"));
    for (const [offset, tip] of [
      [-4, -22],
      [-1, -25],
      [1, -21],
    ]) {
      rod(offset, tip, offset * 0.6, -10, 0.82, "#bc915f");
      ink.save();
      ink.translate(offset, tip);
      path("M0 0L-1.4 1L-1 6L0 5L1.3 6L1.1 1Z", "#ddd2af");
      rod(0, 0, 0, 5, 0.45, "#884332");
      ink.restore();
    }
    rod(-5, -10, 3, -11, 1.4, "#c18d54");
    rod(-4, 11, 2, 10, 1, "#c18d54");
    path("M-8 -6Q-5 -4 4 -6M-8 6Q-5 8 4 5", "#352126", 2.1);
    path("M-8 -6Q-5 -4 4 -6M-8 6Q-5 8 4 5", "#a46a3d", 1.05);
    ink.translate(-6, 0);
    paintBasinArm(ink, style, 0, 0, 0, 1, weapon);
  } else {
    if (style === "Musket") ink.translate(0, 16);
    ink.rotate(-Math.PI / 2);
    paintBasinArm(ink, style, 0, 0, 0, 0, weapon);
  }
  ink.restore();
}

function paintBasinArm(ink, style, across, rise, angle, phase, weapon) {
  const { path, rod, disc, wash } = ironwork(ink);
  if (style === "Musket") {
    ink.save();
    ink.scale(musketSpan[weapon?.index ?? 1], 1);
    const stock =
      "M-14 -1.7Q-10 -3.4 -5 -2.4L6 -3.4L48 -2.6L47 -.3L20 .3Q12 .4 9 1Q3 2.5 0 1.3C-6 .7 -8 5 -13 6Z";
    path(stock, wash(0, -3, 0, 5, "#321f24", "#894b2d", "#592b20", "#291a1c"));
    path("M-13 4C-9 3 -8 -.5 -3 .2M-13 2Q-8 -1 -6 -.7M7 -1.4L37 -1", "#d6935996", 0.55);
    path("M-13 .8Q-7 -2 -3 -1M-13 3Q-10 2 -9 .6M10 0L28 -.4", "#3d1e1b", 0.43);
    scumble(ink, stock, -14, -4, 62, 11, 0.8);
    path(
      `M1 -5.3L${musketTip[0]} -4.6V-1.9L2 -1.7Z`,
      wash(0, -5.3, 0, -2, "#222329", "#77817b", "#31383c", "#191922"),
    );
    path("M7 -4.4L17 -4.3M22 -4.2L28 -4.1M35 -4L42 -4M46 -4L48 -4", "#bbc5ba", 0.44);
    path("M-14 -1.6L-13 6M12 -4.8V.3M32 -4.4V-.2M47 -4.3V-.6", "#47342b", 1.45);
    path("M-14 -1.5L-13.4 3M12 -5V-1M32 -4.7V-1M47 -4.6V-1", "#b79c70", 0.68);
    path("M14 -.7L29 -.9M36 -1L46 -1", "#ae6943", 0.6);
    path("M51 -4L54 -4M54.6 -4.2V-2.4", "#9ca7a1", 0.55);
    path("M-12.5 -.4Q-11 -2 -9 -.5Q-9 1 -12.5 -.4M-13 4.8L-11 4", "#d5ae70", 0.45);
    path("M1 -1Q4 -4 1 -7L4 -7L6 -3L9 -2L7 0Z", "#3b2d28");
    path("M1 -7L3 -7L5 -3M3 -2L8 -2", "#c3975d", 0.85);
    disc(5, -1.2, 0.9, 0.8, "#ba8642");
    const lag = Math.max(0, phase - musketRelease[0]);
    const swing = 5 * Math.sin(lag * 21) * Math.exp(-lag * 6);
    const sling = `M8 0Q${18 + swing} ${10 - swing * 0.4} 32 0`;
    path(sling, "#39212a", 1.3);
    path(sling, "#b68258", 0.48);
    if (weapon?.index === 2) {
      path("M42 -5L55 -5.5V-1L42 -1.8Z", "#322c2d");
      path("M43 -4.8L54 -5M52 -5V-1.5", "#b79861", 0.85);
    }
    if (weapon?.rare) path("M-12 3L-6 0L2 0M37 -4.8V0M40 -4.8V0", "#edbd72", 1.5);
    ink.restore();
  } else if (style === "Bow") {
    ink.save();
    ink.rotate(-angle);
    ink.translate(across, rise);
    const span = weapon?.index === 0 ? 0.76 : weapon?.index === 2 ? 1.12 : 1;
    ink.save();
    ink.scale(1, span);
    const stave =
      "M-9 -29Q-10 -26 -6 -24C2 -19 2 -9 1 0Q3 17 -7 25L-9 30Q-10 26 -8 24Q1 16 -1 0Q0 -17 -7 -23Z";
    path(stave, wash(-10, 0, 1, 0, "#402a23", "#ab7345", "#482526", "#875133"));
    path("M-7 -24Q1 -18 1 -4M1 4Q2 17 -7 25", "#e9bc7e", 0.61);
    if (weapon?.index === 2) {
      path("M-7 -24Q1 -18 0 -4M0 4Q2 17 -7 25", "#75412a", 1.7);
      path("M-5 -20l3 -1M-5 20l3 1", "#d7b37a", 1.4);
    }
    if (weapon?.rare) path("M0 -5V5", "#d6ab63", 2.5);
    ink.restore();
    const notch =
      phase < 0.5
        ? -across
        : -9 + 2 * Math.sin((phase - 0.5) * 102) * Math.exp(-23 * (phase - 0.5));
    path(`M-9 ${-27 * span}L${notch} ${-rise}L-9 ${28 * span}`, "#f4e7c5", 0.57);
    if (phase < 0.5) {
      rod(notch, -rise, notch + 32, -rise - 3, 0.92, "#693a25");
      path(`M${notch + 34} ${-rise - 3}l-5 -1v3Z`, "#323436");
    }
    ink.restore();
  } else {
    ink.save();
    ink.scale(weapon?.index === 0 ? 0.76 : weapon?.index === 2 ? 1.16 : 1, 1);
    if (weapon?.index === 2) {
      path(
        "M12 0Q22 -7 28 -14L27 -9L33 -10L29 -6L35 -4L24 -3M10 1Q20 4 27 12L26 7L33 6L26 3",
        "#3c3427",
        2,
      );
      path("M13 0Q24 -8 28 -13M19 3L27 11", "#bb9958", 0.85);
    }
    path("M-29 0Q-12 -2 3 0T24 -2L30 -1M20 0Q26 7 31 1", "#3b2620", 2.4);
    path("M-29 -.7Q-12 -3 3 -.6T23 -3M21 0Q26 6 31 1", "#b28b56", 0.8);
    path("M7 0Q14 -1 12 -6M15 -1Q20 -2 23 -9M22 2Q20 5 14 5M-12 0Q-4 1 3 -2", "#ad864a", 0.65);
    path(
      "M12 -5Q7 -4 7 -9Q10 -9 12 -5M22 -7Q16 -6 16 -10Q20 -11 22 -7M19 4Q16 10 10 7L15 4Z",
      wash(12, -10, 16, 8, "#a7ad6f", "#334934", "#243e32", "#697743"),
    );
    path("M18 -7L21 -7M13 6L18 4M14 1L16 -1", "#b6ae69", 0.35);
    for (const [along, high, size] of [
      [13, -6, 0.39],
      [24, -9, 0.6],
      [28, 4, 0.65],
      [29, -1, 1],
    ]) {
      ink.save();
      ink.translate(along, high);
      ink.scale(size, size);
      path(
        "M-4 0Q-6 -6 -1 -4Q3 -7 4 -3Q8 -1 4 1Q4 6 0 4Q-4 7 -4 0",
        wash(-2, -4, 1, 4, "#f5dabc", "#d78f78", "#832e3a", "#511c31"),
      );
      path("M-3 -1Q1 2 4 -2Q4 2 0 3Q-3 3 -3 -1", "#bd5753");
      path("M-3 -1Q0 1 2 -1M-2 -3Q0 -4 1 -3M2 2L4 0", "#ffdebd", 0.62);
      disc(0, -1, 0.83, 0.62, "#79332a");
      ink.restore();
    }
    if (weapon?.rare) path("M-6 -0.5L3 -0.4M19 -3L21 1", "#f7cb78", 2);
    ink.restore();
  }
}

function basinTarget(site, clock) {
  const [left, base] = site.road.points.at(-1);
  if (site.engine) {
    const { size, sway, height } = enginePose(site, clock ?? town.tick, 0);
    return [
      left + (site.west ? -0.55 : 0.55) * ((99 + sway) * size - 12),
      base + 0.55 * (height * size - 3),
    ];
  }
  const keeper = site.guard === "keeper";
  const offset = keeper ? 45 : site.west ? -62 : 62;
  if (clock === undefined) return [left + offset * 0.55, base];
  const aim = site.target ? basinAim(site.target) : null;
  const fall = site.spent ? smoothUnit((clock - site.fall) / 8) : 0;
  const pose = keeper
    ? keeperBeat(site, clock, aim, offset, 0, 0, fall, 0.8)
    : drakeBeat(site, clock, aim, offset, 0, 0, 0, fall, commonDrakeSize);
  return [
    left + pose.left * 0.55,
    base + 0.55 * (pose.base - (pose.lift ?? 0)) - (keeper ? 19 : 11),
  ];
}

let basinAudio,
  reportBuffer,
  reportTick = -1;
function toggleBasinSound(tick) {
  if (!basinAudio) {
    basinAudio = new AudioContext();
    const rate = basinAudio.sampleRate;
    reportBuffer = basinAudio.createBuffer(1, rate, rate);
    const samples = reportBuffer.getChannelData(0);
    let low = 0,
      seed = 74;
    for (let index = 0; index < rate; index++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1,
        time = index / rate;
      low += 0.08 * (noise - low);
      samples[index] =
        0.22 * noise * Math.exp(-95 * time) +
        low * 0.8 * Math.exp(-5 * time) +
        0.32 * Math.sin(303 * time + 14 * (1 - Math.exp(-48 * time))) * Math.exp(-15 * time);
      for (const delay of [0.135, 0.219]) {
        if (time > delay) samples[index] += 0.16 * samples[index - Math.floor(rate * delay)];
      }
    }
  } else if (basinAudio.state === "running") {
    basinAudio.suspend();
    return;
  }
  reportTick = tick - 1;
  basinAudio.resume();
}
const smokeBrushes = new Map();
function smokeBrush(tone) {
  if (!smokeBrushes.has(tone)) {
    const brush = document.createElement("canvas");
    brush.width = brush.height = 64;
    const paint = brush.getContext("2d");
    const cloud = paint.createRadialGradient(32, 32, 0, 32, 32, 32);
    cloud.addColorStop(0, tone);
    cloud.addColorStop(0.48, `${tone}ad`);
    cloud.addColorStop(1, `${tone}00`);
    paint.fillStyle = cloud;
    paint.fillRect(0, 0, 64, 64);
    smokeBrushes.set(tone, brush);
  }
  return smokeBrushes.get(tone);
}
function drawBasinShot(ink, shot, clock) {
  const { site, left, arrival } = shot;
  const facing = left > basinTarget(site)[0] ? -1 : 1;
  drawFlight(ink, shot, clock, basinTarget(site, clock), facing, site.fall >= arrival || site.hp);
}
function drawFlight(ink, shot, clock, [end, level], facing, hit) {
  const { style, arrival, left, base } = shot;
  const elapsed = clock - arrival;
  const flight = basinStyles[style].flight;
  const age = elapsed + flight;
  const gun = style === "Musket",
    bow = style === "Bow";
  const [start, top] = gun
    ? powderOrigin(left, base, facing, shot.span)
    : [left + facing * (bow ? 13 : 22), base - (bow ? 27 : 28)];
  const { rod, disc, path } = ironwork(ink);
  ink.save();
  if (elapsed < 0) {
    const part = age / flight,
      lift = gun ? 0 : bow ? 10 : 16;
    const point = (unit) => [
      start + (end - start) * unit,
      top + (level - top) * unit - 4 * unit * (1 - unit) * lift,
    ];
    const [tip, high] = point(part);
    if (bow) {
      const angle = Math.atan2(level - top - 4 * (1 - 2 * part) * lift, end - start);
      rod(tip, high, tip - 14 * Math.cos(angle), high - 14 * Math.sin(angle), 0.75, "#332324");
      rod(tip, high, tip - 4 * Math.cos(angle), high - 4 * Math.sin(angle), 1, "#f6edd0");
    } else if (!gun) {
      for (let seed = 0; seed < 15; seed++) {
        const [across, up] = point(Math.max(0, part - seed * 0.018));
        disc(
          across,
          up + Math.sin(seed * 2.4) * seed * 0.25,
          2 - seed * 0.1,
          1.2,
          seed % 3 ? "#ffeed5" : "#be6470",
        );
      }
    }
  }
  if (gun) {
    if (age < 1 && basinAudio?.state === "running" && reportTick < arrival - flight) {
      reportTick = arrival - flight;
      const source = basinAudio.createBufferSource();
      source.buffer = reportBuffer;
      source.connect(basinAudio.destination);
      source.start();
    }
    ink.save();
    ink.translate(start, top);
    ink.scale(facing, 1);
    const bloom = 1 - Math.exp(-age * 1.6);
    const spread = Math.sqrt(age);
    // The outer curls peel away from the denser centre in opposite directions.
    const fade = (1 - smoothUnit(age / 14)) / (1 + age * 0.13);
    for (let curl = 0; curl < 48; curl++) {
      const trail = curl < 9;
      const turn = curl * 2.4 + spread * (curl % 2 ? 0.77 : -0.65);
      const front = trail ? curl * 0.039 : 0.35 + ((curl * 0.731) % 1) * 0.65;
      const size = 1.2 + spread * (1.5 + (curl % 6) * 0.72);
      const roll = spread * (trail ? 2 : 4 + (curl % 4) * 1.8);
      const across = (2 + front * 33) * bloom + Math.cos(turn) * roll + age * 0.65;
      const high = Math.sin(turn) * roll - age * (0.7 + front * 1.6) - bloom * front * 5;
      ink.globalAlpha = (0.47 - Math.sin(turn) * 0.16) * fade * (trail ? 0.48 : 1);
      ink.drawImage(
        smokeBrush(curl % 3 ? "#d3d5cd" : "#808d94"),
        across - size,
        high - size,
        size * 2,
        size * 2,
      );
    }
    if (age < 1) {
      ink.globalCompositeOperation = "screen";
      ink.globalAlpha = 0.36 * (1 - age) ** 2;
      ink.drawImage(smokeBrush("#ffc47e"), -38, 12, 92, 26);
      ink.globalAlpha = 0.52 * (1 - age);
      ink.drawImage(smokeBrush("#e68a40"), -16, -18, 52, 36);
      ink.globalAlpha = 1 - age;
      path("M-1 0Q9 -6 19 -2L13 -1L24 0Q17 1 15 3Q9 1 8 3Z", "#ffb450");
      path("M-1 0Q5 -3 14 0Q7 2 0 1Z", "#fffbe0");
    }
    ink.restore();
  }
  if (elapsed >= 0 && elapsed < 6 && hit) {
    ink.translate(end, level);
    ink.globalAlpha = 1 - smoothUnit(elapsed / 6);
    if (!gun && !bow) {
      for (const side of [-1, 1]) {
        const height = 18 * smoothUnit((elapsed + 1) / 3);
        path(`M0 14q${side * 18} 0 ${side * 7} ${-height}l${side * 4} 2`, "#37452a", 2);
        disc(side * 7, 14 - height, 2.2, 1.3, "#ffedd6");
      }
    } else
      for (let chip = 0; chip < (gun ? 12 : 5); chip++) {
        const travel = (elapsed + 0.3) * (gun ? 3 : 1.6);
        disc(
          Math.sin(chip * 8) * travel,
          elapsed * elapsed * 0.44 - travel * (1 + Math.cos(chip * 4)),
          1.2,
          0.66,
          chip % 2 ? "#efe3b9" : "#5a3927",
        );
      }
  }
  ink.restore();
}
