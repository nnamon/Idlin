function paintQuarry(tools) {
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
    column,
    arch,
    orchardTree,
  } = tools;
  const scrub = ["#152c30", "#324839", "#59673f", "#899257", "#c3bb7c"];
  const shale = ["#3c4846", "#58615b", "#a09980", "#c4b391", "#e2d6b3"];
  const flowers = ["#4c4242", "#874c5d", "#b6707d", "#dd9994", "#f5d3b4"];
  function bank(across, foot, span, depth) {
    scatter(across, foot, span, depth, shale, span * 4, 3.8, -0.16);
    spray(across, foot - depth * 0.6, span, depth, scrub, span * 5, 4.1, -0.1);
  }
  function escarpment(points, base) {
    const outline = `M${points.join("L")}L${base.slice().reverse().join("L")}Z`;
    const start = points[0][0],
      width = points.at(-1)[0] - start;
    const summit = Math.min(...points.map((point) => point[1]));
    const floor = Math.max(...base.map((point) => point[1]));
    path(outline, wash(summit, floor, "#b7ae94", "#8c897a", "#575f5b", "#2b3e40"));
    brush.save();
    brush.clip(new Path2D(outline));
    for (const [index, [edge, level]] of points.entries()) {
      if (!index) continue;
      const [prior, high] = points[index - 1];
      const shift = (floor - level) * 0.22;
      const plane = `M${prior} ${high}L${edge} ${level}l-5 26 4 8 -14 32 6 12L${edge - shift} ${floor + 20}H${prior - shift - 12}Z`;
      path(plane, level < high ? "#eddab151" : "#172b3e53");
      path(`M${edge} ${level}l-5 26 4 8 -14 32 6 12`, "#27313d6b", 1.6);
      path(`M${prior} ${high}L${edge} ${level}l-2 6 -7 1Z`, "#e9d9bfaa");
    }
    for (let vein = summit - 28; vein < floor + 64; vein += rand(14) + 4) {
      const angle = rand(0.05) - 0.08;
      for (let along = 0; along < width; along += rand(5) + 1) {
        const level =
          vein + along * angle + Math.cos(along * 0.023) * 5 + Math.sin(along * 0.105) * 1.7;
        patch(
          start + along,
          level,
          rand(12),
          rand(2.2),
          pick(["#222c3487", "#31383e6e", "#5b504553"]),
          angle,
        );
        patch(start + along, level + 1.8, rand(7), rand(1.2), "#eadcc17a", angle);
      }
    }
    for (let fleck = 0; fleck < width * 29; fleck++) {
      const across = start + rand(width),
        high = summit + rand(floor - summit);
      patch(
        across,
        high,
        rand(6),
        rand(1.8),
        pick(["#1d293743", "#ffedcd48", "#625e4f5a", "#aec2b52d"]),
        rand(0.7) - 0.53,
      );
    }
    brush.restore();
    for (const [index, [across, high]] of points.entries()) {
      if (index % 3 === 1) ivy(across, high, rand(50) + 15, 15);
      spray(across, high, 12 + rand(20), 6, scrub, 114, 3.1, -0.18);
    }
    for (const [across, foot] of base) bank(across, foot, 23, 6);
  }
  mist(-301, -61, 506, 278, "#1e3739ae");
  escarpment(
    [
      [-668, 6],
      [-603, -34],
      [-579, -92],
      [-543, -86],
      [-535, -109],
      [-458, -129],
      [-418, -120],
      [-396, -155],
      [-359, -149],
      [-324, -168],
      [-288, -141],
      [-222, -165],
      [-213, -207],
      [-149, -231],
      [-126, -220],
      [-113, -178],
      [-80, -158],
      [-54, -185],
      [4, -191],
      [43, -162],
      [73, -117],
      [114, -104],
      [125, -44],
    ],
    [
      [-668, 9],
      [-605, 27],
      [-571, 6],
      [-513, -6],
      [-454, -2],
      [-390, -19],
      [-335, -16],
      [-283, -6],
      [-190, -17],
      [-123, 2],
      [-51, -27],
      [38, -30],
      [125, -44],
    ],
  );
  mist(-396, -83, 386, 133, "#d1e2d662");
  escarpment(
    [
      [-267, -13],
      [-213, -85],
      [-167, -97],
      [-154, -79],
      [-88, -101],
      [-51, -132],
      [-19, -129],
      [2, -141],
      [65, -113],
      [66, -78],
      [112, -57],
      [138, -26],
    ],
    [
      [-267, 1],
      [-202, -15],
      [-155, 10],
      [-120, 4],
      [-75, -14],
      [-31, -7],
      [31, -20],
      [96, -17],
      [138, -26],
    ],
  );
  const water =
    "M-680 66Q-672 40 -628 32L-609 17Q-590 27 -563 7C-499 -15 -471 23 -405 -7Q-385 -18 -338 -9T-250 -7L-207 -10Q-192 5 -162 7L-127 3Q-108 15 -119 33L-145 42Q-178 42 -182 67L-238 73Q-262 92 -300 87C-365 91 -374 153 -467 137Q-510 122 -534 130Q-582 141 -615 106L-644 104Z";
  path(water, "#394a42", 8);
  path(water, wash(-12, 135, "#223937", "#385d60", "#599091", "#88aa9e", "#4d7470"));
  const shore = document.createElementNS("http://www.w3.org/2000/svg", "path");
  shore.setAttribute("d", water);
  const length = shore.getTotalLength();
  for (let along = 0; along < length; along += 1.2) {
    const { x: across, y: foot } = shore.getPointAtLength(along);
    const width = 4 + 3 * Math.cos(along * 0.082) + rand(4);
    scatter(across, foot, width + 3, width * 0.68, shale, 17, 2.4, -0.26);
    spray(across, foot - 2, width, width * 0.56, scrub, 23, 2.5, -0.31);
    if (foot > 35 && Math.sin(along * 0.06) > 0.4) {
      for (let stem = 0; stem < 6; stem++) {
        const root = across + rand(7) - 3,
          tip = root + rand(8) - 2;
        const high = foot - 4 - rand(15);
        stroke(root, foot, tip, high, pick(scrub), 0.8);
        if (rand() < 0.17) stroke(tip, high, tip + 1, high - 4, "#805836", 1.6);
      }
    }
  }
  for (const [index, edge] of [-630, -547, -464, -381].entries()) {
    local(edge, -130, 1, () => {
      const depth = [168, 153, 156, 147][index];
      const bay = `M0 ${depth}V0H83V${depth}H68V65A28 28 0 0 0 12 65V${depth}Z`;
      path(bay, wash(0, depth, "#c3ad85", "#9d886e", "#6c6655", "#474a42"));
      brush.save();
      brush.clip(new Path2D(bay));
      for (let row = 0; row < depth; row += 7) {
        for (let across = -rand(17); across < 83; ) {
          const span = rand(13) + 8;
          brush.fillStyle = pick(["#f7ddad30", "#42352533", "#c6b29841"]);
          brush.fillRect(across, row, span - 0.7, 6.4);
          stroke(across, row, across + span, row, "#54453a8a", 0.8);
          stroke(across, row, across, row + 7, "#54453a8a", 0.66);
          across += span;
        }
      }
      scatter(42, 66, 75, 112, ["#c4c4a33b", "#3e3b3847", "#e5d4aa50"], 1250, 2.4);
      brush.restore();
      path(
        `M12 ${depth}V65A28 28 0 0 1 68 65V${depth}L61 ${depth - 3}V66A26 26 0 0 0 12 65Z`,
        "#383d38",
      );
      for (let stone = 0; stone < 17; stone++) {
        const angle = (Math.PI * stone) / 17;
        const point = (radius, turn) => [
          40 + Math.cos(turn) * radius,
          65 - Math.sin(turn) * radius,
        ];
        const next = angle + Math.PI / 17 - 0.016;
        path(
          `M${point(28, angle)}L${point(36, angle)}L${point(36, next)}L${point(28, next)}Z`,
          pick(["#baa888", "#adb098", "#cdb895", "#a7967b"]),
        );
      }
      path(`M68 ${depth}V65Q76 85 78 ${depth}Z`, "#343d3b62");
      for (const high of [0, 8, 20, 65, depth - 12]) {
        const span = high < 60 ? 84 : 15;
        stroke(-2, high, span, high, "#484438", 5);
        stroke(-2, high - 2, span, high - 2, "#cebe9b", 2.8);
      }
      ivy(3, 2, [85, 18, 65, 31][index], [24, 10, 16, 8][index]);
      bank(4, depth, 18, 4);
      spray(9 + rand(40), -3, 16 + rand(28), 6, scrub, 153, 3, 0);
    });
  }
  escarpment(
    [
      [-844, 14],
      [-787, -45],
      [-760, -54],
      [-741, -107],
      [-711, -112],
      [-696, -155],
      [-661, -168],
      [-645, -142],
      [-628, -136],
      [-615, -106],
      [-624, -50],
      [-599, -27],
      [-611, 25],
    ],
    [
      [-844, 18],
      [-786, 32],
      [-738, 21],
      [-712, 36],
      [-669, 28],
      [-611, 25],
    ],
  );
  orchardTree(-714, -88, 0.86, -0.28);
  orchardTree(-779, 23, 1.08, 0.14);
  mist(-738, 11, 171, 57, "#263e3be0");
  escarpment(
    [
      [-699, -128],
      [-684, -163],
      [-655, -180],
      [-627, -176],
      [-620, -148],
      [-589, -136],
    ],
    [
      [-699, -123],
      [-659, -119],
      [-620, -132],
      [-589, -136],
    ],
  );
  path(
    "M-664 -128V-140A16 16 0 0 1 -632 -140V-128Z",
    wash(-156, -128, "#121e21", "#253334", "#779b92"),
  );
  path("M-664 -127V-140A16 16 0 0 1 -632 -140V-129", "#564f42", 4);
  for (let stone = 0; stone <= 12; stone++) {
    const angle = (stone * Math.PI) / 12;
    stroke(
      -648 + 15 * Math.cos(angle),
      -140 - 15 * Math.sin(angle),
      -648 + 20 * Math.cos(angle),
      -140 - 20 * Math.sin(angle),
      pick(shale),
      3.5,
    );
  }
  spray(-641, -163, 19, 6, scrub, 122, 3.1, -0.15);
  path("M-652 -132L-300 -132L-292 -127L-641 -125Z", "#527975");
  for (let along = -647; along < -301; along += 2 + rand(13))
    patch(along, -130 + rand(3), rand(9), 0.56, "#c5ddcaa8");
  for (let along = -646; along < -316; ) {
    const end = Math.min(-315, along + 10 + rand(19));
    const top = -128 + rand(1.5);
    stroke(along, top + 2, end, top + 2, "#544f43", 6);
    stroke(along, top, end - 0.8, top, pick(shale.slice(2)), 3.7);
    stroke(along, top - 1.4, end - 1, top - 1.4, "#e1cfa5", 0.74);
    along = end + 0.6;
  }
  for (const [edge, span] of [
    [-678, 20],
    [-615, 10],
    [-541, 13],
    [-468, 28],
    [-387, 15],
  ]) {
    spray(edge, -131, span, 7, scrub, 174, 3.3, -0.12);
    ivy(edge, -129, rand(32) + 8, span * 0.85);
  }
  path(
    "M-315 -126L-297 -126Q-281 -123 -280 -105L-275 -52L-266 20L-292 22Q-291 -72 -300 -110Z",
    wash(-126, 20, "#adccc3", "#699598", "#93bcb9", "#dbe6d7"),
  );
  for (let thread = 0; thread < 105; thread++) {
    const edge = rand(16);
    path(
      `M${-310 + edge} -126q${10 + edge * 0.24} 1 11 23l${rand(10) + 3} ${rand(100) + 22}`,
      pick(["#f0f7ed86", "#d5efdc59", "#3c727c42"]),
      rand(1.44),
    );
  }
  mist(-277, 15, 55, 24, "#f0f6e7cf");
  scatter(-276, 19, 26, 5, ["#b7cdca", "#f4f4dc", "#6a9f9d"], 195, 3.4);
  bank(-302, 17, 25, 6);
  local(-62, -18, 0.68, () => {
    path("M-6 0V-51Q0 -83 40 -110Q78 -78 84 -50V0Z", wash(-95, 0, "#19212a", "#1b2425", "#674333"));
    arch(0, 0, 80, 109);
    column(-5, 0, 17, 60);
    column(85, 0, 17, 60);
    for (const edge of [-6, 85]) {
      stroke(edge, -6, edge, 8, "#574e40", 36);
      stroke(edge, -12, edge, 4, "#ac9b79", 32);
      stroke(edge - 16, -14, edge + 16, -14, "#ddc9a3", 4);
      bank(edge, 6, 24, 9);
    }
    for (const side of [9, 72]) {
      stroke(side, -48, side, -19, "#302723", 2.4);
      mist(side, -20, 23, 27, "#ee8032da");
      patch(side, -20, 2.6, 5, "#fff2b3");
    }
  });
  const reflected = document.createElement("canvas");
  reflected.width = 600;
  reflected.height = 164;
  const origin = brush.getTransform();
  reflected
    .getContext("2d")
    .drawImage(brush.canvas, origin.e - 690, origin.f - 153, 600, 164, 0, 0, 600, 164);
  brush.save();
  brush.clip(new Path2D(water));
  for (let row = 0; row < 132; row++) {
    brush.globalAlpha = 0.51 * (1 - row / 138);
    brush.drawImage(reflected, 0, 161 - row, 600, 1, -692 + rand(7), 10 + row, 600, 1);
  }
  brush.globalAlpha = 1;
  for (let mark = 0; mark < 3900; mark++) {
    const across = rand(600) - 690,
      level = rand(170) - 16;
    patch(
      across,
      level,
      rand(13),
      rand(0.94),
      pick(["#dfeddd3d", "#142f353a", "#1439382b", "#e3e7b85a"]),
      rand(0.08) - 0.04,
    );
  }
  brush.restore();
  for (const [across, foot] of [
    [-664, 60],
    [-641, 103],
    [-606, 115],
    [-569, 132],
    [-502, 130],
    [-431, 135],
    [-400, 123],
    [-365, 105],
    [-307, 89],
    [-231, 74],
    [-164, 47],
    [-127, 37],
    [-93, -6],
    [45, -25],
  ]) {
    bank(across, foot, 26, 8);
    if (across < -500 || across > -110) spray(across - 3, foot - 6, 12, 4, flowers, 60, 2.1, 0);
  }
  orchardTree(-613, 128, 0.87, 0.21);
  orchardTree(-556, 146, 0.48, -0.34, true);
  orchardTree(-145, 48, 0.4, 0.15);
  mist(-350, 18, 176, 49, "#bbd2cb72");
}
