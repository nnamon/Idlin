const enginePaint = new Map();

function ironwork(ink) {
  ink.lineJoin = ink.lineCap = "round";
  function path(shape, paint, width) {
    const outline = new Path2D(shape);
    if (width) {
      ink.lineWidth = width;
      ink.strokeStyle = paint;
      ink.stroke(outline);
    } else {
      ink.fillStyle = paint;
      ink.fill(outline);
    }
  }
  function disc(left, top, radius, height, paint) {
    ink.beginPath();
    ink.ellipse(left, top, radius, height, 0, 0, Math.PI * 2);
    ink.fillStyle = paint;
    ink.fill();
  }
  function rod(left, top, right, bottom, width, color) {
    ink.beginPath();
    ink.moveTo(left, top);
    ink.lineTo(right, bottom);
    ink.lineWidth = width;
    ink.strokeStyle = color;
    ink.stroke();
  }
  function wash(left, top, right, bottom, ...paints) {
    const gradient = ink.createLinearGradient(left, top, right, bottom);
    for (const [index, paint] of paints.entries())
      gradient.addColorStop(index / (paints.length - 1), paint);
    return gradient;
  }
  return { path, disc, rod, wash };
}

function engineShell(kind, open) {
  const key = kind + open;
  if (enginePaint.has(key)) return enginePaint.get(key);
  const plate = new OffscreenCanvas(660, 540),
    ink = plate.getContext("2d");
  ink.scale(3, 3);
  ink.translate(110, 138);
  let seed = 91;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const pull = rake(ink, random);
  const soot = "#302d30",
    iron = "#474445",
    moss = "#46534a",
    brass = "#b58853",
    lip = "#dbc08a";
  // Load successive courses from the shadow up, letting short strokes
  // cross the seam between the cool side and the sunlit shoulder.
  function course(x, y, end, base, width, colour) {
    const span = end - x;
    for (let i = 2; i < span - 1; i += 2.4) {
      const b = y + ((base - y) * i) / span;
      const h =
        width *
        (0.51 + 0.08 * random()) *
        Math.min(1, Math.sqrt((Math.min(i, span - i) * 3) / width));
      const lean = Math.sin(i / 8) * 1.3;
      pull(x + i - lean, b - h, x + i + lean, b + h, 5 + random() * 3, colour);
    }
    for (let i = 0; i < 9; i++) {
      const t = random() * 0.85,
        dy = (random() - 0.5) * width * 0.88;
      const a = x + (end - x) * t,
        b = y + (base - y) * t + dy;
      pull(
        a,
        b,
        a + Math.min(13, span * 0.13) * random(),
        b + (random() - 0.45) * width * 0.62,
        width * (0.08 + random() * 0.23),
        ["#e7c89640", "#693e2975", "#28353c57"][i % 3],
      );
    }
  }
  function stack(x, y) {
    pull(x, -26, x - 2, y, 12, soot);
    pull(x - 2, -31, x - 5, y, 6, "#735345");
    pull(x - 4, -49, x - 6, y, 2, brass);
    for (const level of [y, y + 6, y + 26]) {
      pull(x - 10, level, x + 6, level + 1, 5, iron);
      pull(x - 10, level - 2, x + 1, level - 1, 2, "#c9a06b");
    }
    pull(x - 8, y - 2, x + 4, y - 2, 2.5, soot);
  }
  stack(53, -85);
  stack(67, -71);
  course(-83, -9, 91, -14, 35, soot);
  course(-71, 9, 77, 4, 17, "#413536");
  for (let x = -57; x < 72; x += 16) {
    pull(x, 8, x + 10, -6, 7, "#6f4c39");
    pull(x - 1, 6, x + 5, -4, 2, brass);
  }
  if (kind === "reaper") {
    // A battered cream cistern, in three riveted sections.
    course(-44, -26, 89, -22, 47, "#4b4140");
    course(-38, -46, 77, -41, 32, "#8d8c78");
    course(-33, -58, 58, -56, 21, "#b7ac88");
    course(-22, -66, 40, -64, 8, "#ddc99b");
    course(-43, -34, 83, -29, 16, "#90472e");
    pull(-34, -40, 55, -37, 3, "#c47446");
    for (const x of [-16, 17, 47, 69]) {
      const y = x > 50 ? -47 : -63;
      pull(x, y, x + 6, y + 14, 5, "#54443b");
      pull(x + 6, y + 12, x + 5, -5, 5, "#483936");
      pull(x - 2, y, x + 4, y + 13, 2, lip);
      pull(x + 3, y + 13, x + 3, -26, 1.6, "#ba8963");
      for (let j = 0; j < 4; j++) pull(x + 3, y + 15 + j * 9, x + 6, y + 14 + j * 9, 1.6, lip);
    }
    course(-12, -70, 27, -69, 9, "#5e4d42");
    pull(-10, -74, 22, -73, 3, brass);
    pull(-5, -40, -1, -42, 1.6, lip);
    pull(-1, -42, -2, -31, 2, lip);
    pull(1, -42, 10, -42, 2, lip);
    pull(9, -42, 4, -32, 2, lip);
    pull(43, -60, 64, -52, 3, "#e6c895");
    pull(72, -44, 79, -17, 4, "#5b4036");
    for (let x = 23; x < 42; x += 4) {
      pull(x, -35, x + 1, -25, 2, "#793623");
      pull(x, -35, x + 2, -36, 1.6, "#d69964");
    }
  } else if (kind === "sower") {
    for (const x of [48, 10, -28]) {
      for (let i = 0; i < 10; i++) {
        const y = -10 - i * 6;
        course(
          x - 9 - i * 1.7,
          y,
          x + 9 + i * 1.6,
          y + 3,
          11,
          ["#383639", "#414944", "#425650", "#51655a", "#688173"][Math.floor(i / 2)],
        );
      }
      pull(x - 20, -61, x - 9, -15, 5, "#a19e76");
      pull(x + 20, -61, x + 10, -18, 7, "#333b3d");
      for (const y of [-64, -48, -26]) {
        const width = -y * 0.29 + 6;
        pull(x - width, y, x + width, y + 2, 5, "#765338");
        pull(x - width, y - 2, x + 4, y, 2, lip);
      }
      course(x - 23, -66, x + 24, -65, 9, "#483833");
      for (let i = 0; i < 26; i++) {
        const a = random() * 34 - 17,
          b = -69 + Math.abs(a) * 0.22 - random() * 6;
        pull(x + a - 3, b, x + a + 3, b - 1, 3, ["#ac6631", "#d39547", "#edc479"][i % 3]);
      }
    }
  } else {
    // A cantilevered timber jib with a hanging cable and counterweight.
    strut(ink, 60, -22, 38, -103, 18, "oak");
    strut(ink, 35, -100, -53, -79, 13, "oak");
    strut(ink, 47, -63, 3, -92, 9);
    pull(-48, -77, -52, -38, 2.3, soot);
    pull(-44, -78, -47, -40, 1.5, iron);
    for (const x of [31, 43, 55]) pull(x, -91, x + 25, -28, 2, "#534537");
    bearing(ink, 37, -99, 13, 0, 6);
    bearing(ink, -47, -81, 8);
    course(-52, -18, 95, -22, 42, "#36403f");
    course(-45, -34, 85, -40, 19, "#4f645d");
    course(-37, -43, 73, -50, 7, "#8b8366");
    for (let x = 20; x < 76; x += 8) {
      pull(x, -35, x - 4, -12, 5, soot);
      pull(x + 2, -33, x, -20, 1.6, brass);
    }
  }
  pull(-24, -60, -24, -7, 9, "#3e3631");
  pull(-21, -50, -22, -12, 2, brass);
  course(-85, -21, -21, -23, 40, soot);
  course(-82, -25, -23, -26, 27, kind === "dredger" ? "#984e34" : moss);
  course(-79, -40, -26, -43, 29, "#283637");
  for (const x of [-74, -58, -42]) {
    pull(x, -51, x - 3, -29, 12, "#4f6866");
    pull(x - 3, -49, x - 7, -40, 4, "#91a698");
    pull(x - 7, -31, x + 3, -33, 3, "#ca8948");
    pull(x + 7, -56, x + 4, -25, 4, soot);
    pull(x + 5, -52, x + 3, -38, 1.4, brass);
  }
  course(-86, -53, -20, -56, 12, "#614735");
  course(-80, -59, -26, -62, 9, "#957447");
  pull(-83, -57, -52, -60, 2, lip);
  pull(-85, -23, -30, -24, 3, brass);
  pull(-82, -52, -85, -13, 5, iron);
  pull(-84, -49, -86, -26, 1.4, brass);
  pull(-33, -53, -36, -9, 6, soot);
  pull(-34, -51, -37, -12, 1.6, brass);
  for (const x of [-76, -63]) {
    bearing(ink, x, -15, 6);
    pull(x - 4, -16, x + 4, -17, 6, "#e89942");
    pull(x - 3, -17, x + 2, -18, 3, "#fff1bf");
  }
  pull(32, 3, 79, -1, 8, soot);
  pull(32, 0, 70, -3, 2, brass);
  for (let x = 39; x < 65; x += 5) pull(x, 4, x - 7, 23, 2, "#805540");
  // The dark cast lip stays put when the cover peels back.
  for (let j = 0; j < 12; j++) {
    const a = (j * Math.PI) / 12,
      b = a + 0.31;
    const x = 7 + Math.cos(a) * 27,
      y = 4 - Math.sin(a) * 28;
    const end = 7 + Math.cos(b) * 27,
      base = 4 - Math.sin(b) * 28;
    pull(x, y, end, base, 8, "#34292a");
    pull(x - 1, y - 3, end - 1, base - 3, 2.4, j < 6 ? "#9c6d49" : "#ca9d60");
  }
  for (const x of [-77, -65, -53, -41, -29, 41, 54, 67]) {
    pull(x, -5, x + 4, -6, 3, soot);
    pull(x, -7, x + 2, -7, 1.4, "#bc905c");
  }
  pull(-75, 1, -21, 3, 3, "#977452");
  pull(-69, 4, -35, 5, 3, "#543d36");
  pull(40, -3, 74, -6, 2, "#af8352");
  const gardenSeed = seed;
  if (!open) {
    course(-19, 3, 34, 2, 19, "#472d29");
    course(-16, -5, 32, -7, 19, "#773c2f");
    course(-8, -15, 21, -17, 9, "#9e5335");
    pull(-6, -18, 16, -20, 1.8, brass);
    pull(-12, -10, -15, 7, 4, "#bf7044");
    pull(24, -11, 29, 6, 5, "#542f2b");
    bearing(ink, -16, 7, 4);
    for (let y = -12; y < 8; y += 5) {
      pull(-7, y, 21, y - 2, 3, soot);
      pull(-6, y + 2, 11, y + 1, 1.2, brass);
    }
  }
  seed = gardenSeed;
  for (let i = 0; i < 32; i++) {
    const x = -74 + random() * 42,
      y = -62 - random() * 8;
    pull(x, y + 5, x + 3, y - 6, 6, ["#394331", "#586039", "#8d8642"][i % 3]);
    if (i % 4 === 0) pull(x, y, x + 5, y - 12, 2, "#ac9b57");
    if (i % 5 === 0) pull(x, y - 9, x + 6, y - 12, 3, i % 2 ? lip : "#c35b36");
  }
  enginePaint.set(key, plate);
  return plate;
}

