let millBank;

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
  strut(ink, -25, -92, -54, -88, 4, "oak");
  strut(ink, -25, -82, -44, -90, 3, "oak");
  bearing(ink, -51, -87, 3.8, 0, 5);
  for (const x of [65, 77]) strut(ink, x, -45, x + 1, -3, 6, "oak");
  for (let i = 0; i < 9; i++) {
    const x = 11 + i * 8;
    strut(ink, x, -40 - i, x + 3, -31 - i, 5, "oak");
  }
  strut(ink, 8, -40, 82, -50, 7, "oak");
  strut(ink, 11, -35, 85, -45, 4);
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

// The buckets turn with the two oak rims. The light stays on the upstream face.
function millWheel(ink, angle) {
  const rotor = casting("mill buckets", (ctx, _dab, noise) => {
    const pull = rake(ctx, noise);
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      const lean = noise() * 4 - 2;
      pull(-1, 1, lean, -51, 10, "#493930");
      pull(1, -4, lean + 2, -48, 6, i % 3 ? "#996843" : "#806045");
      pull(3, -12, lean + 4, -40, 2, "#c49864");
      pull(lean, -27, lean - 13, -47, 4, "#71553e");
      pull(lean, -39, lean + 7, -41, 4, "#4d5146");
    }
    for (let i = 0; i < 24; i++) {
      ctx.rotate(Math.PI / 12);
      const y = -46 + noise() * 1.6;
      pull(-9, y + 2, 10, y + 1, 12, "#503932");
      pull(-8, y - 1, 10, y, 8, ["#886040", "#77573e", "#946842"][i % 3]);
      pull(-7, y + 4, 7, y + 4, 2, "#b99562");
      pull(-5, y - 3, -6, y + 5, 3, "#454843");
      pull(-3, y - 4, -8, -57, 6, "#514739");
      pull(-10, -56, 5, -54, 7, ["#645444", "#706552", "#605444", "#54605a"][i % 4]);
      pull(-10, -59, 4, -57, 2, noise() < 0.5 ? "#9d9372" : "#848e7c");
    }
    bearing(ctx, 0, 0, 13);
  });
  ink.save();
  ink.rotate(angle);
  ink.drawImage(rotor, -36, -36, 72, 72);
  ink.restore();
}

function flourSack(ink, returning) {
  const sack = casting(returning ? "mill flour" : "mill grain", (ctx, _dab, noise) => {
    const pull = rake(ctx, noise);
    for (let i = -6; i <= 6; i++) {
      const x = i * 7;
      pull(x * 0.27, -44, x, 50 - Math.abs(i), 15, "#67503b");
      pull(
        x * 0.28,
        -40,
        x,
        41 + noise() * 6,
        10,
        returning
          ? ["#b5af93", "#d4c9a5", "#dfd8ba"][Math.abs(i) % 3]
          : ["#98754b", "#b18b56", "#c49a61"][Math.abs(i) % 3],
      );
    }
    pull(-23, -52, 19, -51, 12, "#a39270");
    pull(-38, 17, 43, 12, 10, returning ? "#883e30" : "#6c4e36");
    pull(-20, -33, -34, 29, 7, "#ffeeaf91");
  });
  ink.drawImage(sack, -9, -2, 18, 22);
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
  ink.save();
  ink.translate(1199, 318);
  ink.drawImage(millBank, -151, -169, 270, 204);
  const { disc } = ironwork(ink);
  const lift = work === null ? 0 : smoothUnit(work / 0.42) - smoothUnit((work - 0.55) / 0.42);
  strut(ink, -49, -87, -55, -10, 1.8, "oak");
  strut(ink, -53, -87, -53, -26 - lift * 51, 1.3);
  ink.save();
  ink.translate(-53, -26 - lift * 51);
  if (work !== null) {
    ink.globalAlpha = 1 - smoothUnit((lift - 0.89) / 0.11);
    flourSack(ink, work > 0.5);
  } else {
    strut(ink, 0, -1, -1, 5, 2);
    strut(ink, -1, 5, 2, 2, 2);
  }
  ink.restore();
  ink.translate(48, -20);
  ink.save();
  ink.beginPath();
  ink.rect(-50, -40, 100, 68);
  ink.clip();
  const angle = (clock * Math.PI) / 120;
  ink.save();
  ink.translate(6, -2);
  millWheel(ink, angle);
  ink.restore();
  const shadow = ink.createRadialGradient(2, 0, 14, 2, 0, 34);
  shadow.addColorStop(0, "#25242aa8");
  shadow.addColorStop(1, "#25242a00");
  disc(2, 0, 34, 34, shadow);
  millWheel(ink, angle);
  const glints = casting("mill light", (ctx, _dab, noise) => {
    const pull = rake(ctx, noise);
    for (let i = 0; i < 16; i++) {
      ctx.rotate(-0.077);
      pull(-9, -45, 11, -44, 7, "#ffda9016");
      pull(-8, 53, 10, 53, 9, "#152d3954");
    }
  });
  ink.drawImage(glints, -36, -36, 72, 72);
  ink.restore();
  const ripple = casting("mill foam", (ctx, _dab, noise) => {
    const pull = rake(ctx, noise);
    for (let i = 0; i < 32; i++) {
      const x = noise() * 103 - 70;
      const y = noise() * 37 - 16;
      pull(
        x,
        y,
        x + 10 + noise() * 37,
        y + noise() * 5 - 2,
        3 + noise() * 9,
        ["#366067ba", "#64888590", "#b1c8b8b3", "#d9dfc491"][i % 4],
      );
    }
  });
  ink.drawImage(ripple, -22, 20, 51, 20);
  // Each paddle crosses the waterline on the right and sweeps left.
  const pitch = Math.PI / 12;
  const entry = Math.PI - Math.acos(28 / 32);
  const beat = ((angle - entry + Math.PI) % pitch) / pitch;
  const surge = 4 * beat * (1 - beat);
  ink.globalAlpha = surge;
  ink.drawImage(ripple, 8 - beat * 12, 25 - 6 * surge, 20 + beat * 12, 8 + 7 * surge);
  for (let crest = 0; crest < 19; crest++) {
    const part = (clock / 10 + crest * 0.38197) % 1;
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
