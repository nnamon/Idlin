const harvestArt = new Map();

function yardLoads(name) {
  const layer = new OffscreenCanvas(6 * 144, 128);
  const ink = layer.getContext("2d");
  const { path, rod, disc, wash } = ironwork(ink);
  ink.scale(4, 4);
  for (let index = 0; index < 6; index++) {
    ink.save();
    ink.translate(18 + index * 36, 26);
    disc(1, 0, 13, 3.4, "#111c2291");
    disc(0, 0, 9, 2, "#15151986");
    ink.rotate([-0.085, 0.02, 0.09, -0.04, 0.07, -0.055][index]);
    const dark = "#312126";
    if (name === "Bog oak") {
      for (const [offset, level] of [
        [0, -8],
        [-1, -3.6],
        [2, -5.3],
      ]) {
        ink.save();
        ink.translate(offset, level);
        ink.rotate(0.11 * Math.sin(index * 4 + level));
        rod(-11, 0, 10, -1, 5.7, dark);
        rod(-11, -0.5, 10, -1.5, 3.9, "#4c3933");
        rod(-11, -1.8, 10, -2.8, 0.84, "#a48058");
        disc(-11, 0, 2.2, 2.8, "#b7804e");
        disc(-11, 0, 1.3, 1.7, "#603d2b");
        ink.restore();
      }
      path("M-6 -10L-4 -1M6 -11L8 -2", "#ccb07d", 1.2);
    } else if (name === "Resin" || name === "Pitch") {
      const sap = name === "Resin";
      ink.translate(0, -15);
      const vessel = sap
        ? "M-3 0H3V3Q11 6 5 14Q0 16 -5 14Q-11 6 -3 3Z"
        : "M-7 1Q-9 7 -6 14Q0 16 6 14Q9 7 7 1Z";
      path(vessel, dark, 1.6);
      path(
        vessel,
        sap
          ? wash(-7, 3, 6, 10, "#5d3525", "#d48231", "#8b3f1e", "#422328")
          : wash(-8, 0, 8, 0, "#392825", "#875f41", "#533733", "#2f292a"),
      );
      if (sap) {
        path("M-4 4Q-12 2 -6 10M3 3Q12 1 6 10", "#81482a", 1.4);
        rod(-3, 0, 3, 0, 2.6, "#bf8f57");
        path("M-5 6Q-6 8 -5 9M-3 5L0 4", "#ffdc8a", 1.1);
      } else {
        for (const rib of [-4, 0, 3]) rod(rib, 1, rib - 0.4, 14, 0.63, "#302021");
        path("M-7 4Q0 6 7 4M-7 11Q0 13 7 11", "#22242a", 2);
        path("M-6 3.6L0 4.4M-5 11L0 11.6", "#a29774", 0.66);
        disc(0, 1, 7, 2, "#19191f");
        disc(-2, 0.3, 3, 0.5, "#716563");
      }
    } else {
      const fruit = name === "Pears" || name === "Cider apples";
      const amber = name === "Amber";
      const rise = fruit ? 8 : amber ? 3 : 5;
      ink.translate(0, -rise);
      disc(0, -1, 10, 3.1, dark);
      for (let piece = 0; piece < 12; piece++) {
        const seed = piece * 7.3 + index * 2;
        ink.save();
        ink.translate(
          ((piece % 4) - 1.5) * 4.1 + Math.sin(seed),
          Math.floor(piece / 4) * 2.5 - 6 + Math.cos(seed) * 1.22,
        );
        ink.rotate(0.64 * Math.sin(seed * 3));
        if (fruit) {
          const pear = name === "Pears";
          const shape = pear
            ? "M-1 -2Q0 -4 1 -2C1 0 4 2 0 2.5Q-4 2 -1 -2Z"
            : "M0 -2C4 -3 3 3 0 2Q-3 3 -2.9 -3 0 -2Z";
          path(shape, dark, 0.7);
          path(
            shape,
            pear
              ? wash(-2, -2, 1, 3, "#ffdf85", "#ada143", "#734329")
              : wash(-1, -2, 1, 2, "#f8b775", "#b83225", "#692135"),
          );
          rod(0, -2, -0.6, -3.3, 0.5, "#3b3422");
          if (piece % 3 === 0) path("M-.4 -3Q2 -4 3 -3Q1 -1 -.4 -3", "#6b8539");
        } else {
          const [shadow, face, light] = oreCart[name];
          const shape = "M-3 0L-1 -3L2 -2L3 1L0 2Z";
          path(shape, dark, 0.75);
          path(shape, wash(-1, -2, 1, 2, light, face, shadow));
          path("M-3 0L-1 -3L2 -2L0 -1Z", piece % 3 ? face : light);
        }
        disc(-0.6, -1.1, 0.55, 0.32, "#ffe8afcb");
        ink.restore();
      }
      if (amber || (name === "Silver" && index % 3 !== 1)) {
        path("M-10 -1Q-5 2 2 1L9 -1L7 2Q1 4 -8 2Z", amber ? "#574836" : "#49434a");
        path("M-9 -.5Q-2 2 6 0", amber ? "#cb9852" : "#a4a59a", 0.85);
        disc(-9, -2, 1.8, 1.4, oreCart[name][1]);
        disc(10, 0, 1.4, 1, oreCart[name][2]);
        ink.restore();
        continue;
      }
      const wicker = name === "Pears" || (name === "Cider apples" && index % 2);
      const crate = wicker
        ? "M-10 -1Q0 2 10 -1Q9 9 1 8Q-8 9 -10 -1Z"
        : `M-10 -1Q0 1 10 -1L8 ${rise - 1}Q1 ${rise + 1} -8 ${rise - 1}Z`;
      path(crate, dark, 1);
      path(crate, wash(-9, 0, 8, 0, "#573b2b", "#aa7848", "#603728"));
      for (let row = 1; row < rise; row += 2) path(`M-8 ${row - 1}q8 2 16 0`, "#472829", 0.69);
      if (wicker) {
        for (let rib = -8; rib <= 8; rib += 2) rod(rib, 0, rib * 0.72, 6, 0.6, "#d3a06c");
        if (index % 2 === 0) {
          path("M-9 0C-8 -20 7 -22 9 0", dark, 1.8);
          path("M-9 0C-8 -20 7 -22 9 0", "#cda168", 0.96);
        }
      } else for (const side of [-1, 1]) rod(side * 8, -1, side * 7, rise - 1, 1.55, "#c08e58");
      path("M-10 -1Q0 1 10 -1", "#ddb17d", 0.84);
    }
    ink.restore();
  }
  ink.resetTransform();
  ink.globalCompositeOperation = "source-atop";
  scumble(ink, "M0 0H864V128H0Z", 0, 0, 864, 128, 1.4);
  return layer;
}