function enginePose(pack, clock, remaining) {
  const { sin, cos, PI } = Math;
  const size = pack.engine === "sower" ? 0.81 : pack.engine === "dredger" ? 1.08 : 1;
  const travel = -remaining / size,
    turn = travel / 64;
  const stride = pack.waiting
    ? 0
    : pack.alert == null
      ? 1
      : 1 - smoothUnit((clock - pack.alert) / 11);
  const age = clock - (pack.rush ?? -100),
    hit = clock - pack.lastHit;
  const fall = pack.spent ? smoothUnit((clock - pack.fall) / 11) : 0;
  const wind = pack.charge ? smoothUnit(1 - (pack.charge - (clock - town.tick)) / 12) : 0;
  const impact = age < 9 ? 1 - smoothUnit(age / 9) : smoothUnit((wind - 0.73) / 0.27);
  const brace = age < 9 ? 1 - smoothUnit(age / 5) : wind;
  const jolt = hit < 5 ? sin((PI * hit) / 5) * (1 - hit / 5) : 0;
  const sway = brace * 6 - impact * 13 + 5 * jolt;
  const height =
    -95 +
    3 * cos(turn * 4 * PI) +
    2 * sin(clock * 0.22) * (1 - fall) +
    fall * 65 +
    impact * 7 -
    6 * brace;
  const tilt = 0.21 * brace - 0.32 * impact - 0.15 * fall + 0.07 * jolt;
  return { size, turn, stride, fall, impact, brace, sway, height, tilt };
}

