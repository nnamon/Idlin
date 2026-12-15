function paintDyehouse(tools, checkShore) {
  const {
    brush,
    path,
    stroke,
    patch,
    wash,
    mist,
    scatter,
    spray,
    rand,
    pick,
    local,
    ivy,
    orchardTree,
    spire,
    column,
    arch,
  } = tools;
  const leaf = ["#1a3332", "#314737", "#4a5d3e", "#79814d", "#a6ac74"];
  const roses = ["#763843", "#a44149", "#d6756b", "#efb5a2", "#f2dfbe"];
  const stone = ["#61584d", "#8c7b69", "#b09a7d", "#c6b79c", "#ded1b2"];
  const dust = ["#332d3550", "#fff6d54f", "#7e615664"];
  const dark = "#28242a";
  const water = "M82 -50Q125 -76 188 -47Q208 -32 199 -10Q194 19 133 21Q87 23 73 -1Q56 -35 82 -50Z";
  checkShore("Madder", water);
  function verge(left, base, wide, high, flower = false) {
    mist(left, base, wide * 1.45, high * 2.4, "#182727d9");
    for (let clump = 0; clump < wide * 0.7; clump++) {
      const offset = rand(2) - 1;
      const foot = base + rand(high) - high * 0.48;
      const top = foot - high * (1 - offset ** 2) * rand();
      spray(left + offset * wide, top, 4 + rand(10), 4 + rand(high * 0.6), leaf, 52, 2.6, -0.4);
      if (flower && rand() < 0.58)
        spray(left + offset * wide, top - 4, 5, 3, roses, 18, 1.7, -0.35);
    }
  }
  mist(-52, -70, 398, 138, "#273735c9");
  mist(48, -47, 250, 122, "#202d33ba");
  for (const [across, foot, size] of [
    [-237, -88, 150],
    [-202, -102, 194],
    [-177, -96, 107],
    [83, -120, 157],
    [111, -116, 183],
    [165, -81, 132],
  ])
    spire(across, foot, size, leaf);
  orchardTree(-190, -61, 0.81, -0.34, true);
  orchardTree(140, -69, 0.69, 0.27, true);
  verge(-158, -83, 104, 17);
  verge(109, -73, 93, 16);
  const yard =
    "M-247 -43Q-211 -72 -136 -86L85 -97L178 -43Q222 17 166 41L77 38Q21 4 -58 0Q-196 -17 -247 -43Z";
  path(yard, wash(-94, 35, "#41453e", "#8e856b", "#b1a082", "#77664c"));
  brush.save();
  brush.clip(new Path2D(yard));
  for (let row = -96; row < 46; row += 6) {
    for (let start = -253 + rand(18); start < 212; ) {
      const length = 6 + rand(17);
      const level = row + start * 0.024;
      stroke(start, level, start + length, level + 0.4, "#493e3685", 0.9);
      stroke(start, level, start + 2, level + 6, "#423b337e", 0.8);
      stroke(start + 2, level + 1, start + length, level + 1.4, "#ebd7ad6a", 0.8);
      scatter(start + length * 0.5, level + 3, length * 0.6, 4, dust, 13, 2.2);
      start += length;
    }
  }
  mist(-36, -16, 120, 43, "#514536ec");
  brush.restore();
  const border = document.createElementNS("http://www.w3.org/2000/svg", "path");
  border.setAttribute("d", yard);
  for (let along = 0; along < border.getTotalLength(); along += 4) {
    const foot = border.getPointAtLength(along);
    if (foot.y < -45 || foot.x > 198) continue;
    scatter(foot.x, foot.y, 13, 6, ["#5548387b", "#9b916980", "#c9b88aab", "#585c3e90"], 58, 2.4);
    if (rand() < 0.65) spray(foot.x, foot.y + 3, 7, 3, leaf, 24, 2, 0.16);
  }
  for (const [left, base, width, tilt] of [
    [-70, -48, 101, 0.105],
    [-61, -31, 96, 0.14],
  ]) {
    local(left, base, 1, () => {
      brush.rotate(tilt);
      const plot = `M0 0H${width}L${width + 5} 13H5Z`;
      path(plot, "#4a3a2f", 4);
      path(plot, wash(0, 12, "#2a2921", "#725036"));
      for (let clod = 0; clod < 480; clod++)
        patch(
          3 + rand(width),
          rand(14),
          rand(2.5),
          rand(1.3),
          pick(["#201e1fb0", "#b18a657c", "#6b5642"]),
        );
      stroke(4, 14, width + 6, 14, "#433425", 3);
      stroke(4, 12, width + 6, 12, "#c89e6c", 1.2);
    });
  }
  local(-180, -79, 1, () => {
    path("M-41 0V-70L35 -89L56 -78V-5Z", wash(-89, 0, "#463631", "#7b5943", "#42332e"));
    column(-22, -70, 19, 70);
    stroke(-36, -139, -10, -139, "#633d31", 7);
    stroke(-36, -141, -10, -141, "#cf9761", 2);
    path("M-52 -66L-29 -102L54 -120L25 -79Z", wash(-117, -66, "#52676b", "#213740", "#435958"));
    for (let row = 0; row < 7; row++)
      stroke(-48 + row * 3, -69 - row * 5, 28 + row * 4, -82 - row * 5, "#a0a79c70", 1);
    timber(-51, -66, 30, -79, 3.6);
    for (const offset of [-34, -13, 9]) panes(offset, -27, 13, 27);
    ivy(-30, -67, 29, 17);
  });
  path("M-151 -69L-119 -44L99 -50L113 -74Z", "#1c272b90");
  function timber(left, top, right, bottom, width) {
    stroke(left, top, right, bottom, dark, width + 1.8);
    stroke(left, top, right, bottom, "#6b4632", width);
    stroke(left - 0.7, top - 1, right - 0.7, bottom - 1, "#c58d59", 0.88);
  }
  function panes(left, base, width, rise) {
    local(left, base, 1, () => {
      const frame = `M0 0V-${rise}H${width}V0Z`;
      path(frame, dark, 4);
      path(frame, wash(-rise, 0, "#192a33", "#6e5642", "#e5984d"));
      for (let rib = 3; rib < width; rib += 4) stroke(rib, -rise, rib, 0, "#3c2d29", 1);
      stroke(0, -rise * 0.44, width, -rise * 0.44, dark, 1.7);
      stroke(-2, 1, width + 2, 1, "#e0bc87", 1.4);
    });
  }
  local(-151, -70, 1, () => {
    path("M0 0V-101H190V0Z", wash(-101, 0, "#876753", "#c0a680", "#77614e", "#343233"));
    scatter(93, -55, 95, 42, dust, 1570, 2.1);
    for (let bay = 0; bay < 4; bay++) {
      const left = bay * 46 + 5;
      local(left, 0, 1, () => {
        path(
          "M0 0V-30Q1 -46 18 -55Q35 -46 36 -30V0Z",
          wash(-55, 0, "#181d24", "#2e2c2c", "#594635"),
        );
        local(0, -30, 0.22, () => arch(0, 0, 164, 118));
        if (bay % 2 === 0) panes(9, -13, 18, 20);
        else {
          for (let slat = 0; slat < 7; slat++)
            stroke(4 + slat * 4.4, -32, 4 + slat * 4.4, 0, "#775339", 2.4);
          timber(4, -6, 30, -28, 2.1);
          timber(3, -6, 32, -6, 2.3);
        }
        column(0, 0, 10, 31);
      });
    }
    column(187, 0, 11, 32);
    for (const level of [-63, -94]) timber(-3, level, 191, level, 5);
    for (let post = 0; post < 9; post++) {
      const left = post * 23;
      timber(left, -96, left, -64, 2.8);
      if (post % 2 === 0) panes(left + 5, -69, 13, 19);
      else if (post !== 8) timber(left, -92, left + 22, -65, 2.7);
    }
    const roof = "M-13 -96L17 -141L181 -146L205 -100L99 -95Z";
    path(roof, dark, 4);
    path(roof, wash(-143, -96, "#677879", "#374e54", "#1f303c"));
    brush.save();
    brush.clip(new Path2D(roof));
    for (let row = 0; row < 10; row++) {
      const top = -143 + row * 5.4;
      for (let along = -13 + rand(7); along < 211; along += 7) {
        const level = top - along * 0.019;
        path(
          `M${along} ${level}l7 -.1 -1 5 -7 .25Z`,
          pick(["#34484b", "#344752", "#506063", "#43585d", "#34404d"]),
        );
        stroke(along - 1, level + 4, along + 5, level + 4, "#acc1ad72", 0.76);
        scatter(along, level, 5, 3, dust, 6, 1.7);
      }
    }
    brush.restore();
    timber(17, -142, 182, -147, 3.7);
    timber(-12, -96, 204, -100, 3.3);
    for (const [across, level] of [
      [35, -101],
      [133, -103],
    ])
      local(across, level, 1, () => {
        path("M-13 0V-13L0 -29L13 -13V0Z", "#ad8661");
        path("M-17 -9L0 -30L18 -10", dark, 4);
        path("M-17 -11L0 -32L18 -12", "#c9a075", 1.2);
        panes(-6, -2, 12, 13);
      });
    ivy(6, -97, 51, 20);
    ivy(110, -65, 35, 21);
    ivy(157, -99, 30, 12);
    for (const edge of [46, 139]) {
      stroke(edge, -60, edge, -38, dark, 1.4);
      patch(edge, -37, 3.7, 6, dark);
      patch(edge, -37, 2.1, 4, "#ffe4a0");
      mist(edge, -37, 20, 23, "#f3aa559f");
    }
  });
  local(53, -60, 1, () => {
    column(0, 0, 51, 155);
    for (const level of [-146, -94, -12]) {
      stroke(-26, level, 26, level, dark, 6);
      stroke(-26, level - 2, 26, level - 2, "#d7bc91", 2.3);
    }
    for (const across of [-15, 0, 15]) {
      path(`M${across - 4} -107v-23l4 -7 4 7v23Z`, dark);
      stroke(across, -128, across, -109, "#ac8454", 1.6);
    }
    const cap = "M-33 -153Q-12 -176 0 -221Q13 -177 33 -153L7 -148Z";
    path(cap, dark, 3.5);
    path(cap, wash(-219, -148, "#243544", "#54706d", "#223a47"));
    for (const end of [-30, -17, -5, 8, 21, 31])
      path(`M0 -218Q${end * 0.36} -170 ${end} -153`, "#ac9465", 1.25);
    stroke(0, -214, 0, -236, dark, 2.2);
    patch(0, -226, 4, 4, "#e2ba74");
    path("M1 -235Q9 -239 22 -231L32 -231Q23 -222 2 -228Z", "#953438");
    ivy(-19, -94, 45, 16);
    panes(-7, -52, 14, 21);
  });
  const mirror = new OffscreenCanvas(190, 90);
  const origin = brush.getTransform();
  mirror
    .getContext("2d")
    .drawImage(brush.canvas, origin.e + 32, origin.f - 144, 190, 90, 0, 0, 190, 90);
  path(water, "#3d3731", 14);
  path(water, "#978572", 10);
  border.setAttribute("d", water);
  for (let along = 0; along < border.getTotalLength(); ) {
    const start = border.getPointAtLength(along);
    along += 7 + rand(11);
    const end = border.getPointAtLength(along);
    local(start.x, start.y, 1, () => {
      brush.rotate(Math.atan2(end.y - start.y, end.x - start.x));
      const width = Math.hypot(end.x - start.x, end.y - start.y);
      path(`M0 -6L${width - 1} -6L${width} 4H0Z`, pick(stone.slice(1)));
      stroke(0, -6, 0, 4, "#443d35", 0.95);
      stroke(1, -5, width - 1, -5, "#ede0be", 1);
      scatter(width * 0.5, 0, width * 0.56, 5, dust, 34, 1.7);
    });
  }
  path(water, "#46473e", 5);
  path(water, wash(-60, 23, "#294648", "#486864", "#8ba5a0"));
  brush.save();
  brush.clip(new Path2D(water));
  brush.globalAlpha = 0.44;
  for (let row = 0; row < 79; row++)
    brush.drawImage(
      mirror,
      0,
      86 - row,
      190,
      1,
      32 + Math.sin(row * 1.4) * 2 + rand(2),
      row - 57,
      190,
      1.3,
    );
  brush.globalAlpha = 1;
  for (let fleck = 0; fleck < 980; fleck++)
    patch(
      62 + rand(140),
      rand(84) - 60,
      rand(7),
      rand(0.9),
      pick(["#fff2c56b", "#28373864", "#48626092"]),
    );
  brush.restore();
  path("M72 -33Q87 -65 146 -56Q188 -54 198 -24", "#27303195", 6);
  for (const [edge, foot] of [
    [93, -53],
    [154, -53],
    [182, -46],
  ]) {
    stroke(edge, foot - 5, edge + 4, foot + 3, "#433731", 3);
    patch(edge + 4, foot + 3, 3, 1.7, "#f1dfbe");
  }
  for (let step = 0; step < 4; step++)
    stroke(97 + step * 2, 23 + step * 4, 142 + step * 3, 24 + step * 4, pick(stone), 3.6);
  verge(-170, -64, 59, 15, true);
  verge(-160, 0, 47, 6, true);
  verge(44, -43, 20, 9);
  verge(184, 18, 31, 9, true);
  verge(15, 38, 43, 10, true);
  verge(-205, -26, 34, 9);
  verge(166, 41, 31, 7);
  verge(205, -44, 16, 16);
  for (const [left, base] of [
    [-228, -16],
    [-98, -13],
    [62, 68],
    [186, 62],
  ]) {
    mist(left + 6, base, 20, 5, "#14242a90");
    timber(left, base, left, base - 57, 3.2);
    timber(left - 6, base - 48, left + 6, base - 48, 2);
    patch(left, base - 58, 2.7, 2.8, "#c18c51");
    spray(left, base, 9, 4, leaf, 64, 2, -0.4);
  }
  local(220, -20, 0.19, () => tools.willow(0, 0, -1));
  verge(219, -10, 18, 8);
  verge(175, 65, 24, 6);
  for (const [left, base, width, slope] of [
    [-228, -16, 130, 3],
    [62, 68, 124, -6],
  ]) {
    for (let along = 9; along < width - 10; along += 3) {
      const foot = base + (slope * along) / width;
      mist(left + along + 7, foot + 2, 12, 7, "#22283324");
      scatter(left + along + 9, foot + 2, 7, 4, ["#1a262e4a", "#24313463", "#68594c44"], 16, 2.1);
    }
    for (const post of [left, left + width])
      stroke(post, base, post + 17, base + 7, "#24242c68", 2.4);
  }
  for (let mark = 0; mark < 130; mark++) {
    const along = rand(276) - 66;
    const foot = 82 + Math.sin(along * 0.024) * 10 + rand(24);
    if (rand() < 0.44)
      spray(along, foot, 6, 3, ["#52633866", "#76844a88", "#a3a17077"], 12, 2.1, -0.4);
    else scatter(along, foot, 7, 4, ["#392b234c", "#e4cb9162", "#fff0c445"], 9, 1.45, -0.14);
  }
  mist(-60, -209, 493, 196, "#d8e5d776");
  mist(-196, -73, 224, 188, "#c7d7ca57");
  mist(162, -110, 238, 173, "#cbd9cb65");
  mist(31, -39, 373, 191, "#a9c2b82c");
}

