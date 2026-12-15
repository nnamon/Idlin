const salvageParts = new Map(
  Object.entries(fieldEngines).flatMap(([engine, machine]) =>
    machine.parts.map((name, stage) => [name, { engine, stage }]),
  ),
);

const partPaint = new Map();
function paintSalvage(ink, part) {
  if (!partPaint.has(part)) {
    const surface = new OffscreenCanvas(160, 160);
    const brush = surface.getContext("2d");
    brush.scale(4, 4);
    brush.translate(20, 20);
    castPart(brush, part);
    brush.globalCompositeOperation = "source-atop";
    scumble(brush, "M-20 -20H20V20H-20Z", -20, -20, 40, 40, 1.65);
    let state = 751;
    const sample = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    for (let mark = 0; mark < 1080; mark++) {
      const across = sample() * 38 - 19,
        level = sample() * 38 - 19;
      brush.fillStyle = ["#24152177", "#e9c98263", "#77361d75", "#b8d4c863"][mark % 4];
      brush.fillRect(across, level, 0.2 + sample() * 0.83, 0.16 + sample() * 0.36);
    }
    partPaint.set(part, surface);
  }
  ink.drawImage(partPaint.get(part), -20, -20, 40, 40);
}

function castPart(ink, { engine, stage }, running = null) {
  const { path, rod, disc, wash } = ironwork(ink);
  const soot = "#211d29",
    rim = "#e0c89b",
    rust = "#8e4835",
    moss = "#52837c";
  const iron = wash(-9, -12, 7, 12, "#c9cabc", "#7d9191", "#4b525e", "#292935");
  const copper = wash(-12, -12, 7, 13, "#efc285", "#b97244", "#793d32", "#432e33");
  const bronze = wash(-11, 0, 12, 0, "#594129", "#d6a869", "#87513b", "#3f3136");
  function plate(shape, tone) {
    path(shape, soot, 1.9);
    path(shape, tone);
    scumble(ink, shape, -19, -19, 38, 38, 0.82);
  }
  function flange(left, level, width, height, paint) {
    disc(left, level, width + 0.65, height + 0.65, soot);
    disc(left, level, width, height, paint);
    path(
      `M${left - width} ${level}a${width} ${height} 0 0 1 ${width * 1.47} ${-height * 0.88}`,
      rim,
      0.55,
    );
  }
  function spoke(left, level, end, base, size) {
    rod(left, level, end, base, size + 1.25, soot);
    rod(left, level, end, base, size, "#98634a");
    rod(left - 0.45, level - 0.7, end - 0.45, base - 0.7, 0.6, rim);
  }
  ink.save();
  if (engine === "reaper" && !stage) {
    ink.rotate(-0.16);
    plate("M-17 14V9L-13 6V-3Q-11 -15 0 -15Q11 -15 13 -3V6L17 9V14Z", rust);
    path("M-16 9H16M-12 6L-14 9M11 5L14 9", "#e5a56e", 1.4);
    for (const side of [-1, 1]) flange(13 * side, 11, 1.7, 1, iron);
    flange(0, -2, 11.5, 11.3, iron);
    disc(0, -2, 9.6, 9.5, soot);
    for (let ball = 0; ball < 10; ball++) {
      const angle = (ball * Math.PI) / 5;
      const left = Math.sin(angle) * 8,
        level = Math.cos(angle) * 8 - 2;
      disc(left, level, 1.7, 1.7, ball < 6 ? "#a18a6d" : "#c1b893");
      disc(left - 0.5, level - 0.5, 0.66, 0.7, "#ede2c2");
    }
    flange(0, -2, 5.6, 5.6, bronze);
    disc(0, -2, 3.9, 4, soot);
    path("M-8 4Q-4 10 4 7M-5 -11Q0 -14 5 -11", "#52372f", 0.8);
    path("M-11 -8Q-6 -17 4 -14M-17 10V13", rim, 1.1);
  } else if (engine === "reaper") {
    const carried = running === null;
    const time = running ?? 0;
    const angle = (time < 12 ? time ** 3 / 144 - time ** 4 / 3456 : time - 6) * 0.47;
    const radius = carried ? 11 : 7 + 8 * smoothUnit(time / 12);
    const depth = Math.sin(angle);
    if (carried) ink.rotate(0.2);
    plate("M-7 15V11L-3 9V-13H3V9L7 11V15Z", bronze);
    flange(0, 14, 7, 2, iron);
    for (const side of depth < 0 ? [1, -1] : [-1, 1]) {
      const across = side * radius * Math.cos(angle);
      const level = Math.sqrt(317 - radius * radius) - 13 + side * depth * radius * 0.24;
      spoke(0, -13, across, level, 2.1);
      spoke(0, 7, across * 0.91, level - 3, 1.6);
      ink.save();
      ink.translate(0, level - 1);
      flange(
        across,
        1,
        5,
        5.6,
        wash(across - 4, -3, across + 3, 5, "#f2cd8a", "#ac6943", "#35242c"),
      );
      path(`M${across - 5} 0q4 2 10 .6`, "#573d32", 0.7);
      path(`M${across - 4} -.6q3 1 6 1`, "#edc28d", 0.6);
      disc(across - 1.6, -1.3, 0.8, 0.6, "#ffdf9b");
      ink.restore();
      if (side * depth < 0) path("M-3 -13H3V9H-3Z", bronze);
    }
    flange(0, -14, 4, 2.4, copper);
    flange(0, 7, 4.5, 1.7, copper);
    if (carried) rod(-1, -10, -1, 4, 1.1, rim);
  } else if (engine === "dredger" && !stage) {
    const turn = running ?? 0;
    if (running === null) ink.rotate(-0.5);
    flange(10, 0, 6, 13.5, iron);
    plate(
      "M-10 -10H11Q17 -1 11 10H-10Z",
      wash(0, -10, 0, 10, "#e0c293", "#77675c", "#483936", "#211e27"),
    );
    for (let strand = -8; strand < 12; strand += 2.4) {
      path(`M${strand} -10q7 8 1 20`, "#3c3133", 1.4);
      path(`M${strand} -9q5 4 3 10`, "#dbc3a3", 0.9);
      if (running !== null) {
        const phase = turn + strand * 0.11;
        if (Math.cos(phase) > 0) disc(strand + 2, Math.sin(phase) * 9, 1, 0.8, "#efd3a6");
      }
    }
    flange(-9, 0, 6.8, 13.5, iron);
    flange(-10, 0, 4.3, 9.7, moss);
    for (const level of [-7, 7])
      disc(-10 + Math.sin(turn) * level * 0.43, Math.cos(turn) * level, 0.8, 1.1, "#dbb787");
    flange(-12, 0, 4, 5.5, bronze);
    disc(-13, 0, 2, 3.4, soot);
    if (running === null) {
      path("M9 -7C10 3 0 8 0 14Q-1 17 -6 15", "#261f25", 3.3);
      path("M9 -7C10 3 0 8 0 14Q-1 17 -6 15", "#c5a478", 1.4);
    }
  } else if (engine === "dredger") {
    flange(0, 11, 13, 5, iron);
    plate("M-11 -9Q-4 2 -11 10Q0 15 11 10Q4 2 11 -9Z", bronze);
    for (const level of [1, 4, 7]) {
      path(`M-8 ${level}Q0 ${level + 4} 8 ${level}`, "#35252a", 3);
      path(`M-8 ${level - 1}Q0 ${level + 3} 8 ${level - 1}`, "#be905d", 1.3);
    }
    if (running === null) {
      spoke(-15, -13, 15, -5, 2.8);
      spoke(-14, -3, 14, -14, 2.8);
    } else {
      for (const a of [running, running + Math.PI / 2]) {
        const x = 17 * Math.cos(a),
          y = 6.5 * Math.sin(a);
        spoke(-x, -9 - y, x, -9 + y, 2.8);
      }
    }
    flange(0, -10, 10, 4.3, moss);
    for (const across of [-7, 7])
      disc(
        across * Math.cos(running ?? 0),
        -10 + across * 0.4 * Math.sin(running ?? 0),
        1,
        0.6,
        rim,
      );
    flange(0, -11, 5, 2.6, copper);
    disc(0, -12, 2, 1.3, soot);
  } else if (!stage) {
    ink.rotate(0.39);
    flange(0, 2, 13, 15, bronze);
    flange(0, -1, 13, 15, wash(-10, -13, 4, 12, "#aab7a1", "#54786d", "#2f4544"));
    for (let seed = 0; seed < 8; seed++) {
      ink.save();
      ink.translate(0, -1);
      ink.scale(0.87, 1);
      ink.rotate((seed * Math.PI) / 4);
      path("M0 -13Q-6 -10 0 -5Q6 -10 0 -13Z", "#b4a875", 0.7);
      disc(0, -14, 0.7, 0.7, "#cfb88e");
      path("M0 -13Q-6 -10 0 -5Q6 -10 0 -13Z", soot);
      if ([0, 3, 4].includes(seed)) disc(0, -9, 1.6, 2.6, "#e4ab61");
      ink.restore();
    }
    flange(0, -1, 4.1, 5, copper);
    disc(0, -1, 2, 2.7, soot);
  } else {
    ink.rotate(0.61);
    spoke(0, -17, 0, 17, 4);
    for (const [level, width] of [
      [7, 11],
      [-6, 8],
    ]) {
      const teeth = Array.from({ length: 48 }, (_, index) => {
        const angle = (index * Math.PI) / 24;
        const radius = width + (index % 4 === 1 || index % 4 === 2 ? 2.6 : 0);
        return [Math.cos(angle) * radius, level - 3 + Math.sin(angle) * radius * 0.46];
      });
      for (const offset of [4, 3, 2, 1, 0]) {
        const edge = `M${teeth.map(([left, base]) => `${left} ${base + offset}`).join("L")}Z`;
        if (offset === 4) path(edge, soot, 1.6);
        path(edge, offset ? bronze : copper);
        if (!offset) path(edge, "#d6ad76", 0.6);
      }
      for (const [left, top] of teeth.slice(0, 24).filter((_, index) => index % 4 === 0))
        rod(left, top + 0.6, left, top + 4, 0.8, soot);
      flange(0, level - 4, width * 0.48, 2.3, moss);
    }
    plate("M-3 -10V-16L2 -17L3 -10Z", bronze);
  }
  ink.restore();
}
