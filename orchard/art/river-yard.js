const riverLoads = {
  Opal: [
    [89, -27],
    [68, -31],
    [49, -26],
    [24, -32],
    [13, -18],
    [2, -6],
  ],
  Slate: [
    [97, -17],
    [83, -9],
    [61, -15],
    [43, -5],
    [22, -12],
    [9, -1],
  ],
  Lead: [
    [-80, -35],
    [-57, -28],
    [-34, -26],
    [49, -17],
    [25, -9],
    [7, 1],
  ],
  Quartz: [
    [-82, -20],
    [-67, -12],
    [47, -21],
    [30, -13],
    [12, 5],
    [12, -4],
  ],
  "River glass": [
    [-60, -23],
    [-34, -28],
    [14, -24],
    [35, -14],
    [-23, -13],
    [12, -5],
  ],
};
const riverSheets = new Map();
const oreWagons = new Map();

function paintOreWagon(name, count, rear) {
  const art = new OffscreenCanvas(192, 132);
  const ink = art.getContext("2d");
  ink.scale(4, 4);
  ink.translate(24, 29);
  const { path, disc, wash } = ironwork(ink);
  const dark = "#242329";
  const [stone, mineral, vein] = oreCart[name];
  disc(2, 0, 20, 3.4, "#131e2099");
  strut(ink, -18, -15, 13, -15, 5, "oak");
  strut(ink, -16, -13, 16, -13, 4);
  for (let load = 0; load < count; load++) {
    const offset = (rear ? 1 : -1) * (load - 1) * 9;
    for (let chunk = 0; chunk < 7; chunk++) {
      const seed = chunk * 7 + load * 13 + (rear ? 3 : 0);
      ink.save();
      ink.translate(offset + 3.3 * Math.sin(seed), -18 + chunk * 0.76 - (load === 1 ? 2.2 : 0));
      ink.rotate(Math.sin(seed * 5) * 0.86);
      const edge = "M-3 -1L-1 -3L2 -2L3 .6L.5 2L-2 1Z";
      path(edge, dark, 0.8);
      path(edge, wash(-2, -2, 2, 1, mineral, stone, dark));
      path("M-3 -1L-1 -3L2 -2L.1 -.9L-1 .1Z", chunk % 3 ? mineral : "#867462");
      path("M-2.6 -1.4L-1 -2.8L.5 -2.3M-.7 -.6L.5 .2", vein, 0.58);
      ink.restore();
    }
  }
  if (!rear) for (const hub of [-9, 10]) bearing(ink, hub, -3.6, 4.3, 0, 4);
  strut(ink, -16, -6, 17, -6, 3);
  for (let row = 0; row < 3; row++) {
    const y = -12.5 + row * 2.35;
    strut(ink, -14 + row, y, 18 - row * 1.5, y, 3.2, rear ? "iron" : "oak");
  }
  strut(ink, -18, -17, -13, -8, 5, "oak");
  if (rear) {
    strut(ink, -22, -11, -10, -8, 3, "oak");
    strut(ink, -10, -8, 16, -7, 3, "oak");
    strut(ink, -11, -8, -13, -0.5, 2.7);
    bearing(ink, 6, -6.9, 7.6, 0.3, 10);
  }
  for (const x of rear ? [-12, 15] : [-12, 6, 15]) strut(ink, x, -14, x * 0.84, -6, 2.5);
  return art;
}

function drawOreWagons(ink, site, left, base) {
  const loads = Math.ceil(site.stock / site.yieldSize);
  const carts =
    site.name === "Iron"
      ? [
          [-95, -24, true],
          [-61, -13, false],
        ]
      : [
          [-90, -13, true],
          [-53, -4, false],
        ];
  for (const [offset, level, rear] of carts) {
    const count = Math.min(3, Math.max(0, loads - (rear ? 0 : 3)));
    const key = `${site.name}:${rear}:${count}`;
    if (!oreWagons.has(key)) oreWagons.set(key, paintOreWagon(site.name, count, rear));
    ink.drawImage(oreWagons.get(key), left + offset - 24, base + level - 29, 48, 33);
  }
}

