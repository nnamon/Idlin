// Salt road coordinates. A gap between the two platforms keeps the road open.
function paintSaltHouse(tools) {
  const { brush, rand, pick, path, stroke, patch, mist, wash, spray, ivy } = tools;
  const dark = "#302426",
    wood = "#835134",
    light = "#c99362";
  const slates = ["#3d5354", "#586969", "#31444b", "#6a766f", "#34464b"];
  function beam(x, y, u, v, width) {
    stroke(x, y, u, v, dark, width + 1.5);
    stroke(x, y, u, v, wood, width);
    stroke(x - 0.5, y - width * 0.31, u - 0.5, v - width * 0.31, light, 0.79);
  }
  for (const [x, y, w, slope] of [
    [-81, 8, 77, -0.09],
    [4, 1, 76, -0.13],
  ]) {
    mist(x + w * 0.5, y + 1, w * 0.85, 12, "#172525cf");
    for (let row = 0; row < 6; row++) {
      const top = y - 10 + row * 2.7;
      stroke(x, top, x + w, top + w * slope, "#3f342e", 3.7);
      stroke(x, top, x + w, top + w * slope, pick(["#85715b", "#917960", "#746152"]), 2.45);
      for (let n = 0; n < 26; n++) {
        const offset = rand(w),
          level = top + offset * slope + rand(1.8) - 0.9;
        patch(
          x + offset,
          level,
          rand(3),
          0.48,
          pick(["#ecdfbd77", "#5b483cbc", "#ece5d8ab"]),
          slope,
        );
      }
    }
    for (const post of [0, w * 0.5, w]) {
      const base = y + post * slope + 6;
      stroke(x + post, base, x + post, base - 6, dark, 3);
      patch(x + post, base - 6, 1.65, 1, "#dfba85");
    }
  }
  mist(138, -30, 96, 26, "#1b2425d9");
  path("M65 -34L181 -49L211 -28L98 -10Z", "#1c2729a8");
  path(
    "M64 -73L165 -85L191 -77V-40L84 -25L64 -34Z",
    wash(-76, -24, "#171e20", "#402b24", "#251e21"),
  );
  path("M64 -33V-72L75 -104L88 -64V-26Z", "#80503b");
  path("M67 -36V-66L75 -89L84 -64V-30Z", "#382829");
  for (let i = 0; i < 8; i++) stroke(68, -61 + i * 3, 82, -57 + i * 3, "#955731", 1.6);
  for (let i = 0; i < 3; i++) {
    const x = 87 + 34 * i,
      y = -26 - 4.4 * i;
    beam(x, y, x, y - 40, 4);
    beam(x, y - 26, x + 11, y - 41, 2.5);
    beam(x + 35, y - 29, x + 23, y - 42, 2.5);
    const body = `M${x + 3} ${y - 1}v-13l28 -4v13Z`;
    path(body, "#372524", 2);
    path(body, wash(y - 18, y, "#8d4b32", "#ab704a", "#56342c"));
    path(`M${x + 11} ${y - 2}v-5q5 -9 10 -1v5Z`, "#211f23");
    path(`M${x + 10} ${y - 2}v-5q6 -11 12 -1v5`, "#d09462", 1.2);
    for (const brick of [4, 24]) {
      for (let row = 0; row < 3; row++)
        stroke(x + brick, y - 4 - 3 * row, x + brick + 5, y - 5 - 3 * row, "#4c302799", 0.7);
    }
    patch(x + 17, y - 16, 15, 4, "#271e20", -0.12);
    patch(x + 17, y - 17, 13, 2.8, "#86a497", -0.12);
    patch(x + 15, y - 18, 9, 1, "#e4e0bb", -0.12);
    stroke(x + 2, y - 14, x + 31, y - 18, "#c08953", 1.8);
  }
  beam(189, -40, 189, -79, 4);
  beam(83, -64, 193, -78, 4);
  const roof = "M74 -104L173 -117L199 -77L85 -62Z";
  path(roof, "#2a2424", 5);
  path(roof, "#263738");
  brush.save();
  brush.clip(new Path2D(roof));
  for (let row = 0; row < 10; row++) {
    for (let x = 66 + rand(8); x < 205; x += 7.5) {
      const y = -104 + row * 4.4 - (x - 74) * 0.131;
      path(`M${x} ${y}l7 -.9 2 3.9 -7 1Z`, pick(slates));
      stroke(x + 2, y + 3, x + 7, y + 2.4, "#bdc2a973", 0.51);
    }
  }
  path(roof, wash(-115, -65, "#c2cdc040", "#16303833", "#1b1f27ae"));
  brush.restore();
  beam(59, -73, 74, -104, 3);
  beam(74, -104, 85, -63, 3);
  beam(74, -104, 174, -117, 3);
  beam(85, -63, 197, -77, 3);
  for (const [x, y] of [
    [101, -92],
    [152, -99],
  ]) {
    path(`M${x} ${y}l-3 -10 10 -10 15 7 3 10Z`, "#382a24");
    for (let j = 0; j < 3; j++)
      stroke(x + 1, y - 3 - j * 2.5, x + 20, y - 6 - j * 2.5, "#b6804e", 1.1);
    path(`M${x - 5} ${y - 9}l11 -11 19 8Z`, "#4d6661");
    stroke(x - 4, y - 9, x + 6, y - 20, "#c59966", 1.2);
  }
  ivy(190, -77, 44, 10);
  spray(187, -39, 18, 7, ["#263531", "#39503a", "#677441", "#9eac6e"], 115, 3.1, -0.12);
  beam(56, -34, 85, -32, 2.5);
  beam(56, -29, 85, -27, 2.5);
  beam(61, -32, 61, -22, 2);
}

