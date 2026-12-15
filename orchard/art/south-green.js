// Distances from the barley stooks. The pond follows the foot of the bank.
const pumpOrigin = [254, 110];
function paintSouthGreen(tools, checkShore) {
  const { brush, path, wash, mist, patch, stroke, scatter, spray, rand, pick, local, orchardTree } =
    tools;
  const bank = ["#192f2e", "#33483a", "#596d41", "#878e4d", "#b8b974"];
  const bloom = ["#953c3a", "#c95b43", "#f59b61"];
  const soil = ["#332f2577", "#d6c48d77", "#c899625b"];
  const pool =
    "M-36 124C-31 94 20 107 51 80C70 65 112 53 129 66S151 93 190 103Q215 118 183 132C140 138 131 169 72 159S48 134 18 142Q-47 155 -36 124Z";
  checkShore("Barley", pool);
  function hedge(x, y, w, h) {
    mist(x + 6, y + 3, w * 1.8, h * 1.3, "#18292b61");
    spray(x, y - h * 0.38, w, h * 0.63, bank, Math.ceil(w * 9), 3.7, -0.18);
  }
  // The field edge is broken where carts turn downhill.
  for (let i = 0; i < 94; i++) {
    const u = i / 93,
      x = 82 + 331 * u,
      y = 22 - 175 * u + 71 * u * u;
    if (u > 0.48 && u < 0.59) continue;
    hedge(x, y + rand(6), 6 + rand(10), 4 + rand(10));
    if (rand() < 0.28) spray(x, y - 6, 6, 3, bloom, 11, 1.6, 0);
  }
  for (let i = 0; i < 185; i++) {
    const u = i / 184;
    const x = 431 - 157 * u - 24 * Math.sin(u * 4),
      y = -37 + 157 * u;
    scatter(x, y, 13, 4, soil, 11, 2.8);
    for (const lane of [-6, 6]) patch(x + lane, y, 2, 1.4, "#71472d29", -0.6);
  }
  mist(78, 118, 165, 63, "#1d302ce7");
  path(pool, "#39463390", 9);
  path(pool, wash(65, 160, "#1e3435", "#52706b", "#77938a", "#3d6461", "#253d42"));
  brush.save();
  brush.clip(new Path2D(pool));
  for (let i = 0; i < 2400; i++) {
    const x = rand(248) - 43,
      y = 60 + rand(105);
    patch(
      x,
      y,
      0.8 + rand(7),
      0.2 + rand(0.83),
      pick(["#172f3945", "#a2b3a549", "#e0d9af45", "#325a5ca1"]),
      rand(0.12) - 0.06,
    );
  }
  for (let i = 0; i < 144; i++) {
    const x = rand(220) - 34,
      y = 78 + rand(74);
    if (x > 56 && y < 134) continue;
    patch(x, y, 3, 1.7, "#243332");
    patch(x - 0.6, y - 0.9, 2.6, 1.2, pick(bank.slice(2)));
  }
  brush.restore();
  const rim = new Path2D(pool);
  const edge = new OffscreenCanvas(1, 1).getContext("2d");
  edge.lineWidth = 8;
  const stones = ["#62584a", "#93876a", "#8b845e", "#b3a685", "#746a53"];
  for (let i = 0; i < 5200; i++) {
    const x = rand(257) - 46,
      y = rand(119) + 52;
    if (!edge.isPointInStroke(rim, x, y)) continue;
    const size = 1 + rand(3.6);
    patch(x + 1, y + 1, size * 1.3, size * 0.6, "#1e2e29a1");
    if (rand() < 0.44) {
      patch(x, y, size, size * 0.56, pick(stones), -0.23);
      patch(x - 0.6, y - size * 0.37, size * 0.7, 0.58, "#e6d7b080", -0.19);
    } else {
      spray(x, y - 2, size * 1.5, size, bank, 12, 2.5, 0.04);
      stroke(x, y, x + rand(5) - 3, y - 2 - rand(8), pick(bank), 0.86);
    }
  }
  for (const [x, y, w, h] of [
    [-18, 102, 38, 12],
    [38, 82, 21, 10],
    [83, 64, 28, 14],
    [139, 74, 14, 6],
    [-24, 140, 17, 8],
    [65, 157, 15, 6],
    [167, 100, 9, 8],
    [33, 147, 22, 7],
    [126, 159, 25, 10],
    [181, 139, 21, 11],
    [211, 126, 14, 6],
  ]) {
    hedge(x, y, w, h);
    for (let i = 0; i < 30; i++) {
      const foot = x + rand(2 * w) - w,
        top = y + rand(5);
      stroke(foot, top, foot + rand(7) - 5, top - 3 - rand(h), pick(bank), 0.6 + rand(0.9));
    }
  }
  orchardTree(-24, 97, 0.48, -0.52, true);
  orchardTree(385, 96, 0.57, 0.23, true);
  local(...pumpOrigin, 1, () => {
    mist(28, 4, 99, 26, "#172827e6");
    path("M-46 -7L58 -24L127 1L75 16L-26 9Z", "#26312f57");
    scatter(4, 3, 69, 16, soil, 350, 3.5);
    const face = "M-44 0L-30 -98L29 -98L45 0Q7 17 -44 0Z";
    const lime = brush.createLinearGradient(-41, 0, 40, 0);
    for (const [stop, tone] of [
      [0, "#ae9674"],
      [0.29, "#e2cfa6"],
      [0.6, "#bbab88"],
      [0.83, "#857763"],
      [1, "#52493f"],
    ])
      lime.addColorStop(stop, tone);
    path(face, "#392e29", 3);
    path(face, lime);
    brush.save();
    brush.clip(new Path2D(face));
    scatter(0, -47, 69, 78, ["#68413640", "#fff3be54", "#76504221"], 1890, 2);
    for (let row = 0; row < 4; row++) {
      for (let x = -48 + rand(7); x < 45; ) {
        const width = 5 + rand(10),
          y = 8 - row * 4.7 - x * x * 0.004;
        stroke(
          x,
          y,
          x + width - 1,
          y - x * width * 0.008,
          pick(["#887361", "#675749", "#ac9974", "#4b4440"]),
          4.2,
        );
        x += width;
      }
    }
    for (const x of [-24, 1, 24]) {
      const y = x === 1 ? -41 : -55;
      path(`M${x - 5} ${y}v-11q5 -9 10 0v11Z`, "#46322b", 3);
      path(`M${x - 5} ${y}v-11q5 -9 10 0v11Z`, "#252931");
      stroke(x, y, x, y - 13, "#b38557", 1.6);
      stroke(x - 5, y - 7, x + 5, y - 7, "#b38557", 1.3);
      stroke(x - 7, y + 1, x + 6, y + 1, "#ddbf91", 2);
    }
    brush.restore();
    path("M-15 6V-15Q-4 -32 8 -15V6Z", "#4b352a", 5);
    path("M-15 6V-15Q-4 -32 8 -15V6Z", "#282325");
    for (let x = -13; x <= 6; x += 3) stroke(x, 4, x, -18 + (x + 3) ** 2 * 0.05, "#724635", 2.4);
    stroke(-13, -13, 5, 1, "#352521", 2);
    stroke(-14, 5, 7, 5, "#ccb18d", 2);
    path("M-39 -95Q-2 -83 39 -95L32 -105Q29 -123 3 -133Q-29 -124 -39 -95Z", "#2e2928", 3);
    path(
      "M-39 -95Q-2 -83 39 -95L32 -105Q29 -123 3 -133Q-29 -124 -39 -95Z",
      wash(-132, -89, "#253739", "#50716a", "#263b3a", "#17252a"),
    );
    for (let rib = -3; rib <= 3; rib++) {
      path(`M2 -132Q${rib * 9} -122 ${rib * 12} ${-90 - rib * rib * 0.6}`, "#ba9967", 1);
    }
    path("M-38 -95Q-2 -84 38 -95", "#c99e66", 2);
    path("M-49 -76Q0 -65 49 -76L43 -69Q0 -58 -44 -69Z", "#402e26");
    for (let x = -46; x <= 46; x += 9) {
      const y = -71 - 0.002 * x * x;
      stroke(x, y, x, y - 12, "#493529", 1.8);
      stroke(x, y, x * 0.73, y + 12, "#52382b", 2.5);
    }
    for (const dy of [0, 11]) {
      path(`M-48 ${-76 - dy}Q0 ${-65 - dy} 48 ${-76 - dy}`, "#362820", 3.6);
      path(`M-48 ${-77 - dy}Q0 ${-66 - dy} 48 ${-77 - dy}`, "#c19668", 1.3);
    }
    hedge(43, 0, 22, 13);
    hedge(-35, 5, 15, 9);
    for (const x of [-50, -68]) stroke(x, -8, x, 5, "#382726", 4);
    stroke(-38, -11, -78, -7, "#412e27", 7);
    stroke(-38, -13, -78, -9, "#b89769", 2.2);
  });
}

