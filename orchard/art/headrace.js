let millBank, millRotor;

function paintMillBank() {
  const sheet = new OffscreenCanvas(540, 408);
  const ink = sheet.getContext("2d");
  ink.scale(2, 2);
  ink.translate(151, 169);
  const { path, rod, disc, wash } = ironwork(ink);
  let seed = 391;
  const grain = (span) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (span * seed) / 4294967296;
  };
  function shade(left, top, width, height, tone) {
    ink.save();
    ink.translate(left, top);
    ink.scale(width, height);
    const veil = ink.createRadialGradient(0, 0, 0, 0, 0, 1);
    veil.addColorStop(0, tone);
    veil.addColorStop(1, tone.slice(0, 7) + "00");
    disc(0, 0, 1, 1, veil);
    ink.restore();
  }
  function surface(shape, top, bottom, colours, stone = false) {
    path(shape, wash(0, top, 0, bottom, ...colours));
    ink.save();
    ink.clip(new Path2D(shape));
    for (let row = top; row < bottom; row += stone ? 5 : 3) {
      for (let start = -100 - grain(11); start < 96; ) {
        const width = stone ? 6 + grain(8) : 1 + grain(8);
        const level = row + grain(1.2);
        if (stone) {
          rod(start, level, start + width - 0.5, level, 0.78, "#241d244c");
          rod(start, level, start, level + 4.7, 0.65, "#241d244d");
          rod(start + 0.5, level + 0.8, start + width - 0.8, level + 0.8, 0.7, "#ffe2b74a");
        }
        rod(
          start + 0.6,
          level + 1.5,
          start + width - 0.8,
          level + grain(2),
          grain(2) + 0.4,
          grain(1) > 0.46 ? "#fff2c727" : "#2014212e",
        );
        start += width;
      }
    }
    ink.restore();
  }
  function beam(shape, width = 3) {
    path(shape, "#281d20", width + 0.9);
    path(shape, "#644231", width);
    ink.save();
    ink.translate(-0.5, -0.7);
    path(shape, "#c3925b", width * 0.25);
    ink.restore();
  }
  function lattice(left, base, height, lit) {
    ink.save();
    ink.translate(left, base);
    const pane = `M-5 0V${-height}q5 -5 10 0V0Z`;
    path(pane, "#382823", 3);
    path(
      pane,
      wash(0, -height, 0, 0, "#211d24", lit ? "#f7bf6f" : "#4d6668", lit ? "#9c5429" : "#213032"),
    );
    for (const offset of [-2, 1]) rod(offset, -height, offset, 0, 0.9, "#2b2022");
    rod(-5, -height * 0.68, 5, -height * 0.68, 1.2, "#362724");
    rod(-7, 1, 7, 1, 1.7, "#ccb286");
    if (lit) shade(-1, -6, 15, 19, "#fcac543b");
    ink.restore();
  }
  shade(-12, 0, 126, 28, "#07191cb5");
  surface(
    "M-92 -2L8 -4L12 12L-9 19L-64 16L-83 24L-107 13Z",
    -4,
    24,
    ["#4b473a", "#82765e", "#9f9171", "#716b56"],
    true,
  );
  for (let mark = 0; mark < 310; mark++) {
    const along = grain(119) - 106;
    const edge = along < -60 ? 19 + Math.sin(along * 0.12) * 5 : 17 + Math.cos(along * 0.11) * 2;
    disc(
      along,
      edge + grain(8) - 4,
      grain(3.3),
      grain(1.7),
      ["#625e43a3", "#c1b37da8", "#454a31b0", "#948764a1"][Math.floor(grain(4))],
    );
  }
  shade(-19, 2, 99, 7, "#262320bb");
  shade(49, -6, 64, 38, "#0f2429ee");
  for (let mark = 0; mark < 245; mark++) {
    const across = grain(75) + 12,
      level = grain(27) - 5;
    disc(across, level, grain(5), 0.6 + grain(0.6), grain(1) < 0.6 ? "#26373d5a" : "#af9b7463");
  }
  surface(
    "M-62 -36L12 -39L67 -37L65 2L12 8L-62 4Z",
    -39,
    8,
    ["#383031", "#88775c", "#4b483c", "#2b3030"],
    true,
  );
  path("M11 7V-31Q36 -60 63 -35V3Z", "#191f22");
  surface("M-53 -3V-72L-23 -118L9 -72V-3Z", -119, -3, [
    "#44352e",
    "#b6a078",
    "#dfcba1",
    "#907455",
    "#806349",
  ]);
  surface("M9 -4V-76L70 -82V-11Z", -82, -7, ["#251f23", "#75593e", "#4f3b31", "#352c2a"]);
  beam("M-53 -3V-72M8 -3V-75M-54 -38H9L70 -46M-54 -70H9L70 -78M-52 -6H8");
  beam("M-48 -69L-24 -84L5 -69M-23 -109V-72M-37 -88V-71M-9 -87V-71", 2);
  beam("M-47 -39V-69M2 -39V-68M-23 -39V-69M-51 -33L-39 -9M-4 -7L7 -33", 2);
  for (const across of [14, 33, 52, 69]) beam(`M${across} ${-72 - across * 0.12}v33`, 2.5);
  lattice(-36, -47, 15, false);
  lattice(-10, -47, 15, true);
  lattice(23, -49, 14, true);
  lattice(42, -51, 14, false);
  lattice(60, -53, 14, false);
  path("M-35 0V-31Q-24 -39 -13 -31V0Z", "#241d20");
  for (let plank = -32; plank < -14; plank += 3)
    rod(plank, -29, plank, -2, 2.6, plank < -23 ? "#4d342a" : "#805137");
  beam("M-33 -28H-15M-33 -5H-15M-22 -27L-15 -6", 1.7);
  for (let step = 0; step < 3; step++)
    rod(-37 - step * 2, step * 2, -12 + step * 2, step * 2, 1.7, "#b8a384");
  surface("M-24 -118L35 -125L80 -80L8 -68Z", -125, -68, [
    "#3a4c51",
    "#4a6168",
    "#394950",
    "#26323a",
  ]);
  for (let row = 0; row < 13; row++) {
    const across = -22 + row * 2.4,
      level = -116 + row * 3.85;
    for (let tile = 0; tile < 60 + row * 0.72; tile += 4 + grain(2)) {
      const high = level - tile * 0.145;
      rod(
        across + tile,
        high,
        across + tile + 3.6,
        high - 0.6,
        0.5 + grain(1),
        grain(1) < 0.45 ? "#111f2c75" : "#bdc7b062",
      );
    }
  }
  beam("M-60 -64L-24 -120L10 -67L79 -79M-24 -120L36 -127", 3.6);
  path("M36 -126L79 -80", "#282831", 2);
  path("M-22 -120L36 -127", "#efc993", 1.15);
  path("M-1 -90L9 -108L21 -93V-85L1 -82Z", "#594230");
  path("M9 -108L24 -110L36 -97L21 -92Z", "#45595c");
  beam("M-2 -90L9 -109L22 -92L35 -96", 1.5);
  lattice(10, -86, 10, true);
  surface("M41 -111V-139H52V-101Z", -140, -101, ["#5f4035", "#a56847", "#52362b"], true);
  beam("M39 -139H54M40 -135H53", 2);
  path("M-30 -81V-94Q-24 -100 -18 -94V-81Z", "#1d2525");
  beam("M-25 -92L-52 -87M-24 -84L-42 -89", 2);
  disc(-51, -87, 3.1, 3.1, "#271f1e");
  disc(-51, -87, 1.6, 1.6, "#c5975c");
  beam("M9 -41L78 -49L84 -44L12 -35M65 -43V-3M77 -45V-7", 3);
  for (let index = 0; index < 8; index++)
    rod(11 + 9 * index, -38 - index, 12 + 9 * index, -31 - index, 2, "#43322b");
  for (const [left, top, span, depth] of [
    [-56, -60, 7, 24],
    [-48, -71, 12, 9],
    [0, -40, 9, 7],
    [8, -35, 4, 15],
    [66, -75, 11, 13],
    [74, -65, 5, 18],
    [-52, 0, 20, 5],
    [1, 2, 9, 6],
  ]) {
    for (let leaf = 0; leaf < 140; leaf++) {
      const high = grain(2) - 1,
        along = (grain(2) - 1) * Math.sqrt(1 - high * high);
      disc(
        left + span * along,
        top + high * depth,
        grain(1.9) + 0.25,
        grain(0.95) + 0.4,
        ["#1b3028", "#394931", "#6e783e", "#a19e57"][Math.floor((1 - high) * 1.35 + grain(1.3))],
      );
    }
  }
  return sheet;
}

