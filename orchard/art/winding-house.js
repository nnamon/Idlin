function paintWindingHouse(tools) {
  const { brush, patch, path, stroke, local, rand, pick, wash, mist, spray, scatter, ivy } = tools;
  const tailings = ["#253034", "#464340", "#665247", "#82634a", "#b28c69"];
  const gorse = ["#1e322e", "#414633", "#596131", "#959146", "#d99a3f"];
  const dark = "#1c2429";
  function beam(left, top, right, base, size) {
    stroke(left, top, right, base, dark, size + 2);
    stroke(left, top, right, base, "#693a2c", size);
    stroke(left - 1, top - 1, right - 1, base - 1, "#bc7350", size * 0.33);
    for (const [across, level] of [
      [left, top],
      [right, base],
    ]) {
      patch(across, level, size * 0.42, size * 0.42, dark);
      patch(across - 0.6, level - 0.7, size * 0.24, size * 0.24, "#c59968");
    }
  }
  for (const [left, foot, width, depth] of [
    [-293, -108, 182, 54],
    [-131, -72, 237, 69],
    [44, -31, 188, 74],
    [132, -117, 150, 52],
  ]) {
    mist(left, foot, width * 1.42, depth * 1.47, "#221f24fa");
    mist(left, foot, width * 1.25, depth * 1.36, "#735343f5");
    scatter(left, foot, width, depth, tailings, 3400, 2.3, -0.08);
    for (let bank = 0; bank < 9; bank++) {
      const edge = left + rand(width * 1.8) - width,
        base = foot + rand(depth) - depth * 0.44;
      mist(edge, base, 53, 17, "#162326b7");
      spray(edge, base, 15 + rand(30), 4 + rand(9), tailings, 320, 3, -0.14);
    }
  }
  for (const [edge, base] of [
    [-450, -90],
    [-404, -67],
    [-272, -39],
    [128, 32],
    [183, -14],
    [204, -28],
    [255, -105],
  ]) {
    for (let clump = 0; clump < 13; clump++)
      spray(
        edge + rand(57) - 28,
        base + rand(26) - 13,
        8 + rand(15),
        4 + rand(8),
        gorse,
        87,
        2.6,
        -0.25,
      );
  }
  path(
    "M-145 -46Q-79 -65 2 -44L95 -20 60 9 -49 -8 -81 -5Z",
    wash(-52, 7, "#362e2d", "#87715d", "#b29976"),
  );
  scatter(-18, -21, 105, 20, tailings, 690, 2.4, -0.1);
  function brick(outline, high, base, left, right) {
    path(outline, wash(high, base, "#b56748", "#89432f", "#493432", "#292729"));
    brush.save();
    brush.clip(new Path2D(outline));
    for (let row = high; row < base; row += 3.2) {
      for (let edge = left - rand(12); edge < right; ) {
        const width = 5 + rand(8);
        stroke(
          edge,
          row,
          edge + width - 1.6,
          row,
          pick(["#d491644e", "#562e2677", "#271e2461", "#ffe0a739"]),
          2.4,
        );
        edge += width;
      }
    }
    for (let mark = 0; mark < 160; mark++)
      patch(
        left + rand(right - left),
        high + rand(base - high),
        rand(2),
        rand(11),
        "#161f2729",
        0.05,
      );
    brush.restore();
  }
  function chimney() {
    brick("M-21 0L-12 -178H12L21 0Z", -178, 0, -22, 22);
    path("M0 -178H12L21 0H0Z", "#19172480");
    for (const height of [-176, -165, -128, -69, -12]) {
      const span = 23 + height * 0.05;
      patch(0, height, span, 4, dark);
      patch(0, height - 2, span, 3, "#925342");
      stroke(-span, height - 3, -3, height - 1, "#d39d71", 1);
    }
    patch(0, -179, 12, 2.2, "#24212a");
  }
  local(-350, -119, 0.75, chimney);
  local(-316, -129, 1.12, chimney);
  mist(-251, -87, 177, 42, "#151d25ef");
  brick("M-377 -88V-147H-158V-88Z", -147, -88, -377, -158);
  const endWall = "M-158 -88V-147L-120 -194 -89 -162V-107Z";
  brick(endWall, -194, -88, -158, -89);
  path(endWall, "#191f2b92");
  path("M-142 -92V-128C-142 -153 -108 -162 -108 -136V-102Z", "#131c21");
  path("M-146 -92V-128C-146 -157 -104 -167 -104 -136V-102", "#997053", 3);
  for (const edge of [-141, -117]) stroke(edge, -88, edge + 41, -76, "#ab917c", 1.6);
  patch(-121, -166, 7, 8, dark);
  for (const level of [-170, -166, -162]) stroke(-126, level, -116, level - 3, "#826456", 1.3);
  stroke(-120, -194, -86, -162, dark, 4);
  path("M-383 -144L-334 -191H-118L-158 -144Z", wash(-191, -144, "#849489", "#415960", "#24343a"));
  for (let edge = -380; edge < -157; edge += 6 + rand(4)) {
    stroke(edge, -146, edge + 43, -190, "#c4caa961", 1.6);
    stroke(edge + 2, -147, edge + 45, -190, "#19283188", 1.4);
  }
  path("M-281 -159L-263 -176 -251 -173 -240 -178 -238 -162 -246 -157Z", dark);
  for (const edge of [-367, -333, -299, -265, -231, -197]) {
    local(edge, -95, 1, () => {
      path("M0 0V-28A11 11 0 0 1 22 -28V0Z", dark);
      for (let pane = 0; pane < 3; pane++)
        for (let row = 0; row < 4; row++) {
          brush.fillStyle = pick(["#555960", "#7c8582", "#273033", "#1a2328", "#ae7750"]);
          brush.fillRect(2 + pane * 6.5, -30 + row * 7, 5, 5.6);
        }
      stroke(-2, 0, 24, 0, "#b78b68", 2);
    });
  }
  for (const edge of [-376, -342, -308, -274, -240, -206, -172]) {
    stroke(edge, -144, edge, -92, "#482b27", 5);
    stroke(edge - 2, -143, edge - 2, -94, "#bf7650", 1.3);
  }
  for (const edge of [-379, -343, -339, -278, -174]) ivy(edge, -148, 15 + rand(49), 7);
  for (const edge of [-382, -290, -193, -105, 64, 148])
    spray(edge, -88, 20 + rand(24), 5 + rand(10), gorse, 250, 2.5, -0.2);
  for (let tie = 0; tie < 26; tie++) {
    const left = -297 + tie * 10,
      top = -77 + tie * 1.37;
    stroke(left, top, left - 12, top + 12, "#382f2b", 4);
  }
  for (const side of [0, 8]) {
    stroke(-297 - side, -76 + side, -41 - side, -41 + side, dark, 3);
    stroke(-297 - side, -77 + side, -41 - side, -42 + side, "#c0a387", 1);
  }
  beam(-214, -174, -195, -230, 5);
  beam(-175, -175, -195, -230, 5);
  beam(-207, -211, -185, -211, 3);
  mist(102, -94, 106, 23, "#131722fa");
  for (const shift of [29, 0])
    local(shift, -shift * 0.45, 1, () => {
      for (let bay = 0; bay < 4; bay++) {
        const foot = -92 - bay * 43,
          edge = 28 + bay * 9;
        beam(edge, foot, 143 - bay * 10, foot - 43, 2.5);
        beam(153 - bay * 10, foot, edge + 9, foot - 43, 2.5);
        beam(edge, foot, 153 - bay * 10, foot, 4);
      }
      beam(28, -92, 64, -264, 8);
      beam(153, -92, 113, -264, 8);
      beam(48, -264, 125, -264, 7);
      for (let spoke = 0; spoke < 12; spoke++) {
        const angle = (spoke * Math.PI) / 6;
        stroke(85, -279, 85 + 33 * Math.cos(angle), -279 + 33 * Math.sin(angle), dark, 2.8);
      }
      path("M52 -279A33 33 0 1 1 118 -279A33 33 0 1 1 52 -279", dark, 7);
      path("M52 -279A33 33 0 1 1 118 -279A33 33 0 1 1 52 -279", "#9c5336", 4);
      path("M51 -279A34 34 0 0 1 91 -312", "#e3aa6a", 1.8);
      beam(63, -261, 85, -279, 6);
      beam(115, -261, 85, -279, 6);
    });
  for (const edge of [22, 133, 161]) {
    brick(`M${edge} -103h30v27h-30Z`, -103, -76, edge, edge + 30);
    spray(edge + 11, -76, 25, 9, gorse, 100, 4, -0.2);
  }
  for (const edge of [31, 116, 136]) ivy(edge, -183, 27 + rand(38), 7);
}