function drawSaltHouse(ink, site, clock) {
  if (!site.stock) return;
  const { rod, disc } = ironwork(ink);
  ink.save();
  for (let i = 0; i < 3; i++) {
    const pair = (site.picked >> (i * 2)) & 3;
    const x = 104 + 34 * i,
      y = -43 - 4.4 * i;
    if (pair === 3) {
      ink.save();
      ink.translate(x, y);
      ink.rotate(-0.12);
      disc(0, 0, 13, 2.8, "#343438");
      rod(-8, 0.7, 7, 0.7, 0.58, "#8d8270");
      ink.restore();
      continue;
    }
    const heat = pair ? 0.46 : 1;
    const phase = clock * 0.36 + i * 2.6;
    ink.globalAlpha = heat * 0.24;
    ink.drawImage(smokeBrush("#e58b49"), x - 13, y + 15, 27, 7);
    ink.globalAlpha = heat;
    disc(x - 1, y + 13, 4.1, 1.6, "#be4922");
    for (let ember = 0; ember < 3; ember++) {
      const edge = x - 3.4 + ember * 2.2;
      const wave = Math.sin(phase * 1.9 + ember * 2);
      rod(
        edge,
        y + 13,
        edge + wave * 0.6,
        y + 10.8 + wave,
        1.5,
        ember === 1 ? "#ffe398" : "#e9893b",
      );
    }
    rod(x - 6 + Math.sin(phase) * 3, y, x + 3, y - 1, 0.85, "#eff4db");
    for (let curl = 0; curl < 5; curl++) {
      const t = (clock * 0.038 + i * 0.37 + curl * 0.2) % 1;
      const size = 4 + 7 * t;
      ink.globalAlpha = heat * (0.22 + 0.08 * Math.cos(phase * 0.4)) * Math.sin(t * Math.PI);
      ink.drawImage(
        smokeBrush("#f0ece1"),
        x + Math.sin(phase * 0.33 + t * 5) * 5 + (curl - 2) * 1.8 - size,
        y - t * (16 + 3 * i) - size,
        2 * size,
        2 * size,
      );
    }
    ink.globalAlpha = 1;
  }
  for (const [x, y] of [
    [111, -98],
    [161, -105],
  ]) {
    for (let n = 0; n < 9; n++) {
      const t = (clock * 0.016 + n / 9 + x * 0.23) % 1;
      const size = 6 + 15 * t;
      ink.globalAlpha = ((0.21 * site.stock) / (6 * site.yieldSize)) * Math.sin(t * Math.PI);
      ink.drawImage(
        smokeBrush("#e9e8dc"),
        x - size + t * t * 29 + Math.sin(t * 11 + x) * 3,
        y - size - 45 * t,
        2 * size,
        2 * size,
      );
    }
  }
  ink.restore();
}