function drawHarvest(ink, site, left, base, clock) {
  const name = site.name;
  const positions = yardPositions(site);
  if (!positions) return;
  if (!harvestArt.has(name))
    harvestArt.set(name, { yard: yardPainting(name), loads: yardLoads(name) });
  const { yard, loads } = harvestArt.get(name);
  ink.drawImage(yard, left - 150, base - 116, 300, 140);
  if (name === "Silver" || name === "Pitch") {
    const pitch = name === "Pitch";
    for (let curl = 0; curl < 7; curl++) {
      const phase = (clock * 0.019 + curl / 7) % 1;
      const across = left + (pitch ? -108 : 95) + phase * phase * 20 + Math.sin(phase * 7) * 2;
      const level = base - (pitch ? 94 : 78) - phase * 37;
      const radius = 4 + phase * 13;
      const fog = ink.createRadialGradient(across, level, 0, across, level, radius);
      fog.addColorStop(0, pitch ? "#45434391" : "#cbc6b18a");
      fog.addColorStop(1, "#a7ada100");
      ink.save();
      ink.globalAlpha *= Math.sin(phase * Math.PI) * 0.64;
      ink.fillStyle = fog;
      ink.fillRect(across - radius, level - radius, radius * 2, radius * 2);
      ink.restore();
    }
  }
  for (const [index, [offset, level]] of positions.entries()) {
    if (site.picked & (1 << index)) continue;
    ink.drawImage(loads, index * 144, 0, 144, 128, left + offset - 18, base + level - 26, 36, 32);
  }
}