const dyeLines = [
  [
    -228,
    -64,
    130,
    3,
    [
      [8, 23, 39, 0],
      [34, 31, 34, 1],
      [69, 19, 38, 0],
      [94, 28, 32, 2],
    ],
  ],
  [
    62,
    20,
    124,
    -6,
    [
      [7, 27, 37, 2],
      [38, 39, 33, 0],
      [83, 29, 41, 1],
    ],
  ],
];
const dyeSilks = [
  ["#602b38", "#9e4545", "#ce725d", "#793741"],
  ["#4c283a", "#783444", "#a1505a", "#613042"],
  ["#765346", "#b4856c", "#d5ad86", "#895445"],
];

function drySilk(ink, clock) {
  const { path, rod, wash } = ironwork(ink);
  for (const [left, top, width, slope, panels] of dyeLines) {
    ink.save();
    ink.translate(left, top);
    const cord = (across) =>
      (slope * across) / width + (16 * across * (width - across)) / (width * width);
    path(`M0 0Q${width / 2} ${8 + slope / 2} ${width} ${slope}`, "#302429", 1.6);
    for (const [start, span, length, colour] of panels) {
      const breeze = clock * 0.123 - left * 0.015 - start * 0.026;
      const [deep, mid, light, shade] = dyeSilks[colour];
      const swell = 1.8 + Math.sin(breeze * 0.57) * 1.6;
      const edge = (unit, fall) => {
        const peg = start + unit * span;
        const gust = breeze - 2.2 * fall + unit * 1.6;
        const bend = fall * fall * (5 + swell * Math.sin(gust) + 1.3 * Math.sin(gust * 1.84));
        return [
          peg + bend,
          cord(peg) + fall * (length + 1.6 * Math.sin(9 * unit + start) - 0.36 * bend),
        ];
      };
      function ribbon(from, to, upper, lower) {
        const high = upper + (lower - upper) / 3,
          low = upper + (2 * (lower - upper)) / 3;
        const fold = new Path2D();
        fold.moveTo(...edge(from, upper));
        fold.lineTo(...edge(to, upper));
        fold.bezierCurveTo(...edge(to, high), ...edge(to, low), ...edge(to, lower));
        fold.lineTo(...edge(from, lower));
        fold.bezierCurveTo(...edge(from, low), ...edge(from, high), ...edge(from, upper));
        fold.closePath();
        return fold;
      }
      const bands =
        colour === 1
          ? [0, 0.04, 0.15, 0.25, 0.59, 0.76, 0.93, 1]
          : [0, 0.13, 0.21, 0.4, 0.58, 0.65, 0.91, 1];
      const tones = [mid, light, shade, mid, deep, light, mid, shade];
      const outline = new Path2D();
      for (let index = 0; index < bands.length - 1; index++) {
        const from = bands[index],
          to = bands[index + 1];
        const cloth = ribbon(from, to, 0, 1);
        const paint = wash(
          start + from * span,
          0,
          start + to * span + 4,
          -1,
          tones[index],
          tones[index + 1],
        );
        outline.addPath(cloth);
        ink.lineWidth = 0.78;
        ink.strokeStyle = ink.fillStyle = paint;
        ink.stroke(cloth);
        ink.fill(cloth);
        ink.fillStyle = "#ffcb8f89";
        ink.fill(ribbon(from, to, 0.86, 0.894));
        ink.fillStyle = "#edc690ac";
        ink.fill(ribbon(from, to, 0.94, 0.958));
      }
      ink.save();
      ink.clip(outline);
      ink.globalAlpha = 0.35;
      ink.drawImage(silkTooth(), start, 0, span + 10, length + 7);
      ink.restore();
      for (const peg of [start + 1, start + span - 1])
        rod(peg, cord(peg) - 2, peg + 0.3, cord(peg) + 2, 1.2, "#c0975a");
    }
    ink.restore();
  }
}

let dyedWeave;
function silkTooth() {
  if (!dyedWeave) {
    dyedWeave = new OffscreenCanvas(96, 112);
    const ink = dyedWeave.getContext("2d");
    for (let thread = 0; thread < 96; thread += 2) {
      ink.fillStyle = thread % 4 ? "#3319245a" : "#fed29d4a";
      ink.fillRect(thread, 0, 1, 112);
    }
    scumble(ink, "M0 0H96V112H0Z", 0, 0, 96, 112, 1.8);
  }
  return dyedWeave;
}

function drawDyehouse(ink, left, base, clock) {
  ink.save();
  ink.translate(left, base);
  for (let ripple = 0; ripple < 15; ripple++) {
    const phase = clock * 0.15 + ripple * 2.3;
    const across = 130 + Math.cos(ripple * 7) * 45 + Math.sin(phase) * 2;
    const level = -18 + Math.sin(2.44 * ripple) * 26;
    ink.fillStyle = `rgba(236,241,211,${0.18 + 0.14 * Math.sin(phase)})`;
    ink.fillRect(across, level, 4 + 4 * Math.sin(phase * 0.8), 0.8);
  }
  drySilk(ink, clock);
  ink.restore();
}