function riverSheet(name) {
  const sheet = new OffscreenCanvas(6 * 96, 96);
  const ink = sheet.getContext("2d");
  const { path, disc, rod, wash } = ironwork(ink);
  ink.scale(3, 3);
  for (let load = 0; load < 6; load++) {
    ink.save();
    ink.translate(16 + load * 32, 24);
    disc(2, 0, 11, 2.8, "#17272577");
    if (name === "Opal") {
      for (const [offset, level, radius] of [
        [-6, -3, 5],
        [5, -4, 6],
        [0, -7, 6],
        [-2, -2, 4],
      ]) {
        const across = offset + Math.sin(load * 7 + level) * 2;
        ink.save();
        ink.translate(across, level);
        ink.rotate(Math.sin(load * 13 + offset) * 0.65);
        path(
          `M-${radius} -1L-2 -5 3 -4 ${radius} 0 2 3 -4 2Z`,
          wash(-1, -5, 0, 3, "#cebc94", "#77695d", "#3a3534"),
        );
        path(
          "M-4 -1L-2 -4 2 -3 4 -1 0 0 -2 1Z",
          wash(-3, -4, 2, 0, "#877477", "#9ed5bb", "#587b87", "#886067"),
        );
        path("M-3 -2L-1 -3 1 -2M3 -2L2 0", "#fceaca", 0.6);
        ink.restore();
      }
    } else if (name === "Slate") {
      const height = [3, 5, 2, 7, 4, 3][load];
      for (let slab = 0; slab < height; slab++) {
        ink.save();
        ink.translate(Math.sin(slab * 8 + load) * 1.7, -slab * 1.85);
        ink.rotate(Math.sin(load * 13 + slab) * 0.14);
        const edge = 11 - ((load + slab * 3) % 5);
        path(`M-11 -5L${edge} -6V-3L${edge - 3} -1 -8 0 -11 -2Z`, "#292b36");
        path(
          `M-11 -5L-7 -8L${edge - 2} -8 ${edge} -5 ${edge - 3} -3 -4 -3 -5 -2 -9 -2Z`,
          wash(-8, -8, 5, -2, "#4d5360", "#858e94", "#5b6876"),
        );
        path(`M-9 -2L-5 -2 -4 -3 ${edge - 4} -3M-6 -7L-3 -6 -4 -4`, "#dbd5beaa", 0.52);
        rod(-7, -4, 3, -6, 0.55, "#41465b");
        ink.restore();
      }
    } else if (name === "Lead") {
      for (let row = 0; row < 3; row++) {
        ink.save();
        ink.translate(row === 1 ? -3 : 0, -row * 3.6);
        path("M-8 -3H6V1H-8Z", wash(0, 0, 0, -3, "#252c33", "#626978"));
        path("M6 -3L11 -6V-2L6 1Z", "#283039");
        path("M-8 -3L-3 -6H11L6 -3Z", row === 2 ? "#a5acb4" : "#747c86");
        rod(-8, -3, 4, -3, 0.6, "#dfdbbf");
        rod(1, -3, 6, -6, 0.8, "#50463d");
        rod(1, -3, 1, 1, 0.9, "#3f3226");
      }
    } else if (name === "Quartz") {
      for (let chip = 0; chip < 14; chip++) {
        disc(
          Math.cos(chip * 7 + load) * 10,
          Math.sin(chip * 3) * 1.6,
          2.2,
          1.2,
          chip % 2 ? "#736054" : "#ab967f",
        );
      }
      for (const [root, lean, height] of [
        [-5, -0.6, 10],
        [0, -0.1, 15],
        [4, 0.5, 9],
        [-2, 0.32, 7],
      ]) {
        ink.save();
        ink.translate(root, 0);
        ink.rotate(lean + Math.sin(load * 5 + root) * 0.22);
        const tip = -height + Math.cos(load * 2 + root) * 2;
        path(
          `M-2.5 0V${tip + 3}L0 ${tip}L2.4 ${tip + 3}V0Z`,
          wash(0, tip, 0, 0, "#f4e4d9", "#cbb0a6", "#7b6060", "#523f40"),
        );
        path(`M-2.5 ${tip + 3}L0 ${tip + 4}L-0.6 -1L-2 0Z`, "#ffecd6a0");
        path(`M0 ${tip}L2.4 ${tip + 3}L0 ${tip + 4}L-2.5 ${tip + 3}Z`, "#fff1dc");
        rod(1, tip + 4, 2, -3, 0.65, "#ead7c198");
        ink.restore();
      }
    } else if (name === "Salt") {
      const [heap, lit] = [
        ["M-10 0L-6 -4L-4 -9L0 -10L3 -6L6 -6L11 0Z", "M-10 0L-4 -9L0 -10L-2 -4L1 -2Z"],
        ["M-12 0L-5 -6L0 -6L3 -9L10 -2L12 0Z", "M-12 0L-5 -6L0 -6L-2 -2L3 -9L2 -2Z"],
        ["M-8 0L-3 -7L2 -15L5 -14L10 0Z", "M-8 0L2 -15L4 -14L1 -8L2 -6L-3 -2Z"],
        ["M-13 0L-7 -4L-2 -5L5 -4L12 0Z", "M-13 0L-7 -4L0 -5L-2 -2L4 -1Z"],
        ["M-9 0L-7 -8L-3 -10L1 -8L4 -9L10 0Z", "M-9 0L-7 -8L-3 -10L-2 -6L2 -7L-2 -1Z"],
        ["M-11 0L-6 -5L-2 -12L1 -13L6 -5L11 0Z", "M-11 0L-2 -12L1 -13L-2 -7L0 -4L-4 -4L-3 -2Z"],
      ][load];
      path(heap, wash(0, -12, 1, 2, "#e2d7b9", "#a29f91", "#555c56"));
      path(lit, "#eee6d2");
      ink.save();
      ink.clip(new Path2D(heap));
      for (let grain = 0; grain < 130; grain++) {
        disc(
          Math.sin(grain * 14 + load) * 10,
          -(grain % 14),
          1.2,
          0.62,
          grain % 3 ? "#fff9e54f" : "#63574c41",
        );
      }
      ink.restore();
      for (let clod = 0; clod < 25; clod++)
        disc(
          12 * Math.sin(clod * 7 + load),
          Math.cos(clod) * 1.5,
          1.2,
          0.65,
          clod % 2 ? "#dbd3b9" : "#928b7c",
        );
    } else {
      for (let shard = 0; shard < 7; shard++) {
        ink.save();
        ink.translate(Math.sin(shard * 5 + load) * 7, -4 + shard * 0.65);
        ink.rotate(Math.sin(load + shard * 3) * 1.4);
        const tip = -3 - ((shard * 3 + load) % 6);
        path(
          `M-3 0L-2 ${tip + 2}L2 ${tip}L3 -3L2 1Z`,
          wash(-3, tip, 3, 1, "#91b8a7", "#43766c", "#234b47", "#162d2e"),
        );
        path(`M-2 ${tip + 2}L2 ${tip}L1 ${tip + 3}L-1 -3Z`, "#b7e7ce5c");
        rod(-2, tip + 2, 1, tip, 0.54, "#f7ecc6");
        ink.restore();
      }
      if (load % 2) {
        path("M-9 -2L-6 2L6 3L10 -3Q2 0 -9 -2", wash(0, -3, 0, 3, "#ae8654", "#4f3829", "#302724"));
        path("M-9 -2Q1 0 10 -3M-5 0L2 1", "#dfbd84", 0.72);
      }
    }
    ink.restore();
  }
  return sheet;
}