function drawEngine(ink, pack, left, base, clock, remaining) {
  ink.save();
  const { sin, cos, PI } = Math;
  const { size, turn, stride, fall, impact, brace, sway, height, tilt } = enginePose(
    pack,
    clock,
    remaining,
  );
  ink.translate(left + 99 * size, base - 3);
  ink.scale(size, size);
  const spin =
    (pack.spent ? pack.fall + 9 * fall : clock) * (pack.engine === "sower" ? 0.09 : 0.15);
  function shadow(x, y, width, height, colour) {
    ink.beginPath();
    ink.ellipse(x, y, width, height, 0, 0, 2 * PI);
    ink.fillStyle = colour;
    ink.fill();
  }
  function wheel(across, level, radius, rotation) {
    bearing(ink, across, level, radius + 2, rotation, 8);
  }
  function beam(start, top, end, bottom, width, near) {
    strut(ink, start, top, end, bottom, width + 3, near ? "oak" : "iron");
  }
  function legs(near) {
    for (const side of [-1, 1]) {
      const shift = near === side > 0 ? 0 : 0.5,
        step = turn + shift - Math.floor(turn + shift);
      const swing = smoothUnit((step - 0.59) / 0.41);
      const foot = side * 69 + (near ? 0 : -22) + 64 * (step - 0.3 - swing);
      const ground = (near ? 4 : -15) - 18 * sin(PI * swing) * stride;
      const hip = side * 48 + sway,
        top = height + (near ? 11 : 0);
      const run = foot - hip,
        drop = ground - top,
        length = Math.hypot(run, drop);
      const reach = Math.sqrt(Math.max(0, 63 ** 2 - length ** 2 / 4));
      const knee = (foot + hip) / 2 + (side * drop * reach) / length,
        level = (ground + top) / 2 - (side * run * reach) / length;
      shadow(foot, near ? 6 : -13, 20, 3.6, "#1c1c22a0");
      beam(hip, top, knee, level, 12, near);
      beam(knee, level, foot, ground - 5, 8, near);
      strut(ink, knee - side * 9, level, foot - side * 6, ground - 7, 4);
      for (const [across, base, radius] of [
        [hip, top, 10],
        [knee, level, 8],
        [foot, ground - 6, 5],
      ]) {
        bearing(ink, across, base, radius);
      }
      strut(ink, foot - 15, ground - 1, foot + 12, ground - 1, 7);
    }
  }
  shadow(8, 0, 111, 14, "#1d212742");
  legs(false);
  ink.save();
  ink.translate(sway, height);
  ink.rotate(tilt);
  ink.drawImage(engineShell(pack.engine, pack.rank), -110, -138, 220, 180);
  if (pack.rank) {
    wheel(7, -3, 20, spin * 1.6);
    wheel(34, 1, 9, -spin * 3.2);
    const release = smoothUnit((clock - pack.entry) / 7);
    ink.save();
    ink.translate(-17, 10);
    ink.rotate(release * 2.25);
    ink.translate(17, -10);
    ink.clip(new Path2D("M-20 9Q-19 -29 7 -27Q36 -27 38 6L25 15L-17 16Z"));
    ink.drawImage(engineShell(pack.engine, 0), -110, -138, 220, 180);
    ink.restore();
  }
  ink.restore();
  legs(true);
  const nose = -89 + 18 * brace - 34 * impact,
    level = -31 - 27 * brace + 44 * impact + 14 * fall;
  beam(-64 + sway, height, nose, level, 7, true);
  if (pack.engine === "reaper") {
    for (const offset of [-21, 12]) wheel(nose + offset, level + offset * 0.36, 14, spin);
    for (let index = 0; index < 6; index++) {
      const angle = spin + (index * PI) / 3,
        across = nose + cos(angle) * 15,
        top = level + sin(angle) * 15;
      strut(ink, across - 21, top - 7, across + 12, top + 4, 4, "oak");
    }
  } else if (pack.engine === "dredger") {
    const scoop = casting("scoop", (ctx, _, noise) => {
      const pull = rake(ctx, noise);
      pull(-46, -46, 40, -22, 30, "#724a34");
      pull(-36, -30, 30, 12, 38, "#413738");
      pull(-14, -4, 29, 23, 28, "#6b5141");
      pull(-58, 24, 36, 32, 15, "#51403a");
      pull(-56, 18, 15, 25, 6, "#c5a270");
      pull(-37, -52, 34, -33, 6, "#b58951");
      pull(32, -23, 23, 31, 10, "#99653e");
      pull(-52, 18, -27, 3, 6, "#886143");
    });
    ink.drawImage(scoop, nose - 28, level - 28, 56, 56);
  } else {
    for (let index = 0; index < 5; index++) {
      const across = nose - 13 + index * 6;
      strut(ink, across, level - 8, across - 5, level + 12 + 3 * sin(spin * 2 + index), 5);
    }
  }
  ink.restore();
}