let sailSheet;
function paintSail() {
  const sheet = new OffscreenCanvas(90, 324);
  const ink = sheet.getContext("2d");
  ink.scale(3, 3);
  ink.translate(5, 106);
  const { path, rod, wash } = ironwork(ink);
  rod(0, 0, 0, -103, 5, "#32231c");
  rod(-0.7, 0, -0.7, -103, 2, "#ac764a");
  rod(21, -31, 21, -101, 2.2, "#432f24");
  for (let y = -30; y >= -101; y -= 7) rod(-2, y, 22, y, 1.7, "#58392b");
  const cloth = "M1 -43Q8 -41 19 -45L20 -100Q8 -98 1 -101Z";
  path(cloth, wash(2, -43, 19, -43, "#937950", "#dfd0ac", "#c9b99c", "#a38a6a"));
  for (let i = 0; i < 75; i++) {
    const x = 2 + ((i * 7.91) % 16),
      y = -45 - ((i * 13.73) % 53);
    rod(x, y, x + 0.8, y - 1.4, 0.66, i % 2 ? "#ffebc96e" : "#72553b51");
  }
  for (let y = -51; y >= -100; y -= 7) path(`M2 ${y}q7 3 17 0`, "#82694c80", 0.65);
  path("M2 -92Q9 -89 20 -92M2 -95Q9 -92 20 -95", "#984534", 1.8);
  return sheet;
}
function drawSouthGreen(ink, left, base, clock) {
  sailSheet ??= paintSail();
  ink.save();
  ink.translate(left + pumpOrigin[0], base + pumpOrigin[1]);
  const { disc, rod, path } = ironwork(ink);
  path("M-78 -9Q-84 -8 -85 7", "#e6eedba6", 3);
  for (let i = 0; i < 4; i++) {
    const part = (clock * 0.081 + i * 0.25) % 1;
    rod(
      -85 - part * 12,
      7 + part * 4,
      -85 + part * 12,
      7 + part * 4,
      0.8,
      `rgba(245,241,216,${1 - part})`,
    );
    disc(-85 + Math.sin(i * 3.7) * part * 7, 7 - 11 * part * (1 - part), 1.2, 0.7, "#fffad9");
  }
  ink.translate(-3, -103);
  ink.scale(0.9, 0.9);
  ink.rotate(clock * 0.033 + 0.12 * Math.sin(clock * 0.044));
  for (let i = 0; i < 4; i++) {
    ink.drawImage(sailSheet, -5, -106, 30, 108);
    ink.rotate(Math.PI / 2);
  }
  disc(0, 0, 9, 9, "#382620");
  disc(0, 0, 6, 6, "#bc9256");
  disc(0, 0, 4, 4, "#403431");
  ink.restore();
}
