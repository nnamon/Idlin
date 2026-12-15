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
  const { path, disc, rod, wash } = ironwork(ink);
  let seed = 91;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const dark = "#171d26",
    rim = "#e2bd85",
    oxide = "#853e27",
    brass = wash(0, -22, 0, 14, "#f8dda4", "#a45a33", "#503432");
  const enamel = wash(0, -55, 0, 15, "#f1e1bb", "#bdbda5", "#87968e", "#424953", "#2b262a");
  const red = wash(0, -75, 0, 9, "#f99d60", "#be4c2c", "#692e25", "#351f23");
  const green = wash(0, -65, 0, 5, "#9ab4a4", "#45756e", "#234244", dark);
  function stack(left, top) {
    rod(left, -24, left, top, 9, dark);
    rod(left - 2, -24, left - 2, top, 3, "#84614c");
    for (const level of [top, top + 7, top + 26]) {
      disc(left, level, 6, 2, dark);
      disc(left, level - 1, 6, 1.4, "#a17856");
    }
    disc(left, top - 1, 4, 1, "#191a20");
  }
  stack(47, -76);
  stack(58, -64);
  path("M-75 -21L54 -28L84 -11L70 11L-48 17L-77 5Z", dark);
  for (let index = 0; index < 6; index++) {
    const left = -52 + index * 20;
    rod(left, 8, left + 14, -8, 4, "#80513a");
    rod(left, 6, left + 14, -10, 1, rim);
  }
  for (const level of [-21, -15, -9])
    path(`M-66 ${level}Q-78 39 26 ${level + 21}T73 ${level}`, dark, 3);
  if (kind === "sower") {
    for (const left of [-32, 6, 44]) {
      path(`M${left - 21} -62h42l-8 48 -12 20h-6l-10 -19Z`, green);
      disc(left, -62, 22, 7, rim);
      disc(left, -63, 21, 6, "#583c30");
      for (let index = 0; index < 92; index++)
        disc(
          left + random() * 34 - 17,
          -63 + random() * 6 - 5,
          1.7,
          1,
          random() < 0.5 ? "#bb813a" : "#f2ca6d",
        );
      for (const level of [-52, -27]) path(`M${left - 17} ${level}q18 7 34 0`, brass, 3);
      rod(left - 14, -53, left - 8, -16, 1.5, "#bdd6b795");
    }
  } else if (kind === "dredger") {
    for (const level of [0, 8]) {
      const frame = `M-72 ${level}L36 ${-103 + level}L84 ${level - 14}Z`;
      path(frame, dark, 8);
      path(frame, red, 5);
      path(frame, rim, 1);
    }
    for (let index = 0; index < 7; index++) {
      const top = -94 + index * 12;
      rod(36 - index * 13, top, 36 + index * 6, top + 7, 3, "#733e2e");
    }
    disc(36, -99, 10, 10, dark);
    disc(36, -99, 7, 7, brass);
    path("M-61 -22L55 -46L90 -35L79 2L-60 7Z", green);
    for (let index = 0; index < 9; index++) rod(19 + index * 7, -30, 16 + index * 7, -7, 3, dark);
  } else {
    const tank = "M-42 -16Q-58 -57 -29 -64Q13 -72 55 -52C88 -40 89 -4 63 4L-37 6Z";
    path(tank, dark, 4);
    path(tank, enamel);
    ink.save();
    ink.clip(new Path2D(tank));
    path("M-48 -35Q25 -48 87 -28L86 -12Q41 -29 -49 -20Z", red);
    for (const left of [-17, 17, 50, 65]) {
      path(`M${left} -67q24 21 9 75`, "#36281fc9", 2.5);
      path(`M${left + 1} -67q24 21 9 75`, "#fff1c3ab", 0.7);
      for (let index = 0; index < 12; index++)
        disc(left + 1 + index * 0.86 + 7 * Math.sin(index * 0.25), -59 + index * 5, 0.7, 0.7, dark);
    }
    for (let index = 0; index < 58; index++) {
      const left = random() * 123 - 43,
        top = -51 + random() * 38;
      rod(left, top, left + random(), top + random() * 18, random() * 2, "#7e341f59");
      disc(left, top, random() * 2, random() * 1.7, "#612e23ac");
    }
    ink.restore();
    path("M-30 -63Q6 -72 53 -52", "#fff4cb", 1.7);
    for (const left of [-22, -6, 10, 26, 42]) rod(left, -61, left, -77 + left * 0.12, 1.7, dark);
    path("M-22 -80Q18 -80 42 -72", dark, 2);
    path("M-22 -81Q18 -81 42 -73", rim, 0.8);
    for (let index = 0; index < 9; index++)
      rod(42 + index * 1.7, -13, 46 + index * 1.7, -21, 1.1, dark);
    path("M-10 -52L8 -52L3 -48L-5 -48Z", "#643127");
    ink.font = "bold 10px Georgia";
    ink.fillStyle = "#fff0cc";
    ink.fillText("17", -6, -30);
  }
  path("M-81 -13L-74 -52L-52 -62L-25 -52L-28 -5L-63 0Z", dark, 4);
  path("M-81 -13L-74 -52L-52 -62L-25 -52L-28 -5L-63 0Z", kind === "dredger" ? red : green);
  path(
    "M-79 -26L-74 -50L-55 -55L-33 -49L-35 -25L-58 -22Z",
    wash(-63, -56, -58, -23, "#b6ded7", "#517482", "#1b3540", "#e49b45"),
  );
  for (const left of [-69, -56, -43]) {
    rod(left, -54, left - 3, -22, 3, dark);
    rod(left - 1, -54, left - 4, -22, 0.8, rim);
  }
  path("M-82 -51L-65 -64L-39 -64L-21 -56L-29 -50L-56 -54Z", dark, 3);
  path("M-82 -52L-65 -65L-39 -65L-21 -57L-29 -51L-56 -55Z", brass);
  path("M-85 -21L-63 -15L-29 -19", rim, 1.4);
  for (const left of [-77, -66]) {
    disc(left, -16, 5, 5, dark);
    disc(left, -17, 3.4, 3.3, "#c87937");
    disc(left - 1, -18, 2.3, 2, "#ffefad");
  }
  for (let index = 0; index < 8; index++) {
    const left = 37 + index * 3;
    rod(left, 9, left - 5, 22, 1.3, "#8e5941");
  }
  if (!open) {
    path("M-18 8Q-17 -27 7 -25Q34 -25 36 5L25 13L-15 14Z", dark, 4);
    path("M-18 8Q-17 -27 7 -25Q34 -25 36 5L25 13L-15 14Z", red);
    path("M-17 6Q-8 -39 25 -17", rim, 1.2);
    for (let level = -10; level < 8; level += 4) rod(-6, level, 18, level - 1, 1.8, dark);
  }
  for (let index = 0; index < 48; index++) {
    const left = -72 + random() * 40,
      top = -61 - random() * 6;
    const length = random() * 17;
    rod(left, top, left + 3, top - length, 0.6, "#655d39");
    for (let stem = 0; stem < 7; stem++)
      disc(
        left + random() * 8 - 4,
        top + random() * 5 - 3,
        random() * 3,
        1.6,
        ["#35402c", "#64713a", "#92924a"][stem % 3],
      );
    if (index % 4 === 0) disc(left + 3, top - length, 1.5, 1.25, index % 8 ? "#edd7a1" : "#c64622");
  }
  ink.globalCompositeOperation = "source-atop";
  for (let index = 0; index < 16500; index++) {
    const left = random() * 190 - 95,
      top = random() * 151 - 115;
    rod(
      left,
      top,
      left + random() * 2,
      top - random() * 1.3,
      random() * 1.2,
      ["#24162840", "#fce5b731", "#52444540"][index % 3],
    );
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
  const { disc, rod, path } = ironwork(ink);
  const { sin, cos, PI } = Math;
  const dark = "#201e26",
    wood = "#714334",
    gold = "#daa364";
  const { size, turn, stride, fall, impact, brace, sway, height, tilt } = enginePose(
    pack,
    clock,
    remaining,
  );
  ink.translate(left + 99 * size, base - 3);
  ink.scale(size, size);
  const spin =
    (pack.spent ? pack.fall + 9 * fall : clock) * (pack.engine === "sower" ? 0.09 : 0.15);
  function wheel(across, level, radius, rotation) {
    disc(across, level, radius + 2, radius + 2, dark);
    disc(across, level, radius, radius, wood);
    disc(across, level, radius - 2, radius - 2, "#2a2426");
    for (let index = 0; index < 8; index++) {
      const angle = rotation + (index * PI) / 4;
      rod(across, level, across + cos(angle) * radius, level + sin(angle) * radius, 2.5, "#a76942");
    }
    disc(across, level, 5, 5, dark);
    disc(across, level - 1, 3, 3, gold);
  }
  function beam(start, top, end, bottom, width, near) {
    rod(start, top, end, bottom, width + 3, dark);
    rod(start, top, end, bottom, width, near ? "#864931" : "#443738");
    rod(start - 2, top - 1, end - 2, bottom - 1, width * 0.22, near ? "#dbb87d" : "#856b50");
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
      disc(foot, near ? 6 : -13, 20, 3.6, "#1c1c22a0");
      beam(hip, top, knee, level, 12, near);
      beam(knee, level, foot, ground - 5, 8, near);
      rod(knee - side * 9, level, foot - side * 6, ground - 7, 4, dark);
      rod(knee - side * 9, level, foot - side * 6, ground - 7, 1.6, "#a7aca2");
      for (const [across, base, radius] of [
        [hip, top, 10],
        [knee, level, 8],
        [foot, ground - 6, 5],
      ]) {
        disc(across, base, radius, radius, dark);
        disc(across - 1, base - 1, radius * 0.7, radius * 0.7, near ? gold : wood);
        disc(across, base, radius * 0.46, radius * 0.46, "#383238");
      }
      rod(foot - 13, ground, foot + 9, ground, 6, dark);
      rod(foot - 12, ground - 2, foot + 8, ground - 2, 2, near ? "#af7952" : wood);
    }
  }
  disc(8, 0, 111, 14, "#1d212742");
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
      rod(across - 21, top - 7, across + 12, top + 4, 2.6, wood);
      rod(across - 21, top - 8, across + 12, top + 3, 0.8, gold);
    }
  } else if (pack.engine === "dredger") {
    ink.translate(nose, level);
    path("M-19 -18L18 -10L9 15L-25 11L-7 3Z", dark);
    path("M-16 -16L14 -9L8 10L-12 8L-3 3Z", wood);
    rod(-23, 11, 9, 15, 2, gold);
  } else {
    for (let index = 0; index < 5; index++) {
      const across = nose - 13 + index * 6;
      rod(across, level - 8, across - 5, level + 12 + 3 * sin(spin * 2 + index), 4, dark);
      rod(across, level - 8, across - 4, level + 6, 1, gold);
    }
  }
  ink.restore();
}