function quarryWater(ink, clock) {
  const { rod, disc } = ironwork(ink);
  for (let strand = 0; strand < 42; strand++) {
    const beat = (clock * 0.091 + strand * 0.618) % 1;
    const edge = Math.sin(strand * 45) * 7;
    const start = -293 + edge + beat * 12;
    const level = -120 + beat * 32 + beat * beat * 100;
    ink.globalAlpha = 0.52 * Math.sin(beat * Math.PI);
    rod(start, level, start + 1.3, level + 4 + beat * 10, 0.68 + (strand % 3) * 0.3, "#fefff2");
    const splash = (clock * 0.18 + strand * 0.415) % 1;
    ink.globalAlpha = 0.78 * (1 - splash);
    disc(
      -278 + edge * 2.6 * (0.3 + splash),
      19 - 47 * splash * (1 - splash) + Math.sin(strand) * 3,
      1.4,
      1.1,
      "#e9f7ed",
    );
  }
  for (let wave = 0; wave < 4; wave++) {
    const phase = (clock * 0.038 + wave / 4) % 1;
    ink.globalAlpha = 0.5 * (1 - phase);
    ink.beginPath();
    ink.ellipse(-277, 20, 18 + phase * 39, 3 + phase * 12, 0, 0.24, 2.95);
    ink.lineWidth = 1.2;
    ink.strokeStyle = "#e5eee1";
    ink.stroke();
  }
  ink.globalAlpha = 1;
}

function tarnWater(ink, clock) {
  const { rod } = ironwork(ink);
  for (const [left, base] of [
    [-354, -53],
    [-227, -53],
    [-105, -143],
    [57, -102],
    [218, -146],
    [327, -144],
  ]) {
    for (let row = 0; row < 8; row++) {
      const phase = clock * 0.105 + row * 1.72 + base;
      const start = left + Math.cos(row * 14 + left) * 22 + Math.sin(phase) * 4;
      const top = base + row * 3 + Math.sin(phase * 0.74);
      ink.globalAlpha = 0.26 + Math.cos(phase) * 0.25;
      rod(start, top, start + 7 + 5 * Math.sin(phase), top + 0.4, 0.94, "#fffbe2");
    }
  }
  for (const [left, base, offset] of [
    [-354, -53, 0],
    [-227, -53, 0.4],
    [109, -126, 0.7],
  ]) {
    const phase = (clock * 0.022 + offset) % 1;
    ink.globalAlpha = 0.56 * (1 - phase);
    ink.beginPath();
    ink.ellipse(left, base, 4 + 24 * phase, 1 + 7 * phase, 0, 0.12, Math.PI - 0.2);
    ink.lineWidth = 0.9;
    ink.strokeStyle = "#dce3d2";
    ink.stroke();
  }
  ink.globalAlpha = 1;
}