function paintRotor() {
  const sheet = new OffscreenCanvas(216, 216),
    ink = sheet.getContext("2d");
  ink.translate(108, 108);
  ink.scale(3, 3);
  const { rod, disc } = ironwork(ink);
  for (let spoke = 0; spoke < 24; spoke++) {
    ink.rotate(Math.PI / 12);
    if (spoke % 3 === 0) {
      rod(0, 0, 0, 27, 4.2, "#281e1d");
      rod(-0.4, 0, -0.4, 27, 2.1, "#986141");
      rod(-1, 6, -1, 21, 0.65, "#e4b679");
    }
    rod(0, 26, 0, 31, 3.1, "#3f2d27");
    rod(-2, 31, 2, 31, 1.7, spoke % 5 === 0 ? "#946847" : "#634636");
    rod(0, 26, 6.73, 25.115, 5.5, "#251f20");
    rod(0, 26, 6.73, 25.115, 3.4, "#995c38");
    rod(0, 27.1, 6.98, 26.17, 0.85, "#d6a76d");
    disc(0, 26, 0.9, 0.9, "#2b2924");
  }
  disc(0, 0, 6, 6, "#352824");
  disc(0, 0, 4.5, 4.5, "#ba8656");
  disc(0, 0, 3.3, 3.3, "#352925");
  return sheet;
}