const dronePositions = [
  [31, 39],
  [145, 52],
  [87, 80],
  [94, 129],
  [19, 104],
  [162, 112],
];
function engineEscorts(pack, left, base, clock, remaining, targets, facing, field) {
  const powder = pack.engine === "sower";
  const ice = pack.engine === "dredger";
  const body = casting(
    ice ? "ice drone" : powder ? "powder cart" : "shock drone",
    (ink, _dab, noise) => {
      const pull = rake(ink, noise);
      for (let i = 0; i < 18; i++) {
        const x = i * 5 - 43,
          y = -23 + Math.abs(x) * 0.38;
        pull(x, y, x + 4, 22, 11, "#392d30");
        pull(x, y, x, 11, 8, ["#8e4f30", "#624539", "#855136", "#625346"][i % 4]);
        pull(x - 2, y - 3, x - 3, y + 5 + noise() * 10, 5, "#cc955d");
      }
      for (const y of [-3, 13]) {
        pull(-49, y, 52, y - 4, 11, "#413834");
        pull(-47, y - 4, 40, y - 7, 4, "#9d9276");
      }
      if (powder) {
        for (const [cx, cy] of [
          [-21, -16],
          [18, -18],
          [0, -29],
        ]) {
          for (let i = -4; i <= 4; i++) {
            const x = cx + i * 4;
            const tip = cy - 18 + Math.abs(i) * 3 + noise() * 3;
            pull(cx + i * 2, cy + 11, x, tip, 7, i > 1 ? "#70352a" : i < 0 ? "#c16a32" : "#9c472b");
            pull(x, tip, cx + i * 3, cy, 3, i < 1 ? "#ffca61" : "#f78532");
          }
          pull(cx - 7, cy - 18, cx + 5, cy - 20, 6, "#563b31");
          pull(cx - 4, cy - 20, cx - 10, cy - 29, 4, "#efd78a");
        }
        return;
      }
      if (ice) {
        for (let i = -5; i <= 5; i++) {
          const x = i * 6;
          const tip = -50 + noise() * 18 + Math.abs(x) * 0.35;
          pull(x, -6, x * 1.4 - 6, tip, 10, "#315467");
          pull(x - 2, -9, x * 1.4 - 8, tip, 6, i % 2 ? "#83c0c4" : "#5694a5");
          pull(x * 1.4 - 10, tip, x - 4, tip + 12, 3, "#e1f8ec");
        }
        return;
      }
      for (const x of [-19, 16]) {
        pull(x, -13, x - 6, -44, 13, "#434348");
        for (let i = 0; i < 4; i++) {
          const y = -19 - i * 7;
          pull(x - 14, y, x + 4, y - 2, 6, i % 2 ? "#8b8872" : "#c7b68e");
        }
      }
    },
  );
  for (const [i, drone] of pack.flankers.entries()) {
    const age = clock - (drone.fall ?? Infinity);
    const fall = smoothUnit(age / 9);
    const x = left + (powder ? (i ? 61 : 24) : dronePositions[i][0]);
    const y = base + (powder ? (i ? 9 : 47) : dronePositions[i][1]) + remaining * (i ? 0.08 : 0);
    const height = y - 21 + fall * 15;
    if (targets) targets[i + 2] = [x, height];
    if (age >= 11) continue;
    pen.save();
    pen.globalAlpha *= 1 - smoothUnit((age - 6) / 5);
    ellipse(x, y, 27, 5, "#241d2380");
    pen.save();
    pen.translate(x, height);
    pen.rotate(-0.65 * fall);
    pen.drawImage(body, -32, -32, 64, 64);
    for (const side of [-1, 1]) bearing(pen, side * 14, 11, 10, remaining / 10 + side, 6);
    pen.restore();
    const since = clock - (drone.cast ?? -100);
    if (powder) {
      if (age < 0 || since < 11) {
        const fuse = field
          ? 0
          : orchardRules.frost.retreatThreshold(
              pack,
              i,
              drone.cast ?? town.tick,
              loot.huntTier(town.journeys),
            );
        const hot =
          age >= 0
            ? 1 - since / 11
            : fuse
              ? 0.5 + 0.12 * Math.sin(clock * 1.7)
              : 0.38 + 0.13 * Math.sin(clock / 3 + i);
        const radius = age >= 0 ? (fuse ? 54 : 32) + since * 6 : fuse === 16 ? 62 : fuse ? 46 : 33;
        const fire = pen.createRadialGradient(x, height - 14, 1, x, height - 14, radius);
        fire.addColorStop(0, "#fffaba");
        fire.addColorStop(0.38, "#ff8524");
        fire.addColorStop(1, "#e9380500");
        pen.save();
        pen.globalAlpha *= hot;
        ellipse(x, height - 14, radius, radius, fire);
        pen.restore();
        if (fuse && age < 0) {
          for (let j = 0; j < (fuse === 16 ? 14 : 7); j++) {
            const t = (clock / 10 + j * 0.37) % 1;
            const dx = Math.sin(j * 4.5) * t * 18;
            ellipse(
              x + dx,
              height - 19 - t * 45,
              2.2 * (1 - t),
              5 * (1 - t),
              j % 2 ? "#ff812a" : "#ffdf89",
            );
          }
        }
        pen.globalAlpha *= hot;
        if (age >= 0)
          for (let j = 0; j < 29; j++) {
            const a = j * 2.4;
            const r = (since + 1) * (2 + (j % 7));
            ellipse(
              x + Math.cos(a) * r,
              height - 15 + Math.sin(a) * r * 0.67 - since * 2,
              3 + (j % 4),
              2 + (j % 3),
              j % 2 ? "#fff38e" : "#fe6c19",
            );
          }
      }
      pen.restore();
      continue;
    }
    const charge = drone.windup
      ? smoothUnit(1 - (drone.windup - (clock - (field ?? town).tick)) / 16)
      : 0;
    const flash = since < 5 ? 1 - since / 5 : charge;
    if (flash > 0 && age < 0) {
      const lamp = pen.createRadialGradient(x, height - 17, 1, x, height - 17, 11 + flash * 24);
      lamp.addColorStop(0, "#ecffff");
      lamp.addColorStop(0.24, "#62e3ffb5");
      lamp.addColorStop(1, "#167ce700");
      ellipse(x, height - 17, 36, 36, lamp);
      const victim = (field ?? town).crew[field && since < 4 ? drone.castAim : drone.aim];
      const inReach = field ? victim?.site === pack && victim.state === "fight" : victim?.fighting;
      if ((field || ice || pack.flankers.length > 2) && charge && inReach) {
        const [tx, ty] = field ? basinAim(victim) : shorePoint(victim, victim.progress);
        pen.save();
        pen.globalAlpha *= charge;
        const spark = pen.createRadialGradient(0, 0, 0, 0, 0, 6);
        spark.addColorStop(0, "#edffff");
        spark.addColorStop(0.4, "#58d3ffb8");
        spark.addColorStop(1, "#2293ff00");
        for (let n = 0; n < 6; n++) {
          const t = (n / 6 + clock * 0.08) % 1;
          pen.save();
          pen.translate(
            x + (tx * facing - x) * t,
            height - 17 + (ty - height - 7) * t - 25 * Math.sin(Math.PI * t),
          );
          ellipse(0, 0, 6, 6, spark);
          pen.restore();
        }
        pen.restore();
      }
      if (ice && since < 6 && victim?.fighting) {
        const [tx, ty] = shorePoint(victim, victim.progress);
        const t = smoothUnit(since / 3);
        const px = x + (tx * facing - x) * t;
        const py = height - 17 + (ty - height - 7) * t;
        pen.globalAlpha *= 1 - smoothUnit((since - 3) / 3);
        for (let n = 0; n < 14; n++) {
          const radius = (2 + Math.max(0, since - 2) * 6) * (0.6 + 0.4 * Math.sin(11 * n));
          ellipse(
            px + radius * Math.cos(n * 5),
            py + radius * Math.sin(n * 5),
            3,
            2,
            n % 2 ? "#85dcff" : "#ecffff",
          );
        }
      } else if (
        !ice &&
        since < 4 &&
        (field ? victim?.site === pack : victim?.fighting && victim.knock === drone.cast)
      ) {
        const [tx, ty] = field ? basinAim(victim) : shorePoint(victim, victim.progress);
        let px = x,
          py = height - 17;
        for (let j = 1; j <= 12; j++) {
          const a = j / 12;
          const nx = x + (facing * tx - x) * a;
          const ny =
            height -
            17 +
            (ty - 24 - height + 17) * a +
            (j === 12 ? 0 : Math.sin(j * 14 + Math.floor(clock * 3)) * 7);
          line(px, py, nx, ny, "#418acbbc", 4);
          line(px, py, nx, ny, "#d4feff", 1.6);
          px = nx;
          py = ny;
        }
      }
    }
    pen.restore();
  }
}