function drawOreCable(ink, site, clock) {
  for (const offset of [7, 0])
    winchLine(ink, -195, -230 + offset, -83, -211 + offset, 76, -311 + offset);
  for (const t of [0.28, 0.73]) {
    const x = -195 + 224 * t + 47 * t * t;
    const y = -230 + 38 * t - 119 * t * t;
    ink.save();
    ink.translate(x, y);
    ink.rotate(Math.atan2(38 - 238 * t, 224 + 94 * t));
    strut(ink, -5, -2, 5, -2, 3);
    for (const at of [-4, 4]) bearing(ink, at, -2, 3.5);
    ink.restore();
    ink.save();
    ink.translate(x, y);
    // A shock reaches the cradle nearest the headframe first.
    const age = site.spent ? Math.max(0, clock - site.fall - 11 - (1 - t) * 3) : 0;
    const swing = Math.sin(age * (0.46 + t * 0.12)) * 0.39 * Math.exp(-age * 0.105);
    ink.rotate(swing + 0.034 * Math.sin(clock * 0.19 + t * 5));
    strut(ink, 0, -2, 0, 14, 3.5);
    for (const side of [-1, 1]) strut(ink, 0, 10, side * 12, 21, 2.8);
    for (let x = -12; x <= 12; x += 4) strut(ink, x, 20, x * 0.73, 35, 5, "oak");
    strut(ink, -10, 33, 10, 33, 3);
    strut(ink, -13, 24, 13, 24, 2);
    fittingBoss(ink, 0, 20, 15, 3.4, "brass");
    fittingBoss(ink, 0, 20, 13, 2, "bore");
    ink.restore();
  }
}
function drawRiverLoads(ink, site, left, base, clock) {
  if (site.name === "Copper" || site.name === "Iron") return drawOreWagons(ink, site, left, base);
  const salt = site.name === "Salt";
  const loads = salt ? saltHeaps : riverLoads[site.name];
  if (!loads) return;
  if (!riverSheets.has(site.name)) riverSheets.set(site.name, riverSheet(site.name));
  const sheet = riverSheets.get(site.name);
  ink.save();
  ink.translate(left, base);
  if (site.name === "Lead") drawOreCable(ink, site, clock);
  if (site.name === "Slate") tarnWater(ink, clock);
  if (site.name === "Opal") {
    const { rod, disc, path } = ironwork(ink);
    for (const root of [-29, -23, -11, 8, 12, 19, 21, 28]) {
      const across = 44 + root * 1.4;
      path(
        `M${44 + root} -257Q${across} -254 ${across} -211`,
        "#c5dadd91",
        1.1 + Math.abs(root % 3) * 0.53,
      );
      const part = (clock * 0.25 + Math.abs(root) * 0.37) % 1;
      const next = Math.min(part + 0.075, 1);
      rod(
        across - (1 - part) ** 2 * root * 0.4,
        -257 + part * (6 + 40 * part),
        across - (1 - next) ** 2 * root * 0.4,
        -257 + next * (6 + 40 * next),
        0.94,
        "#e8fffdaf",
      );
      disc(across, -211 + part * 6, 2 + part * 9, 0.83, `rgba(225,255,243,${1 - part})`);
    }
  }
  if (site.name === "Quartz") quarryWater(ink, clock);
  if (site.name === "Salt") {
    drawSaltHouse(ink, site, clock);
    const { rod } = ironwork(ink);
    for (const [across, level] of [
      [-68, -53],
      [-49, -31],
      [-32, -16],
      [29, -39],
    ]) {
      for (let glint = 0; glint < 4; glint++) {
        const phase = clock * 0.21 + glint * 3.4 + level;
        const start = across + Math.sin(phase) * 5;
        ink.globalAlpha = 0.31 + 0.26 * Math.cos(phase * 1.6);
        rod(start, level + glint, start + 6 + Math.sin(phase) * 3, level + glint, 0.72, "#fffde4");
      }
    }
    ink.globalAlpha = 1;
  }
  for (const [index, [across, level]] of loads.entries()) {
    if (salt ? site.picked & (1 << index) : index * site.yieldSize >= site.stock) continue;
    ink.drawImage(sheet, index * 96, 0, 96, 96, across - 16, level - 24, 32, 32);
  }
  ink.restore();
}