function drawBridgeLights(ink, bridge) {
  const { rod, path, disc } = ironwork(ink);
  for (const across of [bridge.left, bridge.left + bridge.width]) {
    ink.save();
    ink.translate(across, bridge.base - 41);
    rod(0, 14, 0, 4, 3, "#2a2425");
    rod(-0.7, 11, -0.7, 5, 0.8, "#cc9b60");
    path("M-6 -5L0 -12L6 -5L4 7H-4Z", "#342e26");
    path("M-6 -5L0 -12L-2 -5Z", "#86634a");
    path("M-5 -4H5M-4 6H4", "#b4925a", 0.8);
    const glow = ink.createRadialGradient(0, 0, 1, 0, 0, 24);
    glow.addColorStop(0, "#ffc260c7");
    glow.addColorStop(1, "#ffab5300");
    disc(0, 0, 24, 24, glow);
    disc(0, 0, 2.6, 4.8, "#fff4be");
    ink.restore();
  }
}

function drawHeadrace(ink, clock, work) {
  millBank ??= paintMillBank();
  millRotor ??= paintRotor();
  ink.save();
  ink.translate(1199, 318);
  ink.drawImage(millBank, -151, -169, 270, 204);
  const { rod, disc, path, wash } = ironwork(ink);
  const lift = work === null ? 0 : smoothUnit(work / 0.42) - smoothUnit((work - 0.55) / 0.42);
  rod(-49, -87, -55, -10, 1.5, "#332727");
  rod(-49.4, -87, -55.4, -10, 0.6, "#ba9766");
  rod(-53, -87, -53, -26 - lift * 51, 0.85, "#30201d");
  ink.save();
  ink.translate(-53, -26 - lift * 51);
  if (work !== null) {
    ink.globalAlpha = 1 - smoothUnit((lift - 0.89) / 0.11);
    const returning = work > 0.5;
    path(
      "M-1 -1Q-9 6 -7 17Q-2 19 7 17Q8 6 1 -1Z",
      wash(
        -7,
        8,
        7,
        6,
        "#705036",
        returning ? "#f6edd3" : "#d5ac69",
        returning ? "#b9b092" : "#896745",
        "#503329",
      ),
    );
    path("M-6 12Q0 14 7 11M-2 1H2", returning ? "#8f4235" : "#694935", 1.4);
    path("M-2 2L-4 9M1 2L3 7", "#74533999", 0.75);
  } else path("M0 0q-4 6 1 5l1 -2", "#38312a", 1.7);
  ink.restore();
  ink.translate(48, -20);
  ink.save();
  ink.beginPath();
  ink.rect(-50, -40, 100, 68);
  ink.clip();
  for (const offset of [5, 0]) {
    ink.save();
    ink.translate(offset, -offset * 0.3);
    ink.rotate((clock * Math.PI) / 120);
    ink.drawImage(millRotor, -36, -36, 72, 72);
    ink.restore();
    if (offset) disc(5, -1, 32, 32, "#1c222592");
  }
  ink.restore();
  rod(-2, -1, 2, -1, 1.7, "#cda572");
  path("M-12 28Q5 26 23 28L18 30L-11 31Z", "#345355");
  for (let crest = 0; crest < 19; crest++) {
    const part = (clock / 14 + crest * 0.38197) % 1;
    ink.globalAlpha = Math.sin(part * Math.PI) * 0.78;
    disc(
      -12 + crest * 1.91 + 2 * Math.sin(part * 6 + crest),
      27 + part * 9,
      1.1 + 3 * part,
      0.62,
      crest % 4 ? "#ebeee0" : "#81aa9c",
    );
  }
  ink.restore();
}