function yardPainting(name) {
  const layer = new OffscreenCanvas(900, 420);
  const ink = layer.getContext("2d");
  ink.scale(3, 3);
  ink.translate(150, 116);
  const { path, rod, disc, wash } = ironwork(ink);
  const dark = "#281f23",
    wood = "#865334",
    warm = "#d9ab72",
    steel = "#484849";
  function beam(left, top, right, bottom, width, colour = wood) {
    rod(left, top, right, bottom, width + 1.2, dark);
    rod(left, top, right, bottom, width, colour);
    rod(
      left - width * 0.24,
      top - width * 0.28,
      right - width * 0.24,
      bottom - width * 0.28,
      width * 0.2,
      warm,
    );
  }
  function timberPost(across, height) {
    beam(across, 0, across, -height, 4);
    rod(across, -2, across, -8, 5, steel);
    rod(across - 1, -7, across + 1, -7, 1, "#a39477");
    disc(across, -height + 4, 1, 1, dark);
  }
  function shade(across, level, width, depth) {
    for (let ring = 4; ring > 0; ring--)
      disc(across, level, (width * ring) / 4, (depth * ring) / 4, "#121c2440");
  }
  if (name === "Pears") {
    ink.translate(-10, -26);
    shade(-13, 1, 34, 6);
    // A single rear prop keeps the picking ladder clear of the fruiting wood.
    shade(35, -10, 12, 3);
    path("M-26 1L16 -6L35 -12L51 -8L-8 4Z", "#1c242646");
    beam(11, -61, 35, -11, 3.6, "#67462f");
    beam(6, -61, 17, -61, 2.6);
    path("M-13 -9Q6 -1 30 -21", "#33241d", 1.8);
    path("M-13 -9Q6 -1 30 -21", "#c1a16e", 0.74);
    for (const x of [32, 34, 39, 41]) {
      rod(x, -10, x - 1, -14, 1.4, "#516034");
      rod(x, -10, x + 2, -12, 1, "#a7a458");
    }
    for (let rung = 0; rung < 11; rung++) {
      const level = -5 - rung * 5.3;
      beam(-23 + rung * 2.7, level, -8 + rung * 2.35, level, 1.3);
    }
    beam(-27, 1, 6, -64, 2.3);
    beam(-10, 1, 17, -64, 2.3);
    for (const x of [5, 16]) {
      disc(x, -61, 1.8, 1.8, steel);
      disc(x - 0.4, -61.5, 0.84, 0.77, "#ceb487");
    }
    path("M-12 -29Q-25 -41 -28 -18L-20 -12Z", "#4d3324", 1.1);
    path(
      "M-30 -20Q-23 -18 -15 -21L-17 -11Q-22 -9 -28 -11Z",
      wash(-30, 0, -15, 0, wood, warm, "#603723"),
    );
    for (const level of [-19, -16, -13]) rod(-28, level, -17, level, 0.68, "#683f29");
    path(
      "M-8 -40Q-16 -35 -10 -30L-14 -19L-9 -22L-4 -18L-5 -33Q0 -37 3 -38Z",
      wash(-14, 0, 1, 0, "#552e35", "#ad5040", "#d5855f", "#673037"),
    );
    path("M-13 -22L-9 -25L-5 -22", "#e2b578", 0.85);
  } else if (name === "Cider apples") {
    ink.translate(4, -30);
    shade(4, 1, 46, 10);
    for (const side of [-1, 1]) {
      timberPost(side * 20, 47);
      beam(side * 20, -32, side * 10, -43, 3);
    }
    beam(-26, -44, 26, -44, 6);
    beam(0, -26, 0, -56, 5, "#573728");
    for (let level = -56; level < -26; level += 2.3)
      rod(-2.4, level, 2.4, level + 1, 0.74, "#bf9562");
    beam(-23, -53, 22, -59, 2.4);
    beam(-23, -6, 24, -6, 5);
    path(
      "M-15 -24H15V-9Q0 -6 -15 -9Z",
      wash(-15, 0, 15, 0, "#563124", "#c08850", "#81432c", "#402425"),
    );
    for (let rib = -13; rib < 15; rib += 3.3) rod(rib, -24, rib, -9, 0.85, "#321f1e");
    for (const level of [-21, -12]) {
      path(`M-15 ${level}q15 3 30 0`, steel, 2.6);
      path(`M-14 ${level - 0.8}q9 1.7 17 1.5`, "#cdc4a0", 0.65);
    }
    disc(0, -24, 15, 3.6, "#372323");
    disc(0, -25, 13.8, 2.7, "#b47c49");
    beam(-12, -28, 11, -28, 3.9);
    beam(15, -6, 32, -3, 2.4);
    path("M26 -4H39L37 4H28Z", wood);
    disc(32.5, -4, 6.5, 1.9, "#482521");
    disc(32, -4, 4.8, 1.2, "#cc782f");
  } else if (name === "Bog oak") {
    ink.translate(-93, -29);
    shade(4, 1, 39, 9);
    for (const foot of [-18, 16]) {
      beam(foot - 6, 1, foot + 6, -25, 3.5);
      beam(foot + 7, 1, foot - 6, -25, 3.5);
    }
    beam(-22, -11, 21, -11, 2.3);
    beam(-30, -23, 29, -26, 10, "#493433");
    disc(-30, -23, 4.2, 5.6, "#be9061");
    disc(-30, -23, 2.8, 4, "#744a32");
    disc(-30, -23, 1.9, 2.7, "#be9061");
    path("M-25 -21L4 -24M9 -25L28 -27M-20 -25L-12 -25", "#826749", 0.86);
    path("M-5 -24L1 -48L6 -46L-2 -23Z", wash(0, -46, 0, -23, "#32323c", "#b9b7a3", "#605f58"));
    beam(-5, -47, 11, -44, 2.7);
  } else if (name === "Pitch" || name === "Silver") {
    const kiln = name === "Pitch";
    ink.translate(kiln ? -108 : 95, kiln ? -27 : 4);
    shade(2, 0, 37, 9);
    if (!kiln) {
      path("M9 -40L33 -48L39 0L8 0Z", wash(8, 0, 37, 0, "#422c2a", "#82543a", "#47332e"));
      beam(12, -44, 32, -51, 3);
      path("M-6 -61L-5 -82H5L6 -61Z", wash(-5, 0, 6, 0, "#c47a50", "#843f31", "#4f302c"));
      rod(-7, -81, 7, -81, 3.8, dark);
      rod(-7, -83, 6, -83, 1.3, "#c98958");
      for (let row = 0; row < 7; row++) rod(-5, -79 + row * 2, 5, -79 + row * 2, 0.54, "#5a362d");
    }
    path("M-6 -31L-4 -65H6L9 -29Z", wash(-6, 0, 8, 0, "#ad6843", "#814337", "#412e2a"));
    for (let row = 0; row < 9; row++) rod(-4, -62 + row * 3.3, 6, -62 + row * 3.3, 0.52, "#462d29");
    rod(-6, -65, 8, -65, 4, dark);
    rod(-6, -66, 7, -66, 1.25, "#c47a50");
    const brick = kiln
      ? "M-24 0Q-23 -40 0 -41Q22 -41 25 0Z"
      : "M-26 0L-20 -31L-12 -48L11 -48L20 -31L25 0Z";
    path(brick, dark, 2);
    path(
      brick,
      wash(-24, -22, 23, -4, kiln ? "#7c7260" : "#ce8a59", kiln ? "#514539" : "#a05138", "#36282a"),
    );
    ink.save();
    ink.clip(new Path2D(brick));
    for (let row = 0; row < 10; row++) {
      const level = row * 4 - 40;
      path(`M-24 ${level}q25 5 50 0`, "#2019219c", 0.95);
      for (let joint = -24 + (row % 2) * 4; joint < 24; joint += 8)
        rod(
          joint,
          level + 2.3 - joint * joint * 0.004,
          joint + 1,
          level + 6 - joint * joint * 0.004,
          0.75,
          "#291e227c",
        );
    }
    ink.restore();
    scumble(ink, brick, -24, -41, 49, 41, 1.45);
    path("M-10 0L-10 -11C-10 -25 8 -25 8 -11V0Z", "#1c1b20");
    path("M-12 0L-12 -11C-12 -26 10 -26 10 -11V0", kiln ? "#9a8059" : "#d08554", 2);
    disc(-1, -2, 8, 1.8, "#c04b21");
    path("M-6 -2L-4 -6L-2 -3L2 -8L3 -3L6 -4L4 -1Z", "#ffb14d");
    if (kiln) {
      path("M-24 -9Q0 -4 24 -9M-20 -23Q0 -19 20 -23", dark, 2.5);
      beam(10, -3, 28, 3, 2.2);
    }
  } else if (name === "Resin") {
    ink.translate(64, -48);
    shade(2, 1, 48, 9);
    for (const side of [-1, 1]) timberPost(side * 28, 35);
    beam(-32, -31, 32, -31, 3);
    path(
      "M-40 -30L-26 -47L22 -48L38 -31Q25 -26 16 -30Q6 -25 -6 -30Q-17 -25 -25 -30Q-32 -27 -40 -30",
      wash(-25, -46, -21, -27, "#796347", "#dac093", "#b7956d", "#644434"),
    );
    path("M-26 -46L-34 -32M-9 -46L-16 -31M6 -46L6 -31M19 -46L26 -32", "#f4daa1a8", 1.2);
    for (const hook of [-20, -8, 12]) {
      path(`M${hook} -30q-3 16 4 14l1 -3`, dark, 1.5);
      disc(hook, -17, 3.5, 5, "#9c512a");
      disc(hook - 1, -18, 1.6, 2.5, "#e19b46");
    }
    beam(-32, -9, 32, -9, 4);
  } else {
    const tin = name === "Tin";
    ink.translate(tin ? -24 : 6, tin ? -35 : -32);
    shade(-1, 0, 40, 8);
    beam(-23, -3, -23, -16, 3);
    beam(19, -2, 19, tin ? -36 : -23, 3);
    const high = tin ? -34 : -21;
    path(
      `M-35 -16L32 ${high - 8}L30 ${high + 1}L-31 -7Z`,
      wash(-30, -13, 30, high, "#342723", "#776148", "#4b4340"),
    );
    for (let rib = 0; rib < 9; rib++) {
      const level = -15 + ((high + 7) * rib) / 9;
      rod(-31 + rib * 7, level, -29 + rib * 7, level + 7, 1.2, "#b19a70");
    }
    beam(-35, -16, 32, high - 8, 2.3);
    beam(-31, -7, 30, high + 1, 2.8);
    if (tin) {
      timberPost(29, 60);
      path("M17 -47H42L36 -34H23Z", wash(17, 0, 42, 0, "#563c2c", "#aa6d41", "#482923"));
      rod(16, -47, 43, -47, 2, steel);
      rod(20, -40, 39, -40, 1.5, dark);
    }
  }
  ink.resetTransform();
  ink.globalCompositeOperation = "source-atop";
  scumble(ink, "M0 0H900V420H0Z", 0, 0, 900, 420, 1.05);
  return layer;
}
